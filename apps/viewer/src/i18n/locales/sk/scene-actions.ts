/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

export const sceneActionsSk = {
  "sceneActions.proposal": "Návrh akcií v scéne",
  "sceneActions.proposalSummary": {
    "one": "{count} akcia v pohľade",
    "few": "{count} akcie v pohľade",
    "many": "{count} akcie v pohľade",
    "other": "{count} akcií v pohľade"
  },
  "sceneActions.review": "Ukázať v modeli",
  "sceneActions.inert": "V pohľade sa nič nezmení, kým to nepoužijete. Predchádzajúci pohľad potom môžete obnoviť.",
  "sceneActions.select": "Vybrať",
  "sceneActions.isolate": "Izolovať",
  "sceneActions.hide": "Skryť",
  "sceneActions.colour": "Zafarbiť",
  "sceneActions.frame": "Priblížiť",
  "sceneActions.section": "Rez",
  "sceneActions.camera": "Kamera",
  "sceneActions.elements": {
    "one": "{count} prvok",
    "few": "{count} prvky",
    "many": "{count} prvku",
    "other": "{count} prvkov"
  },
  "sceneActions.unresolved": {
    "one": "{count} cieľ sa nenašiel alebo je nejednoznačný",
    "few": "{count} ciele sa nenašli alebo sú nejednoznačné",
    "many": "{count} cieľa sa nenašlo alebo je nejednoznačných",
    "other": "{count} cieľov sa nenašlo alebo je nejednoznačných"
  },
  "sceneActions.stale": {
    "one": "{count} citácia potrebuje aktuálny dôkaz",
    "few": "{count} citácie potrebujú aktuálny dôkaz",
    "many": "{count} citácie potrebuje aktuálny dôkaz",
    "other": "{count} citácií potrebuje aktuálny dôkaz"
  },
  "sceneActions.hiddenStay": {
    "one": "{count} z nich je skrytý a ostane skrytý",
    "few": "{count} z nich sú skryté a ostanú skryté",
    "many": "{count} z nich je skrytých a ostane skrytých",
    "other": "{count} z nich je skrytých a ostane skrytých"
  },
  "sceneActions.overlapping": {
    "one": "{count} prvok uvedený v dvoch skupinách si ponechá prvú farbu",
    "few": "{count} prvky uvedené vo viacerých skupinách si ponechajú prvú farbu",
    "many": "{count} prvku uvedeného vo viacerých skupinách si ponechá prvú farbu",
    "other": "{count} prvkov uvedených vo viacerých skupinách si ponechá prvú farbu"
  },
  "sceneActions.plane": "Rovina rezu cez ({x}, {y}, {z}) {units}, normála ({nx}, {ny}, {nz}); odstráni sa strana, kam smeruje normála",
  "sceneActions.box": "Rezový kváder od ({x1}, {y1}, {z1}) po ({x2}, {y2}, {z2}) {units}",
  "sceneActions.cameraAt": "Pohľad z ({x1}, {y1}, {z1}) na ({x2}, {y2}, {z2}) {units}",
  "sceneActions.refusedNoTargets": "Odmietnuté: v načítaných modeloch sa nenašiel žiadny cieľ",
  "sceneActions.refusedNoBounds": "Odmietnuté: hranice modelu ešte nie sú dostupné",
  "sceneActions.refusedOutside": "Odmietnuté: súradnice ležia mimo načítaných modelov",
  "sceneActions.apply": {
    "one": "Použiť {count} akciu",
    "few": "Použiť {count} akcie",
    "many": "Použiť {count} akcie",
    "other": "Použiť {count} akcií"
  },
  "sceneActions.nothingReady": "Nič z tohto návrhu sa nedá použiť na aktuálny pohľad.",
  "sceneActions.applied": "Použité v pohľade.",
  "sceneActions.appliedCount": "{action}: {count}",
  "sceneActions.unavailable": "Nepoužité (3D pohľad nie je pripravený): {actions}",
  "sceneActions.restore": "Obnoviť predchádzajúci pohľad",
  "sceneActions.restored": "Predchádzajúci pohľad obnovený.",
  "sceneActions.nothingRestored": "Z predchádzajúceho pohľadu sa nedalo nič vrátiť.",
  "sceneActions.notRestored": "Ponechané tak, ako ste to medzitým zmenili: {channels}",
  "sceneActions.restoreUnavailable": "Nedalo sa obnoviť (3D pohľad nie je pripravený): {channels}",
  "sceneActions.modelsChanged": "Načítané modely sa od použitia zmenili, preto sa nič neobnovilo.",
  "sceneActions.activeTitle": "Použité v pohľade: {title}",
  "sceneActions.replacesActive": "Použitie najprv obnoví pohľad spred „{title}“ vrátane kamery.",
  "sceneActions.channel.selection": "výber",
  "sceneActions.channel.isolate": "izolácia",
  "sceneActions.channel.hide": "skryté prvky",
  "sceneActions.channel.colour": "farby",
  "sceneActions.channel.section": "rez",
  "sceneActions.channel.camera": "kamera",
  "sceneActions.attachSelection": "Pripojiť výber",
  "sceneActions.attachSelectionCount": {
    "one": "Pripojiť výber ({count})",
    "few": "Pripojiť výber ({count})",
    "many": "Pripojiť výber ({count})",
    "other": "Pripojiť výber ({count})"
  },
  "sceneActions.attachSelectionEmpty": "Vyberte prvky v modeli a pripojte ich",
  "sceneActions.selectionAttached": {
    "one": "Výber: {count} prvok",
    "few": "Výber: {count} prvky",
    "many": "Výber: {count} prvku",
    "other": "Výber: {count} prvkov"
  },
  "sceneActions.attachView": "Pripojiť pohľad",
  "sceneActions.attachViewUnsupported": "Vybraný model nevie čítať obrázky",
  "sceneActions.viewAttached": "Snímka pohľadu",
  "sceneActions.viewCapturing": "Zachytávam pohľad…",
  "sceneActions.viewFailed": "Pohľad sa nepodarilo zachytiť.",
  "sceneActions.removeAttachment": "Odstrániť {name}",
  "sceneActions.attachmentsNote": "Prílohy sa pošlú len s vašou ďalšou správou.",
  "sceneActions.imageUnsupported": "Vybraný model nevie čítať obrázky. Odstráňte snímku alebo vyberte model so vstupom obrázkov.",
  "sceneActions.imageTooLarge": "Snímka je na odoslanie príliš veľká. Odstráňte ju alebo zmenšite pohľad.",
  "sceneActions.suggestShowClashes": "Ukáž mi prvky najzávažnejších kolízií",
  "sceneActions.suggestShowFailing": "Ukáž mi prvky, ktoré nevyhovujú",
  "sceneActions.suggestShowChanged": "Zafarbi zmenené prvky podľa typu zmeny"
} satisfies Catalogue;
