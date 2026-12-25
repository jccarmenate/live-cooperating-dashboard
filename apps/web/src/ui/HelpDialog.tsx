import { Fragment, useCallback } from 'react';
import { useStore } from 'zustand';
import type { BoardSession } from '../board/session';
import { Dialog } from './Dialog';
import { MEDIA, useMediaQuery } from './responsive';
import { SHORTCUT_GROUPS, TOUCH_GROUP } from './shortcutList';

export function HelpDialog({ session }: { session: BoardSession }) {
  const { controller } = session;
  const open = useStore(controller.ui, (s) => s.help);
  const close = useCallback(() => controller.setHelp(false), [controller]);
  const touch = useMediaQuery(MEDIA.coarse);
  const phone = useMediaQuery(MEDIA.phone);
  if (!open) return null;
  // Touch screens lead with the gestures; the keys still apply to a keyboard attached to a tablet.
  const groups =
    touch && phone ? [TOUCH_GROUP] : touch ? [TOUCH_GROUP, ...SHORTCUT_GROUPS] : SHORTCUT_GROUPS;
  return (
    <Dialog
      title={touch && phone ? 'Gestures' : touch ? 'Gestures and shortcuts' : 'Keyboard shortcuts'}
      onClose={close}
      wide
    >
      <section
        data-testid="help-dialog"
        data-scroll-region
        aria-label="Shortcuts"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll area must be reachable by keyboard
        tabIndex={0}
        className="grid max-h-[60vh] gap-5 overflow-y-auto sm:grid-cols-2"
      >
        {groups.map((group) => (
          <section key={group.title}>
            <h3 className="font-mono text-2xs font-bold uppercase tracking-wider text-ink/60">
              {group.title}
            </h3>
            <dl className="mt-1.5 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1">
              {group.items.map(([keys, what]) => (
                <Fragment key={keys}>
                  <dt>
                    <kbd className="border border-ink/40 bg-paper px-1.5 py-px font-mono text-2xs">
                      {keys}
                    </kbd>
                  </dt>
                  <dd className="font-mono text-xs">{what}</dd>
                </Fragment>
              ))}
            </dl>
          </section>
        ))}
      </section>
    </Dialog>
  );
}
