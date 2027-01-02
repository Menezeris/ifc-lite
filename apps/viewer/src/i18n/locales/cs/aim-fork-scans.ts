/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

/** LiDAR scans over the model (AIM D-345). */
export const aimForkScansCs = {
  "aimFork.scans.menuLabel": "Skeny",
  "aimFork.scans.menuHint": "LiDAR skeny (mračna bodů) nad modelem: zobrazit, skrýt a zarovnat",
  "aimFork.scans.loading": "Načítá se... {percent} %",
  "aimFork.scans.failed": "Nenačteno: {reason}",
  "aimFork.scans.aligned": "zarovnaný",
  "aimFork.scans.notAligned": "ještě nezarovnaný",
  "aimFork.scans.surface": "Povrch",
  "aimFork.scans.surfaceHint": "Barevný povrch skenu jako v aplikaci telefonu. Při pohledu zvenku se bližší stěny nekreslí.",
  "aimFork.scans.points": "Body",
  "aimFork.scans.pointsHint": "Naměřené body skenu",
  "aimFork.scans.surfaceOnly": "povrch bez bodů, nelze zarovnat",
  "aimFork.scans.surfaceMaking": "barevný povrch se vyrábí",
  "aimFork.scans.surfaceFailed": "barevný povrch se nepodařilo vyrobit",
  "aimFork.scans.alignTitle": "Zarovnat s modelem",
  "aimFork.scans.step1": "Klikni na první bod ve skenu, například roh místnosti u podlahy.",
  "aimFork.scans.step2": "Klikni na druhý bod ve skenu, co nejdál od prvního.",
  "aimFork.scans.step3": "Teď klikni na první bod v modelu, tentýž roh.",
  "aimFork.scans.step4": "Klikni na druhý bod v modelu.",
  "aimFork.scans.hintModel": "Teď je zobrazený jen model. Dovnitř uvidíš přes řez nebo půdorys.",
  "aimFork.scans.missedScan": "Tam není bod skenu. Klikni blíž k bodům.",
  "aimFork.scans.missedModel": "Tam není prvek modelu.",
  "aimFork.scans.samePoint": "Body leží nad sebou nebo na stejném místě. Vyber dva body, které jsou v půdorysu od sebe.",
  "aimFork.scans.result": "Body sedí na {error} cm.",
  "aimFork.scans.lengths": "Vzdálenost bodů: {scan} m ve skenu, {model} m v modelu.",
  "aimFork.scans.poor": "To je hodně. Zkontroluj, jestli obě dvojice ukazují tytéž rohy.",
  "aimFork.scans.save": "Uložit",
  "aimFork.scans.saveFailed": "Neuloženo: {reason}",
  "aimFork.scans.restart": "Začít znovu",
  "aimFork.scans.flip": "Sken leží na boku",
  "aimFork.scans.cancel": "Zrušit",
  "aimFork.scans.card": "Sken",
  "aimFork.scans.hide": "Skrýt",
  "aimFork.scans.hideHint": "Vypne sken. Zůstane načtený, takže ho hned zapneš zpět.",
  "aimFork.scans.remove": "Odebrat",
  "aimFork.scans.removeHint": "Odebere sken z pohledu. Soubor zůstane v registru.",
  "aimFork.scans.close": "Zavřít",
} satisfies Catalogue;
