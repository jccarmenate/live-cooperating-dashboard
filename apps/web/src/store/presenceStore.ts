import { type Peer, peersFrom, throttle } from '@relay/core';
import type { Awareness } from 'y-protocols/awareness';
import { createStore, type StoreApi } from 'zustand/vanilla';

interface Change {
  added: number[];
  updated: number[];
  removed: number[];
}

/**
 * The other people in the room. Everyone sends about 20 cursor moves a second, so the store
 * groups what arrives within 40 ms: rendering then costs the same with 2 people as with 20.
 */
export function createPresenceStore(awareness: Awareness): {
  store: StoreApi<{ peers: Peer[] }>;
  destroy(): void;
} {
  const store = createStore<{ peers: Peer[] }>(() => ({ peers: [] }));
  const update = throttle(
    () => store.setState({ peers: peersFrom(awareness.getStates(), awareness.clientID) }),
    40,
  );
  const onChange = ({ added, updated, removed }: Change) => {
    // This user's own cursor moves are announced here too.
    if ([...added, ...updated, ...removed].some((id) => id !== awareness.clientID)) update();
  };
  awareness.on('change', onChange);
  update();
  return {
    store,
    destroy() {
      awareness.off('change', onChange);
      update.cancel();
    },
  };
}
