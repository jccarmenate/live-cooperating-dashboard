import {
  evaluateSheet,
  getRoots,
  normalizeConnectors,
  normalizeShapes,
  readCalendar,
  readConnector,
  readPages,
  readShape,
  readSheet,
} from '@relay/core';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { demoEndsAt, demoRoomId, isDemoRoom, seedDemo } from '../src/demo';

const NOON = Date.UTC(2026, 11, 22, 12);

describe('demo room', () => {
  it('has one id per UTC day, which ends at midnight', () => {
    const id = demoRoomId(NOON);
    expect(isDemoRoom(id)).toBe(true);
    expect(demoRoomId(Date.UTC(2026, 11, 22))).toBe(id);
    expect(demoRoomId(Date.UTC(2026, 11, 23) - 1)).toBe(id);
    expect(demoRoomId(Date.UTC(2026, 11, 23))).not.toBe(id);
    expect(demoEndsAt(id)).toBe(Date.UTC(2026, 11, 23));
  });

  it('seeds a board whose notes sit in their columns, a sheet and a calendar', () => {
    const doc = new Y.Doc();
    seedDemo(doc, NOON);
    const roots = getRoots(doc);
    const raw = Object.fromEntries(
      [...roots.shapes.entries()].flatMap(([id, m]) => {
        const s = readShape(id, m);
        return s ? [[id, s]] : [];
      }),
    );
    // Normalizing drops what is not consistent: nothing in the seed may be.
    const { shapes, order } = normalizeShapes(raw);
    expect(order).toHaveLength(roots.shapes.size);
    expect(shapes).toEqual(raw);
    const links = Object.fromEntries(
      [...roots.connectors.entries()].flatMap(([id, m]) => {
        const c = readConnector(id, m);
        return c ? [[id, c]] : [];
      }),
    );
    expect(normalizeConnectors(links, shapes).connectorOrder).toHaveLength(3);
    expect(readPages(roots.pages, roots.pageTombstones).map((p) => p.title)).toEqual([
      'Board',
      'Budget',
      'Team calendar',
    ]);
    const sheet = readSheet(roots.sheets.get('budget'));
    const values = sheet ? [...evaluateSheet(sheet).values()] : [];
    expect(values.at(-1)).toEqual({ t: 'num', v: 3950 });
    expect(values.some((v) => v.t === 'err')).toBe(false);
    expect(readCalendar(roots.calendars.get('team'))?.events).toHaveLength(3);
  });
});
