/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What the viewer knows of an element for the host's Properties (AIM D-515), answered to `ELEMENT_TOOL {tool: 'read'}`:
 * the values of its file in the shape of the host's own database, for a model the database does not have (a draft of the
 * drawing agent waits for its check, a version is only just being read), and the check its model waits for.
 */

import {
  extractClassificationsOnDemand, extractEntityAttributesOnDemand, extractGeoreferencingOnDemand, extractMaterialsOnDemand, extractPropertiesOnDemand,
  extractQuantitiesOnDemand, extractTypePropertiesOnDemand, extractTypeQuantitiesOnDemand, ProjectUnits,
  type IfcDataStore, type MaterialInfo,
} from '@ifc-lite/parser';
import { RelationshipType } from '@ifc-lite/data';
import { currentProjectUnitContext } from '@/lib/units/current-project-unit-context';
import { getIfcLengthUnitScale } from '@/lib/geo/effective-georef';
import { sharedEffectivePhysicalEntityIds } from '@/lib/physical-objects';
import type { FederatedModel } from '@/store/types';
import { resolveMeasureDisplay, resolveQuantityDisplay } from '@/lib/units/display';
import { useViewerStore } from '../store/index.js';
import { isPassportLabel } from './AimStoreyElevation';
import { waitingOf } from './aimModelCheck.js';
import { guidForEntity } from './bridge-core.js';
import { resolveGuids } from './bridge-protocol.js';
import { modelKey } from './storeyTreeFlat.js';

type Value = string | number | boolean | null;
type Sets = Record<string, Record<string, Value>>;
type Units = Record<string, Record<string, string>>;

const plain = (v: unknown): Value => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  return Array.isArray(v) ? v.map(plain).filter((x) => x !== null).join(', ') : String(v);
};
/** A derived unit written out in base units, as people read it. */
const NAMED_UNITS: Readonly<Record<string, string>> = { 'kg/(K·s³)': 'W/(m²·K)', 'kg·m/(K·s³)': 'W/(m·K)' };
const text = (v: string | undefined): string | null => v?.trim() || null;

type Pset = { name: string; properties: ReadonlyArray<{ name: string; value: unknown; dataType?: string; unit?: string }> };
type Qset = ReturnType<typeof extractQuantitiesOnDemand>[number];

function psetsOf(sets: readonly Pset[], project: ProjectUnits, units: Units): Sets {
  const out: Sets = {};
  for (const set of sets) {
    for (const p of set.properties) {
      (out[set.name] ??= {})[p.name] = plain(p.value);
      const unit = p.unit ?? resolveMeasureDisplay(p.value, p.dataType, project, {}).unit;
      if (unit && !unit.startsWith('#')) (units[set.name] ??= {})[p.name] = NAMED_UNITS[unit] ?? unit;
    }
  }
  return out;
}

function qsetsOf(sets: readonly Qset[], project: ProjectUnits, units: Units): Sets {
  const out: Sets = {};
  for (const set of sets) {
    for (const q of set.quantities) {
      (out[set.name] ??= {})[q.name] = plain(q.value);
      const { unit } = resolveQuantityDisplay(q.value, q.type, project, {}, q);
      if (unit) (units[set.name] ??= {})[q.name] = unit;
    }
  }
  return out;
}

/** In the host's database a thickness is in millimetres; the parser gives metres. */
function materialOf(m: MaterialInfo | null) {
  if (!m || m.unresolved) return [];
  const item = (x: { materialName?: string; name?: string; thickness?: number; fraction?: number; category?: string; materialCategory?: string }) => ({
    ...(x.materialName ?? x.name ? { name: x.materialName ?? x.name } : {}),
    ...(x.thickness !== undefined ? { thickness: Math.round(x.thickness * 1e6) / 1e3 } : {}),
    ...(x.fraction !== undefined ? { fraction: x.fraction } : {}),
    ...(x.category ?? x.materialCategory ? { category: x.category ?? x.materialCategory } : {}),
  });
  const items = [...(m.layers ?? []), ...(m.profiles ?? []), ...(m.constituents ?? []), ...(m.materials ?? [])].map(item);
  return [{ kind: `Ifc${m.type}`, own: true, name: m.name ?? null, items }];
}

/** The element as the host's database would say it; the relations and records are only in the database. */
function nodeOf(store: IfcDataStore, modelId: string, expressId: number, guid: string, model: string) {
  const view = useViewerStore.getState().getMutationView(modelId) ?? undefined;
  const units: Units = {};
  const project = currentProjectUnitContext(store, view).value ?? ProjectUnits.empty();
  const attributes = extractEntityAttributesOnDemand(store, expressId);
  // the file's own values: a change made in the viewer comes to the host on its own (MODEL_EDITS)
  const properties = psetsOf(extractPropertiesOnDemand(store, expressId), project, units);
  const type = extractTypePropertiesOnDemand(store, expressId);
  const typeProperties = psetsOf(type?.properties ?? [], project, units);
  const quantities = qsetsOf(extractQuantitiesOnDemand(store, expressId), project, units);
  const typeQuantities = qsetsOf(extractTypeQuantitiesOnDemand(store, expressId)?.quantities ?? [], project, units);
  // a type without property sets has a name too
  const typeId = store.relationships?.getRelated(expressId, RelationshipType.DefinesByType, 'inverse')[0];
  const storeyId = store.spatialHierarchy?.elementToStorey.get(expressId);
  return {
    id: '', objectType: 'asset', ref: text(attributes.tag), name: text(attributes.name) ?? text(attributes.longName),
    ifcClass: store.entities.getTypeName(expressId) || null, predefinedType: null, userDefinedType: text(attributes.objectType),
    typeName: text(typeId === undefined ? undefined : store.entities.getName(typeId)) ?? text(type?.typeName), guid, properties, typeProperties, values: [], documents: 0, relations: [],
    facts: {
      model, revision: 0, schema: store.schemaVersion,
      attributes: { Name: text(attributes.name), LongName: text(attributes.longName), Description: text(attributes.description), ObjectType: text(attributes.objectType), Tag: text(attributes.tag), GlobalId: guid },
      units, position: null,
      storey: storeyId ? { name: store.entities.getName(storeyId), elevation: store.spatialHierarchy?.storeyElevations.get(storeyId) ?? null } : null,
      quantities, type_quantities: typeQuantities,
      materials: materialOf(extractMaterialsOnDemand(store, expressId)),
      classifications: extractClassificationsOnDemand(store, expressId).map((c) => ({ code: c.identification ?? c.name ?? '', name: c.name ?? null, description: c.description ?? null, own: true })),
      documents: [],
    },
  };
}

/** The file of the model and where it stands on the map, in metres of its coordinate system. */
function cardOf(model: FederatedModel, store: IfcDataStore) {
  const s = useViewerStore.getState();
  const project = store.spatialHierarchy?.project.expressId;
  const unit = getIfcLengthUnitScale(store);
  const found = extractGeoreferencingOnDemand(store);
  const at = found?.hasGeoreference ? found.mapConversion : undefined;
  const metres = found?.projectedCRS?.mapUnitScale ?? unit;
  return {
    file: model.name, size: model.fileSize, schema: store.schemaVersion, unit,
    elements: sharedEffectivePhysicalEntityIds(store, s.getMutationView(model.id), s.mutationVersion).size,
    project: project === undefined ? null : text(store.entities.getName(project)),
    place: at
      ? {
          crs: text(found?.projectedCRS?.name), datum: text(found?.projectedCRS?.verticalDatum),
          eastings: at.eastings * metres, northings: at.northings * metres, height: at.orthogonalHeight * metres,
          // of the model's X from map east, counter clockwise
          rotation: (Math.atan2(at.xAxisOrdinate ?? 0, at.xAxisAbscissa ?? 1) * 180) / Math.PI,
        }
      : null,
  };
}

/** The answer of `read`; with more elements only what is about all of them. */
export function readElements(guids: readonly string[]) {
  const { models } = useViewerStore.getState();
  const refs = resolveGuids(models, guids);
  const [first] = refs;
  const model = first && models.get(first.modelId);
  if (!first || !model) return { guids, node: null, model: null, check: null, passport: false };
  const found = refs.map((r) => ({ modelId: r.modelId, found: waitingOf(r.modelId) })).find((x) => x.found);
  const code = modelKey(model.name).replace(/\.ifc$/iu, '');
  const store = model.ifcDataStore as IfcDataStore | null;
  return {
    guids,
    node: refs.length === 1 && guids.length === 1 && store ? nodeOf(store, first.modelId, first.expressId, guids[0]!, code) : null,
    model: guids.length === 1 && store ? cardOf(model, store) : null,
    check: found?.found
      ? {
          package: found.found.waiting.package_id, run: found.found.waiting.id, corrected: found.found.corrected, edit: found.found.waiting.can.edit,
          // of a selection over more models only the elements of the one that waits
          guids: refs.filter((r) => r.modelId === found.modelId).map((r) => guidForEntity(models, r)).filter((g) => g !== undefined).slice(0, 200),
        }
      : null,
    passport: isPassportLabel(modelKey(model.name)),
  };
}
