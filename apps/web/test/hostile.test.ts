import {
  applyCommand,
  type Command,
  commentPoint,
  connectorPath,
  contentBounds,
  DEFAULT_STYLE,
  expandAll,
  formatValue,
  getRoots,
  minimapProjection,
  parseIcs,
  parsePresence,
  readGraph,
  writeIcs,
} from '@relay/core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { createBoardController } from '../src/board/controller';
import { createActivityStore } from '../src/store/activityStore';
import { createCalendarStore } from '../src/store/calendarStore';
import { createDocStore } from '../src/store/docStore';
import { createSheetStore } from '../src/store/sheetStore';

/**
 * Anyone with an edit key can write anything into the document, and it is saved for everybody.
 * Whatever is there, the board has to open, and every command has to leave it usable.
 */
const RUNS = Number(process.env.RELAY_FC_RUNS ?? 300);

const ids = fc.constantFrom('a', 'b', 'main', 'constructor', '__proto__', 'r1|c1', '2026-01-05');
const junk: fc.Arbitrary<unknown> = fc.oneof(
  fc.constantFrom(null, true, false, '', 'x', 0, -1, 1e308, -1e308, Number.NaN, Infinity),
  fc.constantFrom('board', 'sheet', 'calendar', 'sticky', 'frame', 'line', 'a0', 'zz!', 'daily'),
  fc.constantFrom('2026-01-05', '2026-01-05T10:00', '9999-99-99', '=A1+', '=[r1.c1]*2', 'UTC'),
  ids,
  fc.record({ shapeId: ids, anchor: fc.constantFrom('auto', 'n', 7), dx: fc.double() }),
  fc.record({ x: fc.double(), y: fc.double() }),
  fc.record({ allDay: fc.boolean(), start: fc.string(), end: fc.string(), tz: fc.string() }),
  fc.record({
    allDay: fc.constant(false),
    start: fc.constant('2026-01-05T10:00'),
    end: fc.constantFrom('2026-01-05T11:00', '2020-01-01T00:00', '2199-01-01T00:00'),
    tz: fc.constantFrom('Europe/Madrid', 'Nowhere/Else'),
  }),
  fc.record({ freq: fc.constantFrom('daily', 'weekly', 'yearly'), interval: fc.double() }),
  fc.record({ src: fc.constantFrom('=SUM(A1:B2)', '=[r1.c1]', '1e999', 'hi'), fmt: fc.anything() }),
  fc.record({ open: fc.constant(true), endsAt: fc.double(), maxPerUser: fc.double() }),
  fc.record({ id: ids, title: fc.string(), author: fc.string(), body: fc.string() }),
);

type Node = { map: [string, Node][] } | { list: unknown[] } | { text: string } | { raw: unknown };
const FIELDS =
  'type x y w h z style text columns parentId columnId pageId from to label anchor thread entries createdAt order title rows cols cells events when rule exceptions rsvp color open vote breadcrumb'.split(
    ' ',
  );
const node: fc.Arbitrary<Node> = fc.letrec<{ node: Node }>((tie) => ({
  node: fc.oneof(
    { maxDepth: 4 },
    { weight: 4, arbitrary: junk.map((raw) => ({ raw })) },
    { weight: 1, arbitrary: fc.array(junk, { maxLength: 3 }).map((list) => ({ list })) },
    { weight: 1, arbitrary: fc.string().map((text) => ({ text })) },
    {
      weight: 5,
      arbitrary: fc
        .array(fc.tuple(fc.oneof(fc.constantFrom(...FIELDS), ids), tie('node')), { maxLength: 9 })
        .map((map) => ({ map })),
    },
  ),
})).node;

/** Plain JSON only: Yjs refuses anything else before it reaches the wire. */
const json = (v: unknown) => (v === undefined ? null : (JSON.parse(JSON.stringify(v)) ?? null));
function put(target: Y.Map<unknown>, key: string, n: Node): void {
  if ('raw' in n) target.set(key, typeof n.raw === 'number' ? n.raw : json(n.raw));
  else if ('text' in n) target.set(key, new Y.Text(n.text));
  else if ('list' in n) target.set(key, Y.Array.from(n.list.map(json)));
  else {
    const m = new Y.Map<unknown>();
    target.set(key, m);
    for (const [k, child] of n.map) put(m, k, child);
  }
}

const ROOTS = [
  'meta',
  'shapes',
  'connectors',
  'session',
  'votes',
  'comments',
  'pages',
  'pageTombstones',
  'sheets',
  'calendars',
] as const;
const writes = fc.array(fc.tuple(fc.constantFrom(...ROOTS), ids, node), { maxLength: 14 });

function hostile(entries: [(typeof ROOTS)[number], string, Node][]): Y.Doc {
  const doc = new Y.Doc();
  const roots = getRoots(doc);
  for (const [root, id, n] of entries) put(roots[root] as Y.Map<unknown>, id, n);
  return doc;
}

const shape = (id: string) => ({
  id,
  type: 'sticky' as const,
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  style: DEFAULT_STYLE.sticky,
  createdBy: 'u',
  authorName: 'U',
  createdAt: 0,
});
const page = { title: 'P', order: 'a1', createdBy: 'u', createdAt: 0 };
const commandsOn = (id: string): Command[] => [
  { type: 'CreateShape', shape: shape(`new-${id}`) },
  { type: 'MoveShapes', moves: [{ id, x: 1, y: 1 }] },
  { type: 'ResizeShapes', rects: [{ id, x: 1, y: 1, w: 9, h: 9 }] },
  { type: 'SetText', id, index: 0, deleteCount: 1, insert: 'x' },
  { type: 'SetZ', ids: [id], where: 'front' },
  { type: 'SetZ', ids: [id], where: 'back' },
  { type: 'SetStyle', ids: [id], patch: { fill: '#fff' } },
  { type: 'SetLocked', ids: [id], locked: false },
  { type: 'Reparent', moves: [{ id, parentId: 'a', columnId: null }] },
  { type: 'RenameColumn', frameId: id, columnId: 'a', title: 'T' },
  { type: 'SetRouting', id, routing: 'elbow' },
  { type: 'SetHead', id, head: 'none' },
  { type: 'SetConnectorLabel', id, label: '3' },
  { type: 'EndVote' },
  { type: 'ResolveComment', id, resolved: true },
  { type: 'CreatePage', page: { id: `p-${id}`, type: 'calendar', ...page } },
  { type: 'RenamePage', id, title: 'T' },
  { type: 'SetCells', pageId: id, cells: [{ row: 'a', col: 'b', src: '1' }] },
  { type: 'DeleteRows', pageId: id, ids: ['a'] },
  { type: 'SetColWidth', pageId: id, id: 'a', width: 90 },
  { type: 'UpdateEvent', pageId: id, id: 'a', patch: { title: 'T' }, clearExceptions: true },
  { type: 'SetRsvp', pageId: id, id: 'a', userId: 'u', status: 'yes', name: 'U' },
  { type: 'DeleteShapes', ids: [id] },
  { type: 'DeletePage', id },
];

/** Everything the app derives from the document on its way to the screen. */
function openEverything(doc: Y.Doc): void {
  const docs = createDocStore(doc);
  const activity = createActivityStore(doc);
  const sheet = createSheetStore(doc, docs.store);
  const calendar = createCalendarStore(doc, docs.store);
  const controller = createBoardController({
    doc,
    docStore: docs.store,
    setPage: docs.setPage,
    activity: activity.store,
    user: { id: 'u', name: 'U', color: '#E85A1B' },
  });
  controller.setViewportSize(800, 600);
  controller.markSynced();
  const look = () => {
    for (const { id } of docs.store.getState().pages) {
      docs.setPage(id);
      const { shapes, connectors } = docs.store.getState();
      const { camera } = controller.ui.getState();
      expect([camera.x, camera.y, camera.zoom].every(Number.isFinite)).toBe(true);
      const map = minimapProjection(contentBounds(shapes), { x: 0, y: 0, w: 800, h: 600 }, 200, 90);
      expect(Number.isFinite(map.scale)).toBe(true);
      for (const c of Object.values(connectors)) connectorPath(c, shapes);
      readGraph([], shapes, connectors);
      for (const t of Object.values(activity.store.getState().comments))
        commentPoint(t.anchor, shapes);
      for (const v of sheet.store.getState().values.values())
        expect(typeof formatValue(v, undefined, 'en-US')).toBe('string');
      const cal = calendar.store.getState().calendar;
      if (cal) {
        const from = Date.UTC(2026, 0, 1);
        expandAll(cal, { from, to: from + 42 * 86_400_000, zone: 'Europe/Madrid' });
        parseIcs(writeIcs(cal, { name: 'x', now: from }), { zone: 'UTC' });
      }
      controller.selectAll();
      controller.copySelection();
      controller.zoomToFit();
    }
  };
  look();
  for (const id of ['a', '__proto__', 'constructor', 'main'])
    for (const command of commandsOn(id)) applyCommand(doc, command);
  look();
  controller.destroy();
}

describe('a document written by a hostile client', () => {
  it.each(['shapes', 'connectors', 'comments'] as const)('opens with a non-map in %s', (root) => {
    const doc = new Y.Doc();
    getRoots(doc)[root].set('bad', 5 as never);
    expect(() => openEverything(doc)).not.toThrow();
  });

  it('opens, and takes every command, whatever it holds', () => {
    fc.assert(
      fc.property(writes, (entries) => {
        openEverything(hostile(entries));
      }),
      { numRuns: RUNS },
    );
  });

  it('takes the same content live from a peer', () => {
    fc.assert(
      fc.property(writes, (entries) => {
        const doc = new Y.Doc();
        const docs = createDocStore(doc);
        const activity = createActivityStore(doc);
        createSheetStore(doc, docs.store);
        createCalendarStore(doc, docs.store);
        Y.applyUpdate(doc, Y.encodeStateAsUpdate(hostile(entries)));
        expect(docs.store.getState().pages).toEqual(createDocStore(doc).store.getState().pages);
        expect(docs.store.getState().order).toEqual(createDocStore(doc).store.getState().order);
        expect(activity.store.getState()).toEqual(createActivityStore(doc).store.getState());
      }),
      { numRuns: RUNS },
    );
  });

  it('reads any presence state', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        parsePresence(raw);
      }),
      { numRuns: RUNS },
    );
  });
});
