/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Where a capture pin sits and where it looks (AIM D-272):
 * - a pin with its own `world` point sits there;
 * - a note saved with a room only (the shell's note page, a phone without a pick) sits in the middle of its anchor
 *   (`anchorGuid`, the room), at eye height, so every note shows in 3D and on the plan;
 * - `yaw` (radians, 0 = IFC +Y, counter-clockwise, D-073) turns a photo's view cone; a 360 panorama shows a ring.
 * Pure geometry plus one hook over the viewer store; CapturePinLayer and AimPlanSiteNotePins share it.
 */

import { useMemo } from 'react';
import type { MeshData } from '@ifc-lite/geometry';
import { useViewerStore } from '@/store';
import { toGlobalIdFromModels } from '../store/globalId.js';
import { createEntityBoundsLookup } from '../utils/viewportUtils.js';
import { resolveGuids } from './bridge-protocol.js';
import type { CapturePinWire, GuidResolvableModel } from './bridge-protocol.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { pinPointInBounds } from './siteNotePlace.js';

export { viewOutline } from './siteNoteGeometry.js';

type Vec3 = { x: number; y: number; z: number };

export type PlacedPin = CapturePinWire & { world: Vec3; yaw?: number };

type ModelsLike = ReadonlyMap<
  string,
  GuidResolvableModel & { idOffset?: number; geometryResult?: { meshes?: MeshData[] } | null }
>;

/** Pins with a point: their own, or the middle of their anchor at eye height; pins whose anchor is not loaded drop. */
export function placePins(pins: readonly CapturePinWire[], models: ModelsLike): PlacedPin[] {
  const lookups = new Map<string, ReturnType<typeof createEntityBoundsLookup>>();
  const boundsOf = (guid: string) => {
    const ref = resolveGuids(models, [guid])[0];
    if (!ref) return null;
    let lookup = lookups.get(ref.modelId);
    if (!lookup) {
      lookup = createEntityBoundsLookup(models.get(ref.modelId)?.geometryResult?.meshes ?? null, pins.length);
      lookups.set(ref.modelId, lookup);
    }
    return lookup(toGlobalIdFromModels(models, ref.modelId, ref.expressId));
  };
  const out: PlacedPin[] = [];
  for (const pin of pins) {
    if (pin.world) {
      out.push(pin as PlacedPin);
      continue;
    }
    const bounds = pin.anchorGuid ? boundsOf(pin.anchorGuid) : null;
    if (bounds) out.push({ ...pin, world: pinPointInBounds(bounds) });
  }
  return out;
}

/** The pins of the store, placed against the loaded models. */
export function usePlacedPins(): PlacedPin[] {
  const pins = useCapturePinsStore((s) => s.pins);
  const models = useViewerStore((s) => s.models);
  const geometryResult = useViewerStore((s) => s.geometryResult);
  return useMemo(
    () => placePins(pins, models as unknown as ModelsLike),
    // geometryResult: the anchors' meshes arrive after the pins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pins, models, geometryResult],
  );
}
