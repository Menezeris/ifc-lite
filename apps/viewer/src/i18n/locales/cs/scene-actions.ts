/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

export const sceneActionsCs = {
  "sceneActions.proposal": "Návrh akcí ve scéně",
  "sceneActions.proposalSummary": {
    "one": "{count} akce v pohledu",
    "few": "{count} akce v pohledu",
    "many": "{count} akce v pohledu",
    "other": "{count} akcí v pohledu"
  },
  "sceneActions.review": "Ukázat v modelu",
  "sceneActions.inert": "V pohledu se nic nezmění, dokud to nepoužijete. Předchozí pohled pak můžete obnovit.",
  "sceneActions.select": "Vybrat",
  "sceneActions.isolate": "Izolovat",
  "sceneActions.hide": "Skrýt",
  "sceneActions.colour": "Obarvit",
  "sceneActions.frame": "Přiblížit",
  "sceneActions.section": "Řez",
  "sceneActions.camera": "Kamera",
  "sceneActions.elements": {
    "one": "{count} prvek",
    "few": "{count} prvky",
    "many": "{count} prvku",
    "other": "{count} prvků"
  },
  "sceneActions.unresolved": {
    "one": "{count} cíl nebyl nalezen nebo je nejednoznačný",
    "few": "{count} cíle nebyly nalezeny nebo jsou nejednoznačné",
    "many": "{count} cíle nebylo nalezeno nebo je nejednoznačných",
    "other": "{count} cílů nebylo nalezeno nebo je nejednoznačných"
  },
  "sceneActions.stale": {
    "one": "{count} citace potřebuje aktuální důkaz",
    "few": "{count} citace potřebují aktuální důkaz",
    "many": "{count} citace potřebuje aktuální důkaz",
    "other": "{count} citací potřebuje aktuální důkaz"
  },
  "sceneActions.hiddenStay": {
    "one": "{count} z nich je skrytý a zůstane skrytý",
    "few": "{count} z nich jsou skryté a zůstanou skryté",
    "many": "{count} z nich je skrytých a zůstane skrytých",
    "other": "{count} z nich je skrytých a zůstane skrytých"
  },
  "sceneActions.overlapping": {
    "one": "{count} prvek uvedený ve dvou skupinách si ponechá první barvu",
    "few": "{count} prvky uvedené ve více skupinách si ponechají první barvu",
    "many": "{count} prvku uvedeného ve více skupinách si ponechá první barvu",
    "other": "{count} prvků uvedených ve více skupinách si ponechá první barvu"
  },
  "sceneActions.plane": "Rovina řezu přes ({x}, {y}, {z}) {units}, normála ({nx}, {ny}, {nz}); odstraní se strana, kam směřuje normála",
  "sceneActions.box": "Řezový kvádr od ({x1}, {y1}, {z1}) po ({x2}, {y2}, {z2}) {units}",
  "sceneActions.cameraAt": "Pohled z ({x1}, {y1}, {z1}) na ({x2}, {y2}, {z2}) {units}",
  "sceneActions.refusedNoTargets": "Odmítnuto: v načtených modelech nebyl nalezen žádný cíl",
  "sceneActions.refusedNoBounds": "Odmítnuto: hranice modelu ještě nejsou dostupné",
  "sceneActions.refusedOutside": "Odmítnuto: souřadnice leží mimo načtené modely",
  "sceneActions.apply": {
    "one": "Použít {count} akci",
    "few": "Použít {count} akce",
    "many": "Použít {count} akce",
    "other": "Použít {count} akcí"
  },
  "sceneActions.nothingReady": "Nic z tohoto návrhu nelze použít na aktuální pohled.",
  "sceneActions.applied": "Použito v pohledu.",
  "sceneActions.appliedCount": "{action}: {count}",
  "sceneActions.unavailable": "Nepoužito (3D pohled není připraven): {actions}",
  "sceneActions.restore": "Obnovit předchozí pohled",
  "sceneActions.restored": "Předchozí pohled obnoven.",
  "sceneActions.nothingRestored": "Z předchozího pohledu nešlo nic vrátit.",
  "sceneActions.notRestored": "Ponecháno tak, jak jste to mezitím změnili: {channels}",
  "sceneActions.restoreUnavailable": "Nešlo obnovit (3D pohled není připraven): {channels}",
  "sceneActions.modelsChanged": "Načtené modely se od použití změnily, proto se nic neobnovilo.",
  "sceneActions.activeTitle": "Použito v pohledu: {title}",
  "sceneActions.replacesActive": "Použití nejprve obnoví pohled před „{title}“ včetně kamery.",
  "sceneActions.channel.selection": "výběr",
  "sceneActions.channel.isolate": "izolace",
  "sceneActions.channel.hide": "skryté prvky",
  "sceneActions.channel.colour": "barvy",
  "sceneActions.channel.section": "řez",
  "sceneActions.channel.camera": "kamera",
  "sceneActions.attachSelection": "Připojit výběr",
  "sceneActions.attachSelectionCount": {
    "one": "Připojit výběr ({count})",
    "few": "Připojit výběr ({count})",
    "many": "Připojit výběr ({count})",
    "other": "Připojit výběr ({count})"
  },
  "sceneActions.attachSelectionEmpty": "Vyberte prvky v modelu a připojte je",
  "sceneActions.selectionAttached": {
    "one": "Výběr: {count} prvek",
    "few": "Výběr: {count} prvky",
    "many": "Výběr: {count} prvku",
    "other": "Výběr: {count} prvků"
  },
  "sceneActions.attachView": "Připojit pohled",
  "sceneActions.attachViewUnsupported": "Vybraný model neumí číst obrázky",
  "sceneActions.viewAttached": "Snímek pohledu",
  "sceneActions.viewCapturing": "Zachytávám pohled…",
  "sceneActions.viewFailed": "Pohled se nepodařilo zachytit.",
  "sceneActions.removeAttachment": "Odstranit {name}",
  "sceneActions.attachmentsNote": "Přílohy se pošlou jen s vaší další zprávou.",
  "sceneActions.imageUnsupported": "Vybraný model neumí číst obrázky. Odstraňte snímek nebo vyberte model se vstupem obrázků.",
  "sceneActions.imageTooLarge": "Snímek je k odeslání příliš velký. Odstraňte ho nebo zmenšete pohled.",
  "sceneActions.suggestShowClashes": "Ukaž mi prvky nejzávažnějších kolizí",
  "sceneActions.suggestShowFailing": "Ukaž mi prvky, které nevyhovují",
  "sceneActions.suggestShowChanged": "Obarvi změněné prvky podle typu změny"
} satisfies Catalogue;
