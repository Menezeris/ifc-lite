/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Values of the floor plan that the host sends too (AIM D-477, D-488); no imports, the bridge checks messages with it. */

/** `clean` = dark cut walls on white paper, `model` = the model in its colours from above. */
export type PlanLook = 'clean' | 'model';
export const PLAN_LOOKS: readonly PlanLook[] = ['clean', 'model'];

/** Height of the cut above the floor, m. Standard: one metre (Samuel, 1 Jan). */
export const PLAN_CUT = { min: 0.1, max: 5, step: 0.1, standard: 1 } as const;
export const isPlanCut = (v: unknown): v is number => typeof v === 'number' && v >= PLAN_CUT.min && v <= PLAN_CUT.max;
/** A height a person typed or stepped to, in centimetre steps inside the limits; null = not a number. */
export function toPlanCut(v: number): number | null {
  return Number.isFinite(v) ? Math.round(Math.min(PLAN_CUT.max, Math.max(PLAN_CUT.min, v)) * 100) / 100 : null;
}
