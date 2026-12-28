/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The camera of a linked 360 photo (AIM D-371, photoCamera.ts): it stands where the photo was taken and turns with it.
 * A layer over the canvas takes the pointer meanwhile, because the viewer's own drag would move the camera round the
 * building: here a drag looks around, the wheel and two fingers change the field of view, a click selects the element.
 * Whoever walks away or opens another view is not pulled back (D-421). Mounted only while a photo is linked.
 */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import { selectPickedGlobalId } from '@/components/viewer/viewport-selection';
import { toast } from '@/components/ui/toast';
import { useTranslation } from '@/i18n';
import { getGlobalRenderer } from '@/lib/renderer-ref';
import { useViewerStore } from '@/store';
import { AimPhotoBar } from './AimPhotoBar.js';
import { AimPhotoRings } from './AimPhotoRings.js';
import { usePhotoSteps } from './AimPhotoSteps.js';
import { AimPhotoUnderlay } from './AimPhotoUnderlay.js';
import { SOURCE } from './bridge-core.js';
import { resolveGuids } from './bridge-protocol.js';
import { anchorBoundsLookup, type ModelsLike } from './capturePinPlace.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { isClickGesture, type PointerPoint } from './focus-dismiss.js';
import { hitAt } from './photoAim.js';
import { dragPose, dropPhotoCamera, leavePhotoPlace, limitPose, modelFov, postPhotoCamera, targetOf, usePhotoCamera, type PhotoPose, type Vec3 } from './photoCamera.js';
import { standInRoom } from './photoLandmarks.js';
import { pinPointInBounds } from './siteNotePlace.js';
import type { SiteRecord } from './siteRecordList.js';

const WHEEL_STEP = 0.001;
/** The camera counts as moved by something else beyond this (m). */
const DRIFT_M = 1e-3;
const RESTORE_MS = 300;
/** Animations that still run when the photo is linked, and the framing of a model that has just come, are put right. */
const SETTLE_MS = 1500;
/** A move of somebody else beyond this (m) means the user went elsewhere. */
const LEFT_M = 0.02;

const apart = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The photo's own place, else the middle of its room. */
function placeOf(world: Vec3 | null, guid: string | null): Vec3 | null {
  if (world || !guid) return world;
  const bounds = anchorBoundsLookup(useViewerStore.getState().models as unknown as ModelsLike)(guid);
  return bounds ? standInRoom(guid, pinPointInBounds(bounds)) : null;
}

export function AimPhotoCamera() {
  const { t } = useTranslation();
  const away = usePhotoCamera((s) => s.away);
  const cross = usePhotoCamera((s) => s.camera?.cross === true && !s.away);
  const guid = usePhotoCamera((s) => s.camera?.guid ?? null);
  const local = usePhotoCamera((s) => s.camera?.local === true);
  const steps = usePhotoSteps(usePhotoCamera((s) => s.camera?.photo), true);
  const go = (next: SiteRecord) => useCapturePinsStore.getState().openRecord(next.id, 'step');
  const models = useViewerStore((s) => s.models);
  const walking = useViewerStore((s) => s.activeTool === 'walk');
  const settled = useRef(0);
  const roomSeen = useRef<string | null>(null);
  const linked = usePhotoCamera((s) => (s.camera ? `${s.camera.guid}|${JSON.stringify(s.camera.world)}` : ''));
  const geometryResult = useViewerStore((s) => s.geometryResult);
  const place = useRef<Vec3 | null>(null);
  const [eye, setEye] = useState<Vec3 | null>(null);
  const pointers = useRef(new Map<number, PointerPoint>());
  const down = useRef<PointerPoint | null>(null);
  const layer = useRef<HTMLDivElement>(null);

  const moved = (pose: PhotoPose) => {
    const { camera } = usePhotoCamera.getState();
    if (!camera) return;
    usePhotoCamera.setState({ camera: { ...camera, ...pose } });
    postPhotoCamera({ source: SOURCE, type: 'PHOTO_CAMERA_MOVED', world: place.current, ...pose });
  };

  // The place, again when the room's geometry arrives; the host learns it, or that there is none.
  useEffect(() => {
    const { camera } = usePhotoCamera.getState();
    if (!camera || away) return;
    settled.current = performance.now() + SETTLE_MS;
    // Coming (back) to a photo ends the walk, whose gravity would pull the camera away again.
    const { activeTool, setActiveTool } = useViewerStore.getState();
    if (activeTool === 'walk') setActiveTool('select');
    place.current = placeOf(camera.world, camera.guid);
    setEye(place.current);
    postPhotoCamera({ source: SOURCE, type: 'PHOTO_CAMERA_MOVED', world: place.current, yaw: camera.yaw, pitch: camera.pitch, fov: camera.fov });
  }, [linked, geometryResult, away]);

  // The model of the room was closed or replaced: there is nothing left to compare the photo with.
  useEffect(() => {
    if (!guid) return;
    if (resolveGuids(models, [guid]).length > 0) roomSeen.current = guid;
    else if (roomSeen.current === guid && models.size > 0) {
      toast.info(t('aimFork.photoMode.roomGone'));
      dropPhotoCamera();
    }
  }, [guid, models, t]);

  useEffect(() => {
    if (walking && useViewerStore.getState().activeTool === 'walk') leavePhotoPlace();
  }, [walking]);

  // The camera follows once a frame, however many messages came; what else moved it is put right at first and then left alone.
  useEffect(() => {
    const cam = useViewerStore.getState().cameraCallbacks;
    const before = cam.getViewpoint?.() ?? null;
    let taken = false;
    let isLocal = false;
    let mine: { position: Vec3; target: Vec3 } | null = null;
    let frame = requestAnimationFrame(function follow() {
      frame = requestAnimationFrame(follow);
      const { camera, away: left } = usePhotoCamera.getState();
      const callbacks = useViewerStore.getState().cameraCallbacks;
      const now = callbacks.getViewpoint?.();
      if (left) mine = null;
      if (camera) isLocal = camera.local === true;
      if (!camera || left || !place.current || !now || !callbacks.applyViewpoint) return;
      if (mine && performance.now() > settled.current && (apart(now.position, mine.position) > LEFT_M || apart(now.target, mine.target) > LEFT_M)) {
        leavePhotoPlace();
        return;
      }
      const target = targetOf(place.current, camera);
      const fov = modelFov(camera, layer.current?.clientHeight ?? 0);
      const there = now.projectionMode === 'perspective' && apart(now.position, place.current) < DRIFT_M && apart(now.target, target) < DRIFT_M && Math.abs(now.fov - fov) < DRIFT_M;
      if (there) return;
      taken = true;
      mine = { position: place.current, target };
      callbacks.applyViewpoint({ ...now, position: place.current, target, up: { x: 0, y: 1, z: 0 }, fov, projectionMode: 'perspective' }, false);
    });
    return () => {
      cancelAnimationFrame(frame);
      // Who went elsewhere stays there.
      if (!taken || !before || !mine) return;
      const callbacks = useViewerStore.getState().cameraCallbacks;
      const now = callbacks.getViewpoint?.();
      // The model keeps what it shows (AIM D-455), only not through the lens of the photo. The quick look on a phone gives the
      // view from before back: there the photo was only laid over the model.
      callbacks.applyViewpoint?.(isLocal || !now ? before : { ...now, fov: before.fov }, true, RESTORE_MS);
    };
  }, []);

  // React listens to the wheel passively, so the page would scroll too.
  useEffect(() => {
    const element = layer.current;
    if (!element) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const { camera } = usePhotoCamera.getState();
      if (camera) moved(limitPose({ ...camera, fov: camera.fov * (1 + e.deltaY * WHEEL_STEP) }));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    down.current = pointers.current.size === 1 ? { x: e.clientX, y: e.clientY } : null;
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const last = pointers.current.get(e.pointerId);
    const { camera } = usePhotoCamera.getState();
    if (!last || !camera) return;
    const next = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, next);
    if (other) {
      const spread = Math.hypot(next.x - other.x, next.y - other.y);
      if (spread > 0) moved(limitPose({ ...camera, fov: (camera.fov * Math.hypot(last.x - other.x, last.y - other.y)) / spread }));
      return;
    }
    moved(dragPose(camera, next.x - last.x, next.y - last.y, camera.height ?? e.currentTarget.clientHeight));
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    const from = down.current;
    down.current = null;
    if (e.type !== 'pointerup' || !from || !isClickGesture(from, { x: e.clientX, y: e.clientY })) return;
    const canvas = getGlobalRenderer()?.getCanvas();
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    selectPickedGlobalId(hitAt(e.clientX - rect.left, e.clientY - rect.top)?.expressId ?? null);
  };

  return (
    <>
    <div
      ref={layer}
      data-photo-camera={away ? 'away' : 'look'}
      className={`absolute inset-0 touch-none ${away ? 'pointer-events-none' : 'pointer-events-auto cursor-grab active:cursor-grabbing'}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    />
    {cross && (
      <svg className="pointer-events-none absolute inset-0 z-10 m-auto size-12" viewBox="0 0 48 48" aria-hidden="true" data-aim-photo-cross>
        <path d="M24 4v14M24 30v14M4 24h14M30 24h14" stroke="#000" strokeOpacity="0.55" strokeWidth="5" />
        <path d="M24 4v14M24 30v14M4 24h14M30 24h14" stroke="#fff" strokeWidth="2" />
      </svg>
    )}
    {steps && eye && !away && <AimPhotoRings eye={eye} steps={steps} onGo={go} />}
    {!local && (
      <AimPhotoBar steps={steps} onGo={go}>
        <AimPhotoUnderlay eyeY={eye?.y ?? null} />
      </AimPhotoBar>
    )}
    </>
  );
}
