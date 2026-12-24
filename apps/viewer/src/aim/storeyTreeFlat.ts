/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Podlažia bez riadkov modelov (Samuel 20. 12.: "prečo sa IFC súbory dostali do hierarchie podlaží? Však sú dole pod
 * modelmi"). V hostiteľovi AIM federované podlažie ukazuje prvky priamo, modely ostávajú v sekcii Modely.
 * Malý modul bez závislostí, aby ho most nastavil bez načítania stromu (treeDataBuilder.ts ho číta).
 */

let flat = false;

export const setFlatStoreyContributions = (on: boolean): void => {
  flat = on;
};

export const flatStoreyContributions = (): boolean => flat;

/**
 * Mená modelov z registra AIM (Samuel 20. 12.: v strome boli UUID.ifc namiesto PASSPORT, PASSPORT_02). Host ich
 * pošle v hash URL modelu (`...#label=PASSPORT`); model si ponechá názov súboru (podľa neho ho páruje most a filtre),
 * strom ukáže meno.
 */
const labels = new Map<string, string>();
/** Kľúč modelu v AIM (`#label=XXX-ZZ-M3-A-0001&model=PASSPORT`), keď sa meno riadi konvenciou projektu (AIM D-340). */
const keys = new Map<string, string>();

export function rememberModelLabel(url: URL, fileName: string): void {
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const label = hash.get('label')?.trim().slice(0, 120);
  if (label) labels.set(fileName, label);
  const key = hash.get('model')?.trim().slice(0, 120);
  if (key) keys.set(fileName, key);
}

export const modelLabel = (fileName: string): string => labels.get(fileName) ?? fileName;

/** Podľa čoho sa pozná, čí je model: kľúč z AIM, a kým ho host neposiela, meno (vtedy je menom kľúč). */
export const modelKey = (fileName: string): string => keys.get(fileName) ?? modelLabel(fileName);
