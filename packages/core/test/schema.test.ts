import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  type Connector,
  DEFAULT_STYLE,
  EVENT_COLORS,
  getRoots,
  initMeta,
  normalizeConnectors,
  normalizeShapes,
  PRESENCE_COLORS,
  readConnector,
  readMeta,
  readShape,
  type Shape,
  textOn,
} from '../src';

function shape(partial: Partial<Shape> & Pick<Shape, 'id'>): Shape {
  return {
    type: 'rect',
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    z: 'a0',
    style: DEFAULT_STYLE.rect,
    createdBy: 'u',
    authorName: 'U',
    createdAt: 0,
    ...partial,
  };
}

describe('readShape', () => {
  it('keeps a negative size on a line only', () => {
    const read = (type: string) =>
      readShape('s', new Map<string, unknown>(Object.entries({ type, w: -5, h: -7 })));
    expect(read('line')).toMatchObject({ w: -5, h: -7 });
    expect(read('ellipse')).toMatchObject({ w: 0, h: 0 });
  });

  it('returns null for unknown types', () => {
    const doc = new Y.Doc();
    const m = new Y.Map<unknown>();
    getRoots(doc).shapes.set('s1', m);
    m.set('type', 'hexagon');
    expect(readShape('s1', m)).toBeNull();
  });

  it('reads fields, text and falls back to default style', () => {
    const doc = new Y.Doc();
    const m = new Y.Map<unknown>();
    getRoots(doc).shapes.set('s1', m);
    doc.transact(() => {
      m.set('type', 'sticky');
      m.set('x', 5);
      m.set('y', 6);
      m.set('w', 180);
      m.set('h', 140);
      m.set('z', 'a1');
      m.set('text', new Y.Text('hello'));
      m.set('createdBy', 'u1');
      m.set('authorName', 'Brisk Otter');
      m.set('createdAt', 42);
    });
    expect(readShape('s1', m)).toEqual({
      id: 's1',
      type: 'sticky',
      x: 5,
      y: 6,
      w: 180,
      h: 140,
      z: 'a1',
      style: DEFAULT_STYLE.sticky,
      text: 'hello',
      createdBy: 'u1',
      authorName: 'Brisk Otter',
      createdAt: 42,
    });
  });

  it('replaces non-finite numbers with 0', () => {
    const doc = new Y.Doc();
    const m = new Y.Map<unknown>();
    getRoots(doc).shapes.set('s1', m);
    m.set('type', 'rect');
    m.set('x', 'nope');
    expect(readShape('s1', m)?.x).toBe(0);
  });
});

describe('hostile values', () => {
  it('keeps coordinates finite when added up', () => {
    const doc = new Y.Doc();
    const m = doc.getMap<Y.Map<unknown>>('shapes');
    const y = new Y.Map<unknown>();
    m.set('far', y);
    for (const [k, v] of Object.entries({ type: 'rect', x: 1e308, y: -1e308, w: 1e308, h: 10 })) {
      y.set(k, v);
    }
    expect(readShape('far', y)).toMatchObject({ x: 1e9, y: -1e9, w: 1e9, h: 10 });
  });

  it('a connector to an id that only exists on Object.prototype is an orphan', () => {
    const c = {
      id: 'c',
      from: { shapeId: 'constructor', anchor: 'auto' as const },
      to: { x: 0, y: 0 },
      routing: 'straight' as const,
      head: 'arrow' as const,
      z: 'a0',
      createdBy: 'u',
    };
    expect(normalizeConnectors({ c }, {}).connectorOrder).toEqual([]);
  });
});

describe('meta', () => {
  it('readMeta has defaults', () => {
    const doc = new Y.Doc();
    expect(readMeta(getRoots(doc).meta)).toEqual({
      schemaVersion: 1,
      title: 'Untitled board',
      breadcrumb: [],
    });
  });

  it('initMeta only initializes once', () => {
    const doc = new Y.Doc();
    expect(initMeta(doc, { title: 'Sprint 14 Retro', breadcrumb: ['Q3 Planning'] })).toBe(true);
    expect(initMeta(doc, { title: 'Other', breadcrumb: [] })).toBe(false);
    expect(readMeta(getRoots(doc).meta)).toEqual({
      schemaVersion: 1,
      title: 'Sprint 14 Retro',
      breadcrumb: ['Q3 Planning'],
    });
  });
});

describe('normalizeShapes', () => {
  it('orders by z, then id', () => {
    const raw = {
      b: shape({ id: 'b', z: 'a1' }),
      a: shape({ id: 'a', z: 'a1' }),
      c: shape({ id: 'c', z: 'a0' }),
    };
    expect(normalizeShapes(raw).order).toEqual(['c', 'a', 'b']);
  });

  it('keeps object identity for untouched shapes', () => {
    const a = shape({ id: 'a' });
    expect(normalizeShapes({ a }).shapes.a).toBe(a);
  });

  it('treats missing or non-frame parents as root', () => {
    const raw = {
      f: shape({ id: 'f', type: 'frame' }),
      ok: shape({ id: 'ok', parentId: 'f', columnId: 'c1' }),
      orphan: shape({ id: 'orphan', parentId: 'gone', columnId: 'c1' }),
      bad: shape({ id: 'bad', parentId: 'ok' }),
    };
    const { shapes } = normalizeShapes(raw);
    expect(shapes.ok?.parentId).toBe('f');
    expect(shapes.orphan?.parentId).toBeUndefined();
    expect(shapes.orphan?.columnId).toBeUndefined();
    expect(shapes.bad?.parentId).toBeUndefined();
  });
});

describe('connectors', () => {
  const connector = (id: string, partial: Partial<Connector> = {}): Connector => ({
    id,
    from: { shapeId: 'a', anchor: 'auto' },
    to: { shapeId: 'b', anchor: 'e' },
    routing: 'straight',
    head: 'arrow',
    z: 'a0',
    createdBy: 'u',
    ...partial,
  });

  it('readConnector validates endpoints and defaults routing and head', () => {
    const doc = new Y.Doc();
    const m = new Y.Map<unknown>();
    getRoots(doc).connectors.set('k', m);
    doc.transact(() => {
      m.set('from', { shapeId: 'a', anchor: 'auto' });
      m.set('to', { x: 5, y: 6 });
      m.set('routing', 'zigzag');
    });
    expect(readConnector('k', m)).toEqual({
      id: 'k',
      from: { shapeId: 'a', anchor: 'auto' },
      to: { x: 5, y: 6 },
      routing: 'straight',
      head: 'arrow',
      z: 'a0',
      createdBy: 'unknown',
    });
    m.set('to', { shapeId: 'b', anchor: 'middle' });
    expect(readConnector('k', m)).toBeNull();
  });

  it('normalizeConnectors drops connectors whose shapes are gone and orders by z', () => {
    const shapes = { a: shape({ id: 'a' }), b: shape({ id: 'b' }) };
    const keep = connector('keep', { z: 'a2' });
    const first = connector('first', { z: 'a1', to: { x: 0, y: 0 } });
    const raw = {
      keep,
      first,
      orphan: connector('orphan', { to: { shapeId: 'gone', anchor: 'auto' } }),
    };
    const { connectors, connectorOrder } = normalizeConnectors(raw, shapes);
    expect(connectorOrder).toEqual(['first', 'keep']);
    expect(connectors.keep).toBe(keep);
    expect(connectors.orphan).toBeUndefined();
  });
});

describe('textOn', () => {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
    return (x + 0.05) / (y + 0.05);
  };

  it('reads at 4.5:1 or better on every event and presence colour', () => {
    for (const color of [...EVENT_COLORS, ...PRESENCE_COLORS]) {
      expect(contrast(color, textOn(color)), color).toBeGreaterThanOrEqual(4.5);
    }
  });
});
