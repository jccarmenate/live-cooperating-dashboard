import * as Y from 'yjs';
import { SCHEMA_VERSION } from './types';

export type YShape = Y.Map<unknown>;

export interface Roots {
  meta: Y.Map<unknown>;
  shapes: Y.Map<YShape>;
  connectors: Y.Map<Y.Map<unknown>>;
  session: Y.Map<unknown>;
  votes: Y.Map<boolean>;
  comments: Y.Map<Y.Map<unknown>>;
  pages: Y.Map<Y.Map<unknown>>;
  /** Deleted page ids, write-once: concurrent writes of `true` can never lose a delete. */
  pageTombstones: Y.Map<boolean>;
  /** Sheet pages' grids, keyed by page id (created with the page). */
  sheets: Y.Map<Y.Map<unknown>>;
  /** Calendar pages' events, keyed by page id (created with the page). */
  calendars: Y.Map<Y.Map<unknown>>;
}

export function getRoots(doc: Y.Doc): Roots {
  return {
    meta: doc.getMap<unknown>('meta'),
    shapes: doc.getMap<YShape>('shapes'),
    connectors: doc.getMap<Y.Map<unknown>>('connectors'),
    session: doc.getMap<unknown>('session'),
    votes: doc.getMap<boolean>('votes'),
    comments: doc.getMap<Y.Map<unknown>>('comments'),
    pages: doc.getMap<Y.Map<unknown>>('pages'),
    pageTombstones: doc.getMap<boolean>('pageTombstones'),
    sheets: doc.getMap<Y.Map<unknown>>('sheets'),
    calendars: doc.getMap<Y.Map<unknown>>('calendars'),
  };
}

/**
 * A root's entry, when it is a map. The type says it always is, but any client with an edit key
 * can store anything there, and one bad value must not stop the board from opening.
 */
export function mapAt(root: Y.Map<Y.Map<unknown>>, id: string): Y.Map<unknown> | undefined {
  const m: unknown = root.get(id);
  return m instanceof Y.Map ? m : undefined;
}

/** Every entry of a root that is a map (see `mapAt`). */
export function mapsOf(root: Y.Map<Y.Map<unknown>>): [string, Y.Map<unknown>][] {
  return [...root.entries()].filter(([, m]) => (m as unknown) instanceof Y.Map);
}

/** Initializes board metadata once. Returns false if already initialized. */
export function initMeta(doc: Y.Doc, init: { title: string; breadcrumb: string[] }): boolean {
  const { meta } = getRoots(doc);
  if (meta.has('schemaVersion')) return false;
  doc.transact(() => {
    meta.set('schemaVersion', SCHEMA_VERSION);
    meta.set('title', init.title);
    meta.set('breadcrumb', init.breadcrumb);
  });
  return true;
}
