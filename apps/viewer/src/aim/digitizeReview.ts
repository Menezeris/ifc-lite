/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Zoznam návrhov na kontrolu (AimDigitizeReviewList): čo návrh je a poradie v skupinách. */

import { reviewOrder, type DigitizeCandidate } from './digitizePlan.js';

/** Čo návrh je, v jednom riadku: miestnosť číslom a názvom, prvok triedou a označením. */
export function candidateText(c: DigitizeCandidate): string {
  if (c.kind === 'room') return [c.label, c.long_name].filter(Boolean).join(' ') || '?';
  const type = (c.ifc_type ?? '').replace(/^Ifc/, '');
  return [type, c.label].filter(Boolean).join(' ') || '?';
}

/** Návrhy strany na kontrolu: miestnosti, potom prvky, v každej skupine v poradí kontroly. */
export function reviewGroups(candidates: DigitizeCandidate[], page: number) {
  const order = reviewOrder(candidates, page);
  return { rooms: order.filter((c) => c.kind === 'room'), elements: order.filter((c) => c.kind === 'element') };
}
