/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Step "Walls and rooms" in the scene (AIM D-303 step 3, mockup krok3): over the storey the host cut low every room
 * carries its number, orange when it needs a look, and a click on the number selects the room. "Correct the walls"
 * draws the wall axes on top of the cut: a corner or a wall is dragged, a wall or a boundary between two rooms is drawn
 * by two clicks, the chosen one gets a thickness or goes away. The state is in `roomsEdit.ts`, the floors are coloured
 * by `AimRoomFillLayer`.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Combine, Loader2, MousePointer2, Minus, PencilRuler, Ruler, SeparatorVertical, Trash2, Undo2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import type { CameraViewpoint } from '@/store/types';
import { useProjectorTick } from '@/components/viewport-ui/scene';
import { selectPickedGlobalId } from '@/components/viewer/viewport-selection';
import { spaceFootprint } from './aimRoomFill.js';
import { meshesOf, numberedRooms } from './aimRoomMeshes.js';
import { WallAxes } from './AimWallAxes.js';
import { applyFacePreset } from './presetFresh.js';
import { useRoomsView } from './roomsView.js';
import { applyDraft, discardWalls, editWalls, saveWalls, undoWalls, useRoomsEdit, dropWall, type SaveProgress, type SaveStep, type WallNote, type WallTool } from './roomsEdit.js';
import { changesOf, keptJoins, MAX_WALL_M, setThickness, unjoinAll } from './wallPlan.js';

const CM = 100;

export function AimRoomsLayer() {
  const view = useRoomsView((s) => s.view);
  const editing = useRoomsEdit((s) => s.edit !== null);
  useOrthoWhileEditing(editing);
  if (!view) return null;
  return (
    <>
      {/* Samuel 23 Dec: the number of a room stays in it, also while the walls are corrected, and a click on it opens
          the room (a click on its outline often hit the floor under it) */}
      <RoomNumbers editing={editing} />
      {editing ? <WallAxes elevation={view.elevation} /> : null}
      <RoomsBar documentId={view.documentId} />
    </>
  );
}

/**
 * Samuel 23 Dec: the walls are corrected from above like on a real 2D plan, so the editor works in the orthographic
 * view and gives back the projection it found once it closes.
 */
/** The camera before Upraviť steny turned it to the top view; it comes back when the editor closes (24 Dec). */
let poseBefore: CameraViewpoint | null = null;

function rememberPose(): void {
  poseBefore = useViewerStore.getState().cameraCallbacks.getViewpoint?.() ?? null;
}

function useOrthoWhileEditing(editing: boolean): void {
  const before = useRef<'perspective' | 'orthographic' | null>(null);
  useEffect(() => {
    const state = useViewerStore.getState();
    if (editing) {
      if (before.current === null) before.current = state.projectionMode as 'perspective' | 'orthographic';
      if (state.projectionMode !== 'orthographic') state.setProjectionMode('orthographic');
      return;
    }
    if (before.current !== null) {
      if (before.current !== state.projectionMode) state.setProjectionMode(before.current);
      before.current = null;
    }
    // Zrušiť or Uložiť: back to the view the person had (the top view stayed, coordinator 24 Dec)
    if (poseBefore !== null) {
      state.cameraCallbacks.applyViewpoint?.(poseBefore, true);
      poseBefore = null;
    }
  }, [editing]);
}

function RoomNumbers({ editing }: { editing: boolean }) {
  const view = useRoomsView((s) => s.view);
  const models = useViewerStore((s) => s.models);
  const project = useViewerStore((s) => s.cameraCallbacks.projectToScreen);
  const selected = useViewerStore((s) => s.selectedEntityId);
  const rooms = useMemo(() => {
    const byId = numberedRooms(models, view);
    if (byId.size === 0) return [];
    const meshes = meshesOf(useViewerStore.getState());
    return [...byId].flatMap(([id, room]) => {
      const floor = spaceFootprint(meshes.get(id) ?? []);
      return floor ? [{ id, room, at: floor.anchor }] : [];
    });
  }, [models, view]);
  void useProjectorTick(rooms.length > 0 && !!project);
  if (!project) return null;
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${editing ? 'z-10' : 'z-20'}`} data-aim-room-numbers={rooms.length}>
      {rooms.map(({ id, room, at }) => {
        const p = project(at);
        if (!p) return null;
        const tone = room.check ? 'border-orange-500 text-orange-700' : 'border-zinc-300 text-zinc-900';
        return (
          <button
            key={id}
            type="button"
            onClick={() => selectPickedGlobalId(id)}
            // under the wall axes while editing: the number shows, a drag of a corner beside it still works
            className={`${editing ? 'pointer-events-none opacity-80' : 'pointer-events-auto'} absolute -translate-x-1/2 -translate-y-1/2 rounded border bg-white px-1.5 py-0.5 text-xs font-semibold shadow-sm ${tone} ${selected === id ? 'ring-2 ring-blue-600' : ''}`}
            style={{ left: p.x, top: p.y }}
            data-aim-room-number={room.check ? 'check' : 'ok'}
          >
            {room.number}
          </button>
        );
      })}
    </div>
  );
}

const NOTE_KEYS = {
  reading: 'aimFork.rooms.reading',
  short: 'aimFork.rooms.short',
  many: 'aimFork.rooms.many',
} as const satisfies Record<NonNullable<WallNote>, string>;

const TOOLS = [
  { tool: 'select', icon: MousePointer2, label: 'aimFork.rooms.move', hint: 'aimFork.rooms.moveHint' },
  { tool: 'wall', icon: Minus, label: 'aimFork.rooms.wall', hint: 'aimFork.rooms.wallHint' },
  { tool: 'line', icon: SeparatorVertical, label: 'aimFork.rooms.line', hint: 'aimFork.rooms.lineHint' },
  { tool: 'join', icon: Combine, label: 'aimFork.rooms.join', hint: 'aimFork.rooms.joinHint' },
] as const satisfies readonly { tool: WallTool; icon: unknown; label: string; hint: string }[];

const BUTTON = 'inline-flex h-7 items-center gap-1 rounded border border-zinc-300 bg-white px-2 text-xs text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-700';

/** What is seen and what to do about it, at the bottom of the scene. */
function RoomsBar({ documentId }: { documentId: string | null }) {
  const { t } = useTranslation();
  const { edit, tool, note, error, busy, progress } = useRoomsEdit();
  let said = t('aimFork.rooms.lowered');
  if (edit) said = t(TOOLS.find((item) => item.tool === tool)!.hint);
  if (note) said = t(NOTE_KEYS[note]);
  if (progress && !edit && !note && !error) return <SaveSteps progress={progress} />;
  return (
    <div
      className="pointer-events-auto absolute bottom-3 left-1/2 z-30 flex max-w-[94%] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white/95 px-2.5 py-1.5 text-xs text-zinc-700 shadow"
      data-aim-rooms-bar={edit ? 'edit' : 'view'}
    >
      {edit ? <WallTools /> : null}
      <output className={error ? 'text-red-700' : ''}>{error ?? said}</output>
      {!edit && documentId ? (
        <button
          type="button"
          className={BUTTON}
          disabled={busy}
          onClick={() => {
            // Samuel 23 Dec: a second Upraviť steny turned the plan by 90 degrees (the ViewCube's cycle); always the first top
            rememberPose();
            applyFacePreset(useViewerStore.getState().cameraCallbacks, 'top');
            void editWalls(documentId);
          }}
          data-aim-walls-edit
        >
          <PencilRuler className="size-3.5" aria-hidden />
          {t('aimFork.rooms.edit')}
        </button>
      ) : null}
    </div>
  );
}

const STEPS = [
  { step: 'computing', label: 'aimFork.rooms.stepComputing' },
  { step: 'building', label: 'aimFork.rooms.stepBuilding' },
  { step: 'done', label: 'aimFork.rooms.stepDone' },
] as const satisfies readonly { step: SaveStep; label: string }[];

/** Seconds since `since`, counted again every second while shown. */
function useSeconds(since: number, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return Math.max(0, Math.round((now - since) / 1000));
}

/**
 * Samuel 23 Dec: after a save the real steps of the server (rooms computed, model built, model here) with the seconds
 * so far, and what may be done meanwhile: the job runs on the server, so looking around, another storey or another page
 * are fine; only the walls of this plan wait (AIM answers job_busy until the rooms are computed).
 */
function SaveSteps({ progress }: { progress: SaveProgress }) {
  const { t } = useTranslation();
  const running = progress.step === 'computing' || progress.step === 'building';
  const seconds = useSeconds(progress.since, running);
  const at = progress.step === 'slow' ? -1 : STEPS.findIndex((item) => item.step === progress.step);
  return (
    <div
      className="pointer-events-auto absolute bottom-3 left-1/2 z-30 flex max-w-[94%] -translate-x-1/2 flex-col items-center gap-1 rounded-lg border border-zinc-300 bg-white/95 px-3 py-2 text-xs text-zinc-700 shadow"
      data-aim-rooms-progress={progress.step}
      role="status"
    >
      <ol className="flex flex-wrap items-center justify-center gap-1.5">
        {STEPS.map((item, i) => {
          const state = progress.step === 'done' || i < at ? 'done' : i === at ? 'now' : 'next';
          return (
            <li
              key={item.step}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${state === 'done' ? 'bg-green-50 text-green-800' : state === 'now' ? 'bg-blue-50 font-semibold text-blue-800' : 'text-zinc-400'}`}
              data-aim-rooms-step={state}
            >
              {state === 'done' ? <Check className="size-3.5" aria-hidden /> : state === 'now' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <span aria-hidden>{i + 1}</span>}
              {t(item.label)}
              {state === 'now' ? ` ${t('aimFork.rooms.seconds', { count: seconds })}` : null}
            </li>
          );
        })}
      </ol>
      <span className="text-center">
        {t(progress.step === 'done' ? 'aimFork.rooms.stepsDone' : progress.step === 'slow' ? 'aimFork.rooms.stepsSlow' : 'aimFork.rooms.stepsMeanwhile')}
      </span>
    </div>
  );
}

function WallTools() {
  const { t } = useTranslation();
  const { edit, tool, selected, thickness, busy, dims } = useRoomsEdit();
  const wall = edit?.draft.walls.find((w) => w.key === selected) ?? null;
  const changed = useMemo(() => (edit ? changesOf(edit.draft).length : 0), [edit]);
  if (!edit) return null;
  // the field belongs to the chosen wall, else to the next one drawn; a boundary has no thickness
  const thick = wall ? !wall.line : tool === 'wall';
  const setThick = (cm: number) => {
    const m = cm / CM;
    if (!(m > 0) || m > MAX_WALL_M) return;
    if (wall) applyDraft(setThickness(edit.draft, wall.key, m));
    else useRoomsEdit.setState({ thickness: m });
  };
  return (
    <>
      {TOOLS.map(({ tool: item, icon: Icon, label, hint }) => (
        <button
          key={item}
          type="button"
          className={BUTTON}
          aria-pressed={tool === item}
          title={t(hint)}
          onClick={() => useRoomsEdit.setState({ tool: item, selected: null, note: null })}
          data-aim-wall-tool={item}
        >
          <Icon className="size-3.5" aria-hidden />
          {t(label)}
        </button>
      ))}
      {thick ? (
        <label className="inline-flex items-center gap-1">
          {t('aimFork.rooms.thickness')}
          <input
            type="number"
            min={1}
            max={MAX_WALL_M * CM}
            className="h-7 w-16 rounded border border-zinc-300 bg-white px-1 text-right"
            value={Math.round((wall?.t ?? thickness) * CM)}
            onChange={(e) => setThick(e.target.valueAsNumber)}
            data-aim-wall-thickness
          />
          cm
        </label>
      ) : null}
      {tool === 'join' && keptJoins(edit.draft).length > 0 ? (
        // Samuel 23 Dec: a saved join that went wrong is taken back here; the rooms are computed again on save
        <button type="button" className={BUTTON} disabled={busy} onClick={() => applyDraft(unjoinAll(edit.draft))} data-aim-walls-unjoin>
          {t('aimFork.rooms.unjoin', { count: keptJoins(edit.draft).length })}
        </button>
      ) : null}
      <button
        type="button"
        className={`${BUTTON} ${dims ? 'border-blue-600 text-blue-700' : ''}`}
        aria-pressed={dims}
        onClick={() => useRoomsEdit.setState({ dims: !dims })}
        data-aim-walls-dims
      >
        <Ruler className="size-3.5" aria-hidden />
        {t('aimFork.rooms.dims')}
      </button>
      <button type="button" className={BUTTON} disabled={!wall} onClick={() => wall && dropWall(wall.key)} data-aim-wall-remove>
        <Trash2 className="size-3.5" aria-hidden />
        {t('aimFork.rooms.remove')}
      </button>
      <button type="button" className={BUTTON} disabled={edit.past.length === 0 || busy} onClick={undoWalls} data-aim-walls-undo>
        <Undo2 className="size-3.5" aria-hidden />
        {t('aimFork.rooms.undo')}
      </button>
      <button
        type="button"
        className={`${BUTTON} border-blue-600 bg-blue-600 text-white hover:bg-blue-700`}
        disabled={changed === 0 || busy}
        onClick={() => void saveWalls(useRoomsView.getState().view?.builtAt ?? null)}
        data-aim-walls-save
      >
        {t('aimFork.rooms.save', { count: changed })}
      </button>
      <button type="button" className={BUTTON} disabled={busy} onClick={discardWalls} data-aim-walls-cancel>
        {t('aimFork.rooms.cancel')}
      </button>
    </>
  );
}
