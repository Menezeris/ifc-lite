/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * A drag in 2D (AIM D-477) keeps the plan under the pointer. The camera's own pan goes by the distance to its target,
 * which says nothing in an orthographic view: there it ran about twice as fast as the hand.
 */

import type { Camera } from '@ifc-lite/renderer';

interface P2 { x: number; y: number }
type Project = (point: { x: number; y: number; z: number }) => P2 | null;

/** Pan by the pointer's move `dx`, `dy` (CSS px), measured on the screen after the camera's own step. */
export function panWithPointer(camera: Pick<Camera, 'pan' | 'getTarget'>, project: Project | undefined, dx: number, dy: number): void {
  const held = camera.getTarget();
  const from = project?.(held);
  camera.pan(dx, dy, false);
  const to = from && project?.(held);
  if (!from || !to) return;
  const moved = Math.hypot(to.x - from.x, to.y - from.y);
  if (!Number.isFinite(moved) || moved < 1e-6) return;
  const rest = Math.hypot(dx, dy) / moved - 1;
  camera.pan(dx * rest, dy * rest, false);
}
