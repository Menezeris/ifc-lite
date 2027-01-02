/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Tab selects the whole a picked part belongs to (AIM D-525), as in Revit: a click takes the smallest part, Tab its
 * assembly, then its systems, then the part again; Shift+Tab the other way. The whole is the one selected element (its
 * properties, one GUID for the host), its parts only light up. The camera stays. 2D paints the same selection.
 */

import { isPressableTarget } from '../lib/keyboard-event.js';
import { stringToEntityRef } from '../store/entity-ref.js';
import { fromGlobalIdFromModels, toGlobalIdFromModels } from '../store/globalId.js';
import { useViewerStore } from '../store/index.js';
import type { EntityRef } from '../store/types.js';
import { nextStep, partsOfWhole, wholeSteps, type WholeGraph } from './wholeOf.js';

/** The part the last step started from: Shift+Tab and the full circle return to it. */
let start: { part: EntityRef; now: EntityRef } | null = null;

const same = (a: EntityRef, b: EntityRef) => a.modelId === b.modelId && a.expressId === b.expressId;

type State = ReturnType<typeof useViewerStore.getState>;

function read(modelId: string, state = useViewerStore.getState()): { graph: WholeGraph; typeOf: (id: number) => string } | null {
  const store = state.models.get(modelId)?.ifcDataStore ?? (state.models.size === 0 ? state.ifcDataStore : null);
  return store?.relationships ? { graph: store.relationships, typeOf: (id) => store.entities.getTypeName(id) || '' } : null;
}

/** Selects `ref` alone and lights what it is made of; without parts it is a plain click. Returns what it is drawn by. */
export function selectWithParts(ref: EntityRef): EntityRef[] {
  const state = useViewerStore.getState();
  const model = read(ref.modelId);
  const toGlobal = (id: number) => toGlobalIdFromModels(state.models, ref.modelId, id);
  const own = toGlobal(ref.expressId);
  const members = model ? partsOfWhole(model.graph, model.typeOf, ref.expressId) : [];
  const parts = members.map(toGlobal);
  // The whole last, so it stays the primary one; the set of entities stays empty as after a click: one thing is selected.
  useViewerStore.setState((s) => ({
    selectedEntitiesSet: new Set<string>(),
    selectedEntityIds: new Set(parts.length > 0 ? [...parts, own] : []),
    selectionRevision: s.selectionRevision + 1,
  }));
  state.setSelectedEntityId(own);
  state.setSelectedEntity(ref);
  return members.length > 0 ? members.map((expressId) => ({ modelId: ref.modelId, expressId })) : [ref];
}

/**
 * What is selected, as global ids: the parts a selected whole is drawn by are lit in `selectedEntityIds`, yet they are not
 * selected (Samuel 2 Jan: the panel listed 38 elements instead of the one curtain wall). A part picked on its own stays.
 */
export function selectedGlobalIds(state: Pick<State, 'models' | 'ifcDataStore' | 'selectedEntityId' | 'selectedEntityIds' | 'selectedEntitiesSet'>): number[] {
  const { models, selectedEntityId: primary, selectedEntityIds: lit } = state;
  if (lit.size === 0) return primary === null ? [] : [primary];
  const refs = [...state.selectedEntitiesSet].map(stringToEntityRef);
  const picked = refs.length > 0 ? refs.map((ref) => toGlobalIdFromModels(models, ref.modelId, ref.expressId))
    : primary !== null && lit.has(primary) ? [primary] : [];
  const drawnBy = new Set<number>();
  for (const id of picked) {
    const ref = fromGlobalIdFromModels(models, id);
    const model = ref && read(ref.modelId, state as State);
    if (model) for (const part of partsOfWhole(model.graph, model.typeOf, ref.expressId)) drawnBy.add(toGlobalIdFromModels(models, ref.modelId, part));
  }
  return [...new Set([...picked, ...[...lit].filter((id) => !drawnBy.has(id))])];
}

/** Where the next step from the current selection leads; null = several elements, nothing, or nothing above. */
export function wholeStep(back = false): { ref: EntityRef; part: EntityRef } | null {
  const { selectedEntity, selectedEntitiesSet } = useViewerStore.getState();
  if (!selectedEntity || selectedEntitiesSet.size > 1) return null;
  const part = start && same(start.now, selectedEntity) ? start.part : selectedEntity;
  const model = read(part.modelId);
  if (!model) return null;
  const next = nextStep(wholeSteps(model.graph, model.typeOf, part.expressId), selectedEntity.expressId, back);
  return next === null ? null : { ref: { modelId: part.modelId, expressId: next }, part };
}

/** One step up (or back); returns what the whole is drawn by, null = there is no step. */
export function selectWhole(back = false): EntityRef[] | null {
  const step = wholeStep(back);
  if (!step) return null;
  start = { part: step.part, now: step.ref };
  return selectWithParts(step.ref);
}

/** The nearest whole above `ref`, for a command of the host: no circle, null when nothing is above. */
export function selectWholeOf(ref: EntityRef): EntityRef[] | null {
  const model = read(ref.modelId);
  const next = model ? wholeSteps(model.graph, model.typeOf, ref.expressId)[1] : undefined;
  if (next === undefined) return null;
  const now = { modelId: ref.modelId, expressId: next };
  start = { part: ref, now };
  return selectWithParts(now);
}

/**
 * Tab belongs to the view only while an element is selected and no control has the focus: in a panel, a form or a
 * toolbar it still moves the focus. An element with nothing above it keeps the focus in the view as well.
 */
export function tabSelectsWhole(event: KeyboardEvent): boolean {
  const { selectedEntity, activeTool } = useViewerStore.getState();
  if (!selectedEntity || activeTool !== 'select' || !inView(event)) return false;
  selectWhole(event.shiftKey);
  return true;
}

function inView(event: KeyboardEvent): boolean {
  const at = event.target as HTMLElement | null;
  return !isPressableTarget(event) && (!at?.tagName || ['BODY', 'HTML', 'CANVAS'].includes(at.tagName));
}
