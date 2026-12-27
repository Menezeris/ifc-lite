/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** What the user aims at in the 3D view beside a 360 photo (AIM D-420): the lock joins it with the middle of the photo. */

import { getGlobalRenderer } from '@/lib/renderer-ref';
import { useViewerStore } from '@/store';
import type { Vec3 } from './photoCamera.js';

/** The first thing of the model under a point of the canvas (CSS pixels from its corner). */
export function hitAt(x: number, y: number) {
  const { hiddenEntities, isolatedEntities } = useViewerStore.getState();
  return getGlobalRenderer()?.raycastScene(x, y, { hiddenIds: hiddenEntities, isolatedIds: isolatedEntities })?.intersection ?? null;
}

export function pointInTheMiddle(): Vec3 | null {
  const canvas = getGlobalRenderer()?.getCanvas();
  if (!canvas) return null;
  const { width, height } = canvas.getBoundingClientRect();
  const hit = hitAt(width / 2, height / 2);
  return hit ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : null;
}
