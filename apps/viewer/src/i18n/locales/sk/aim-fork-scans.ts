/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

/** LiDAR scans over the model (AIM D-345). */
export const aimForkScansSk = {
  "aimFork.scans.menuLabel": "Skeny",
  "aimFork.scans.menuHint": "LiDAR skeny (mračná bodov) nad modelom: zobraziť, skryť a zarovnať",
  "aimFork.scans.loading": "Načítava sa... {percent} %",
  "aimFork.scans.failed": "Nenačítané: {reason}",
  "aimFork.scans.aligned": "zarovnaný",
  "aimFork.scans.notAligned": "ešte nezarovnaný",
  "aimFork.scans.surface": "Povrch",
  "aimFork.scans.surfaceHint": "Farebný povrch skenu ako v aplikácii telefónu. Pri pohľade zvonka sa bližšie steny nekreslia.",
  "aimFork.scans.points": "Body",
  "aimFork.scans.pointsHint": "Namerané body skenu",
  "aimFork.scans.surfaceOnly": "povrch bez bodov, nedá sa zarovnať",
  "aimFork.scans.surfaceMaking": "farebný povrch sa vyrába",
  "aimFork.scans.surfaceFailed": "farebný povrch sa nepodarilo vyrobiť",
  "aimFork.scans.alignTitle": "Zarovnať s modelom",
  "aimFork.scans.step1": "Klikni na prvý bod v skene, napríklad roh miestnosti pri podlahe.",
  "aimFork.scans.step2": "Klikni na druhý bod v skene, čo najďalej od prvého.",
  "aimFork.scans.step3": "Teraz klikni na prvý bod v modeli, ten istý roh.",
  "aimFork.scans.step4": "Klikni na druhý bod v modeli.",
  "aimFork.scans.hintModel": "Teraz je zobrazený len model. Dovnútra uvidíš cez rez alebo pôdorys.",
  "aimFork.scans.missedScan": "Tam nie je bod skenu. Klikni bližšie k bodom.",
  "aimFork.scans.missedModel": "Tam nie je prvok modelu.",
  "aimFork.scans.samePoint": "Body ležia nad sebou alebo na tom istom mieste. Vyber dva body, ktoré sú v pôdoryse od seba.",
  "aimFork.scans.result": "Body sedia na {error} cm.",
  "aimFork.scans.lengths": "Vzdialenosť bodov: {scan} m v skene, {model} m v modeli.",
  "aimFork.scans.poor": "To je veľa. Skontroluj, či obe dvojice ukazujú tie isté rohy.",
  "aimFork.scans.save": "Uložiť",
  "aimFork.scans.saveFailed": "Neuložené: {reason}",
  "aimFork.scans.restart": "Začať znova",
  "aimFork.scans.flip": "Sken leží na boku",
  "aimFork.scans.cancel": "Zrušiť",
  "aimFork.scans.card": "Sken",
  "aimFork.scans.hide": "Skryť",
  "aimFork.scans.hideHint": "Vypne sken. Ostane načítaný, takže ho hneď zapneš späť.",
  "aimFork.scans.remove": "Odobrať",
  "aimFork.scans.removeHint": "Odoberie sken z pohľadu. Súbor ostane v registri.",
  "aimFork.scans.close": "Zavrieť",
} satisfies Catalogue;
