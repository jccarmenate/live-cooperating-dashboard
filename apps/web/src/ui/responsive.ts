import { useCallback, useSyncExternalStore } from 'react';

/**
 * The media queries layouts switch on. CSS uses the matching variants (`max-sm:`, `short:`,
 * `phone:`, `pointer-coarse:`); keep both in sync with the comment in app/globals.css.
 */
export const MEDIA = {
  /** Phones: narrower than Tailwind's `sm` (640px). */
  compact: '(max-width: 639.98px)',
  /** Short windows: landscape phones and small laptop windows. */
  short: '(max-height: 559.98px)',
  /** A phone held either way: the board's tools dock at the bottom. */
  phone: '(max-width: 639.98px), (max-height: 559.98px) and (pointer: coarse)',
  /** Touch screens, where there is no precise pointer, hover or keyboard shortcuts. */
  coarse: '(pointer: coarse)',
} as const;

/** Whether `query` matches, kept live. False on the server and while hydrating. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * The viewport settings with `maximum-scale=1`. iOS Safari zooms into any focused field under
 * 16px and never zooms back; with this it doesn't, and it still lets people pinch-zoom the page.
 */
export function withMaximumScale(content: string): string {
  const parts = content
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('maximum-scale'));
  return [...parts, 'maximum-scale=1'].join(', ');
}

/** Which edges of a horizontal scroller hide content (1px of rounding is ignored). */
export function overflowEdges(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  return { left: scrollLeft > 1, right: scrollLeft + clientWidth < scrollWidth - 1 };
}
