/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * PDF podklady v 3D zapnúť / vypnúť (AIM D-133 doplnok, #170). Je to stav viewera
 * a nezapisuje sa nikam: `visible` v `_georef` (oko pri výkrese v paneli Underlays)
 * sa ukladá do DB a skrýva podklad aj v 2D paneli pôdorysu, toto skrýva len plochu
 * podkladu v 3D plátne. Kalibrácia, ghost náhľad počas kalibrácie a zamknutý
 * pôdorysný pohľad (kamera zhora, `underlayViewLocked`) ostávajú, lebo to je 2D.
 * Hook `useDrawingUnderlay` číta `hidden` a pre uložené podklady prepíše `visible`.
 * `overrides` (AIM #323, #325) sú prepisy jednotlivých podkladov v 3D (viditeľnosť, priehľadnosť)
 * z chatu alebo z uloženého pohľadu, tiež bez zápisu kalibrácie (`underlaysPlan.ts`). Pri štarte je
 * každý podklad v 3D vypnutý bez ohľadu na uložené `visible`; zapína ho len prepis (oko v paneli,
 * chat, uložený pohľad), takže sa PDF sťahuje a rasterizuje až pri prvom zapnutí.
 */

import { create } from 'zustand';
import type { UnderlayOverrides } from './underlaysPlan.js';

interface AimUnderlays3dStore {
  /** true = uložené podklady sa v 3D nekreslia. Po obnove stránky true (vypnuté). */
  hidden: boolean;
  /** Prepisy podkladov v 3D podľa id výkresu; chýba = podľa kalibrácie. */
  overrides: UnderlayOverrides;
  setShown: (show: boolean) => void;
  setOverrides: (overrides: UnderlayOverrides) => void;
  /** Oko v paneli Underlays: zapne alebo vypne jeden podklad v 3D (prepis relácie, bez zápisu do DB). */
  setUnderlayOn: (id: string, on: boolean) => void;
  /** Všetky podklady naraz (AIM D-303: kostra budovy = všetky výkresy na svojich podlažiach). */
  setUnderlaysOn: (ids: readonly string[], on: boolean) => void;
}

const NO_OVERRIDES: UnderlayOverrides = {};

export const useAimUnderlays3d = create<AimUnderlays3dStore>((set) => ({
  // After a page reload the underlays are off: the PDFs are neither fetched nor rasterized at
  // startup, they turn on with the switch or set_view_mode underlays_3d=true
  hidden: true,
  overrides: NO_OVERRIDES,
  setShown: (show) => set({ hidden: !show }),
  setOverrides: (overrides) => set({ overrides }),
  // Turning one underlay on also turns the 3D switch on: the click asked to see it
  setUnderlayOn: (id, on) => set((s) => ({
    overrides: { ...s.overrides, [id]: { ...s.overrides[id], visible: on } },
    ...(on ? { hidden: false } : {}),
  })),
  setUnderlaysOn: (ids, on) => set((s) => ({
    overrides: { ...s.overrides, ...Object.fromEntries(ids.map((id) => [id, { ...s.overrides[id], visible: on }])) },
    ...(on ? { hidden: false } : {}),
  })),
}));

/** Podklady sa v 3D plátne nekreslia: vypnuté a nejde o zamknutý pôdorysný pohľad (2D). */
export function underlaysHiddenIn3d(flags: { hidden: boolean; viewLocked: boolean }): boolean {
  return flags.hidden && !flags.viewLocked;
}

/** Skrytý placement bez textúry sa nesťahuje ani nerasterizuje, až kým sa nezapne (štart viewera). */
export function skipUnderlayRaster(placement: { visible: boolean }, hasTexture: boolean): boolean {
  return !placement.visible && !hasTexture;
}
