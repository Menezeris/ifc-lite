/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The wall axes over the lowered storey (AIM D-303 step 3): dragged, drawn, chosen; what they change is in `roomsEdit.ts`. */

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { ifcToWorld, worldToIfcMetres } from '@ifc-lite/drawing-underlay';
import { useViewerStore } from '@/store';
import { useProjectorTick } from '@/components/viewport-ui/scene';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { capturePointer } from '@/lib/pointer-capture';
import type { Vec3 } from './aimRoomFill.js';
import { isClickGesture, isSceneTarget } from './focus-dismiss.js';
import { applyDraft, dropWall, previewDraft, useRoomsEdit } from './roomsEdit.js';
import { addWall, changesOf, cornerEnds, joinRooms, keptJoins, mainAxis, moveCorner, normalOf, slideWall, snap, type DraftWall, type P2, type WallDraft, type WallEnd } from './wallPlan.js';

/** The host cuts the walls this high above the floor (AIM lib/viewer-rooms.ts); the axes lie on the cut. */
const CUT_M = 1.1;
/** A point this near (px) snaps to a corner or a wall. */
const SNAP_PX = 12;
const HANDLE_PX = 5;
const HIT_PX = 14;

const COLORS = { wall: '#334155', line: '#0891b2', selected: '#2563eb', drawn: '#16a34a' };
type Point = { x: number; y: number };

function useModelOffset(): Vec3 {
  const models = useViewerStore((s) => s.models);
  return useMemo(() => {
    const first = [...models.values()].find((m) => m.geometryResult?.coordinateInfo);
    return totalYupOffset(first?.geometryResult?.coordinateInfo);
  }, [models]);
}

type Drag = { key: string; end: WallEnd | null; start: WallDraft; from: P2; moved: boolean };

export function WallAxes({ elevation }: { elevation: number }) {
  const { edit, tool, selected, dims } = useRoomsEdit();
  const offset = useModelOffset();
  const project = useViewerStore((s) => s.cameraCallbacks.projectToScreen);
  const unproject = useViewerStore((s) => s.cameraCallbacks.unprojectToFloor);
  const drag = useRef<Drag | null>(null);
  /** The first click of a drawn wall, and where the pointer is now. */
  const [first, setFirst] = useState<P2 | null>(null);
  const [hover, setHover] = useState<P2 | null>(null);
  const z = elevation + CUT_M;
  void useProjectorTick(!!project);
  const axis = useMemo(() => mainAxis(edit?.draft.from ?? []), [edit?.draft.from]);

  /** The point of the plan under the pointer and how many metres the snapping reaches there. */
  const pointAt = useRef((_x: number, _y: number): { p: P2; reach: number } | null => null);
  pointAt.current = (x, y) => {
    const level = ifcToWorld({ x: 0, y: 0 }, z, offset).y;
    const at = unproject?.(x, y, level);
    const beside = unproject?.(x + SNAP_PX, y, level);
    if (!at || !beside) return null;
    const p = worldToIfcMetres(at, offset);
    return { p: [p.x, p.y], reach: Math.hypot(beside.x - at.x, beside.z - at.z) };
  };

  useEffect(() => {
    setFirst(null);
    setHover(null);
  }, [tool]);

  // Drawing listens over the scene, so the camera still turns and zooms; a click without a drag is a point and does not
  // select anything in the model.
  useEffect(() => {
    if (tool === 'select') return;
    let down: Point | null = null;
    let from: P2 | null = null;
    const inScene = (e: Event) => isSceneTarget((e.target as Element | null)?.tagName);
    const landed = (e: { clientX: number; clientY: number }): P2 | null => {
      const at = pointAt.current(e.clientX, e.clientY);
      const walls = useRoomsEdit.getState().edit?.draft.walls ?? [];
      // a point in a room to join is where the person clicked, not on a wall
      if (at && tool === 'join') return at.p;
      return at ? snap(at.p, walls, at.reach, from ? { from, axis } : {}) : null;
    };
    const onDown = (e: PointerEvent) => {
      down = e.button === 0 && inScene(e) ? { x: e.clientX, y: e.clientY } : null;
    };
    const onMove = (e: PointerEvent) => {
      if (inScene(e)) setHover(landed(e));
    };
    const onClick = (e: MouseEvent) => {
      if (!down || !inScene(e) || !isClickGesture(down, { x: e.clientX, y: e.clientY })) return;
      e.stopImmediatePropagation();
      const p = landed(e);
      const state = useRoomsEdit.getState();
      if (!p || !state.edit) return;
      if (!from) {
        from = p;
        setFirst(p);
        return;
      }
      const next = tool === 'join' ? joinRooms(state.edit.draft, from, p) : addWall(state.edit.draft, from, p, { line: tool === 'line', t: state.thickness });
      if (!next) return;
      applyDraft(next);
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

  // Delete takes the chosen wall away, unless something is being typed
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as Element | null)?.tagName === 'INPUT';
      const draft = useRoomsEdit.getState().edit?.draft;
      if (typing || !draft || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
      e.stopPropagation();
      dropWall(selected);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [selected]);

  if (!edit || !project) return null;
  const toScreen = (p: P2): Point | null => project(ifcToWorld({ x: p[0], y: p[1] }, z, offset));

  const grab = (e: ReactPointerEvent<SVGElement>, wall: DraftWall, end: WallEnd | null) => {
    if (e.button !== 0 || tool !== 'select') return;
    const at = pointAt.current(e.clientX, e.clientY);
    if (!at) return;
    e.stopPropagation();
    capturePointer(e.currentTarget, e.pointerId);
    drag.current = { key: wall.key, end, start: edit.draft, from: at.p, moved: false };
    useRoomsEdit.setState({ selected: wall.key });
  };
  const pull = (e: ReactPointerEvent<SVGElement>) => {
    const d = drag.current;
    const at = d && pointAt.current(e.clientX, e.clientY);
    if (!d || !at) return;
    const wall = d.start.walls.find((w) => w.key === d.key);
    if (!wall) return;
    // a hand that shakes on a click moves nothing
    if (!d.moved && Math.hypot(at.p[0] - d.from[0], at.p[1] - d.from[1]) < at.reach / 3) return;
    d.moved = true;
    if (d.end) {
      const other = d.end === 'a' ? wall.b : wall.a;
      const meets = new Set([d.key, ...cornerEnds(d.start, d.key, d.end).map((c) => c.key)]);
      previewDraft(moveCorner(d.start, d.key, d.end, snap(at.p, d.start.walls, at.reach, { skip: meets, from: other, axis })));
      return;
    }
    const n = normalOf(wall);
    previewDraft(slideWall(d.start, d.key, (at.p[0] - d.from[0]) * n[0] + (at.p[1] - d.from[1]) * n[1]));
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
  /** The axes lie over the scene: the wheel over one still zooms it. */
  const zoom = (e: ReactWheelEvent<SVGSVGElement>) => {
    const canvas = e.currentTarget.parentElement?.querySelector('canvas');
    canvas?.dispatchEvent(new WheelEvent('wheel', e.nativeEvent));
  };

  const drawn = first ?? hover;
  return (
    <svg
      className="pointer-events-none absolute inset-0 z-20 size-full"
      style={{ overflow: 'visible' }}
      onWheel={zoom}
      data-aim-wall-axes={edit.draft.walls.length}
    >
      {edit.draft.walls.map((w) => {
        const a = toScreen(w.a);
        const b = toScreen(w.b);
        if (!a || !b) return null;
        const chosen = w.key === selected;
        let color = w.line ? COLORS.line : COLORS.wall;
        if (w.i === null) color = COLORS.drawn;
        if (chosen) color = COLORS.selected;
        const ends = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
        return (
          <g key={w.key} style={{ pointerEvents: tool === 'select' ? 'auto' : 'none' }} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}>
            <line {...ends} stroke="transparent" strokeWidth={HIT_PX} style={{ cursor: 'move' }} onPointerDown={(e) => grab(e, w, null)} data-aim-wall={w.key} />
            <line {...ends} stroke={color} strokeWidth={chosen ? 4 : 2.5} strokeDasharray={w.line ? '7 5' : undefined} pointerEvents="none" />
            {dims && !w.line ? <Dimension a={a} b={b} metres={Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])} color={color} /> : null}
            {(['a', 'b'] as const).map((end) => {
              const p = end === 'a' ? a : b;
              return (
                <circle
                  key={end}
                  cx={p.x}
                  cy={p.y}
                  r={HANDLE_PX}
                  fill="#ffffff"
                  stroke={color}
                  strokeWidth={2}
                  style={{ cursor: 'grab' }}
                  onPointerDown={(e) => grab(e, w, end)}
                  data-aim-wall-end={`${w.key}:${end}`}
                />
              );
            })}
          </g>
        );
      })}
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
      {tool !== 'select' && drawn ? <Rubber from={toScreen(drawn)} to={hover ? toScreen(hover) : null} dashed={tool === 'line' || tool === 'join'} /> : null}
    </svg>
  );
}

/** Shorter on the screen than this (px), a wall gets no length: the text would cover its ends. */
const DIM_MIN_PX = 40;

/** The length of a wall in mm on its axis, as a drawing gives its dimensions (Samuel 23 Dec: to compare). */
function Dimension({ a, b, metres, color }: { a: Point; b: Point; metres: number; color: string }) {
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
function Rubber({ from, to, dashed }: { from: Point | null; to: Point | null; dashed: boolean }) {
  if (!from) return null;
  return (
    <g pointerEvents="none">
      {to ? <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={COLORS.drawn} strokeWidth={3} strokeDasharray={dashed ? '7 5' : undefined} /> : null}
      <circle cx={from.x} cy={from.y} r={HANDLE_PX} fill={COLORS.drawn} />
      {to ? <circle cx={to.x} cy={to.y} r={HANDLE_PX} fill={COLORS.drawn} /> : null}
    </g>
  );
}
