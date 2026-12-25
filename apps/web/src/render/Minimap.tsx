import {
  contentBounds,
  fromMinimap,
  type MinimapProjection,
  minimapProjection,
  PALETTE,
  type Point,
  type Rect,
  rectToMinimap,
  type Shape,
  shapeBounds,
  viewportRect,
} from '@relay/core';
import { memo, type PointerEvent, useRef } from 'react';
import { useStore } from 'zustand';
import type { BoardSession } from '../board/session';
import { MEDIA, useMediaQuery } from '../ui/responsive';
import { blurStrayFocus } from '../ui/typing';
import { onPage } from './pageFilter';

const SIZE = { w: 200, h: 140 };
/** Short windows: small enough to leave the board room. */
const COMPACT = { w: 120, h: 84 };

const boxOf = (projection: MinimapProjection, r: Rect) => {
  const m = rectToMinimap(projection, r);
  return { x: m.x, y: m.y, width: m.w, height: m.h };
};

/** One shape, in world coordinates: a drag redraws only what moved, and panning nothing. */
const MiniShape = memo(function MiniShape({ shape }: { shape: Shape }) {
  const { x, y, w, h } = shapeBounds(shape);
  const frame = shape.type === 'frame';
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      fill={frame ? 'none' : '#11111133'}
      stroke={frame ? PALETTE.ink : 'none'}
      strokeWidth={1}
      vectorEffect="non-scaling-stroke"
    />
  );
});

/** What the others are looking at. It owns the presence subscription, which ticks constantly. */
function PeerViewports({
  session,
  projection,
}: {
  session: BoardSession;
  projection: MinimapProjection;
}) {
  const peers = useStore(session.presence, (s) => s.peers);
  const page = useStore(session.doc, (d) => d.activePage);
  return peers
    .filter((p) => onPage(p, page))
    .map((peer) =>
      peer.viewport ? (
        <rect
          key={peer.clientId}
          data-testid="minimap-peer"
          {...boxOf(projection, peer.viewport)}
          fill="none"
          stroke={peer.user.color}
          strokeWidth={1.5}
        />
      ) : null,
    );
}

export function Minimap({ session }: { session: BoardSession }) {
  const { controller } = session;
  const compact = useMediaQuery(MEDIA.short);
  const phone = useMediaQuery(MEDIA.phone);
  const { w: W, h: H } = compact ? COMPACT : SIZE;
  const shapes = useStore(session.doc, (s) => s.shapes);
  const order = useStore(session.doc, (s) => s.order);
  const camera = useStore(controller.ui, (s) => s.camera);
  const viewport = useStore(controller.ui, (s) => s.viewport);
  // Frozen while dragging: re-projecting as the viewport moves would slide the map under the pointer.
  const drag = useRef<MinimapProjection | null>(null);
  // On a phone the board needs the room, and two fingers get around it.
  if (!viewport || phone) return null;

  const view = viewportRect(camera, viewport.w, viewport.h);
  const projection = drag.current ?? minimapProjection(contentBounds(shapes), view, W, H);
  const local = (e: PointerEvent<SVGSVGElement>): Point => {
    const b = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };

  return (
    <svg
      data-testid="minimap"
      role="img"
      aria-label="Minimap"
      width={W}
      height={H}
      className="absolute right-4 bottom-4 touch-none border-2 border-ink bg-white shadow-hard"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        // preventDefault keeps focus where it is: blur a stray one, as on the canvas.
        blurStrayFocus(e.currentTarget.parentElement);
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = projection;
        controller.centerOn(fromMinimap(projection, local(e)));
      }}
      onPointerMove={(e) => {
        if (drag.current) controller.centerOn(fromMinimap(drag.current, local(e)));
      }}
      onPointerUp={(e) => {
        drag.current = null;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
    >
      <g
        transform={`translate(${projection.offsetX} ${projection.offsetY}) scale(${projection.scale}) translate(${-projection.world.x} ${-projection.world.y})`}
      >
        {order.map((id) => {
          const s = shapes[id];
          return s ? <MiniShape key={id} shape={s} /> : null;
        })}
      </g>
      <PeerViewports session={session} projection={projection} />
      <rect
        data-testid="minimap-viewport"
        {...boxOf(projection, view)}
        fill={`${PALETTE.cobalt}14`}
        stroke={PALETTE.cobalt}
        strokeWidth={2}
      />
    </svg>
  );
}
