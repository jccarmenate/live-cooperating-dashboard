import type { ShapeType, Style } from './types';

export const PALETTE = {
  paper: '#F4F1EA',
  ink: '#111111',
  sun: '#F5D547',
  cobalt: '#3B3BF5',
  flame: '#E85A1B',
  white: '#FFFFFF',
} as const;

/** Ink or white, whichever reads better on a `#rrggbb` background (WCAG relative luminance). */
export function textOn(background: string): string {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(background.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.19 ? PALETTE.ink : PALETTE.white;
}

export const DEFAULT_STYLE: Record<ShapeType, Style> = {
  rect: { fill: PALETTE.white, stroke: PALETTE.ink, font: 'sans' },
  ellipse: { fill: PALETTE.white, stroke: PALETTE.ink, font: 'sans' },
  line: { fill: 'none', stroke: PALETTE.ink, font: 'sans' },
  text: { fill: 'none', stroke: 'none', font: 'display' },
  sticky: { fill: PALETTE.sun, stroke: PALETTE.ink, font: 'sans' },
  code: { fill: PALETTE.white, stroke: PALETTE.ink, font: 'mono' },
  frame: { fill: PALETTE.white, stroke: PALETTE.ink, font: 'mono' },
};

export const DEFAULT_SIZE: Record<
  'rect' | 'ellipse' | 'line' | 'sticky' | 'text' | 'code' | 'frame',
  { w: number; h: number }
> = {
  rect: { w: 160, h: 96 },
  ellipse: { w: 160, h: 96 },
  line: { w: 160, h: 0 },
  sticky: { w: 180, h: 140 },
  text: { w: 320, h: 56 },
  code: { w: 280, h: 140 },
  frame: { w: 720, h: 440 },
};

/** Default columns of a new frame (retro-style). */
export const DEFAULT_COLUMNS: readonly string[] = ['Went well', 'To improve', 'Actions'];

/** Maximum number of columns a frame reads back; extra columns are dropped. */
export const MAX_COLUMNS = 12;

/** Retro dot voting: votes each user may cast, and the offered vote durations. */
export const VOTES_PER_USER = 3;
export const VOTE_DURATIONS_MIN = [1, 3, 5] as const;

/** Comment limits, enforced on read. */
export const MAX_COMMENT_BODY = 2000;
export const MAX_AUTHOR_NAME = 40;
export const MAX_THREAD_ENTRIES = 200;

/** Title limits, enforced on read and when a title is written. */
export const MAX_PAGE_TITLE = 80;
export const MAX_BOARD_TITLE = 120;

/** A connector label (also an edge weight when it is a number) is at most this long. */
export const MAX_CONNECTOR_LABEL = 40;
