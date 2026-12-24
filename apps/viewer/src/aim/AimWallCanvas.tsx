/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The walls and openings of a floor plan being corrected: dragged, drawn, chosen (AIM D-303, D-321). It knows only metres of
 * the plan and screen points; the `WallProjection` between them comes from the drawing (AimSheetWalls.tsx) or from the
 * lowered storey in 3D (AimWallAxes.tsx). What a gesture changes is in `roomsEdit.ts`.
 */

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { capturePointer } from '@/lib/pointer-capture';
import { isClickGesture } from './focus-dismiss.js';
import { OpeningMarks, type OpeningGrip } from './AimWallOpeningMarks.js';
import { applyDraft, dropOpening, dropWall, previewDraft, undoWalls, useRoomsEdit } from './roomsEdit.js';
import type { PlanFit } from './sheetFit.js';
import { BACK_M, END_FIT_M, apart, backHome, fitAdded, fitCorner, fitDrawn, fitEnd, fitMiddle, homeOf, moved, sameOpening } from './wallDraftFit.js';
import { addOpening, moveOpening, shownOpenings, stretchOpening, type ShownOpening } from './wallOpenings.js';
import { addWall, changesOf, cornerEnds, joinRooms, keptJoins, mainAxis, moveCorner, normalOf, slideWall, snap, type DraftWall, type P2, type WallDraft, type WallEnd } from './wallPlan.js';

/** A point this near (px) snaps to a corner or a wall. */
export const SNAP_PX = 12;
const HANDLE_PX = 5;
const HIT_PX = 14;
const COLORS = { wall: '#334155', line: '#0891b2', selected: '#2563eb', drawn: '#16a34a' };

export type ScreenPoint = { x: number; y: number };

export interface WallProjection {
  toScreen: (p: P2) => ScreenPoint | null;
  /** The point of the plan under the pointer and how many metres the snapping reaches there. */
  pointAt: (x: number, y: number) => { p: P2; reach: number } | null;
  /** Did the pointer event happen on the plan? */
  accepts: (e: Event) => boolean;
  /** Screen pixels in a metre: walls are drawn with their thickness, to compare with the drawing. */
  pxPerM?: number;
  /** The lines of the drawing to lay things on; missing where there is none under the plan. */
  fit?: PlanFit;
  onWheel?: (e: ReactWheelEvent<SVGSVGElement>) => void;
}

type Drag =
  | { kind: 'wall'; key: string; end: WallEnd | null; start: WallDraft; from: P2; moved: boolean }
  | { kind: 'opening'; key: string; end: OpeningGrip; start: WallDraft; from: P2; at: P2; moved: boolean };

const typing = (e: Event) => ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as Element | null)?.tagName ?? '');

export function WallCanvas({ projection }: { projection: WallProjection }) {
  const { edit, tool, selected, opening, dims } = useRoomsEdit();
  const view = useRef(projection);
  view.current = projection;
  const drag = useRef<Drag | null>(null);
  /** The first click of a drawn wall, and where the pointer is now. */
  const [first, setFirst] = useState<P2 | null>(null);
  const [hover, setHover] = useState<P2 | null>(null);
  const axis = useMemo(() => mainAxis(edit?.draft.from ?? []), [edit?.draft.from]);
  const openings = useMemo(() => (edit ? shownOpenings(edit.draft) : []), [edit]);

  useEffect(() => {
    setFirst(null);
    setHover(null);
  }, [tool]);

  // Drawing listens over the plan, so the view under it still zooms; a click without a drag is a point and does not
  // select anything in the model.
  useEffect(() => {
    if (tool === 'select') return;
    let down: ScreenPoint | null = null;
    let from: P2 | null = null;
    const onPlan = (e: Event) => view.current.accepts(e);
    const landed = (e: { clientX: number; clientY: number }): P2 | null => {
      const at = view.current.pointAt(e.clientX, e.clientY);
      const walls = useRoomsEdit.getState().edit?.draft.walls ?? [];
      // a point in a room to join is where the person clicked, not on a wall
      if (at && (tool === 'join' || tool === 'opening')) return at.p;
      return at ? snap(at.p, walls, at.reach, from ? { from, axis } : {}) : null;
    };
    const onDown = (e: PointerEvent) => {
      down = e.button === 0 && onPlan(e) ? { x: e.clientX, y: e.clientY } : null;
    };
    const onMove = (e: PointerEvent) => {
      if (onPlan(e)) setHover(landed(e));
    };
    const onClick = (e: MouseEvent) => {
      if (!down || !onPlan(e) || !isClickGesture(down, { x: e.clientX, y: e.clientY })) return;
      e.stopImmediatePropagation();
      const p = landed(e);
      const state = useRoomsEdit.getState();
      if (!p || !state.edit) return;
      const fit = e.altKey ? undefined : view.current.fit;
      if (tool === 'opening') {
        const made = addOpening(state.edit.draft, p, state.openingKind);
        if (!made) return useRoomsEdit.setState({ note: 'noWall' });
        applyDraft(fit ? fitAdded(made.draft, made.id, state.openingKind, fit) : made.draft);
        return useRoomsEdit.setState({ opening: made.id, selected: null });
      }
      if (!from) {
        from = p;
        setFirst(p);
        return;
      }
      const next = tool === 'join' ? joinRooms(state.edit.draft, from, p) : addWall(state.edit.draft, from, p, { line: tool === 'line', t: state.thickness });
      if (!next) return;
      const drawnKey = tool === 'join' ? undefined : next.walls.at(-1)?.key;
      applyDraft(drawnKey && fit ? fitDrawn(next, drawnKey, fit) : next);
      from = null;
      setFirst(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (!from) useRoomsEdit.setState({ tool: 'select' });
      from = null;
      setFirst(null);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [tool, axis]);

  // Delete takes the chosen wall or opening away and Ctrl+Z goes a step back, unless something is being typed
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e) || !useRoomsEdit.getState().edit) return;
      if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey) && !e.shiftKey) undoWalls();
      else if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      else if (opening) dropOpening(opening);
      else if (selected) dropWall(selected);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [selected, opening]);

  if (!edit) return null;
  const { toScreen, pxPerM, onWheel } = projection;

  const pull = (e: PointerEvent) => {
    const d = drag.current;
    const at = d && view.current.pointAt(e.clientX, e.clientY);
    if (!d || !at) return;
    // a hand that shakes on a click moves nothing
    if (!d.moved && Math.hypot(at.p[0] - d.from[0], at.p[1] - d.from[1]) < at.reach / 3) return;
    d.moved = true;
    // Alt: exactly where the pointer is, not on the lines of the drawing
    const fit = e.altKey ? undefined : view.current.fit;
    if (d.kind === 'opening') {
      const next = d.end === 'body'
        ? moveOpening(d.start, d.key, [d.at[0] + at.p[0] - d.from[0], d.at[1] + at.p[1] - d.from[1]])
        : stretchOpening(d.start, d.key, d.end, at.p);
      if (!fit) return previewDraft(next);
      const laid = d.end === 'body' ? fitMiddle(next, d.key, fit) : fitEnd(next, d.key, d.end, fit, END_FIT_M);
      return previewDraft(sameOpening(d.start, laid, d.key) ? d.start : laid);
    }
    const wall = d.start.walls.find((w) => w.key === d.key);
    if (!wall) return;
    if (d.end) {
      const other = d.end === 'a' ? wall.b : wall.a;
      const meets = new Set([d.key, ...cornerEnds(d.start, d.key, d.end).map((c) => c.key)]);
      const to = snap(at.p, d.start.walls, at.reach, { skip: meets, from: other, axis });
      const laid = fit ? fitCorner(d.start, d.key, d.end, to, fit) : to;
      return previewDraft(fit && apart(laid, wall[d.end]) < BACK_M ? d.start : moveCorner(d.start, d.key, d.end, laid));
    }
    const n = normalOf(wall);
    const by = (at.p[0] - d.from[0]) * n[0] + (at.p[1] - d.from[1]) * n[1];
    const onLine = fit && !wall.line ? fit.wall({ a: moved(wall.a, n, by), b: moved(wall.b, n, by), t: wall.t }) : null;
    const to = by + (onLine ?? 0);
    // back on the line it stood on when the drawing was opened: exactly there, before the lines of the drawing
    const home = homeOf(d.start, d.key, n);
    if (home !== null && Math.abs(home) >= BACK_M && Math.abs(by - home) < at.reach) {
      return previewDraft(backHome(useRoomsEdit.getState().edit?.past ?? [], d.start, d.key) ?? slideWall(d.start, d.key, home));
    }
    previewDraft(onLine !== null && onLine !== undefined && Math.abs(to) < BACK_M ? d.start : slideWall(d.start, d.key, to));
  };
  const drop = () => {
    const d = drag.current;
    drag.current = null;
    const now = useRoomsEdit.getState().edit?.draft;
    if (!d?.moved || !now) return;
    // a wall pulled along its own axis goes nowhere: no step to take back
    const same = JSON.stringify(changesOf(now)) === JSON.stringify(changesOf(d.start));
    if (same) previewDraft(d.start);
    else applyDraft(now, d.start);
  };
  /** The rest of the gesture is heard on the window: a mark may be drawn anew under the pointer. */
  const follow = (e: ReactPointerEvent<SVGElement>) => {
    capturePointer(e.currentTarget, e.pointerId);
    const end = () => {
      window.removeEventListener('pointermove', pull);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      drop();
    };
    window.addEventListener('pointermove', pull);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  const grab = (e: ReactPointerEvent<SVGElement>, wall: DraftWall, end: WallEnd | null) => {
    if (e.button !== 0 || tool !== 'select') return;
    const at = view.current.pointAt(e.clientX, e.clientY);
    if (!at) return;
    e.stopPropagation();
    follow(e);
    drag.current = { kind: 'wall', key: wall.key, end, start: edit.draft, from: at.p, moved: false };
    useRoomsEdit.setState({ selected: wall.key, opening: null });
  };
  const grabOpening = (e: ReactPointerEvent<SVGElement>, o: ShownOpening, end: OpeningGrip) => {
    if (e.button !== 0 || tool !== 'select') return;
    const at = view.current.pointAt(e.clientX, e.clientY);
    if (!at) return;
    e.stopPropagation();
    follow(e);
    drag.current = { kind: 'opening', key: o.id, end, start: edit.draft, from: at.p, at: o.at, moved: false };
    useRoomsEdit.setState({ selected: null, opening: o.id });
  };
  const drawn = first ?? hover;
  return (
    <svg
      className="pointer-events-none absolute inset-0 z-20 size-full"
      style={{ overflow: 'visible' }}
      onWheel={onWheel}
      data-aim-wall-axes={edit.draft.walls.length}
    >
      {edit.draft.walls.map((w) => {
        const a = toScreen(w.a);
        const b = toScreen(w.b);
        if (!a || !b) return null;
        const chosen = w.key === selected;
        const color = colorOf(w, chosen);
        const ends = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
        return (
          <g key={w.key} data-aim-drag style={{ pointerEvents: tool === 'select' ? 'auto' : 'none' }}>
            {pxPerM && !w.line ? <line {...ends} stroke={color} strokeOpacity={chosen ? 0.35 : 0.22} strokeWidth={w.t * pxPerM} pointerEvents="none" data-aim-wall-body /> : null}
            <line {...ends} stroke="transparent" strokeWidth={Math.max(HIT_PX, w.t * (pxPerM ?? 0))} style={{ cursor: 'move' }} onPointerDown={(e) => grab(e, w, null)} data-aim-wall={w.key} />
            <line {...ends} stroke={color} strokeWidth={pxPerM ? (chosen ? 2.5 : 1.5) : chosen ? 4 : 2.5} strokeDasharray={w.line ? '7 5' : undefined} pointerEvents="none" />
            {dims && !w.line ? <Dimension a={a} b={b} metres={Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])} color={color} /> : null}
          </g>
        );
      })}
      <g data-aim-drag style={{ pointerEvents: tool === 'select' ? 'auto' : 'none' }}>
        {openings.map((o) => <OpeningMarks key={o.id} opening={o} chosen={o.id === opening} toScreen={toScreen} pxPerM={pxPerM} onGrab={grabOpening} />)}
      </g>
      {edit.draft.walls.map((w) => (
        <WallEnds key={w.key} wall={w} chosen={w.key === selected} hidden={tool !== 'select'} toScreen={toScreen} onGrab={grab} />
      ))}
      {keptJoins(edit.draft).map((j) => {
        const a = toScreen(j.a);
        const b = toScreen(j.b);
        return a && b ? <Rubber key={`saved${j.j}`} from={a} to={b} dashed /> : null;
      })}
      {(edit.draft.joins ?? []).map((j, n) => {
        const a = toScreen(j.a);
        const b = toScreen(j.b);
        return a && b ? <Rubber key={`join${n}`} from={a} to={b} dashed /> : null;
      })}
      {tool !== 'select' && tool !== 'opening' && drawn ? <Rubber from={toScreen(drawn)} to={hover ? toScreen(hover) : null} dashed={tool === 'line' || tool === 'join'} /> : null}
    </svg>
  );
}

function colorOf(w: DraftWall, chosen: boolean): string {
  if (chosen) return COLORS.selected;
  if (w.i === null) return COLORS.drawn;
  return w.line ? COLORS.line : COLORS.wall;
}

type Grab = (e: ReactPointerEvent<SVGElement>, wall: DraftWall, end: WallEnd | null) => void;

/** The two corners of a wall, over everything else so that they can be reached. */
function WallEnds({ wall, chosen, hidden, toScreen, onGrab }: {
  wall: DraftWall; chosen: boolean; hidden: boolean; toScreen: WallProjection['toScreen']; onGrab: Grab;
}) {
  const color = colorOf(wall, chosen);
  return (
    <g data-aim-drag style={{ pointerEvents: hidden ? 'none' : 'auto' }}>
      {(['a', 'b'] as const).map((end) => {
        const p = toScreen(wall[end]);
        return p && (
          <circle
            key={end}
            cx={p.x}
            cy={p.y}
            r={HANDLE_PX}
            fill="#ffffff"
            stroke={color}
            strokeWidth={2}
            style={{ cursor: 'grab' }}
            onPointerDown={(e) => onGrab(e, wall, end)}
            data-aim-wall-end={`${wall.key}:${end}`}
          />
        );
      })}
    </g>
  );
}

/** Shorter on the screen than this (px), a wall gets no length: the text would cover its ends. */
const DIM_MIN_PX = 40;

/** The length of a wall in mm on its axis, as a drawing gives its dimensions (Samuel 23 Dec: to compare). */
function Dimension({ a, b, metres, color }: { a: ScreenPoint; b: ScreenPoint; metres: number; color: string }) {
  if (Math.hypot(b.x - a.x, b.y - a.y) < DIM_MIN_PX) return null;
  let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  return (
    <text
      x={x}
      y={y}
      dy={-6}
      transform={`rotate(${angle} ${x} ${y})`}
      textAnchor="middle"
      fontSize={11}
      fontWeight={600}
      fill={color}
      stroke="#ffffff"
      strokeWidth={3}
      paintOrder="stroke"
      pointerEvents="none"
      data-aim-wall-dim
    >
      {Math.round(metres * 1000)}
    </text>
  );
}

/** The wall being drawn: the point under the pointer, from the first click on also its axis. */
function Rubber({ from, to, dashed }: { from: ScreenPoint | null; to: ScreenPoint | null; dashed: boolean }) {
  if (!from) return null;
  return (
    <g pointerEvents="none">
      {to ? <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={COLORS.drawn} strokeWidth={3} strokeDasharray={dashed ? '7 5' : undefined} /> : null}
      <circle cx={from.x} cy={from.y} r={HANDLE_PX} fill={COLORS.drawn} />
      {to ? <circle cx={to.x} cy={to.y} r={HANDLE_PX} fill={COLORS.drawn} /> : null}
    </g>
  );
}
