import { parseServerMessage, TIME_REQUEST } from '@relay/core';
import { clearDocument, IndexeddbPersistence } from 'y-indexeddb';
import YProvider from 'y-partyserver/provider';
import * as Y from 'yjs';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { type ClockState, INITIAL_CLOCK, nextClock, TIME_REFRESH_MS } from './clock';
import { closeAction, isStoppedStatus, type StoppedStatus } from './closes';
import { newSessionId } from './key';
import { sendOnlyOwnAwareness } from './ownAwareness';

export type ConnStatus = 'connecting' | 'online' | 'offline' | StoppedStatus;

export interface RoomConnection {
  doc: Y.Doc;
  provider: YProvider;
  /** `pending` counts this tab's changes since the last sync, while there is no connection. */
  status: StoreApi<{ status: ConnStatus; pending: number }>;
  clock: StoreApi<ClockState>;
  /** Current server time in epoch ms (local time until the first hello). */
  serverNow(): number;
  /** Connects again after a stop (too many people, too many messages). */
  retry(): void;
  /**
   * Deletes this room's local copy and reloads the page. The only way out when the server
   * refused a change: the local document holds it and would send it again.
   */
  discardAndReload(): Promise<void>;
  destroy(): void;
}

export function connectRoom(opts: {
  roomId: string;
  key: string | null;
  host: string;
  /** The server has already named this key a viewer's: read-only from the start, offline too. */
  viewer?: boolean;
}): RoomConnection {
  const doc = new Y.Doc();
  const localName = `relay:${opts.roomId}`;
  const local = new IndexeddbPersistence(localName, doc);
  // Another tab may delete this copy ("Reload board"). The browser then closes the database
  // here too, and y-indexeddb would throw on every edit: without `db` it stops storing.
  void local._db?.then((db) => {
    db.addEventListener('versionchange', () => {
      local.db = null;
    });
  });
  const sid = newSessionId();
  const provider = new YProvider(opts.host, opts.roomId, doc, {
    party: 'room',
    connect: false,
    // Tabs sync through the server only: a change it refused in one must not reach another.
    disableBc: true,
    params: opts.key ? { key: opts.key, sid } : { sid },
  });
  sendOnlyOwnAwareness(provider);
  // The provider's connect() is async: started in the same task as a destroy(), it would open
  // its socket afterwards (React StrictMode mounts, cleans up and mounts again in one task).
  // So every connect waits one microtask and does nothing if the connection is gone by then.
  let destroyed = false;
  const connect = () =>
    queueMicrotask(() => {
      if (!destroyed) void provider.connect();
    });
  const status = createStore<{ status: ConnStatus; pending: number }>(() => ({
    status: 'connecting',
    pending: 0,
  }));

  provider.on('status', ({ status: s }: { status: string }) => {
    const { status: current } = status.getState();
    if (isStoppedStatus(current)) return;
    if (s === 'connected') status.setState({ status: 'online' });
    // While offline the provider dials every few seconds: that is still offline.
    else if (s !== 'connecting') status.setState({ status: 'offline' });
  });
  doc.on('update', (_update: Uint8Array, origin: unknown) => {
    if (origin === provider || origin === local || provider.wsconnected) return;
    status.setState({ pending: status.getState().pending + 1 });
  });
  provider.on('sync', (synced: boolean) => {
    if (synced) status.setState({ pending: 0 });
  });

  let throttledAt: number[] = [];
  let waiting: ReturnType<typeof setTimeout> | undefined;
  provider.on('connection-close', (event: CloseEvent | null) => {
    const next = closeAction(event?.code, throttledAt, Date.now());
    throttledAt = next.throttledAt;
    const { action } = next;
    if (action.kind === 'reconnect') {
      // Also the first attempt that fails: no 'disconnected' status follows that one.
      if (!isStoppedStatus(status.getState().status)) status.setState({ status: 'offline' });
      return;
    }
    provider.disconnect();
    if (action.kind === 'stop') {
      status.setState({ status: action.status });
      return;
    }
    status.setState({ status: 'offline' });
    clearTimeout(waiting);
    waiting = setTimeout(connect, action.ms);
  });

  const clock = createStore<ClockState>(() => ({
    ...INITIAL_CLOCK,
    role: opts.viewer ? 'view' : null,
  }));
  provider.on('custom-message', (raw: string) => {
    const msg = parseServerMessage(raw);
    if (msg) clock.setState(nextClock(clock.getState(), msg, Date.now()));
  });
  const refresh = setInterval(() => {
    if (status.getState().status === 'online') provider.sendMessage(TIME_REQUEST);
  }, TIME_REFRESH_MS);

  connect();
  return {
    doc,
    provider,
    status,
    clock,
    serverNow: () => Date.now() + clock.getState().offset,
    retry() {
      clearTimeout(waiting);
      throttledAt = [];
      status.setState({ status: 'connecting' });
      connect();
    },
    async discardAndReload() {
      clearTimeout(waiting);
      provider.disconnect();
      try {
        // clearData() only asks for the delete. Waiting for it keeps the reloaded page from
        // opening the copy that still holds the refused change.
        await local.destroy();
        await clearDocument(localName);
      } catch (error) {
        // A copy that cannot be deleted is not worth stopping the reload for: if IndexedDB is
        // unavailable there is none to open. The promise never rejects, so the button that
        // calls it with `void` cannot raise an unhandled rejection.
        console.error('Could not delete the local copy of the board', error);
      }
      window.location.reload();
    },
    destroy() {
      destroyed = true;
      clearInterval(refresh);
      clearTimeout(waiting);
      provider.destroy();
      void local.destroy();
      doc.destroy();
    },
  };
}
