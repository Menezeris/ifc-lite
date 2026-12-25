/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Where a capture pin sits and where it looks (AIM D-272):
 * - a pin with its own `world` point sits there;
 * - a note saved with a room only (the shell's note page, a phone without a pick) sits in the middle of its anchor
 *   (`anchorGuid`, the room), at eye height, so every note shows in 3D and on the plan;
 * - several such pins of one room stand in a small ring, else the last one would cover the others (AIM D-362);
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
import { useCapturePinEdit } from './capturePinEdit.js';
import { pinPointInBounds } from './siteNotePlace.js';
import { shownPins } from './aimRecords.js';

export { viewOutline } from './siteNoteGeometry.js';

type Vec3 = { x: number; y: number; z: number };

export type PlacedPin = CapturePinWire & { world: Vec3; yaw?: number; pitch?: number };
export type { ModelsLike };

type ModelsLike = ReadonlyMap<
  string,
  GuidResolvableModel & { idOffset?: number; geometryResult?: { meshes?: MeshData[] } | null }
>;

/** World bounds of anchors (rooms) by GlobalId, one bounds lookup per model. */
export function anchorBoundsLookup(models: ModelsLike, expected = 1) {
  const lookups = new Map<string, ReturnType<typeof createEntityBoundsLookup>>();
  return (guid: string) => {
    const ref = resolveGuids(models, [guid])[0];
    if (!ref) return null;
    let lookup = lookups.get(ref.modelId);
    if (!lookup) {
      lookup = createEntityBoundsLookup(models.get(ref.modelId)?.geometryResult?.meshes ?? null, expected);
      lookups.set(ref.modelId, lookup);
    }
    return lookup(toGlobalIdFromModels(models, ref.modelId, ref.expressId));
  };
}

const RING_PINS = 8;
const RING_STEP_M = 0.6;

/** The first pin of a room keeps its middle, the next ones go round it, a wider ring after every eight; never past the walls. */
export function besideOthers(middle: Vec3, bounds: { min: Vec3; max: Vec3 }, before: number): Vec3 {
  if (before === 0) return middle;
  const angle = ((before - 1) % RING_PINS) * ((2 * Math.PI) / RING_PINS);
  const ring = RING_STEP_M * (1 + Math.floor((before - 1) / RING_PINS));
  const reachX = Math.min(ring, (bounds.max.x - bounds.min.x) * 0.4);
  const reachZ = Math.min(ring, (bounds.max.z - bounds.min.z) * 0.4);
  return { x: middle.x + reachX * Math.cos(angle), y: middle.y, z: middle.z + reachZ * Math.sin(angle) };
}

/** Pins with a point: their own, or the middle of their anchor at eye height; pins whose anchor is not loaded drop. */
export function placePins(pins: readonly CapturePinWire[], models: ModelsLike): PlacedPin[] {
  const boundsOf = anchorBoundsLookup(models, pins.length);
  const out: PlacedPin[] = [];
  const inRoom = new Map<string, number>();
  for (const pin of pins) {
    if (pin.world) {
      out.push(pin as PlacedPin);
      continue;
    }
    const bounds = pin.anchorGuid ? boundsOf(pin.anchorGuid) : null;
    if (!bounds || !pin.anchorGuid) continue;
    const before = inRoom.get(pin.anchorGuid) ?? 0;
    inRoom.set(pin.anchorGuid, before + 1);
    out.push({ ...pin, world: besideOthers(pinPointInBounds(bounds), bounds, before) });
  }
  return out;
}

/**
 * Pins follow what the scene shows (12 Dec): a pin whose anchor sits in a hidden model drops, and while an isolation
 * is on only pins anchored to an isolated element stay (a pin with no anchor belongs to no isolated set).
 */
export function pinsInScene(
  pins: readonly PlacedPin[],
  models: ModelsLike,
  isolated: ReadonlySet<number> | null,
): PlacedPin[] {
  const hidden = (id: string) => (models.get(id) as { visible?: boolean } | undefined)?.visible === false;
  if (isolated === null && ![...models.keys()].some(hidden)) return [...pins];
  return pins.filter((pin) => {
    if (!pin.anchorGuid) return isolated === null;
    const ref = resolveGuids(models, [pin.anchorGuid])[0];
    if (!ref) return isolated === null;
    if (hidden(ref.modelId)) return false;
    return isolated === null || isolated.has(toGlobalIdFromModels(models, ref.modelId, ref.expressId));
  });
}

/** The pins of the store, placed against the loaded models and kept to what the scene shows. */
export function usePlacedPins(): PlacedPin[] {
  const all = useCapturePinsStore((s) => s.pins);
  const visible = useCapturePinsStore((s) => s.visible);
  const selectedId = useCapturePinsStore((s) => s.selectedId);
  // AIM D-278: pins are off by default; the selected one (a photo picked in the records tab) still shows.
  const pins = useMemo(() => shownPins(all, visible, selectedId), [all, visible, selectedId]);
  const models = useViewerStore((s) => s.models);
  const geometryResult = useViewerStore((s) => s.geometryResult);
  const isolated = useViewerStore((s) => s.isolatedEntities);
  const editId = useCapturePinEdit((s) => s.id);
  const draft = useCapturePinEdit((s) => s.draft);
  return useMemo(
    () => {
      const placed = pinsInScene(placePins(pins, models as unknown as ModelsLike), models as unknown as ModelsLike, isolated);
      // The pin being moved shows where it goes now (Samuel 15 Dec).
      return editId && draft ? placed.map((p) => (p.id === editId ? { ...p, ...draft } : p)) : placed;
    },
    // geometryResult: the anchors' meshes arrive after the pins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pins, models, geometryResult, isolated, editId, draft],
  );
}

