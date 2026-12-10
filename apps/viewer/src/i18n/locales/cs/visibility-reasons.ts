/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

export const visibilityReasonsCs = {
  "visibilityEmpty.title": "Nic není viditelné: aktivní filtry vylučují všechny prvky.",
  "visibilityEmpty.reasons": "Aktivní důvody: {reasons}",
  "visibilityEmpty.reset": "Obnovit vše",
  "visibilityReasons.hidden": "Skryté prvky",
  "visibilityReasons.isolation": "Izolované prvky",
  "visibilityReasons.ghost": "Kontext X-ray",
  "visibilityReasons.classFilter": "Filtr tříd",
  "visibilityReasons.storey": "Filtr podlaží nebo jedno podlaží",
  "visibilityReasons.exploded": "Rozložená podlaží",
  "visibilityReasons.modelHidden": "Skryté modely",
  "visibilityReasons.lens": "Aktivní Lens",
  "visibilityReasons.typeVisibility": "Skryté třídy IFC",
  "visibilityReasons.structuralViewMode": "Pohled na statický model",
  "visibilityReasons.typeViewMode": "Pohled na typy",
  "visibilityReasons.hostTypes": "Třídy skryté hostitelem",
  "visibilityReasons.section": "Řez",
  "visibilityReasons.measurements": "Měření",
  "visibilityChips.hiddenCount": "Skryté prvky · {count}",
  "visibilityChips.isolationCount": "Izolované prvky · {count}",
  "visibilityChips.ghostCount": "Kontext X-ray · {count}",
  "visibilityChips.classFilterCount": "Filtr tříd · {count}",
  "visibilityChips.storeyCount": "Filtr podlaží · {count}",
  "visibilityChips.soloCount": "Jedno · {count} podlaží",
  "visibilityChips.soloCountPlural": "Jedno · podlaží: {count}",
  "visibilityChips.explodedGap": "Rozložené · mezera {gap} m",
  "visibilityChips.modelHiddenCount": "Skrytý model · {hidden} z {total} modelů",
  "visibilityChips.modelHiddenSingleCount": "Skrytý model · {hidden} z {total} modelu",
  "visibilityChips.typeVisibilityCount": "Skryté třídy IFC · {count}",
  "visibilityChips.hostTypesCount": "Třídy skryté hostitelem · {count}",
  "visibilityChips.structuralAnalyticalOnly": "Jen analytický",
  "visibilityChips.structuralPhysicalOnly": "Jen fyzický",
  "visibilityChips.clearAriaLabel": "Zrušit: {reason}",
  "visibilityChips.keptTooltip": "Zobrazit vše toto nastavení ponechá. Změníte ho v jeho ovládání.",
  "visibilityChips.resetEverything": "Obnovit vše"
} satisfies Catalogue;
