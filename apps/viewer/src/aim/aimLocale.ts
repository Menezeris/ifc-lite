/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM host language (AIM D-269): the platform has one language switch for the
 * shell, the AIM pages and this viewer. The host names its language twice:
 * `?lang=<tag>` on the frame URL (the start) and `SET_LOCALE` (a switch while
 * the viewer is open, so the model is not reloaded). Both go through the
 * viewer's own Settings -> Language choice (`getLocaleChoice`), so the choice
 * is remembered like a user pick and the latest request wins. A tag the viewer
 * has no catalogue for is ignored: the viewer keeps its current language.
 */
import { getLocaleChoice, type LocaleChoice } from '../i18n/locale-activation.js';
import { SOURCE } from './bridge-core.js';

export interface SetLocaleMessage {
  source: typeof SOURCE;
  type: 'SET_LOCALE';
  locale: string;
}

const TAG = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

export function isSetLocaleMessage(data: unknown): data is SetLocaleMessage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as { source?: unknown; type?: unknown; locale?: unknown };
  return msg.source === SOURCE && msg.type === 'SET_LOCALE' && typeof msg.locale === 'string' && TAG.test(msg.locale);
}

/** The catalogue tag for a host tag: `sk-SK` -> `sk`, `en-GB` -> `en`; null when the viewer has none. */
export function availableLocale(choice: Pick<LocaleChoice, 'available'>, tag: string): string | null {
  const lower = tag.toLowerCase();
  const exact = choice.available.find((l) => l.toLowerCase() === lower);
  if (exact) return exact;
  const base = lower.split('-')[0];
  return choice.available.find((l) => l.toLowerCase() === base) ?? null;
}

/**
 * Switch to the host's language. Resolves to the active locale, or null when
 * nothing changed (no choice installed yet, unknown tag, already active).
 */
export async function applyHostLocale(
  tag: string,
  choice: Pick<LocaleChoice, 'available' | 'chosen' | 'choose'> | null = getLocaleChoice(),
): Promise<string | null> {
  if (!choice || !TAG.test(tag)) return null;
  const locale = availableLocale(choice, tag);
  if (!locale) {
    console.warn(`[aim-bridge] The viewer has no "${tag}" catalogue; the language stays as it is.`);
    return null;
  }
  if (choice.chosen() === locale) return null;
  try {
    return await choice.choose(locale);
  } catch (error) {
    console.warn(`[aim-bridge] Could not switch the viewer to "${locale}".`, error);
    return null;
  }
}

/** `?lang=` of the frame URL, set by the AIM host. */
export function hostLocaleFromSearch(search: string): string | null {
  const tag = new URLSearchParams(search).get('lang');
  return tag && TAG.test(tag) ? tag : null;
}

/** A `SET_LOCALE` from the host: switch the language and report it handled (AIM D-269). */
export function handleSetLocale(data: unknown): boolean {
  if (!isSetLocaleMessage(data)) return false;
  void applyHostLocale(data.locale);
  return true;
}

/** The platform language on the frame URL (`?lang=`) at the start (AIM D-269). */
export function applyStartLocale(search: string): void {
  const tag = hostLocaleFromSearch(search);
  if (tag) void applyHostLocale(tag);
}
