import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyCommand, getRoots } from '@relay/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import YProvider from 'y-partyserver/provider';
import * as Y from 'yjs';
import { type RunningWorker, startWorker } from './helpers/worker';

describe('demo room reset', () => {
  const DEMO_PORT = 8797;
  const PERIOD = 8000;
  let demo: RunningWorker | undefined;

  beforeAll(async () => {
    demo = await startWorker({
      port: DEMO_PORT,
      persistDir: mkdtempSync(join(tmpdir(), 'relay-do-demo-')),
      vars: { DEMO_PERIOD_MS: String(PERIOD) },
    });
  });
  afterAll(async () => {
    await demo?.stop();
  });

  it('closes everyone with 4410 when the day ends, and the next room starts from the seed', async () => {
    // Join early in a period, so the edit below lands well before it ends.
    await new Promise((r) => setTimeout(r, PERIOD - (Date.now() % PERIOD) + 200));
    const open = async () => {
      const res = await fetch(`http://127.0.0.1:${DEMO_PORT}/api/demo`);
      const { roomId: room } = (await res.json()) as { roomId: string };
      const doc = new Y.Doc();
      const provider = new YProvider(`127.0.0.1:${DEMO_PORT}`, room, doc, {
        party: 'room',
        WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
        disableBc: true,
      });
      const closed = new Promise<number | undefined>((resolve) => {
        provider.on('connection-close', (e: CloseEvent | null) => {
          provider.disconnect();
          resolve(e?.code);
        });
      });
      await new Promise((r) => provider.once('sync', r));
      return { room, doc, provider, closed };
    };
    const first = await open();
    applyCommand(first.doc, { type: 'DeleteShapes', ids: ['retro'] });
    expect(await first.closed).toBe(4410);
    const second = await open();
    expect(second.room).not.toBe(first.room);
    expect(getRoots(second.doc).shapes.has('retro')).toBe(true);
    first.provider.destroy();
    second.provider.destroy();
  });
});
