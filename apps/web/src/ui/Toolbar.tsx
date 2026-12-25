import type { ToolId } from '@relay/core';
import {
  ArrowUpRight,
  Braces,
  Circle,
  Ellipsis,
  Frame,
  MessageCircle,
  MousePointer2,
  Network,
  Slash,
  Square,
  SquareDashedMousePointer,
  StickyNote,
  Type,
} from 'lucide-react';
import { type ComponentType, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { BoardSession } from '../board/session';
import { boardAccess, mayEdit } from '../sync/clock';
import { MEDIA, useMediaQuery } from './responsive';
import { editingText } from './typing';

interface Tool {
  id: ToolId;
  label: string;
  key: string;
  Icon: ComponentType<{ className?: string }>;
}

/** The geometric shapes share one toolbar button that opens a flyout. */
const SHAPES: readonly Tool[] = [
  { id: 'rect', label: 'Rectangle', key: 'R', Icon: Square },
  { id: 'ellipse', label: 'Ellipse', key: 'O', Icon: Circle },
  { id: 'line', label: 'Line', key: 'L', Icon: Slash },
];

const BEFORE_SHAPES: readonly Tool[] = [
  { id: 'select', label: 'Select', key: 'V', Icon: MousePointer2 },
];

const AFTER_SHAPES: readonly Tool[] = [
  { id: 'connector', label: 'Connector', key: 'A', Icon: ArrowUpRight },
  { id: 'text', label: 'Text', key: 'T', Icon: Type },
  { id: 'sticky', label: 'Sticky note', key: 'S', Icon: StickyNote },
  { id: 'code', label: 'Code block', key: 'C', Icon: Braces },
  { id: 'frame', label: 'Frame', key: 'F', Icon: Frame },
  { id: 'comment', label: 'Comment', key: 'M', Icon: MessageCircle },
];

/** On a phone these wait in the More menu: what is used most fits in one row. */
const MORE: readonly ToolId[] = ['code', 'frame'];

/** Flyouts open to the right of the column, and upwards from a phone's bottom bar. */
const flyout =
  'absolute left-full top-0 z-30 ml-2 border-[3px] border-ink bg-white shadow-hard phone:top-auto phone:bottom-full phone:mb-3 phone:ml-0';

const buttonClass = (pressed: boolean) =>
  `grid size-tool phone:w-full place-items-center border-2 border-ink ${pressed ? 'bg-sun' : 'bg-white hover:bg-paper'}`;

function ToolButton({ tool, active, onPick }: { tool: Tool; active: boolean; onPick(): void }) {
  const { id, label, key, Icon } = tool;
  return (
    <button
      type="button"
      data-testid={`tool-${id}`}
      aria-label={`${label} (${key})`}
      aria-pressed={active}
      title={`${label} (${key})`}
      onClick={onPick}
      className={buttonClass(active)}
    >
      <Icon className="size-4" />
    </button>
  );
}

/** One button for rectangle, ellipse and line; it shows the last shape used and opens a flyout. */
function ShapesButton({ session, active }: { session: BoardSession; active: ToolId }) {
  const [open, setOpen] = useState(false);
  // Kept by the controller (flyout or R, O, L), so it survives the toolbar remounting.
  const lastShape = useStore(session.controller.ui, (s) => s.lastShape);
  const last = SHAPES.find((s) => s.id === lastShape) ?? (SHAPES[0] as Tool);
  const ref = useRef<HTMLDivElement>(null);
  const current = SHAPES.find((s) => s.id === active);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const Icon = last.Icon;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="tool-shapes"
        data-current={last.id}
        aria-label="Shapes (R, O, L)"
        aria-haspopup="true"
        aria-expanded={open}
        aria-pressed={current !== undefined}
        title="Shapes (R, O, L)"
        onClick={() => setOpen((o) => !o)}
        className={`relative ${buttonClass(current !== undefined)}`}
      >
        <Icon className="size-4" />
        <span aria-hidden className="absolute bottom-0 right-0.5 text-[8px] leading-none">
          ▸
        </span>
      </button>
      {open && (
        <fieldset
          aria-label="Shapes"
          data-testid="shapes-flyout"
          className={`${flyout} flex gap-1.5 p-1.5 phone:left-0 phone:*:w-tool`}
        >
          {SHAPES.map((tool) => (
            <ToolButton
              key={tool.id}
              tool={tool}
              active={active === tool.id}
              onPick={() => {
                session.controller.dispatch({ type: 'setTool', tool: tool.id });
                setOpen(false);
              }}
            />
          ))}
        </fieldset>
      )}
    </div>
  );
}

/**
 * The Graph menu: New graph (editors) and Algorithms (everyone). On a phone it is the More menu,
 * which also holds the tools without a button of their own (`tools`), Zoom to fit and the help.
 */
function GraphButton({
  session,
  canEdit,
  phone,
  tools,
  active,
}: {
  session: BoardSession;
  canEdit: boolean;
  phone: boolean;
  tools: readonly Tool[];
  active: ToolId;
}) {
  const { controller } = session;
  const open = useStore(controller.ui, (s) => s.graphMenu);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) controller.setGraphMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') controller.setGraphMenu(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, controller]);
  const item =
    'block w-full px-3 py-1.5 pointer-coarse:py-2.5 text-left font-mono text-xs hover:bg-sun disabled:cursor-not-allowed disabled:text-ink/40 disabled:hover:bg-transparent';
  const current = tools.find((t) => t.id === active);
  const Icon = phone ? (current?.Icon ?? Ellipsis) : Network;
  const name = phone ? 'More tools' : 'Graph (G)';
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid={phone ? 'tool-more' : 'tool-graph'}
        aria-label={name}
        title={name}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => controller.setGraphMenu(!open)}
        className={buttonClass(open || current !== undefined)}
      >
        <Icon className="size-4" />
      </button>
      {open && (
        <div
          role="menu"
          data-testid="graph-menu"
          className={`${flyout} min-w-40 py-1 phone:right-0 phone:left-auto phone:min-w-48`}
        >
          {tools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              role="menuitem"
              data-testid={`tool-${tool.id}`}
              className={item}
              onClick={() => {
                controller.setGraphMenu(false);
                controller.dispatch({ type: 'setTool', tool: tool.id });
              }}
            >
              {tool.label}
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            data-testid="graph-new"
            disabled={!canEdit}
            className={item}
            onClick={() => controller.setGraphDialog(true)}
          >
            New graph…
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="graph-algorithms"
            className={item}
            onClick={() => {
              controller.setGraphMenu(false);
              controller.setAlgorithmsPanel(true);
            }}
          >
            Algorithms…
          </button>
          {phone && (
            <>
              <button
                type="button"
                role="menuitem"
                data-testid="more-fit"
                className={item}
                onClick={() => {
                  controller.setGraphMenu(false);
                  controller.zoomToFit();
                }}
              >
                Zoom to fit
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="help-button"
                className={item}
                onClick={() => {
                  controller.setGraphMenu(false);
                  controller.setHelp(true);
                }}
              >
                Help
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function Toolbar({ session }: { session: BoardSession }) {
  const active = useStore(session.controller.ui, (s) => s.tool.tool);
  const multiSelect = useStore(session.controller.ui, (s) => s.multiSelect);
  const editable = useStore(session.conn.clock, mayEdit);
  // The tools that create show only while the board takes edits: not for a viewer, not when full.
  const creating = useStore(session.conn.clock, (c) => boardAccess(c) === 'edit');
  const pick = (id: ToolId) => session.controller.dispatch({ type: 'setTool', tool: id });
  const phone = useMediaQuery(MEDIA.phone);
  const editing = useStore(session.controller.ui, editingText);
  // The on-screen keyboard leaves little room: the board gets the bar's while text is edited.
  if (phone && editing) return null;
  const after = creating ? AFTER_SHAPES.filter((t) => t.id !== 'comment' || editable) : [];
  const tucked = phone ? after.filter((t) => MORE.includes(t.id)) : [];
  return (
    <nav
      aria-label="Tools"
      // The properties bar keeps right of this.
      data-toolbar
      // One column while it fits; on short screens (landscape phones) the buttons wrap into a
      // second column instead of running under the zoom controls and off the bottom. On a phone,
      // one row along the bottom, where the thumb is.
      className={
        phone
          ? 'relative z-30 grid shrink-0 grid-flow-col auto-cols-[minmax(0,3.5rem)] justify-center gap-1 border-t-[3px] border-ink bg-white px-2 py-1.5'
          : 'absolute left-3 top-3 grid max-h-[calc(100%-var(--spacing-ctl)-3rem)] grid-flow-col grid-rows-[repeat(auto-fit,var(--spacing-tool))] gap-1.5 border-[3px] border-ink bg-white p-1.5 shadow-hard'
      }
    >
      {BEFORE_SHAPES.map((tool) => (
        <ToolButton
          key={tool.id}
          tool={tool}
          active={active === tool.id}
          onPick={() => pick(tool.id)}
        />
      ))}
      {/* Touch screens only: the stand-in for Shift+click, which a finger cannot do. */}
      <button
        type="button"
        data-testid="multi-select"
        aria-label="Add to selection"
        aria-pressed={multiSelect}
        title="Add to selection"
        onClick={() => session.controller.setMultiSelect(!multiSelect)}
        className={`hidden pointer-coarse:grid ${buttonClass(multiSelect)}`}
      >
        <SquareDashedMousePointer className="size-4" />
      </button>
      {creating && <ShapesButton session={session} active={active} />}
      {after
        .filter((t) => !tucked.includes(t))
        .map((tool) => (
          <ToolButton
            key={tool.id}
            tool={tool}
            active={active === tool.id}
            onPick={() => pick(tool.id)}
          />
        ))}
      <GraphButton
        session={session}
        canEdit={editable}
        phone={phone}
        tools={tucked}
        active={active}
      />
      {!phone && (
        <button
          type="button"
          data-testid="help-button"
          aria-label="Keyboard shortcuts (?)"
          title="Keyboard shortcuts (?)"
          onClick={() => session.controller.setHelp(true)}
          // The divider above it lives in the grid gap, so it takes no row of its own.
          className="relative grid size-tool place-items-center border-2 border-ink bg-white font-display text-sm before:absolute before:-inset-x-0.5 before:-top-[5px] before:h-px before:bg-ink/20 hover:bg-paper"
        >
          ?
        </button>
      )}
    </nav>
  );
}
