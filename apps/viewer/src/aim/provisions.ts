/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The layer "Návrh prestupov" (AIM D-411): the provisions for voids the drawing agent proposes, IfcVirtualElement in the model. It is off when the
 * viewer starts and a person switches it on. Showing one provision (a question of the check) lends the layer: it is on while the shown elements have
 * one, and off again with the next elements that have none. None of it is stored, so one shown provision does not switch the layer on for good.
 */

import { useViewerStore } from '../store/index.js';
import { gatesToReveal } from './frame-gates.js';

let lent = false;

/** Shows the hidden classes the elements to be shown belong to, for this session only. */
export function revealTypes(types: readonly string[]): void {
  const { typeVisibility } = useViewerStore.getState();
  const next = { ...typeVisibility };
  for (const key of gatesToReveal(types, typeVisibility)) next[key] = true;
  if (next.virtualElements && !typeVisibility.virtualElements) lent = true;
  else if (lent && types.length > 0 && !types.some((t) => t.toUpperCase() === 'IFCVIRTUALELEMENT')) {
    next.virtualElements = false;
    lent = false;
  }
  if (Object.keys(next).some((k) => next[k as keyof typeof next] !== typeVisibility[k as keyof typeof next])) useViewerStore.setState({ typeVisibility: next });
}

/** The layer by the hand of a person: it stays until they switch it off. */
export function showProvisions(on: boolean): void {
  lent = false;
  useViewerStore.setState((s) => ({ typeVisibility: { ...s.typeVisibility, virtualElements: on } }));
}

/** A loaded model has provisions, so there is a layer to switch. */
export function hasProvisions(state: Pick<ReturnType<typeof useViewerStore.getState>, 'models' | 'ifcDataStore'>): boolean {
  return [state.ifcDataStore, ...[...state.models.values()].map((m) => m.ifcDataStore)].some((s) => (s?.entityIndex?.byType?.get('IFCVIRTUALELEMENT')?.length ?? 0) > 0);
}
