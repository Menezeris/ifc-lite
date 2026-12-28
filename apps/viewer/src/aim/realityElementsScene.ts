/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The proposal of elements for a change (AIM D-462) from the scene: calibrations of the drawing, boxes of the elements and what is selected in 3D. */

import { useViewerStore } from '@/store';
import { describeGuid, elementBoxes, selectedGuids } from './docEntitiesScene.js';
import { pageKey, useAimDocLinksStore } from './docLinks.js';
import { optionsOf, rankElements, rankLinks, roomAt, type ElementOption, type MarkPlacement } from './realityElements.js';
import { documentOf } from './sectionUnderlays.js';
import type { RealityMark } from './realityLayerStore.js';

type Placed = MarkPlacement & { page: number; storeyGuid: string; region?: { x: number; y: number; w: number; h: number } | null };

/** The calibration a mark lies in: a sheet may carry several drawings, each with its part of the page. */
function placementAt(all: readonly Placed[], m: RealityMark): Placed | null {
  const x = m.points.reduce((s, p) => s + p.x, 0) / m.points.length / 100;
  const y = m.points.reduce((s, p) => s + p.y, 0) / m.points.length / 100;
  const inside = all.filter((p) => p.page === m.page && (!p.region || (x >= p.region.x && x <= p.region.x + p.region.w && y >= p.region.y && y <= p.region.y + p.region.h)));
  return inside.find((p) => p.region) ?? inside[0] ?? null;
}

export function proposeElements(docId: string, marks: readonly RealityMark[]): ElementOption[] {
  const state = useViewerStore.getState();
  const placed = [...state.underlayDrawings.values()].flatMap((d) => (d.placement && documentOf(d.id).toLowerCase() === docId.toLowerCase() ? [d.placement as Placed] : []));
  const boxes = placed.length > 0 ? elementBoxes(state) ?? [] : [];
  const { pages } = useAimDocLinksStore.getState();
  const page = (m: { page: number }) => pages.get(pageKey(docId, m.page)) ?? [];
  const floor = marks.map((m) => placementAt(placed, m)).find((p) => p && !p.plane && p.storeyGuid);
  return optionsOf(marks, (shape) => {
    const at = placementAt(placed, shape as RealityMark);
    const hits = at && boxes.length > 0 ? rankElements(boxes, at, shape) : [];
    return { hits: hits.length > 0 ? hits : rankLinks(page(shape), shape), room: at && boxes.length > 0 ? roomAt(boxes, at, shape) : null };
  }, floor ? { guid: floor.storeyGuid, label: describeGuid(state, floor.storeyGuid).name || floor.storeyGuid, ifcType: 'IfcBuildingStorey', kind: 'storey' } : null);
}

/** What the person has selected in 3D or by a label of the drawing. */
export function pickedElements(): ElementOption[] {
  const state = useViewerStore.getState();
  return selectedGuids().map((guid) => {
    const { name, ifcType } = describeGuid(state, guid);
    return { guid, label: name || guid, ifcType, kind: 'picked' as const, chosen: true };
  });
}
