/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The camera of a linked 360 photo (AIM D-371, photoCamera.ts): it stands where the photo was taken and turns with it.
 * A layer over the canvas takes the pointer meanwhile, because the viewer's own drag would move the camera round the
 * building: here a drag looks around, the wheel and two fingers change the field of view, a click selects the element
 * (or gives its point to the host). Mounted only while a photo is linked.
 */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import { selectPickedGlobalId } from '@/components/viewer/viewport-selection';
import { getGlobalRenderer } from '@/lib/renderer-ref';
import { useViewerStore } from '@/store';
import { AimPhotoBar } from './AimPhotoBar.js';
import { AimPhotoUnderlay } from './AimPhotoUnderlay.js';
import { SOURCE } from './bridge-core.js';
import { anchorBoundsLookup, type ModelsLike } from './capturePinPlace.js';
import { isClickGesture, type PointerPoint } from './focus-dismiss.js';
import { dragPose, limitPose, modelFov, postPhotoCamera, targetOf, usePhotoCamera, type PhotoPose, type Vec3 } from './photoCamera.js';
import { standInRoom } from './photoLandmarks.js';
import { pinPointInBounds } from './siteNotePlace.js';

const WHEEL_STEP = 0.001;
/** The camera counts as moved by something else beyond this (m). */
const DRIFT_M = 1e-3;
const RESTORE_MS = 300;

const apart = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The photo's own place, else the middle of its room. */
function placeOf(world: Vec3 | null, guid: string | null): Vec3 | null {
  if (world || !guid) return world;
  const bounds = anchorBoundsLookup(useViewerStore.getState().models as unknown as ModelsLike)(guid);
  return bounds ? standInRoom(guid, pinPointInBounds(bounds)) : null;
}

export function AimPhotoCamera() {
  const pick = usePhotoCamera((s) => s.pick);
  const linked = usePhotoCamera((s) => (s.camera ? `${s.camera.guid}|${JSON.stringify(s.camera.world)}` : ''));
  const geometryResult = useViewerStore((s) => s.geometryResult);
  const place = useRef<Vec3 | null>(null);
  const [eyeY, setEyeY] = useState<number | null>(null);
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
    if (!camera) return;
    place.current = placeOf(camera.world, camera.guid);
    setEyeY(place.current?.y ?? null);
    postPhotoCamera({ source: SOURCE, type: 'PHOTO_CAMERA_MOVED', world: place.current, yaw: camera.yaw, pitch: camera.pitch, fov: camera.fov });
  }, [linked, geometryResult]);

  // The camera follows once a frame, however many messages came; whatever else moved it (an animation) is put right.
  useEffect(() => {
    const cam = useViewerStore.getState().cameraCallbacks;
    const before = cam.getViewpoint?.() ?? null;
    let taken = false;
    let frame = requestAnimationFrame(function follow() {
      frame = requestAnimationFrame(follow);
      const { camera } = usePhotoCamera.getState();
      const callbacks = useViewerStore.getState().cameraCallbacks;
      const now = callbacks.getViewpoint?.();
      if (!camera || !place.current || !now || !callbacks.applyViewpoint) return;
      const target = targetOf(place.current, camera);
      const fov = modelFov(camera, layer.current?.clientHeight ?? 0);
      const there = now.projectionMode === 'perspective' && apart(now.position, place.current) < DRIFT_M && apart(now.target, target) < DRIFT_M && Math.abs(now.fov - fov) < DRIFT_M;
      if (there) return;
      taken = true;
      callbacks.applyViewpoint({ ...now, position: place.current, target, up: { x: 0, y: 1, z: 0 }, fov, projectionMode: 'perspective' }, false);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (taken && before) useViewerStore.getState().cameraCallbacks.applyViewpoint?.(before, true, RESTORE_MS);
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
    const renderer = getGlobalRenderer();
    const canvas = renderer?.getCanvas();
    if (!renderer || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const { hiddenEntities, isolatedEntities } = useViewerStore.getState();
    const hit = renderer.raycastScene(e.clientX - rect.left, e.clientY - rect.top, { hiddenIds: hiddenEntities, isolatedIds: isolatedEntities })?.intersection;
    if (!usePhotoCamera.getState().pick) selectPickedGlobalId(hit?.expressId ?? null);
    else if (hit) postPhotoCamera({ source: SOURCE, type: 'PHOTO_POINT', world: { x: hit.point.x, y: hit.point.y, z: hit.point.z } });
  };

  return (
    <>
    <div
      ref={layer}
      data-photo-camera={pick ? 'pick' : 'look'}
      className={`pointer-events-auto absolute inset-0 touch-none ${pick ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    />
    <AimPhotoBar />
    <AimPhotoUnderlay eyeY={eyeY} />
    </>
  );
}
