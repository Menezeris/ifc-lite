/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
/**
 * The chosen room of a digitized drawing with its handles (AIM D-321 step 2; view = the drawing tab, underlay = the
 * drawing): a corner or a whole side is dragged and lays itself on the lines of the drawing (Alt = freely); a double click
 * on a side adds a corner, on a corner takes it away.
 */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ringPoints, toPercent, type PageBox, type Pt } from './digitizePlan.js';
import { addCorner, crossesItself, inward, moveCornerTo, moveSide, removeCorner, sideMiddle, squared, type Ring } from './roomOutline.js';
import { fitCorner, fitSide } from './roomOutlineFit.js';
import { changeOutline, useRoomOutline } from './roomOutlineEdit.js';
import { useSheetInk } from './useSheetInk.js';

const COLOR = { computed: 'rgb(37 99 235)', shaped: 'rgb(147 51 234)', drawn: 'rgb(147 51 234)', wrong: 'rgb(220 38 38)' } as const;
const SNAP_PX = 8;
const FIT_M = 0.15;
/** A move shorter than this is a click. */
const DRAG_PX = 3;
/** A shorter side has no handle of its own, its corners are enough. */
const SIDE_HANDLE_PX = 36;
/** A double click this near (px) to a corner takes the corner away. */
const CORNER_HIT_PX = 14;

type Grip = { kind: 'corner' | 'side'; i: number };

export function AimRoomOutline({ pdf, box, eventPt }: { pdf: PDFDocumentProxy; box: PageBox; eventPt: (e: { clientX: number; clientY: number }) => Pt | null }) {
  const room = useRoomOutline((s) => s.room);
  const saved = useRoomOutline((s) => s.ring);
  const [drag, setDrag] = useState<Pt[] | null>(null);
  const ink = useSheetInk(pdf, room?.page ?? 1);
  const rootRef = useRef<HTMLDivElement>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  if (!room) return null;

  const ring = drag ?? saved;
  const width = rootRef.current?.clientWidth ?? 0;
  const pxPerPt = width / (box[2] - box[0]);
  const color = crossesItself(ring) ? COLOR.wrong : COLOR[room.origin === 'computed' && ring !== room.ring ? 'shaped' : room.origin];

  const moved = (grip: Grip, from: Ring, start: Pt, to: Pt, free: boolean): Pt[] => {
    const scale = (rootRef.current?.clientWidth ?? 1) / (box[2] - box[0]);
    const metre = room.scale ? 1 / Math.sqrt(room.scale) : Infinity;
    const reach = Math.min(SNAP_PX / scale, FIT_M * metre);
    if (grip.kind === 'corner') {
      const p: Pt = [from[grip.i][0] + to[0] - start[0], from[grip.i][1] + to[1] - start[1]];
      if (free) return moveCornerTo(from, grip.i, p);
      const next = moveCornerTo(from, grip.i, squared(from, grip.i, p, reach));
      return ink ? moveCornerTo(next, grip.i, fitCorner(ink, box, next, grip.i, reach)) : next;
    }
    const n = inward(from, grip.i);
    const by = (to[0] - start[0]) * n[0] + (to[1] - start[1]) * n[1];
    if (free || !ink) return moveSide(from, grip.i, by);
    // the side itself, before its neighbours follow it
    const side: Ring = from.map((p, k) => (k === grip.i || k === (grip.i + 1) % from.length ? [p[0] + n[0] * by, p[1] + n[1] * by] : p));
    return moveSide(from, grip.i, by + (fitSide(ink, box, side, grip.i, reach) ?? 0));
  };

  const grab = (e: ReactPointerEvent, grip: Grip) => {
    const start = eventPt(e);
    if (e.button !== 0 || !start || useRoomOutline.getState().busy) return;
    e.preventDefault();
    e.stopPropagation();
    // a prevented press moves no focus, and the keys of the outline would go to the page around the viewer
    window.focus();
    stop.current?.();
    const origin = { x: e.clientX, y: e.clientY };
    let next: Pt[] | null = null;
    const move = (ev: PointerEvent) => {
      if (!next && Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) < DRAG_PX) return;
      const to = eventPt(ev);
      if (!to) return;
      next = moved(grip, saved, start, to, ev.altKey);
      setDrag(next);
    };
    const end = (keep: boolean) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      stop.current = null;
      if (keep && next) changeOutline(next);
      setDrag(null);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    stop.current = cancel;
  };

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-10" data-aim-room-outline={room.nodeId ?? room.candidateId} data-origin={room.origin} data-fit={ink ? 'ready' : 'reading'}>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <polygon points={ringPoints(box, ring)} fill="rgb(250 204 21 / 0.18)" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        {ring.map((p, i) => (
          <polyline
            key={i}
            points={ringPoints(box, [p, ring[(i + 1) % ring.length]])}
            fill="none"
            stroke="transparent"
            strokeWidth={10}
            vectorEffect="non-scaling-stroke"
            style={{ pointerEvents: 'stroke', cursor: 'move' }}
            onPointerDown={(e) => grab(e, { kind: 'side', i })}
            onDoubleClick={(e) => {
              const at = eventPt(e);
              // a double click this near to a corner is meant for the corner: it goes away instead of a new one beside it
              const near = at ? saved.findIndex((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) * pxPerPt <= CORNER_HIT_PX) : -1;
              if (near >= 0) {
                const fewer = removeCorner(saved, near);
                if (fewer) changeOutline(fewer);
                return;
              }
              const next = at && addCorner(saved, i, at);
              if (next) changeOutline(next);
            }}
            data-aim-outline-side={i}
            data-aim-drag
          />
        ))}
      </svg>
      {ring.map((p, i) => {
        const q = ring[(i + 1) % ring.length];
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) * pxPerPt < SIDE_HANDLE_PX) return null;
        const at = toPercent(box, sideMiddle(ring, i));
        return (
          <span
            key={`s${i}`}
            className="absolute h-1.5 w-4 rounded-full border bg-white"
            style={{ left: `${at.x}%`, top: `${at.y}%`, borderColor: color, transform: `translate(-50%, -50%) rotate(${-Math.atan2(q[1] - p[1], q[0] - p[0])}rad)` }}
          />
        );
      })}
      {ring.map((p, i) => {
        const at = toPercent(box, p);
        return (
          // laptop 24 Dec: a double click a few pixels beside the small square hit the side and added a corner; the
          // corner now takes the clicks of a larger square around it, the visible one stays small
          <span
            key={i}
            className="pointer-events-auto absolute flex size-5 cursor-move items-center justify-center"
            style={{ left: `${at.x}%`, top: `${at.y}%`, transform: 'translate(-50%, -50%)' }}
            onPointerDown={(e) => grab(e, { kind: 'corner', i })}
            onDoubleClick={() => {
              const next = removeCorner(saved, i);
              if (next) changeOutline(next);
            }}
            data-aim-outline-corner={i}
            data-aim-drag
          >
            <span className="size-3 rounded-sm border-2 bg-white" style={{ borderColor: color }} />
          </span>
        );
      })}
    </div>
  );
}
