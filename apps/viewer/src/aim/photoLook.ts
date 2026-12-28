/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The quick look at a photo in the viewer (AIM D-453): a click on a pin or a thumbnail shows the photo here at once, and only
 * its buttons open the record in the host. Which photo it is keeps capturePinsStore.ts; here is its picture.
 * This origin has no session of the platform and its document loads pictures without cookies (AIM D-448), so the host reads the
 * file with the rights of the person and hands over its bytes.
 * Viewer -> host `CAPTURE_LOOK {captureId}`; host -> viewer `CAPTURE_LOOK_FILE {captureId, file}`, `file` null = not readable.
 */

import { create } from 'zustand';

import { SOURCE } from './bridge-core.js';
import type { PhotoPose } from './photoCamera.js';
import type { SiteRecord } from './siteRecordList.js';

export interface PhotoLookMessage {
  source: typeof SOURCE;
  type: 'CAPTURE_LOOK';
  captureId: string;
}

interface PhotoLookState {
  /** The answer for the photo asked last; null while it is on its way. */
  file: { id: string; blob: Blob | null } | null;
  /** Where the photo looked when it went off the screen: another tab or tile shows it the same. */
  left: { id: string; pose: PhotoPose } | null;
}

export const usePhotoLook = create<PhotoLookState>(() => ({ file: null, left: null }));

let post: ((message: PhotoLookMessage) => void) | null = null;
let asked: string | null = null;

/** AimBridge wires the channel to the host (null on unmount). */
export function setPhotoLookPost(next: typeof post): void {
  post = next;
  if (!next) dropPhotoFile();
}

export function askPhotoFile(captureId: string): void {
  asked = captureId;
  usePhotoLook.setState({ file: null });
  post?.({ source: SOURCE, type: 'CAPTURE_LOOK', captureId });
}

/** A closed photo gives its memory back, and an answer that comes later is not kept. */
export function dropPhotoFile(): void {
  asked = null;
  usePhotoLook.setState({ file: null, left: null });
}

/** Handles the host's answer; true when the message was one. */
export function handlePhotoLook(data: unknown): boolean {
  const m = data as { source?: unknown; type?: unknown; captureId?: unknown; file?: unknown } | null;
  if (!m || typeof m !== 'object' || m.source !== SOURCE || m.type !== 'CAPTURE_LOOK_FILE') return false;
  // Whoever goes quickly from photo to photo gets only the last one.
  if (typeof m.captureId === 'string' && m.captureId === asked) {
    usePhotoLook.setState({ file: { id: m.captureId, blob: m.file instanceof Blob ? m.file : null } });
  }
  return true;
}

const START_FOV = (70 * Math.PI) / 180;
/** A phone held as usual sees about this much from top to bottom. */
const PHOTO_FOV = (55 * Math.PI) / 180;

/** Where a photo that has just opened looks; a 360 photo with a known direction keeps the direction of the one before. */
export function startPose(record: SiteRecord, before: PhotoPose | null): PhotoPose {
  if (record.kind !== 'pano360') return { yaw: record.yaw ?? 0, pitch: record.pitch ?? 0, fov: PHOTO_FOV };
  const start = before ?? { yaw: record.yaw ?? 0, pitch: 0, fov: START_FOV };
  return record.aligned ? start : { ...start, yaw: record.yaw ?? 0 };
}

/** The direction to hand over to the next photo: only one known in the model means the same there. */
export function keptPose(record: SiteRecord | undefined, pose: PhotoPose): PhotoPose | null {
  return record?.kind === 'pano360' && record.aligned ? pose : null;
}
