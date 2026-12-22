/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Podlažie bez riadku modelu (storeyTreeFlat.ts, Samuel 20. a 21. 12.): miestnosti s tým, čo v nich stojí, ako vo
 * vlastnom strome modelu, potom zvyšok podlažia. Vyňaté z treeDataBuilder.ts, aby upstream súbor nerástol (rozpočet
 * veľkosti modulov); rekurziu miestnosti dodá volajúci (`buildSpace`), lebo buildSpatialNodes je jeho súkromná funkcia.
 */

import { isSpaceLikeSpatialType, type SpatialNode } from '@ifc-lite/data';
import type { IfcDataStore } from '@ifc-lite/parser';
import { emitElementsWithOtherBucket, makeShapeTest, type ElementRowView } from '@/components/viewer/hierarchy/elementSubtree';
import { effectiveSpatialProject } from '@/components/viewer/hierarchy/effectiveStoreyNodes.js';
import { getSpatialNodeElements, indexSpatialNodes } from '@/components/viewer/hierarchy/spatialElements';
import { overlayViewFor, type TreeOverlay } from '@/components/viewer/hierarchy/treeOverlay.js';

type Emit = Parameters<typeof emitElementsWithOtherBucket>;

export interface FlatStorey {
  storeyId: number;
  modelId: string;
  elements: readonly number[];
  dataStore: IfcDataStore;
  models: Emit[2];
  overlay: TreeOverlay | undefined;
  geometricIds: ReadonlySet<number> | undefined;
  geometryReady: boolean | undefined;
  expandedNodes: Emit[6];
  nodes: Emit[7];
  sortMode: Emit[8];
  /** The row id prefix of this storey and model (`<storeyNodeId>-<modelId>`). */
  prefix: string;
  buildSpace: (space: SpatialNode, hasShape: ((id: number) => boolean) | null, cache: Map<number, Set<number>>, view: ElementRowView, dataStore: IfcDataStore) => void;
}

export function emitFlatStorey(s: FlatStorey): void {
  const view = overlayViewFor(s.overlay, s.modelId);
  const hasShape = makeShapeTest(s.dataStore, view, s.modelId, s.models, s.geometricIds, s.geometryReady);
  const root = effectiveSpatialProject(s.dataStore, view);
  const storeyNode = root ? indexSpatialNodes(root).get(s.storeyId) : undefined;
  const spaces = (storeyNode?.children ?? []).filter((c) => isSpaceLikeSpatialType(c.type));
  const other = `${s.prefix}-other`;
  if (!storeyNode || spaces.length === 0) {
    emitElementsWithOtherBucket(s.elements, s.modelId, s.models, s.dataStore, view, 1, s.expandedNodes, s.nodes, s.sortMode, hasShape, other);
    return;
  }
  const cache = new Map<number, Set<number>>();
  for (const space of spaces) s.buildSpace(space, hasShape, cache, view, s.dataStore);
  const rest = getSpatialNodeElements(storeyNode, s.dataStore, 'IfcBuildingStorey', cache, view);
  emitElementsWithOtherBucket(rest, s.modelId, s.models, s.dataStore, view, 1, s.expandedNodes, s.nodes, s.sortMode, hasShape, other);
}
