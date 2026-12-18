/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM časti panela podkladov (`DrawingUnderlayPanel.tsx`, na rozpočte veľkosti modulu): filter podlažia
 * namiesto výberu Storey (doc otázka 6), bez "Add PDF" (nahranie patrí do Registra, doplnok 13:03) a
 * kalibrácia vyžiadaná z rozbaľovacieho zoznamu Podklady na karte AIM ("Umiestniť do modelu").
 * Všetko len v AIM profile (`?ui=aim`); samostatný ifc-lite sa nemení.
 *
 * Panel volá tieto funkcie z jedného riadku (AIM-FORK), aby jeho počet riadkov nerástol.
 */

import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { useViewerStore, type UnderlayDrawing } from '@/store';
import { isAimUiProfile } from './aimUiProfile';
import { filterUnderlays, UNDERLAY_FILTER_ALL, UNDERLAY_FILTER_NONE, type UnderlayStoreyRef } from './underlayGroups';

interface CalibrateRequestStore {
  /** Výkres, ktorého kalibráciu vyžiadala karta AIM; panel ju spustí v riadku výkresu. */
  pending: string | null;
  set: (id: string | null) => void;
}

export const useAimCalibrateRequest = create<CalibrateRequestStore>((set) => ({
  pending: null,
  set: (pending) => set({ pending }),
}));

/** "Umiestniť do modelu" / "Prekalibrovať" z karty AIM: otvorí panel podkladov a spustí kalibráciu výkresu. */
export function requestUnderlayCalibration(id: string): void {
  useAimCalibrateRequest.getState().set(id);
  const store = useViewerStore.getState();
  if (!store.underlayPanelVisible) store.showWorkspacePanel('drawing-underlay', 'ribbon');
}

/** Panel podkladov z karty AIM ("Spravovať podklady"). */
export function openUnderlayPanel(): void {
  const store = useViewerStore.getState();
  if (!store.underlayPanelVisible) store.showWorkspacePanel('drawing-underlay', 'ribbon');
}

/** Riadok výkresu: keď karta AIM vyžiadala jeho kalibráciu, spustí ju raz (tou istou cestou ako tlačidlo). */
export function useAimCalibrateRequestFor(id: string, calibrate: () => void): void {
  const pending = useAimCalibrateRequest((s) => s.pending);
  useEffect(() => {
    if (pending !== id) return;
    useAimCalibrateRequest.getState().set(null);
    calibrate();
    // `calibrate` je nová funkcia pri každom renderi riadku; spúšťa sa len zmena žiadosti
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, id]);
}

/** Počiatočná hodnota výberu podlažia: v AIM profile filter "Všetky podlažia", inak upstream (prvé podlažie). */
export function aimInitialStoreyKey(): string {
  return isAimUiProfile() ? UNDERLAY_FILTER_ALL : '';
}

/** Zoznam výkresov panela: v AIM profile filtrovaný podľa výberu podlažia, inak všetky. */
export function useAimUnderlayList(
  drawings: ReadonlyMap<string, UnderlayDrawing>,
  storeyKey: string,
  storeys: readonly UnderlayStoreyRef[],
): UnderlayDrawing[] {
  const calibrating = useViewerStore((s) => s.underlayCalibration?.drawingId ?? null);
  const pending = useAimCalibrateRequest((s) => s.pending);
  return useMemo(() => {
    const all = [...drawings.values()];
    if (!isAimUiProfile()) return all;
    return filterUnderlays(all, storeyKey, storeys, pending ?? calibrating);
  }, [drawings, storeyKey, storeys, pending, calibrating]);
}

/** V AIM profile sa výkres pridáva v Registri, nie z disku v paneli. */
export const aimShowAddPdf = (): boolean => !isAimUiProfile();

/** Hodnota výberu podlažia: filter "Všetky" / "Bez podlažia" sa ukáže ako taký, inak upstream (podlažie). */
export function aimStoreyValue(storeyKey: string, storeyOptionKey: string): string {
  return isAimUiProfile() && (storeyKey === UNDERLAY_FILTER_ALL || storeyKey === UNDERLAY_FILTER_NONE) ? storeyKey : storeyOptionKey;
}
