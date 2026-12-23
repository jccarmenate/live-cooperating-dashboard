import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from 'y-protocols/awareness';
import * as Y from 'yjs';
import { createPresenceStore } from '../src/store/presenceStore';

const stateAt = (x: number) => ({
  user: { id: 'p', name: 'Peer', color: '#E85A1B' },
  cursor: { x, y: 0 },
});

describe('presence store', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('groups what the others send, ends on the last state, and ignores its own user', () => {
    const mine = new Awareness(new Y.Doc());
    const theirs = new Awareness(new Y.Doc());
    const { store, destroy } = createPresenceStore(mine);
    const changed = vi.fn();
    store.subscribe(changed);

    for (let i = 0; i < 10; i++) mine.setLocalState(stateAt(i));
    vi.advanceTimersByTime(100);
    expect(changed).not.toHaveBeenCalled();

    for (let i = 0; i < 10; i++) {
      theirs.setLocalState(stateAt(i));
      applyAwarenessUpdate(mine, encodeAwarenessUpdate(theirs, [theirs.clientID]), null);
    }
    vi.advanceTimersByTime(100);
    expect(changed.mock.calls.length).toBeLessThanOrEqual(2);
    expect(store.getState().peers.map((p) => p.cursor?.x)).toEqual([9]);

    destroy();
    mine.destroy();
    theirs.destroy();
  });
});
