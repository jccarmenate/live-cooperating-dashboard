import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boardAccess } from '../src/sync/clock';
import { connectRoom, type RoomConnection } from '../src/sync/connection';

type Handler = (...args: unknown[]) => void;
const mocks = vi.hoisted(() => ({
  provider: null as unknown as { wsconnected: boolean; emit(name: string, arg: unknown): void },
  options: null as unknown as Record<string, unknown>,
}));

vi.mock('y-indexeddb', () => ({
  IndexeddbPersistence: class {
    destroy = () => Promise.resolve();
  },
  clearDocument: vi.fn(),
}));
vi.mock('y-partyserver/provider', () => ({
  default: class {
    wsconnected = false;
    handlers = new Map<string, Handler[]>();
    constructor(_host: string, _room: string, _doc: unknown, options: Record<string, unknown>) {
      mocks.provider = this;
      mocks.options = options;
    }
    on(name: string, handler: Handler) {
      this.handlers.set(name, [...(this.handlers.get(name) ?? []), handler]);
    }
    emit(name: string, arg: unknown) {
      for (const h of this.handlers.get(name) ?? []) h(arg);
    }
    connect() {}
    disconnect() {}
    destroy() {}
    sendMessage() {}
  },
}));
vi.mock('../src/sync/ownAwareness', () => ({ sendOnlyOwnAwareness: vi.fn() }));

const open = (viewer = false) =>
  connectRoom({ roomId: 'r1', key: 'k', host: 'localhost:8787', viewer });

describe('connection status', () => {
  let room: RoomConnection;
  beforeEach(() => {
    room = open();
  });
  afterEach(() => room.destroy());

  const status = () => room.status.getState();
  const go = (connected: boolean) => {
    mocks.provider.wsconnected = connected;
    mocks.provider.emit('status', { status: connected ? 'connected' : 'disconnected' });
    if (connected) mocks.provider.emit('sync', true);
  };
  const edit = (origin?: unknown) =>
    room.doc.transact(() => room.doc.getMap('m').set('k', Math.random()), origin);

  it('is offline from the first failed attempt until one succeeds, redials included', () => {
    expect(status().status).toBe('connecting');
    mocks.provider.emit('connection-close', { code: 1006 });
    expect(status().status).toBe('offline');
    mocks.provider.emit('status', { status: 'connecting' });
    expect(status().status).toBe('offline');
    go(true);
    expect(status().status).toBe('online');
  });

  it("counts this tab's changes while disconnected, and forgets them once synced", () => {
    go(true);
    edit();
    expect(status().pending).toBe(0);
    go(false);
    edit();
    edit();
    edit(room.provider);
    expect(status().pending).toBe(2);
    go(true);
    expect(status().pending).toBe(0);
  });

  it('a stopped status is not replaced by a later close', () => {
    mocks.provider.emit('connection-close', { code: 4410 });
    mocks.provider.emit('connection-close', { code: 1006 });
    expect(status().status).toBe('ended');
  });

  it('never shares changes between tabs directly', () => {
    expect(mocks.options.disableBc).toBe(true);
  });

  it('a key known to be a viewer’s is read-only before the server answers', () => {
    expect(boardAccess(room.clock.getState())).toBe('edit');
    const viewer = open(true);
    expect(boardAccess(viewer.clock.getState())).toBe('read-only');
    viewer.destroy();
  });
});
