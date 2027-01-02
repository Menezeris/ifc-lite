/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What a part belongs to (AIM D-525): the steps Tab goes through from a picked element. Pure, over the relationships of
 * the loaded file: first the assemblies above it (`IfcRelAggregates`: member -> curtain wall, flight -> stair), then the
 * systems it is assigned to (`IfcRelAssignsToGroup`: duct -> distribution system). Storeys and rooms are places, zones and
 * plain groups are lists, neither is a whole made of parts.
 */

import { RelationshipType, collectAggregatedDescendants } from '@ifc-lite/data';

export interface WholeGraph {
  getRelated(id: number, type: RelationshipType, direction: 'forward' | 'inverse'): number[];
}

const PLACES = /^Ifc(Project|ProjectLibrary|Site|Building|BuildingStorey|Space|SpatialZone|Facility|FacilityPart\w*|Bridge|BridgePart|Road|RoadPart|Railway|RailwayPart|MarineFacility|MarinePart|ExternalSpatialElement)$/i;
const SYSTEMS = /^Ifc(System|DistributionSystem|DistributionCircuit|BuiltSystem|BuildingSystem)$/i;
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
  for (const member of steps.slice()) {
    for (const group of graph.getRelated(member, RelationshipType.AssignsToGroup, 'inverse')) {
      if (SYSTEMS.test(typeOf(group)) && !steps.includes(group)) steps.push(group);
    }
  }
  return steps;
}

/** The elements a whole is drawn by: its parts, for a system its members with their parts. Ports have no shape. */
export function partsOfWhole(graph: WholeGraph, typeOf: (id: number) => string, id: number): number[] {
  const parts = new Set(collectAggregatedDescendants(graph, id));
  if (SYSTEMS.test(typeOf(id))) {
    for (const member of graph.getRelated(id, RelationshipType.AssignsToGroup, 'forward')) {
      if (isPort(typeOf(member))) continue;
      parts.add(member);
      for (const part of collectAggregatedDescendants(graph, member)) parts.add(part);
    }
  }
  parts.delete(id);
  return [...parts].filter((part) => !isPort(typeOf(part)));
}

/** The next step of the circle, `back` the other way; null when there is nothing above the element. */
export function nextStep(steps: readonly number[], at: number, back: boolean): number | null {
  if (steps.length < 2) return null;
  const index = Math.max(0, steps.indexOf(at));
  return steps[(index + (back ? steps.length - 1 : 1)) % steps.length];
}
