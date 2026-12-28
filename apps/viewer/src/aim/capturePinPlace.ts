/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Where a capture pin sits and where it looks (AIM D-272):
 * - a pin with its own `world` point sits there;
 * - a note saved with a room only (the shell's note page, a phone without a pick) sits in the middle of its anchor
 *   (`anchorGuid`, the room), at eye height, so every note shows in 3D and on the plan;
 * - a room no loaded model draws (a building captured from drawings, a scan) comes with the middle of its outline
 *   (`ifc`), used only where its sheet lies over a loaded model; without one the pin has no place, and the layer says
 *   how many there are (AIM D-362);
 * - several such pins of one room stand in a small ring, else the last one would cover the others (AIM D-362);
 * - `yaw` (radians, 0 = IFC +Y, counter-clockwise, D-073) turns a photo's view cone; a 360 panorama shows a ring.
 * Pure geometry plus one hook over the viewer store; CapturePinLayer and AimPlanSiteNotePins share it.
 */

import { useMemo } from 'react';
import type { MeshData } from '@ifc-lite/geometry';
import { ifcToWorld } from '@ifc-lite/drawing-underlay';
import { useViewerStore } from '@/store';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { toGlobalIdFromModels } from '../store/globalId.js';
import { createEntityBoundsLookup } from '../utils/viewportUtils.js';
import { resolveGuids } from './bridge-protocol.js';
import type { CapturePinWire, GuidResolvableModel } from './bridge-protocol.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { useCapturePinEdit } from './capturePinEdit.js';
import { PIN_EYE_HEIGHT, pinPointInBounds } from './siteNotePlace.js';
import { shownPins } from './aimRecords.js';

export { viewOutline } from './siteNoteGeometry.js';

type Vec3 = { x: number; y: number; z: number };
type Bounds = { min: Vec3; max: Vec3 };

export type PlacedPin = CapturePinWire & { world: Vec3; yaw?: number; pitch?: number };
export type { ModelsLike };

type ModelsLike = ReadonlyMap<
  string,
  GuidResolvableModel & { idOffset?: number; geometryResult?: { meshes?: MeshData[]; coordinateInfo?: { shiftedBounds?: Bounds } } | null }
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

/** Half of the square round an outline's middle in which the pins of one room stand (m); its walls are not known here. */
const OUTLINE_REACH_M = 0.75;

/** The box of an anchor known only by the middle of its outline: the pins stand at eye height above its floor. */
function outlineBounds(ifc: Vec3, offset: Vec3): { min: Vec3; max: Vec3 } | null {
  if (![ifc.x, ifc.y, ifc.z].every(Number.isFinite)) return null;
  const floor = ifcToWorld(ifc, ifc.z, offset);
  return {
    min: { x: floor.x - OUTLINE_REACH_M, y: floor.y, z: floor.z - OUTLINE_REACH_M },
    max: { x: floor.x + OUTLINE_REACH_M, y: floor.y + 2 * PIN_EYE_HEIGHT, z: floor.z + OUTLINE_REACH_M },
  };
}

/** Outer walls and cladding a sheet's rooms or a model's own extent may differ by (m). */
const FRAME_SLACK_M = 2;

const within = (a: Bounds, b: Bounds) => (['x', 'z'] as const).every((k) => a.min[k] >= b.min[k] - FRAME_SLACK_M && a.max[k] <= b.max[k] + FRAME_SLACK_M);

/**
 * True when the sheet of an outline and a loaded model share a frame: one lies over the other in plan. A drawing may be
 * calibrated to an origin of its own; its rooms then stand beside the model, and a pin there would be wrong.
 */
function sheetOverModel(box: readonly number[], models: ModelsLike, offset: Vec3): boolean {
  const a = ifcToWorld({ x: box[0], y: box[1] }, 0, offset);
  const b = ifcToWorld({ x: box[2], y: box[3] }, 0, offset);
  const sheet: Bounds = {
    min: { x: Math.min(a.x, b.x), y: 0, z: Math.min(a.z, b.z) },
    max: { x: Math.max(a.x, b.x), y: 0, z: Math.max(a.z, b.z) },
  };
  return [...models.values()].some((model) => {
    const bounds = model.geometryResult?.coordinateInfo?.shiftedBounds;
    if (!bounds || !(bounds.max.x > bounds.min.x)) return false; // no geometry yet
    return within(sheet, bounds) || within(bounds, sheet);
  });
}

const NO_OFFSET: Vec3 = { x: 0, y: 0, z: 0 };

/** Pins with a point: their own, the middle of their anchor at eye height, else of its outline; pins without any drop. */
export function placePins(pins: readonly CapturePinWire[], models: ModelsLike, offset: Vec3 = NO_OFFSET): PlacedPin[] {
  const boundsOf = anchorBoundsLookup(models, pins.length);
  const usable = (ifc: CapturePinWire['ifc']) => ifc && (!ifc.box || sheetOverModel(ifc.box, models, offset)) ? outlineBounds(ifc, offset) : null;
  const out: PlacedPin[] = [];
  const inRoom = new Map<string, number>();
  for (const pin of pins) {
    if (pin.world) {
      out.push(pin as PlacedPin);
      continue;
    }
    const bounds = (pin.anchorGuid ? boundsOf(pin.anchorGuid) : null) ?? usable(pin.ifc);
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

/** The shift between IFC coordinates and the scene, taken from the first model with geometry. */
export function useModelOffset(): Vec3 {
  const models = useViewerStore((s) => s.models);
  return useMemo(() => {
    const first = [...models.values()].find((m) => m.geometryResult?.coordinateInfo);
    return totalYupOffset(first?.geometryResult?.coordinateInfo);
  }, [models]);
}

export interface PinPlacement {
  pins: PlacedPin[];
  /** How many of the pins to show have no place: their room is in no loaded model and has no outline. */
  lost: number;
}

/** The pins of the store, placed against the loaded models and kept to what the scene shows. */
export function usePlacedPins(): PlacedPin[] {
  return usePinPlacement().pins;
}

export function usePinPlacement(): PinPlacement {
  const all = useCapturePinsStore((s) => s.pins);
  const visible = useCapturePinsStore((s) => s.visible);
  const selectedId = useCapturePinsStore((s) => s.selectedId);
  const models = useViewerStore((s) => s.models);
  const geometryResult = useViewerStore((s) => s.geometryResult);
  const isolated = useViewerStore((s) => s.isolatedEntities);
  const editId = useCapturePinEdit((s) => s.id);
  // AIM D-278: pins are off by default; the selected one (a photo picked in the records tab) still shows, and so does
  // the one being moved, else its edit from the shell never began (D-362).
  const pins = useMemo(() => shownPins(all, visible, selectedId, editId), [all, visible, selectedId, editId]);
  const draft = useCapturePinEdit((s) => s.draft);
  const offset = useModelOffset();
  return useMemo(
    () => {
      const all = placePins(pins, models as unknown as ModelsLike, offset);
      const placed = pinsInScene(all, models as unknown as ModelsLike, isolated);
      // The pin being moved shows where it goes now (Samuel 15 Dec).
      const shown = editId && draft ? placed.map((p) => (p.id === editId ? { ...p, ...draft } : p)) : placed;
      return { pins: shown, lost: pins.length - all.length };
    },
    // geometryResult: the anchors' meshes arrive after the pins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pins, models, geometryResult, isolated, editId, draft, offset],
  );
}

