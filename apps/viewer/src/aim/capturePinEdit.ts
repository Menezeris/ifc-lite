/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Moving and turning a photo pin (AIM, Samuel 15 Dec): an editor places the pin anywhere inside its room's volume
 * (x, y and height) and sets where the camera looked (yaw around the vertical axis, pitch up or down).
 *
 * The host starts it with `CAPTURE_EDIT {id}` (only for users who may edit, the host decides) and ends it with
 * `CAPTURE_EDIT {id: null}`. Saving posts `CAPTURE_EDITED {id, world, yaw, pitch}` (viewer Y-up world, radians) and
 * the host stores it on the capture. The pin's room (`anchorGuid`) bounds the point; a pin without a room is free.
 * This file: the pure math (tested), the edit state and the channel; AimCapturePinEdit.tsx is the UI.
 */

import { create } from 'zustand';

import { SOURCE } from './bridge-core.js';

export type Vec3 = { x: number; y: number; z: number };
export interface Box3 {
  min: Vec3;
  max: Vec3;
}

export interface PinDraft {
  world: Vec3;
  /** Radians, 0 = IFC +Y, counter-clockwise (D-073). */
  yaw: number;
  /** Radians, up positive. */
  pitch: number;
}

/** A photo looks at most this far up or down (a phone held flat at the floor or the ceiling is not a site photo). */
export const PITCH_LIMIT = (80 * Math.PI) / 180;
/** The pin stays this far inside its room's box, so it never sits in a wall or a slab. */
export const BOX_INSET = 0.05;

const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

/** A point kept inside the room's box (less the inset); without a box the point is left alone. */
export function clampToBox(p: Vec3, box: Box3 | null): Vec3 {
  if (!box) return p;
  return {
    x: clamp(p.x, box.min.x + BOX_INSET, box.max.x - BOX_INSET),
    y: clamp(p.y, box.min.y + BOX_INSET, box.max.y - BOX_INSET),
    z: clamp(p.z, box.min.z + BOX_INSET, box.max.z - BOX_INSET),
  };
}

/** A yaw in (-PI, PI]. */
export function normalizeYaw(yaw: number): number {
  const turn = Math.PI * 2;
  let y = ((yaw % turn) + turn) % turn;
  if (y > Math.PI) y -= turn;
  return y;
}

export function clampPitch(pitch: number): number {
  return Number.isFinite(pitch) ? clamp(pitch, -PITCH_LIMIT, PITCH_LIMIT) : 0;
}

/** The yaw that looks from `from` toward `to` on the floor plane (inverse of `viewerDirection`), or null on top. */
export function yawToward(from: Vec3, to: { x: number; z: number }): number | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (Math.hypot(dx, dz) < 1e-3) return null;
  return Math.atan2(-dx, -dz);
}

/** Degrees for the UI, 0..359 for a yaw, -80..80 for a pitch. */
export const yawDegrees = (yaw: number) => Math.round(((((yaw * 180) / Math.PI) % 360) + 360) % 360) % 360;
export const pitchDegrees = (pitch: number) => Math.round((pitch * 180) / Math.PI);
export const fromDegrees = (deg: number) => (deg * Math.PI) / 180;

/** `CAPTURE_EDIT` from the host: the pin to edit, or null to stop. Anything else is not this message. */
export function parseCaptureEdit(data: unknown): { id: string | null } | null {
  if (!data || typeof data !== 'object') return null;
  const m = data as { source?: unknown; type?: unknown; id?: unknown };
  if (m.source !== SOURCE || m.type !== 'CAPTURE_EDIT') return null;
  if (m.id === null) return { id: null };
  return typeof m.id === 'string' && m.id.length > 0 && m.id.length <= 64 ? { id: m.id } : null;
}

export interface CaptureEditedMessage {
  source: typeof SOURCE;
  type: 'CAPTURE_EDITED';
  id: string;
  world: Vec3;
  yaw: number;
  pitch: number;
}

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

/** The message for the host, in mm and 0.001 rad precision (the host stores it as it comes). */
export function editedMessage(id: string, draft: PinDraft): CaptureEditedMessage {
  return {
    source: SOURCE,
    type: 'CAPTURE_EDITED',
    id,
    world: { x: round(draft.world.x, 3), y: round(draft.world.y, 3), z: round(draft.world.z, 3) },
    yaw: round(normalizeYaw(draft.yaw), 3),
    pitch: round(clampPitch(draft.pitch), 3),
  };
}

interface CapturePinEditState {
  /** The pin being edited, or null. */
  id: string | null;
  /** Its new place and direction while editing; null until the UI read the pin. */
  draft: PinDraft | null;
  /** Its room's box in the viewer world, or null (no room, or the room is not loaded). */
  box: Box3 | null;
  start: (id: string) => void;
  begin: (draft: PinDraft, box: Box3 | null) => void;
  /** A change from a drag or a slider; the point is kept in the room. */
  update: (change: Partial<PinDraft>) => void;
  stop: () => void;
}

export const useCapturePinEdit = create<CapturePinEditState>((set, get) => ({
  id: null,
  draft: null,
  box: null,
  start: (id) => set({ id, draft: null, box: null }),
  begin: (draft, box) => set({ draft: { world: clampToBox(draft.world, box), yaw: normalizeYaw(draft.yaw), pitch: clampPitch(draft.pitch) }, box }),
  update: (change) => {
    const { draft, box } = get();
    if (!draft) return;
    set({
      draft: {
        world: change.world ? clampToBox(change.world, box) : draft.world,
        yaw: change.yaw !== undefined ? normalizeYaw(change.yaw) : draft.yaw,
        pitch: change.pitch !== undefined ? clampPitch(change.pitch) : draft.pitch,
      },
    });
  },
  stop: () => set({ id: null, draft: null, box: null }),
}));

type Post = (message: CaptureEditedMessage) => void;
let post: Post | null = null;

/** AimBridge wires the channel to the host (null on unmount). */
export function setCaptureEditPost(next: Post | null): void {
  post = next;
  if (!next) useCapturePinEdit.getState().stop();
}

/** Handles `CAPTURE_EDIT`; true when the message was one. */
export function handleCaptureEdit(data: unknown): boolean {
  const edit = parseCaptureEdit(data);
  if (!edit) return false;
  if (edit.id) useCapturePinEdit.getState().start(edit.id);
  else useCapturePinEdit.getState().stop();
  return true;
}

/** Sends the draft to the host and ends the edit; false when there is nothing to send. */
export function saveCaptureEdit(): boolean {
  const { id, draft, stop } = useCapturePinEdit.getState();
  if (!id || !draft || !post) return false;
  post(editedMessage(id, draft));
  stop();
  return true;
}
