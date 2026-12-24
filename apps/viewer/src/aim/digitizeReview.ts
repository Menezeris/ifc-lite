/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Zoznam návrhov na kontrolu (AimDigitizeReviewList): čo návrh je a poradie v skupinách. */

import type { TranslationKey } from '@/i18n';
import { reviewOrder, type DigitizeCandidate } from './digitizePlan.js';
import { ifcClassName } from './ifcClassName.js';

/** Čo návrh je, v jednom riadku: miestnosť číslom a názvom, prvok triedou a označením. */
export function candidateText(c: DigitizeCandidate, t?: (key: TranslationKey) => string): string {
  if (c.kind === 'room') return [c.label, c.long_name].filter(Boolean).join(' ') || '?';
  const type = ifcClassName(c.ifc_type, t);
  return [type, c.label].filter(Boolean).join(' ') || '?';
}

const VERDICTS = ['wrong', 'unsure', 'missing'] as const;
const ISSUES = ['not_in_drawing', 'wrong_place', 'wrong_size', 'wrong_type', 'wrong_label', 'two_in_one', 'other'] as const;

/**
 * Dôvod kontroly AI pri návrhu (AIM D-292, Samuel 21 Dec): "Kontrola AI: chybné - nie je vo výkrese (poznámka)", aby
 * človek pred Potvrdiť videl, prečo AI návrhu neverí. `null`, keď kontrola návrh neoznačila.
 */
export function checkReason(c: DigitizeCandidate, t: (key: TranslationKey) => string): string | null {
  const k = c.ai_check;
  if (!k || !(VERDICTS as readonly string[]).includes(k.verdict)) return null;
  const parts = [t(`aimFork.digitize.check.${k.verdict}` as TranslationKey)];
  if (k.issue && (ISSUES as readonly string[]).includes(k.issue)) parts.push(t(`aimFork.digitize.check.issue.${k.issue}` as TranslationKey));
  const note = (k.note ?? '').trim();
  return parts.join(' - ') + (note ? ` (${note})` : '');
}

/** Návrhy strany na kontrolu: miestnosti, potom prvky, v každej skupine v poradí kontroly. */
export function reviewGroups(candidates: DigitizeCandidate[], page: number) {
  const order = reviewOrder(candidates, page);
  return { rooms: order.filter((c) => c.kind === 'room'), elements: order.filter((c) => c.kind === 'element') };
}

/**
 * Skupiny prvkov na potvrdenie naraz (AIM D-292 krok 7): rovnaká trieda a rovnaké označenie (všetky dvere DD02), v
 * poradí, v akom prvý z nich prišiel na rad. Človek skontroluje jeden-dva a potvrdí celú skupinu.
 */
export function elementGroups(elements: DigitizeCandidate[]): Array<{ key: string; text: string; items: DigitizeCandidate[] }> {
  const out = new Map<string, { key: string; text: string; items: DigitizeCandidate[] }>();
  for (const c of elements) {
    const key = `${c.ifc_type ?? ''}|${c.label ?? ''}`;
    if (!out.has(key)) out.set(key, { key, text: candidateText(c), items: [] });
    out.get(key)!.items.push(c);
  }
  return [...out.values()];
}
