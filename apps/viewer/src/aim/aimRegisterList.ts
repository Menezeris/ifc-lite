/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-291 point 15, D-424: the lists of the viewer as the Database part of the host's register reads them. A list goes
 * nearly as it is kept, with the groups (rule-based Lenses), model tags and zones it names; only what holds in this
 * browser alone is changed: ids of elements to GlobalIds, ids of models to their names, zones from the render frame to
 * the axes of the file. The host turns them into views of the project and says what it has nothing like.
 */

import { IfcTypeEnumToString, type IfcTypeEnum } from '@ifc-lite/data';
import { federationFrameInfo, renderFrameWorldOffset, viewerToIfcAxes } from '@ifc-lite/geometry/world-frame';
import type { ColumnDefinition, ListDefinition } from '@ifc-lite/lists';
import type { Lens } from '@ifc-lite/lens';
import { resolveCapturedEntityScope, type CapturedEntityScope, type EvaluatorModel, type FilterGroup } from '@ifc-lite/rules';
import { evaluatorModelsFromState, isGroupingLens } from '@/lib/model-tags/evaluator-models';
import { zoneWorldCorners } from '@/lib/zones/geometry';
import type { Zone } from '@/lib/zones/types';
import type { ViewerState } from '@/store';

/** The host refuses more in one message. */
const MAX_LISTS = 200;
const MAX_DEFINITIONS = 200;
const MAX_GUIDS = 20_000;
const NAME_MAX = 200;

export interface RegisterList {
  name: string;
  classes: string[];
  groups: FilterGroup[];
  /** The elements the list was made for, by GlobalId. */
  guids?: string[];
  models?: { op: string; tagIds: string[] };
  /** Conditions that do not come over: unreadable here already, or on elements of a model that is not loaded. */
  unreadable: number;
  columns: { id: string; source: ColumnDefinition['source']; set?: string; name: string }[];
  sort?: { id: string; dir: 'asc' | 'desc' };
  by: string[];
  sums: string[];
}

export type RegisterDefinition =
  | { kind: 'grouping'; id: string; name: string; guids?: string[]; members: { name: string; groups: FilterGroup[] }[] }
  | { kind: 'model_tag'; id: string; name: string; color?: string; models: string[] }
  | {
      kind: 'zone_set'; id: string; name: string;
      /** In the axes of the file, metres, Z up. */
      zones: { id: string; name: string; color?: string; footprint: [number, number][]; bottom: number; top: number }[];
    };

export interface RegisterLists {
  lists: RegisterList[];
  definitions: RegisterDefinition[];
}

export type RegisterListsState = Pick<ViewerState,
  'models' | 'modelTags' | 'modelTagAssignments' | 'mutationViews' | 'savedLenses' | 'zoneSets' | 'geometryResult'>;

const short = (name: string) => name.slice(0, NAME_MAX);

/** GlobalIds of a scope; null when an element has none here (its model is not loaded) or there are too many to send. */
function guidsOf(ids: ReadonlyMap<string, Iterable<number>>, models: readonly EvaluatorModel[]): string[] | null {
  const guids = new Set<string>();
  for (const [modelId, expressIds] of ids) {
    const store = models.find((model) => model.id === modelId)?.store;
    for (const expressId of expressIds) {
      const guid = store?.entities.getGlobalId(expressId);
      if (!guid || guids.size === MAX_GUIDS) return null;
      guids.add(guid);
    }
  }
  return [...guids];
}

function capturedGuids(scope: CapturedEntityScope, models: readonly EvaluatorModel[]): string[] | null {
  try {
    return guidsOf(resolveCapturedEntityScope(scope, models), models);
  } catch (error) {
    // Its models are not loaded: the caller tells it, the list itself could not run either.
    console.warn('[AIM] a captured scope does not go to the register', error);
    return null;
  }
}

function registerListOf(def: ListDefinition, models: readonly EvaluatorModel[]): RegisterList {
  const scopes: (string[] | null)[] = [];
  if (def.expressIdsByModel) scopes.push(guidsOf(new Map(Object.entries(def.expressIdsByModel)), models));
  if (def.capturedScope) scopes.push(capturedGuids(def.capturedScope, models));
  const known = scopes.filter((guids) => guids !== null);
  const guids = known.length > 0 ? known.reduce((kept, other) => { const own = new Set(other); return kept.filter((guid) => own.has(guid)); }) : undefined;
  // A list made for certain elements does not read its classes.
  const classes = def.expressIdsByModel ? [] : [...new Set(def.entityTypes.map((type: IfcTypeEnum) => IfcTypeEnumToString(type)))].filter((name) => /^Ifc/.test(name));
  const { grouping, sortBy } = def;
  const by = grouping ? (grouping.columnIds?.length ? grouping.columnIds : [grouping.columnId]).filter(Boolean) : [];
  return {
    name: short(def.name), classes, groups: def.groups ?? [],
    ...(guids ? { guids } : {}),
    ...(def.modelTagScope ? { models: { op: def.modelTagScope.op, tagIds: [...def.modelTagScope.tagIds] } } : {}),
    unreadable: (def.unreadableConditions?.length ?? 0) + (def.legacyConditions?.length ?? 0) + scopes.length - known.length,
    columns: def.columns.map(({ id, source, psetName, propertyName }) => ({ id, source, ...(psetName ? { set: psetName } : {}), name: propertyName ?? '' })),
    ...(sortBy ? { sort: { id: sortBy.columnId, dir: sortBy.direction } } : {}),
    by, sums: [...(grouping?.sumColumnIds ?? [])],
  };
}

/** A Lens with named rules is a grouping; null when it holds only for elements of a model that is not loaded. */
function groupingOf(lens: Lens, models: readonly EvaluatorModel[]): RegisterDefinition | null {
  const guids = lens.capturedScope ? capturedGuids(lens.capturedScope, models) : undefined;
  if (guids === null) return null;
  const members = lens.rules.flatMap((rule) =>
    rule.enabled && !rule.unreadableLegacy && rule.groups ? [{ name: short(rule.name), groups: rule.groups }] : []);
  return { kind: 'grouping', id: lens.id, name: short(lens.name), ...(guids ? { guids } : {}), members };
}

const hex = (color: readonly number[]) => `#${color.slice(0, 3).map((part) => Math.round(Math.min(1, Math.max(0, part)) * 255).toString(16).padStart(2, '0')).join('')}`;

function zoneOf(zone: Zone, offset: { x: number; y: number; z: number }) {
  const corners = zoneWorldCorners(zone).map(([x, y, z]) => {
    const point = viewerToIfcAxes({ x, y, z });
    return { x: point.x + offset.x, y: point.y + offset.y, z: point.z + offset.z };
  });
  // The first half of the corners is the bottom face.
  const footprint = corners.slice(0, corners.length / 2).map(({ x, y }): [number, number] => [x, y]);
  return { id: zone.id, name: short(zone.name), ...(zone.color ? { color: hex(zone.color) } : {}), footprint, bottom: corners[0].z, top: corners[corners.length - 1].z };
}

function definitionsOf(state: RegisterListsState, models: readonly EvaluatorModel[]): RegisterDefinition[] {
  const offset = renderFrameWorldOffset(federationFrameInfo(state.models.values(), state.geometryResult));
  return [
    ...state.savedLenses.filter(isGroupingLens).flatMap((lens) => groupingOf(lens, models) ?? []),
    ...[...state.modelTags.values()].map((tag): RegisterDefinition => ({
      kind: 'model_tag', id: tag.id, name: short(tag.name), ...(tag.color ? { color: tag.color } : {}),
      models: [...state.models.values()].filter((model) => state.modelTagAssignments.get(model.id)?.has(tag.id)).map((model) => short(model.name)),
    })),
    ...state.zoneSets.filter((set) => set.zones.length > 0).map((set): RegisterDefinition => ({
      kind: 'zone_set', id: set.id, name: short(set.name), zones: set.zones.map((zone) => zoneOf(zone, offset)),
    })),
  ];
}

/** What the lists name, also through another group: a grouping by its name or id, a tag and zones by their id. */
function namedBy(lists: readonly RegisterList[], all: readonly RegisterDefinition[]): RegisterDefinition[] {
  const named = new Set<RegisterDefinition>();
  const look = (text: string) => {
    for (const item of all) {
      const isNamed = text.includes(JSON.stringify(item.id)) || (item.kind === 'grouping' && text.includes(JSON.stringify(item.name)));
      if (named.has(item) || !isNamed) continue;
      named.add(item);
      if (item.kind === 'grouping') look(JSON.stringify(item.members));
    }
  };
  look(JSON.stringify(lists));
  return [...named];
}

/** The lists for the host. `all` = with every group, tag and zone made in this browser, otherwise only what the lists name. */
export function registerListsOf(defs: readonly ListDefinition[], state: RegisterListsState, all: boolean): RegisterLists {
  const models = evaluatorModelsFromState(state);
  const lists = defs.slice(0, MAX_LISTS).map((def) => registerListOf(def, models));
  const definitions = definitionsOf(state, models);
  const named = namedBy(lists, definitions);
  const ready = new Set(state.savedLenses.filter((lens) => lens.builtin).map((lens) => lens.id));
  const own = all ? definitions.filter((item) => !ready.has(item.id)) : [];
  return { lists, definitions: [...new Set([...named, ...own])].slice(0, MAX_DEFINITIONS) };
}
