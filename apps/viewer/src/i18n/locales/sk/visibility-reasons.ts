/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

export const visibilityReasonsSk = {
  "visibilityEmpty.title": "Nič nie je viditeľné: aktívne filtre vylučujú všetky prvky.",
  "visibilityEmpty.reasons": "Aktívne dôvody: {reasons}",
  "visibilityEmpty.reset": "Obnoviť všetko",
  "visibilityReasons.hidden": "Skryté prvky",
  "visibilityReasons.isolation": "Izolované prvky",
  "visibilityReasons.ghost": "Kontext X-ray",
  "visibilityReasons.classFilter": "Filter tried",
  "visibilityReasons.storey": "Filter podlaží alebo jedno podlažie",
  "visibilityReasons.exploded": "Rozložené podlažia",
  "visibilityReasons.modelHidden": "Skryté modely",
  "visibilityReasons.lens": "Aktívny Lens",
  "visibilityReasons.typeVisibility": "Skryté triedy IFC",
  "visibilityReasons.structuralViewMode": "Pohľad na statický model",
  "visibilityReasons.typeViewMode": "Pohľad na typy",
  "visibilityReasons.hostTypes": "Triedy skryté hostiteľom",
  "visibilityReasons.section": "Rez",
  "visibilityReasons.measurements": "Merania",
  "visibilityChips.hiddenCount": "Skryté prvky · {count}",
  "visibilityChips.isolationCount": "Izolované prvky · {count}",
  "visibilityChips.ghostCount": "Kontext X-ray · {count}",
  "visibilityChips.classFilterCount": "Filter tried · {count}",
  "visibilityChips.storeyCount": "Filter podlaží · {count}",
  "visibilityChips.soloCount": "Jedno · {count} podlažie",
  "visibilityChips.soloCountPlural": "Jedno · podlažia: {count}",
  "visibilityChips.explodedGap": "Rozložené · medzera {gap} m",
  "visibilityChips.modelHiddenCount": "Skrytý model · {hidden} z {total} modelov",
  "visibilityChips.modelHiddenSingleCount": "Skrytý model · {hidden} z {total} modelu",
  "visibilityChips.typeVisibilityCount": "Skryté triedy IFC · {count}",
  "visibilityChips.hostTypesCount": "Triedy skryté hostiteľom · {count}",
  "visibilityChips.structuralAnalyticalOnly": "Len analytický",
  "visibilityChips.structuralPhysicalOnly": "Len fyzický",
  "visibilityChips.clearAriaLabel": "Zrušiť: {reason}",
  "visibilityChips.keptTooltip": "Zobraziť všetko toto nastavenie ponechá. Zmeníte ho v jeho ovládaní.",
  "visibilityChips.resetEverything": "Obnoviť všetko"
} satisfies Catalogue;
