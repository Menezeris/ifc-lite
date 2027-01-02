/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What a part belongs to (AIM D-525): the steps Tab goes through from a picked element. Pure, over the relationships of
 * the loaded file, one rule whatever the class: first what it is a part of (`IfcRelAggregates`, `IfcRelNests`: member ->
 * curtain wall, flight -> stair), then every group it is assigned to (`IfcRelAssignsToGroup`: system, zone, plain group)
 * and the groups of those groups. Storeys and the other places of the spatial structure are where a part is, not a whole.
 */

import { RelationshipType, collectAggregatedDescendants } from '@ifc-lite/data';

export interface WholeGraph {
  getRelated(id: number, type: RelationshipType, direction: 'forward' | 'inverse'): number[];
}

const PLACES = /^Ifc(Project|ProjectLibrary|Site|Building|BuildingStorey|Space|SpatialZone|Facility|FacilityPart\w*|Bridge|BridgePart|Road|RoadPart|Railway|RailwayPart|MarineFacility|MarinePart|ExternalSpatialElement)$/i;
const isPort = (type: string) => /^Ifc(Distribution)?Port$/i.test(type);

/** The element itself, then each whole above it, the nearest first. */
export function wholeSteps(graph: WholeGraph, typeOf: (id: number) => string, id: number): number[] {
  const steps = [id];
  for (let at = id; ;) {
    const parent = graph.getRelated(at, RelationshipType.Aggregates, 'inverse')[0];
    if (parent === undefined || steps.includes(parent) || PLACES.test(typeOf(parent))) break;
    steps.push(parent);
    at = parent;
  }
  // `steps` grows while it is read: the groups of an assembly and the group of a group follow in turn.
  for (const member of steps) {
    for (const group of graph.getRelated(member, RelationshipType.AssignsToGroup, 'inverse')) {
      if (!steps.includes(group)) steps.push(group);
    }
  }
  return steps;
}

/** The elements a whole is drawn by: its parts, for a group its members with theirs. Ports and inner groups have no shape. */
export function partsOfWhole(graph: WholeGraph, typeOf: (id: number) => string, id: number): number[] {
  const parts = new Set<number>();
  const seen = new Set([id]);
  for (const at of seen) {
    const members = graph.getRelated(at, RelationshipType.AssignsToGroup, 'forward');
    for (const part of [...collectAggregatedDescendants(graph, at), ...members]) {
      if (!isPort(typeOf(part))) seen.add(part);
    }
    if (at !== id && members.length === 0) parts.add(at);
  }
  return [...parts];
}

/** The next step of the circle, `back` the other way; null when there is nothing above the element. */
export function nextStep(steps: readonly number[], at: number, back: boolean): number | null {
  if (steps.length < 2) return null;
  const index = Math.max(0, steps.indexOf(at));
  return steps[(index + (back ? steps.length - 1 : 1)) % steps.length];
}
