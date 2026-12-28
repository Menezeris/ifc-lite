/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The view stays when the viewer changes between its narrow and its wide layout (AIM D-455). Both have a 3D view of their own,
 * so the new one started from the home view: whoever closed a photo beside the model, or only hid the page of the host, lost
 * the place they were at. The view is read before the change and given to the new 3D view, again after it frames the model.
 */

import { useViewerStore } from '@/store';
import { usePhotoCamera } from './photoCamera.js';

type Callbacks = ReturnType<typeof useViewerStore.getState>['cameraCallbacks'];
type Viewpoint = NonNullable<ReturnType<NonNullable<Callbacks['getViewpoint']>>>;

/** How long the new 3D view may take to come and to frame its model. */
const COMES_MS = 6000;
/** Nothing has moved the view for so long: it is framed. */
const QUIET_MS = 1500;
const SAME_M = 1e-3;

const near = (a: Viewpoint['position'], b: Viewpoint['position']) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < SAME_M;

let stop: (() => void) | null = null;

function giveTo(kept: Viewpoint, old: Callbacks): void {
  stop?.();
  const from = performance.now();
  let quietSince: number | null = null;
  let frame = 0;
  const end = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointerdown', end, true);
    window.removeEventListener('wheel', end, true);
    stop = null;
  };
  stop = end;
  // Whoever takes the view meanwhile has it.
  window.addEventListener('pointerdown', end, true);
  window.addEventListener('wheel', end, true);
  const step = () => {
    const at = performance.now();
    const { cameraCallbacks } = useViewerStore.getState();
    if (usePhotoCamera.getState().camera || at - from > COMES_MS || (quietSince !== null && at - quietSince > QUIET_MS)) return end();
    const now = cameraCallbacks === old ? null : cameraCallbacks.getViewpoint?.();
    if (now && !(near(now.position, kept.position) && near(now.target, kept.target))) {
      cameraCallbacks.applyViewpoint?.(kept, false);
      quietSince = at;
    } else if (now) quietSince ??= at;
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

/** Starts it; returns the function that ends it. */
export function keepCameraAcrossLayouts(): () => void {
  const leave = useViewerStore.subscribe((now, before) => {
    if (now.isMobile === before.isMobile) return;
    const kept = before.models.size > 0 ? before.cameraCallbacks.getViewpoint?.() : null;
    if (kept) giveTo(kept, before.cameraCallbacks);
  });
  return () => {
    leave();
    stop?.();
  };
}
