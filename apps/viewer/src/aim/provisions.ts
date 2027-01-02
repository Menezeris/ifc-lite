/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The provisions for voids the drawing agent proposes (AIM D-411), IfcVirtualElement in the model. They are elements like any other (AIM D-444,
 * Samuel 28 Dec: "je to prvok ako kazdy iny"), so there is no button for them: the class menu, the eye of their row in the model tree and the search
 * show and hide them. Their class is off when the viewer starts, so no box covers the model. Showing one provision (a question of the check) lends the
 * class: it is on while the shown elements have one, and off again with the next elements that have none.
 */

import { useViewerStore } from '../store/index.js';
import { gatesToReveal } from './frame-gates.js';
import type { TreeNode } from '../components/viewer/hierarchy/types.js';
import { TYPE_VISIBILITY_STORAGE_KEYS } from '../store/constants.js';

let lent = false;
/** Rooms and zones switched on by a command, not by a person: "show all" puts the scene back as it was, so they go off (AIM D-497). */
const lentRooms = new Set<'spaces' | 'spatialZones'>();
// switched off by hand while lent: what the person switches on next is theirs
useViewerStore.subscribe((s) => { 
  if (lent && !s.typeVisibility.virtualElements) lent = false;
  for (const key of lentRooms) if (!s.typeVisibility[key]) lentRooms.delete(key);
});

/** Shows the hidden classes the elements to be shown belong to, for this session only. */
export function revealTypes(types: readonly string[]): void {
  const { typeVisibility } = useViewerStore.getState();
  const next = { ...typeVisibility };
  for (const key of gatesToReveal(types, typeVisibility)) next[key] = true;
  const lend = next.virtualElements && !typeVisibility.virtualElements;
  if (!lend && lent && types.length > 0 && !types.some((t) => t.toUpperCase() === 'IFCVIRTUALELEMENT')) {
    next.virtualElements = false;
    lent = false;
  }
  if (Object.keys(next).some((k) => next[k as keyof typeof next] !== typeVisibility[k as keyof typeof next])) useViewerStore.setState({ typeVisibility: next });
  if (lend) lent = true;
  for (const key of ['spaces', 'spatialZones'] as const) if (next[key] && !typeVisibility[key]) lentRooms.add(key);
}

/** "Show all" after a command that switched the rooms or the zones on. What a person switched in between is theirs. */
export function returnLentRooms(): void {
  if (lentRooms.size === 0) return;
  const off = Object.fromEntries([...lentRooms].map((key) => [key, false]));
  lentRooms.clear();
  useViewerStore.setState((s) => ({ typeVisibility: { ...s.typeVisibility, ...off } }));
}

/** The class by the hand of a person: it stays until they switch it off. */
export function showProvisions(on: boolean): void {
  lent = false;
  useViewerStore.setState((s) => ({ typeVisibility: { ...s.typeVisibility, virtualElements: on } }));
}

/** Off at the start of the viewer, whatever an earlier visit left in the browser: opening the next model reads the stored choice again. */
export function provisionsStartOff(): void {
  try { localStorage.removeItem(TYPE_VISIBILITY_STORAGE_KEYS.virtualElements); } catch { /* storage refused: nothing is stored either */ }
  showProvisions(false);
}

/** A row of the model tree that stands for provisions only: one of them, or their class. */
export const isProvisionRow = (node: Pick<TreeNode, 'type' | 'ifcType'>): boolean =>
  (node.type === 'element' || node.type === 'type-group' || node.type === 'group-member') && node.ifcType?.toUpperCase() === 'IFCVIRTUALELEMENT';

/** What the row says while the class is off: hidden, and its eye shows it. */
export function provisionAppearance<T extends { nodeHidden: boolean; visibilityAction: 'show' | 'hide' }>(node: Pick<TreeNode, 'type' | 'ifcType'>, appearance: T, classOn: boolean): T {
  return classOn || !isProvisionRow(node) ? appearance : { ...appearance, nodeHidden: true, visibilityAction: 'show' };
}

/** The eye or Isolate on such a row switches the class on first; true when it did. */
export function revealProvisionRow(node: Pick<TreeNode, 'type' | 'ifcType'>): boolean {
  if (useViewerStore.getState().typeVisibility.virtualElements || !isProvisionRow(node)) return false;
  showProvisions(true);
  return true;
}
