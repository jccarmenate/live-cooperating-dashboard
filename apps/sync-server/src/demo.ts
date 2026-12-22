import {
  addDays,
  applyCommand,
  type Command,
  DEFAULT_COLUMNS,
  DEFAULT_STYLE,
  EVENT_COLORS,
  type EventFields,
  formatDate,
  initialSheet,
  type NewShape,
  parseDate,
  type SheetCellWrite,
  todayIn,
  toStored,
  weekday,
} from '@relay/core';
import type * as Y from 'yjs';

const DAY_MS = 86_400_000;
const DEMO_ID = /^demo-\d{1,12}$/;

/**
 * The public demo board is a new room every day (UTC), named after the day's number. A reset in
 * place would not last: a client that still held yesterday's board would sync it back in.
 */
export const isDemoRoom = (roomId: string): boolean => DEMO_ID.test(roomId);

/** How long a demo room lives. Only the tests set `DEMO_PERIOD_MS`. */
export const demoPeriod = (env: { DEMO_PERIOD_MS?: string }): number =>
  Number(env.DEMO_PERIOD_MS) || DAY_MS;

export const demoRoomId = (now: number, period = DAY_MS): string =>
  `demo-${Math.floor(now / period)}`;

/** When a demo room closes, in epoch ms. */
export const demoEndsAt = (roomId: string, period = DAY_MS): number =>
  (Number(roomId.slice('demo-'.length)) + 1) * period;

const AUTHOR = 'relay-demo';
const ZONE = 'Europe/Madrid';

const STICKIES: readonly (readonly string[])[] = [
  ['Shipped offline mode 2 days early', 'Zero rollbacks this sprint'],
  ['Too many hops in PR review', 'Flaky e2e suite, again'],
  ['Cap PR reviewers at two'],
];
const FLOW = ['Intake', 'Triage', 'Build', 'Ship v2.4'];
const BUDGET = [
  ['Item', 'Qty', 'Price', 'Total'],
  ['Design days', '4', '320', '=B2*C2'],
  ['Build days', '9', '280', '=B3*C3'],
  ['Release party', '1', '150', '=B4*C4'],
  ['Total', '', '', '=SUM(D2:D4)'],
];

/** Fills an empty document with the demo board, a sheet and a calendar around `now`. */
export function seedDemo(doc: Y.Doc, now: number): void {
  const run = (command: Command) => applyCommand(doc, command);
  const shape = (s: Pick<NewShape, 'id' | 'type' | 'x' | 'y' | 'w' | 'h'> & Partial<NewShape>) =>
    run({
      type: 'CreateShape',
      shape: {
        style: DEFAULT_STYLE[s.type],
        createdBy: AUTHOR,
        authorName: 'Relay',
        createdAt: now,
        ...s,
      },
    });

  const columns = DEFAULT_COLUMNS.map((title, i) => ({ id: `col-${i}`, title }));
  const title = { w: 720, h: 56, text: 'Who owns the release notes?' };
  shape({ id: 'title', type: 'text', x: 0, y: -88, ...title });
  shape({
    id: 'retro',
    type: 'frame',
    x: 0,
    y: 0,
    w: 720,
    h: 440,
    text: 'Sprint 14 retro',
    columns,
  });
  STICKIES.forEach((texts, col) => {
    texts.forEach((text, row) => {
      shape({
        id: `note-${col}-${row}`,
        type: 'sticky',
        x: 30 + col * 240,
        y: 84 + row * 164,
        w: 180,
        h: 140,
        text,
        parentId: 'retro',
        columnId: `col-${col}`,
      });
    });
  });
  FLOW.forEach((text, i) => {
    shape({ id: `flow-${i}`, type: 'rect', x: i * 190, y: 500, w: 150, h: 72, text });
    if (i === 0) return;
    run({
      type: 'Connect',
      connector: {
        id: `flow-${i - 1}-${i}`,
        from: { shapeId: `flow-${i - 1}`, anchor: 'e' },
        to: { shapeId: `flow-${i}`, anchor: 'w' },
        routing: 'straight',
        head: 'arrow',
        createdBy: AUTHOR,
      },
    });
  });

  const sheet = initialSheet();
  const grid = { rows: sheet.rows.map((r) => r.id), cols: sheet.cols.map((c) => c.id) };
  const page = (id: string, type: 'sheet' | 'calendar', name: string, order: string) =>
    run({
      type: 'CreatePage',
      page: { id, type, title: name, order, createdBy: AUTHOR, createdAt: now },
      ...(type === 'sheet' ? { sheet } : {}),
    });
  page('budget', 'sheet', 'Budget', 'a1');
  page('team', 'calendar', 'Team calendar', 'a2');

  const cells = BUDGET.flatMap((values, r) =>
    values.flatMap((value, c): SheetCellWrite[] => {
      const row = grid.rows[r];
      const col = grid.cols[c];
      if (!value || row === undefined || col === undefined) return [];
      const bold = r === 0 || r === BUDGET.length - 1;
      const money = r > 0 && c >= 2;
      return [
        {
          row,
          col,
          src: toStored(value, grid),
          fmt: { ...(bold ? { bold } : {}), ...(money ? { num: 'eur' } : {}) },
        },
      ];
    }),
  );
  run({ type: 'SetCells', pageId: 'budget', cells });

  const today = parseDate(todayIn(now, ZONE));
  if (!today) return;
  const day = (n: number) => formatDate(addDays(today, n));
  const event = (id: string, fields: Pick<EventFields, 'title' | 'when' | 'rule'>, color: number) =>
    run({
      type: 'CreateEvent',
      pageId: 'team',
      id,
      fields: {
        color: EVENT_COLORS[color] as string,
        createdBy: AUTHOR,
        createdAt: now,
        ...fields,
      },
    });
  const monday = day(-weekday(today));
  event(
    'standup',
    {
      title: 'Standup',
      when: { allDay: false, start: `${monday}T09:00`, end: `${monday}T09:15`, tz: ZONE },
      rule: { freq: 'weekly', interval: 1, byDay: [0, 2, 4] },
    },
    0,
  );
  event(
    'retro-call',
    {
      title: 'Sprint 14 retro',
      when: { allDay: false, start: `${day(1)}T15:00`, end: `${day(1)}T16:00`, tz: ZONE },
    },
    1,
  );
  event('ship', { title: 'Ship v2.4', when: { allDay: true, start: day(3), end: day(3) } }, 2);
}
