/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Step "Walls and rooms" in the scene (AIM D-303 step 3, mockup krok3): over the storey the host cut low every room
 * carries its number, orange when it needs a look, and a click on the number selects the room. "Correct the walls"
 * draws the wall axes on top of the cut: a corner or a wall is dragged, a wall or a boundary between two rooms is drawn
 * by two clicks, the chosen one gets a thickness or goes away (AimWallTools.tsx). The state is in `roomsEdit.ts`, the floors are coloured
 * by `AimRoomFillLayer`.
 */

import { useEffect, useMemo, useRef } from 'react';
import { PencilRuler } from 'lucide-react';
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
import { BUTTON, SaveSteps, WallSays, WallTools } from './AimWallTools.js';
import { editWalls, useRoomsEdit } from './roomsEdit.js';
import { openSheetWalls } from './sheetWalls.js';

export function AimRoomsLayer() {
  const view = useRoomsView((s) => s.view);
  const editing = useRoomsEdit((s) => s.edit?.view === 'scene');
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

const BAR = 'pointer-events-auto absolute bottom-3 left-1/2 z-30 max-w-[94%] -translate-x-1/2 rounded-lg border border-zinc-300 bg-white/95 text-xs text-zinc-700 shadow';

/** What is seen and what to do about it, at the bottom of the scene. */
function RoomsBar({ documentId }: { documentId: string | null }) {
  const { t } = useTranslation();
  const { edit, target, note, error, busy, progress } = useRoomsEdit();
  const builtAt = useRoomsView((s) => s.view?.builtAt ?? null);
  // the walls are being edited over the PDF: the scene says only what it shows
  const here = target?.view !== 'sheet';
  if (here && progress && !edit && !note && !error) return <div className={`${BAR} px-3 py-2`}><SaveSteps progress={progress} /></div>;
  return (
    <div className={`${BAR} flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5`} data-aim-rooms-bar={here && edit ? 'edit' : 'view'}>
      {here && edit ? <WallTools builtAt={builtAt} /> : null}
      {here ? <WallSays idle={t('aimFork.rooms.lowered')} /> : <output>{t('aimFork.rooms.lowered')}</output>}
      {!(here && edit) && documentId ? (
        <button type="button" className={BUTTON} disabled={busy} onClick={() => openWalls(documentId)} data-aim-walls-edit>
          <PencilRuler className="size-3.5" aria-hidden />
          {t('aimFork.rooms.edit')}
        </button>
      ) : null}
    </div>
  );
}

/**
 * Samuel 24 Dec (D-320): the walls of a drawing are edited over its PDF. Only when the viewer does not have the drawing do
 * they open here, over the lowered storey.
 */
function openWalls(documentId: string): void {
  if (openSheetWalls(documentId)) return;
  // Samuel 23 Dec: a second Upraviť steny turned the plan by 90 degrees (the ViewCube's cycle); always the first top
  rememberPose();
  applyFacePreset(useViewerStore.getState().cameraCallbacks, 'top');
  void editWalls(documentId);
}
