/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Lišta záložiek (AIM D-132, #240): ktoré záložky sa zmestia a ktoré idú do
 * rozbaľovacieho zoznamu na konci lišty (ako v prehliadači alebo Revite).
 * Čistá funkcia bez DOM; šírky dodá lišta z `ResizeObserver`.
 *
 * Pravidlá: keď sa zmestia všetky, zoznam sa nekreslí. Inak sa viditeľné miesta
 * (po odpočítaní tlačidla zoznamu) plnia v poradí: 3D (vždy pripnutá prvá),
 * aktívna, záložka vedľa, potom ostatné podľa poradia na lište. Viditeľné
 * záložky ostávajú v pôvodnom poradí; aktívna sa teda do viditeľnej časti
 * dostane sama, bez zmeny poradia v `view_state.tabs`.
 */

export interface FitInput {
  /** Id záložiek v poradí na lište (prvá je 3D). */
  ids: readonly string[];
  activeId: string;
  besideId: string | null;
  /** Šírka jedného miesta záložky v px (menovka je orezaná na túto šírku). */
  slotWidth: number;
  /** Šírky jednotlivých záložiek v poradí `ids` (záložka dokumentu je široká podľa názvu); chýba = `slotWidth`. */
  slotWidths?: readonly number[];
  /** Šírka tlačidla zoznamu v px. */
  moreWidth: number;
  /** Šírka lišty určená na záložky v px. */
  available: number;
}

export interface FitResult {
  visible: string[];
  hidden: string[];
}

export function fitTabs({ ids, activeId, besideId, slotWidth, slotWidths, moreWidth, available }: FitInput): FitResult {
  const slot = Math.max(1, slotWidth);
  const width = new Map(ids.map((id, i) => [id, Math.max(1, slotWidths?.[i] ?? slot)]));
  const total = ids.reduce((sum, id) => sum + (width.get(id) ?? slot), 0);
  if (total <= available) return { visible: [...ids], hidden: [] };

  // Aspoň jedno miesto (3D), aj keď je lišta užšia než tlačidlo.
  const room = available - moreWidth;
  const priority = [ids[0], activeId, besideId, ...ids].filter((id): id is string => id !== null && ids.includes(id));
  const keep = new Set<string>();
  let used = 0;
  for (const id of priority) {
    if (keep.has(id)) continue;
    const w = width.get(id) ?? slot;
    if (keep.size > 0 && used + w > room) {
      // Rovnaké šírky: ďalšia sa nezmestí ani jedna (pôvodné správanie); rôzne: skúsi sa ešte užšia.
      if (!slotWidths) break;
      continue;
    }
    keep.add(id);
    used += w;
  }
  return { visible: ids.filter((id) => keep.has(id)), hidden: ids.filter((id) => !keep.has(id)) };
}

/** Najužšia a najširšia záložka dokumentu v px (Samuel 16 Dec: celý názov má byť čitateľný). */
export const DOC_TAB_MIN_PX = 128;
export const DOC_TAB_MAX_PX = 320;
/** Priemerná šírka znaku menovky `text-2xs` a miesto ikony, okrajov, krížika a jedného tlačidla akcie v px. */
const CHAR_PX = 6;
const CHROME_PX = 56;
const ACTION_PX = 22;

/** Šírka záložky dokumentu podľa dĺžky názvu a počtu tlačidiel akcií pred krížikom. */
export function docTabWidth(label: string, actions = 0): number {
  const w = Math.ceil(label.length * CHAR_PX + CHROME_PX + actions * ACTION_PX);
  return Math.min(DOC_TAB_MAX_PX, Math.max(DOC_TAB_MIN_PX, w));
}
