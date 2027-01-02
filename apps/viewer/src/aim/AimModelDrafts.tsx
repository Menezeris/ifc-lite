/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Drafts of shapes the AI proposes over the model (AIM D-480): the outline and the body of every draft, and on the
 * selected one the handles to carry it over the floor, up and down, and to turn it. A person moves the shape before
 * anything is made; nothing is written into the model here. The decision is on the card (AimModelDraftCard).
 */

import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { MoveVertical, RotateCw } from 'lucide-react';

import { useTranslation } from '@/i18n';
import { useProjectorTick } from '@/components/viewport-ui/scene';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { dragTranslation } from '@/lib/model-placement/drag.js';
import { useViewerStore } from '../store/index.js';
import { AimModelDraftCard } from './AimModelDraftCard.js';
import { resolveGuids } from './bridge-protocol.js';
import { modelKey } from './derivations.js';
import { carried, type DraftPart, gripOf, isOpen, type ModelDraft, ringOf, snapTurn, stays, toModel, toWorld, turned, type Vec3, type World } from './modelDraft.js';
import { draftMeshes, LINE, toneOf } from './modelDraftMesh.js';
import { closeDraft, decide, partsOf, place, useModelDrafts } from './modelDraftsStore.js';

type Pull = 'flat' | 'height' | 'turn';
interface Drag { pull: Pull; x: number; y: number; parts: DraftPart[]; hit: World | null; moved: boolean }

/** Farther in one drag is a slip near the horizon, not a wish. */
const MAX_DRAG_M = 300;
/** A new draft that would be off the screen is brought into view with room around it. */
const PADDING = 5;

/** The parts the person moves: one picked on the card, or all of them. */
export const heldOf = (parts: readonly DraftPart[], part: string | null) => parts.filter((p) => !stays(p) && (part === null || p.id === part));

export function showDraft(parts: readonly DraftPart[], offset: World): void {
  const points = parts.flatMap((p) => ringOf(p).flatMap(([x, y]) => [toWorld([x, y, p.at[2]], offset), toWorld([x, y, p.at[2] + p.height], offset)]));
  const box = (pick: (...v: number[]) => number) => ({ x: pick(...points.map((p) => p.x)), y: pick(...points.map((p) => p.y)), z: pick(...points.map((p) => p.z)) });
  void useViewerStore.getState().cameraCallbacks.frameBounds?.(box(Math.min), box(Math.max), { padding: PADDING });
}

/** The shift of the draft's own model; every model of a scene may have another one. */
function useOffsets(drafts: readonly ModelDraft[]): Map<string, World> {
  const models = useViewerStore((s) => s.models);
  return useMemo(() => {
    const loaded = [...models.values()].filter((m) => m.geometryResult?.coordinateInfo);
    return new Map(drafts.map((d) => {
      const own = loaded.find((m) => modelKey(m.name).toLowerCase() === d.model.toLowerCase()) ?? loaded[0];
      return [d.id, totalYupOffset(own?.geometryResult?.coordinateInfo)];
    }));
  }, [models, drafts]);
}

export function AimModelDrafts() {
  const { t } = useTranslation();
  const state = useModelDrafts();
  const models = useViewerStore((s) => s.models);
  const camera = useViewerStore((s) => s.cameraCallbacks);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<Drag | null>(null);
  const layer = useRef<SVGSVGElement>(null);
  const drafts = useMemo(() => state.drafts.filter((d) => !state.closed.has(d.id)), [state.drafts, state.closed]);
  const offsets = useOffsets(drafts);
  const draft = drafts.find((d) => d.id === state.selected) ?? drafts[0] ?? null;
  const tick = useProjectorTick(drafts.length > 0);
  void tick; // a new tick = the same points on new places of the screen

  // What was made is on screen by itself, so its shape is not needed any more.
  useEffect(() => {
    for (const d of drafts) {
      if (d.status !== 'done' || d.confirm_url) continue;
      if (d.created.length > 0 ? resolveGuids(models, d.created.slice(0, 1)).length > 0 : d.live) closeDraft(d.id);
    }
  }, [drafts, models]);

  // The body waits for the end of a drag: the outline follows the hand, the scene is changed once.
  const { setAuthoringOverlayMeshes: setBodies, clearAuthoringOverlayMeshes: clearBodies } = camera;
  const { places } = state;
  useEffect(() => {
    if (!setBodies) return;
    setBodies('proposal', dragging ? [] : draftMeshes(drafts.map((d) => ({ draft: d, parts: partsOf({ places }, d), offset: offsets.get(d.id)! }))));
  }, [setBodies, drafts, places, offsets, dragging]);
  useEffect(() => () => clearBodies?.('proposal'), [clearBodies]);

  const shownRef = useRef<string | null>(null);
  useEffect(() => {
    if (!draft || shownRef.current === draft.id || !camera.projectToScreen) return;
    shownRef.current = draft.id;
    const grip = gripOf(draft.parts);
    const at = camera.projectToScreen(toWorld(grip.at, offsets.get(draft.id)!));
    const view = layer.current?.getBoundingClientRect();
    if (!at || (view && (at.x < 0 || at.y < 0 || at.x > view.width || at.y > view.height))) showDraft(draft.parts, offsets.get(draft.id)!);
  }, [draft, camera, offsets]);

  if (!draft || !camera.projectToScreen) return null;
  const project = camera.projectToScreen;
  const offset = offsets.get(draft.id)!;
  const parts = partsOf(state, draft);
  const held = heldOf(parts, state.part);
  const movable = draft.can_decide && isOpen(draft) && held.length > 0 && state.busy === null;
  const grip = gripOf(held.length > 0 ? held : parts);
  const top: Vec3 = [grip.at[0], grip.at[1], grip.top];

  const begin = (pull: Pull) => (e: ReactPointerEvent<Element>) => {
    if (!movable || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pull, x: e.clientX, y: e.clientY, parts, moved: false, hit: camera.unprojectToFloor?.(e.clientX, e.clientY, toWorld(grip.at, offset).y) ?? null };
    setDragging(true);
  };
  const move = (e: ReactPointerEvent<Element>) => {
    const from = drag.current;
    if (!from) return;
    e.stopPropagation();
    const ids = new Set(heldOf(from.parts, state.part).map((p) => p.id));
    const was = gripOf(from.parts.filter((p) => ids.has(p.id)));
    let next: DraftPart[] | null = null;
    if (from.pull === 'height') {
      const [a, b] = [project(toWorld(was.at, offset)), project(toWorld([was.at[0], was.at[1], was.at[2] + 1], offset))];
      const by = a && b && dragTranslation([{ axis: 2, screen: { x: b.x - a.x, y: b.y - a.y } }], { x: e.clientX - from.x, y: e.clientY - from.y });
      if (by && Math.abs(by[2]) < MAX_DRAG_M) next = carried(from.parts, ids, [0, 0, by[2]]);
    } else {
      const hit = camera.unprojectToFloor?.(e.clientX, e.clientY, toWorld(was.at, offset).y);
      if (!hit || !from.hit) return;
      const [a, b] = [toModel(from.hit, offset), toModel(hit, offset)];
      if (from.pull === 'flat') {
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < MAX_DRAG_M) next = carried(from.parts, ids, [b[0] - a[0], b[1] - a[1], 0]);
      } else {
        const angle = (p: Vec3) => (Math.atan2(p[1] - was.at[1], p[0] - was.at[0]) * 180) / Math.PI;
        const base = from.parts.find((p) => ids.has(p.id))!.turn;
        next = turned(from.parts, ids, [was.at[0], was.at[1]], snapTurn(base + angle(b) - angle(a)) - base);
      }
    }
    if (!next) return;
    from.moved = true;
    place(draft.id, next);
  };
  const end = (e: ReactPointerEvent<Element>) => {
    const from = drag.current;
    if (!from) return;
    drag.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (from.moved) decide(draft, 'move');
  };
  const pulls = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };

  const at = (p: Vec3, o: World) => { const s = project(toWorld(p, o)); return s ? `${s.x.toFixed(1)},${s.y.toFixed(1)}` : null; };
  const face = (corners: Vec3[], o: World) => { const s = corners.map((c) => at(c, o)); return s.every(Boolean) ? s.join(' ') : null; };
  const lift = project(toWorld(top, offset));
  const angle = ((held[0]?.turn ?? 0) * Math.PI) / 180;
  const arm = grip.reach + 0.4;
  const wheel = held.length > 0 && held.every((p) => p.can_turn) ? project(toWorld([grip.at[0] + Math.cos(angle) * arm, grip.at[1] + Math.sin(angle) * arm, grip.at[2]], offset)) : null;
  const HANDLE = 'pointer-events-auto absolute flex size-7 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow';

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" data-aim-model-drafts={drafts.length}>
      <svg ref={layer} className="absolute inset-0 size-full" aria-hidden>
        {drafts.map((d) => {
          const o = offsets.get(d.id)!;
          const own = d.id === draft.id;
          return partsOf(state, d).map((p) => {
            const ring = ringOf(p);
            const [low, high] = [p.at[2], p.at[2] + p.height];
            const faces = [
              face(ring.map(([x, y]) => [x, y, low]), o),
              face(ring.map(([x, y]) => [x, y, high]), o),
              ...ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return face([[...a, low], [...b, low], [...b, high], [...a, high]], o); }),
            ];
            const grab = own && movable && held.some((h) => h.id === p.id);
            return (
              <g key={`${d.id}/${p.id}`} data-aim-draft-part={p.id}>
                {faces.map((points, i) => points && (
                  <polygon
                    key={i}
                    points={points}
                    fill={LINE[toneOf(d, p)]}
                    fillOpacity={dragging && own ? 0.12 : 0.03}
                    stroke={LINE[toneOf(d, p)]}
                    strokeWidth={own ? 2 : 1}
                    strokeDasharray="6 4"
                    strokeLinejoin="round"
                    className={grab ? 'pointer-events-auto cursor-move touch-none' : own ? undefined : 'pointer-events-auto cursor-pointer'}
                    onPointerDown={grab ? begin('flat') : undefined}
                    onClick={own ? undefined : () => useModelDrafts.setState({ selected: d.id, part: null })}
                    {...(grab ? pulls : {})}
                  />
                ))}
              </g>
            );
          });
        })}
      </svg>
      {movable && lift && (
        <span onPointerDown={begin('height')} {...pulls} title={t('aimFork.drafts.dragHeight')} data-aim-draft-handle="height" className={`${HANDLE} cursor-ns-resize`} style={{ left: lift.x, top: lift.y - 20 }}>
          <MoveVertical className="size-4" aria-hidden />
        </span>
      )}
      {movable && wheel && (
        <span onPointerDown={begin('turn')} {...pulls} title={t('aimFork.drafts.dragTurn')} data-aim-draft-handle="turn" className={`${HANDLE} cursor-grab`} style={{ left: wheel.x, top: wheel.y }}>
          <RotateCw className="size-4" aria-hidden />
        </span>
      )}
      <AimModelDraftCard draft={draft} parts={parts} held={held} drafts={drafts} movable={movable} onShow={() => showDraft(parts, offset)} />
    </div>
  );
}
