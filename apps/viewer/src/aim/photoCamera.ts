/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The 3D view looking from the place of a 360 photo (AIM D-371): the host shows the photo beside the model and both turn
 * together. This file is the small part the bridge needs at start: the messages, their check and the state.
 * AimPhotoCamera.tsx (loaded while a photo is linked) moves the camera; photoLandmarks.ts reads the room for alignment.
 *
 * Host -> viewer `PHOTO_CAMERA {camera}`: `camera` = where the photo stands and looks (viewer Y-up world, radians;
 * yaw 0 = IFC +Y, counter-clockwise; vertical field of view), sent for every turn of the photo; null ends it and the
 * model keeps the place and direction it has (AIM D-455). `height` = the pixels the photo's field of view is spread over: the model is then drawn at
 * the same scale, whatever the size of its own canvas; every `fov` in the messages stays the photo's. Without `world` the photo stands in the middle of its room (`guid`). `cross` marks the
 * middle of the view while the photo is being aligned, `locked` tells whether both turn together (AIM D-421).
 * Viewer -> host `PHOTO_CAMERA_MOVED {world, yaw, pitch, fov}`: the user turned the model (and once at the start, with
 * the place used; `world` null = no place is known).
 * `PHOTO_LOCK`: the lock in the bar was pressed, the host decides. `PHOTO_AWAY`: the user walked away or opened another view;
 * the camera is left alone until the next `PHOTO_CAMERA` or "Back to the photo" (then `PHOTO_CAMERA_MOVED`).
 * Host -> viewer `PHOTO_AIM {request}` -> `PHOTO_AIM_FOUND {request, world}`: the point in the middle of the view, null = nothing there.
 * `PHOTO_ENDED`: the user ended it here (the bar over the view, Esc); the host closes the photo too (AIM D-455).
 * Host -> viewer `PHOTO_LANDMARKS {request, guid, world}` -> `PHOTO_LANDMARKS_FOUND {request, room, openings}`.
 */

import { create } from 'zustand';

import { SOURCE } from './bridge-core.js';
import type { PhotoLandmarks } from './photoLandmarks.js';

export type Vec3 = { x: number; y: number; z: number };

export interface PhotoPose {
  yaw: number;
  pitch: number;
  /** Vertical field of view, radians. */
  fov: number;
}

export interface PhotoCameraRequest extends PhotoPose {
  world: Vec3 | null;
  guid: string | null;
  /** Height of the photo on the screen, CSS pixels. */
  height?: number;
  /** What the photo is called: its name and room. */
  label?: string;
  cross?: boolean;
  locked?: boolean;
  /** The record of the photo in the host: where the bar goes from (AIM D-453). */
  photo?: string;
  /** Not of the host: on a phone the quick look changes between the photo and the model from the same place (AIM D-453). */
  local?: true;
}

/** Straight up or down has no heading, so the view stops just before. */
export const PHOTO_PITCH_LIMIT = (89 * Math.PI) / 180;
export const PHOTO_FOV_MIN = (20 * Math.PI) / 180;
export const PHOTO_FOV_MAX = (100 * Math.PI) / 180;
/** A canvas much taller than the photo would need a wider view than a flat picture can show. */
const MODEL_FOV_MAX = (130 * Math.PI) / 180;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function pointOf(v: unknown): Vec3 | null {
  if (!v || typeof v !== 'object') return null;
  const { x, y, z } = v as Record<string, unknown>;
  return finite(x) && finite(y) && finite(z) ? { x, y, z } : null;
}

const guidOf = (v: unknown) => (typeof v === 'string' && /^[0-9A-Za-z_$]{22}$/.test(v) ? v : null);

export function limitPose(pose: PhotoPose): PhotoPose {
  const turn = Math.PI * 2;
  return {
    yaw: Math.abs(pose.yaw) <= Math.PI ? pose.yaw : pose.yaw - turn * Math.round(pose.yaw / turn),
    pitch: clamp(pose.pitch, -PHOTO_PITCH_LIMIT, PHOTO_PITCH_LIMIT),
    fov: clamp(pose.fov, PHOTO_FOV_MIN, PHOTO_FOV_MAX),
  };
}

/** The field of view of a canvas `height` pixels high that shows everything as big as the photo does. */
export function modelFov(camera: Pick<PhotoCameraRequest, 'fov' | 'height'>, height: number): number {
  if (!camera.height || !(height > 0)) return camera.fov;
  return Math.min(MODEL_FOV_MAX, 2 * Math.atan((Math.tan(camera.fov / 2) * height) / camera.height));
}

/** Where the camera looks: a point one metre in front of it (close, so near walls are not cut away). */
export function targetOf(world: Vec3, pose: PhotoPose): Vec3 {
  const flat = Math.cos(pose.pitch);
  return {
    x: world.x - Math.sin(pose.yaw) * flat,
    y: world.y + Math.sin(pose.pitch),
    z: world.z - Math.cos(pose.yaw) * flat,
  };
}

/** The pose after a drag of `dx`, `dy` pixels over a view `height` pixels high: the picture follows the pointer. */
export function dragPose(pose: PhotoPose, dx: number, dy: number, height: number): PhotoPose {
  const perPixel = pose.fov / Math.max(1, height);
  return limitPose({ ...pose, yaw: pose.yaw + dx * perPixel, pitch: pose.pitch + dy * perPixel });
}

/** `PHOTO_CAMERA` of the host, null when the data is something else. */
export function parsePhotoCamera(data: unknown): { camera: PhotoCameraRequest | null } | null {
  const m = data as { source?: unknown; type?: unknown; camera?: unknown } | null;
  if (!m || typeof m !== 'object' || m.source !== SOURCE || m.type !== 'PHOTO_CAMERA') return null;
  if (m.camera === null) return { camera: null };
  const c = m.camera as Record<string, unknown> | undefined;
  if (!c || !finite(c.yaw) || !finite(c.pitch) || !finite(c.fov)) return null;
  return {
    camera: {
      world: pointOf(c.world),
      guid: guidOf(c.guid),
      ...limitPose({ yaw: c.yaw, pitch: c.pitch, fov: c.fov }),
      ...(finite(c.height) && c.height > 0 ? { height: c.height } : {}),
      ...(typeof c.label === 'string' && c.label ? { label: c.label.slice(0, 200) } : {}),
      ...(typeof c.cross === 'boolean' ? { cross: c.cross } : {}),
      ...(typeof c.locked === 'boolean' ? { locked: c.locked } : {}),
      ...(typeof c.photo === 'string' && c.photo ? { photo: c.photo } : {}),
    },
  };
}

export type PhotoCameraMessage =
  | ({ source: typeof SOURCE; type: 'PHOTO_CAMERA_MOVED'; world: Vec3 | null } & PhotoPose)
  | { source: typeof SOURCE; type: 'PHOTO_AIM_FOUND'; request: string; world: Vec3 | null }
  | { source: typeof SOURCE; type: 'PHOTO_ENDED' | 'PHOTO_LOCK' | 'PHOTO_AWAY' }
  | ({ source: typeof SOURCE; type: 'PHOTO_LANDMARKS_FOUND'; request: string } & PhotoLandmarks);

interface PhotoCameraState {
  /** The linked photo's view, null when none is linked. */
  camera: PhotoCameraRequest | null;
  /** The user left the photo's place (walking, another view): the camera is theirs until they come back. */
  away: boolean;
}

export const usePhotoCamera = create<PhotoCameraState>(() => ({ camera: null, away: false }));

let post: ((message: PhotoCameraMessage) => void) | null = null;

/** AimBridge wires the channel to the host (null on unmount). */
export function setPhotoCameraPost(next: typeof post): void {
  post = next;
  if (!next) usePhotoCamera.setState({ camera: null, away: false });
}

export function postPhotoCamera(message: PhotoCameraMessage): void {
  if (!usePhotoCamera.getState().camera?.local) post?.(message);
}

/** The user leaves the photo from the 3D view: works also when no host answers any more. */
export function endPhotoCamera(): void {
  const { camera } = usePhotoCamera.getState();
  if (!camera) return;
  usePhotoCamera.setState({ camera: null, away: false });
  if (!camera.local) postPhotoCamera({ source: SOURCE, type: 'PHOTO_ENDED' });
}

/** The room of the photo left the scene: there is nothing to turn with, but the photo stays open in the host. */
export function dropPhotoCamera(): void {
  leavePhotoPlace();
  usePhotoCamera.setState({ camera: null, away: false });
}

/** The user moved the 3D view elsewhere: the photo does not pull it back. */
export function leavePhotoPlace(): void {
  const { camera, away } = usePhotoCamera.getState();
  if (!camera || away) return;
  usePhotoCamera.setState({ away: true });
  postPhotoCamera({ source: SOURCE, type: 'PHOTO_AWAY' });
}

/** Handles the host's messages of the linked photo; true when the message was one. */
export function handlePhotoCamera(data: unknown): boolean {
  const message = parsePhotoCamera(data);
  if (message) {
    usePhotoCamera.setState({ ...message, away: false });
    return true;
  }
  const ask = data as { source?: unknown; type?: unknown; request?: unknown; guid?: unknown; world?: unknown } | null;
  if (!ask || typeof ask !== 'object' || ask.source !== SOURCE || (ask.type !== 'PHOTO_LANDMARKS' && ask.type !== 'PHOTO_AIM')) return false;
  const { request } = ask;
  if (typeof request !== 'string' || request.length === 0 || request.length > 64) return true;
  if (ask.type === 'PHOTO_AIM') {
    void import('./photoAim.js')
      .then((m) => m.pointInTheMiddle())
      .catch((err: unknown) => {
        console.warn('[aim-bridge] PHOTO_AIM failed', err);
        return null;
      })
      .then((world) => postPhotoCamera({ source: SOURCE, type: 'PHOTO_AIM_FOUND', request, world }));
    return true;
  }
  void import('./photoLandmarks.js')
    .then((m) => postPhotoCamera({ source: SOURCE, type: 'PHOTO_LANDMARKS_FOUND', request, ...m.landmarksInScene(guidOf(ask.guid), pointOf(ask.world)) }))
    .catch((err: unknown) => {
      console.warn('[aim-bridge] PHOTO_LANDMARKS failed', err);
      postPhotoCamera({ source: SOURCE, type: 'PHOTO_LANDMARKS_FOUND', request, room: null, openings: [] });
    });
  return true;
}
