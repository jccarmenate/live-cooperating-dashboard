import { worldToScreen } from '@relay/core';
import { ArrowRight, CornerDownRight, Ellipsis, Lock, LockOpen, Trash2 } from 'lucide-react';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { BoardSession } from '../board/session';
import { FONT_CLASS } from '../render/typography';
import { mayEdit } from '../sync/clock';
import { MEDIA, useMediaQuery } from './responsive';
import { barMaxWidth, barPosition, type SelectionInfo, selectionInfo } from './selectionInfo';
import {
  FILL_SWATCHES,
  STROKE_SWATCHES,
  type Swatch,
  sameColor,
  swatchBackground,
} from './swatches';
import { editingText } from './typing';

function Toggle({
  testId,
  label,
  pressed,
  disabled,
  onClick,
  className = '',
  children,
}: {
  testId: string;
  label: string;
  pressed: boolean;
  disabled?: boolean;
  onClick(): void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-ctl-sm min-w-ctl-sm place-items-center border-2 px-1 font-mono text-[11px] font-bold ${pressed ? 'border-ink bg-sun' : 'border-transparent hover:border-ink'} disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

function Swatches({
  kind,
  swatches,
  current,
  disabled,
  onPick,
}: {
  kind: 'fill' | 'stroke';
  swatches: readonly Swatch[];
  current: string | null;
  disabled: boolean;
  onPick(color: string): void;
}) {
  return (
    <fieldset aria-label={kind === 'fill' ? 'Fill' : 'Stroke'} className="flex items-center gap-1">
      <span className="font-mono text-3xs uppercase text-ink/60">{kind}</span>
      {swatches.map((s) => (
        <button
          key={s.name}
          type="button"
          data-testid={`props-${kind}-${s.name}`}
          aria-label={`${kind === 'fill' ? 'Fill' : 'Stroke'} ${s.label.toLowerCase()}`}
          title={s.label}
          aria-pressed={sameColor(current, s.color)}
          disabled={disabled}
          onClick={() => onPick(s.color)}
          className={`size-swatch shrink-0 border-2 ${sameColor(current, s.color) ? 'border-cobalt outline-2 outline-cobalt' : 'border-ink'} disabled:cursor-not-allowed disabled:opacity-40`}
          style={{ background: swatchBackground(s.color) }}
        />
      ))}
    </fieldset>
  );
}

/** The three fonts and three sizes of text. */
function TextToggles({ session, info }: { session: BoardSession; info: SelectionInfo }) {
  const { controller } = session;
  return (
    <>
      {(['sans', 'mono', 'display'] as const).map((font) => (
        <Toggle
          key={font}
          testId={`props-font-${font}`}
          label={`Font ${font}`}
          pressed={info.font === font}
          disabled={info.allLocked}
          onClick={() => controller.setStyle({ font })}
          className={FONT_CLASS[font]}
        >
          Aa
        </Toggle>
      ))}
      <Divider />
      {(['s', 'm', 'l'] as const).map((s) => (
        <Toggle
          key={s}
          testId={`props-size-${s}`}
          label={`Text size ${s.toUpperCase()}`}
          pressed={info.size === s}
          disabled={info.allLocked}
          onClick={() => controller.setStyle({ size: s })}
        >
          {s.toUpperCase()}
        </Toggle>
      ))}
    </>
  );
}

/** One of the phone bar's buttons: a picture over its name. */
function DockButton({
  testId,
  label,
  pressed,
  expanded,
  disabled,
  onClick,
  className = '',
  children,
}: {
  testId: string;
  label: string;
  pressed?: boolean;
  /** Set when it opens a row above the bar. */
  expanded?: boolean;
  disabled?: boolean;
  onClick(): void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={pressed}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 font-mono text-2xs disabled:opacity-40 ${pressed || expanded ? 'bg-sun' : ''} ${className}`}
    >
      <span className="grid h-5 place-items-center">{children}</span>
      {label}
    </button>
  );
}

const Sample = ({ color }: { color: string | null }) => (
  <span
    className="size-5 border-2 border-ink"
    // Several colours at once show as none in particular.
    style={{ background: color === null ? 'transparent' : swatchBackground(color) }}
  />
);

/**
 * The properties on a phone: a bar above the tools instead of one floating over the selection.
 * Colours and text open in a row of their own. Deleting is here because a finger has no Del key.
 */
function PhoneBar({ session, info }: { session: BoardSession; info: SelectionInfo }) {
  const { controller } = session;
  const [row, setRow] = useState<'fill' | 'stroke' | 'text' | null>(null);
  const locked = info.allLocked;
  const open = locked || info.shapes.length === 0 || (row === 'text' && !info.textual) ? null : row;
  const toggle = (next: typeof row) => setRow(open === next ? null : next);
  return (
    <div
      role="toolbar"
      aria-label="Selection properties"
      data-testid="props-bar"
      className="absolute inset-x-0 bottom-0 z-20 border-t-[3px] border-ink bg-white"
    >
      {open && (
        <div className="flex items-center justify-center gap-2 border-b border-ink/20 px-2 py-2">
          {open === 'fill' && (
            <Swatches
              kind="fill"
              swatches={FILL_SWATCHES}
              current={info.fill}
              disabled={locked}
              onPick={(fill) => controller.setStyle({ fill })}
            />
          )}
          {open === 'stroke' && (
            <Swatches
              kind="stroke"
              swatches={STROKE_SWATCHES}
              current={info.stroke}
              disabled={locked}
              onPick={(stroke) => controller.setStyle({ stroke })}
            />
          )}
          {open === 'text' && <TextToggles session={session} info={info} />}
        </div>
      )}
      <div className="mx-auto flex max-w-lg px-2">
        {info.shapes.length > 0 && (
          <>
            <DockButton
              testId="props-open-fill"
              label="Fill"
              expanded={open === 'fill'}
              disabled={locked}
              onClick={() => toggle('fill')}
            >
              <Sample color={info.fill} />
            </DockButton>
            <DockButton
              testId="props-open-stroke"
              label="Stroke"
              expanded={open === 'stroke'}
              disabled={locked}
              onClick={() => toggle('stroke')}
            >
              <Sample color={info.stroke} />
            </DockButton>
            {info.textual && (
              <DockButton
                testId="props-open-text"
                label="Text"
                expanded={open === 'text'}
                disabled={locked}
                onClick={() => toggle('text')}
              >
                <span className="font-sans text-sm font-bold">Aa</span>
              </DockButton>
            )}
            <DockButton
              testId="props-lock"
              label={locked ? 'Unlock' : 'Lock'}
              pressed={locked}
              onClick={() => controller.toggleLock()}
            >
              {locked ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
            </DockButton>
          </>
        )}
        {info.connectors.length > 0 && (
          <>
            <DockButton
              testId="props-routing"
              label="Elbow"
              pressed={info.routing === 'elbow'}
              onClick={() => controller.setRouting(info.routing === 'elbow' ? 'straight' : 'elbow')}
            >
              <CornerDownRight className="size-4" />
            </DockButton>
            <DockButton
              testId="props-head"
              label="Arrow"
              pressed={info.head === 'arrow'}
              onClick={() => controller.setHead(info.head === 'arrow' ? 'none' : 'arrow')}
            >
              <ArrowRight className="size-4" />
            </DockButton>
          </>
        )}
        <DockButton
          testId="props-delete"
          label="Delete"
          disabled={locked && info.connectors.length === 0}
          onClick={() => controller.dispatch({ type: 'deleteSelection' })}
          className="text-alert"
        >
          <Trash2 className="size-4" />
        </DockButton>
        <DockButton
          testId="props-more"
          label="More"
          onClick={() => {
            const { x, y, w, h } = info.bounds ?? { x: 0, y: 0, w: 0, h: 0 };
            controller.openMenu({
              // The menu keeps itself inside the screen: the bottom right corner.
              screen: { x: window.innerWidth, y: window.innerHeight },
              world: { x: x + w / 2, y: y + h / 2 },
              hitId: info.shapes[0]?.id ?? null,
              connectorId: info.connectors[0]?.id ?? null,
            });
          }}
        >
          <Ellipsis className="size-4" />
        </DockButton>
      </div>
    </div>
  );
}

const Divider = () => <span className="h-5 w-px bg-ink/20" aria-hidden />;

/** Floating controls for the selection: fill, stroke, font, size, lock; routing and arrow for connectors. */
export function PropertiesBar({ session }: { session: BoardSession }) {
  const { controller } = session;
  const selection = useStore(controller.ui, (s) => s.tool.selection);
  const idle = useStore(controller.ui, (s) => s.tool.mode === 'idle');
  const camera = useStore(controller.ui, (s) => s.camera);
  const viewport = useStore(controller.ui, (s) => s.viewport);
  const shapes = useStore(session.doc, (d) => d.shapes);
  const connectors = useStore(session.doc, (d) => d.connectors);
  const canEdit = useStore(session.conn.clock, mayEdit);
  const phone = useMediaQuery(MEDIA.phone);
  const editing = useStore(controller.ui, editingText);
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // The toolbar's right edge (container px): the bar stays right of it and never covers the tools.
  const [inset, setInset] = useState(0);

  // Measure after every render: the content (and so the width) depends on the selection, and
  // the toolbar grows a column on short screens.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    const tools = el.parentElement?.querySelector('[data-toolbar]');
    const box = el.parentElement?.getBoundingClientRect();
    const right = tools && box ? Math.round(tools.getBoundingClientRect().right - box.left) : 0;
    setInset(right);
  });

  const info = selectionInfo(selection, shapes, connectors);
  if (!canEdit || !idle || !info.bounds || !viewport) return null;
  if (phone) return editing ? null : <PhoneBar session={session} info={info} />;
  const tl = worldToScreen(camera, { x: info.bounds.x, y: info.bounds.y });
  const target = {
    x: tl.x,
    y: tl.y,
    w: info.bounds.w * camera.zoom,
    h: info.bounds.h * camera.zoom,
  };
  const pos = barPosition(target, size, viewport, inset);
  const locked = info.allLocked;

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Selection properties"
      data-testid="props-bar"
      // Never wider than the room right of the toolbar; in a narrow one the swatches and toggles
      // scroll sideways instead of running off-screen.
      className="absolute z-20 flex items-center gap-2 overflow-x-auto border-[3px] border-ink bg-white px-2 py-1 shadow-hard"
      style={{ left: pos.left, top: pos.top, maxWidth: barMaxWidth(viewport.w, inset) }}
    >
      {info.shapes.length > 0 && (
        <>
          <Swatches
            kind="fill"
            swatches={FILL_SWATCHES}
            current={info.fill}
            disabled={locked}
            onPick={(fill) => controller.setStyle({ fill })}
          />
          <Divider />
          <Swatches
            kind="stroke"
            swatches={STROKE_SWATCHES}
            current={info.stroke}
            disabled={locked}
            onPick={(stroke) => controller.setStyle({ stroke })}
          />
          {info.textual && (
            <>
              <Divider />
              <TextToggles session={session} info={info} />
            </>
          )}
          <Divider />
          <Toggle
            testId="props-lock"
            label={locked ? 'Unlock' : 'Lock'}
            pressed={locked}
            onClick={() => controller.toggleLock()}
          >
            {locked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
          </Toggle>
        </>
      )}
      {info.connectors.length > 0 && (
        <>
          {info.shapes.length > 0 && <Divider />}
          <Toggle
            testId="props-routing"
            label="Elbow routing"
            pressed={info.routing === 'elbow'}
            onClick={() => controller.setRouting(info.routing === 'elbow' ? 'straight' : 'elbow')}
          >
            Elbow
          </Toggle>
          <Toggle
            testId="props-head"
            label="Arrow head"
            pressed={info.head === 'arrow'}
            onClick={() => controller.setHead(info.head === 'arrow' ? 'none' : 'arrow')}
          >
            Arrow
          </Toggle>
        </>
      )}
    </div>
  );
}
