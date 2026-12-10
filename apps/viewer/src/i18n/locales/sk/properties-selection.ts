/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

export const propertiesSelectionSk = {
  "properties.copy.valueLabel": "Kopírovať {name}",
  "properties.copy.valueTooltip": "Kopírovať {name} (Shift alebo podržanie: kopírovať názov=hodnota)",
  "properties.copy.copied": "Skopírované do schránky",
  "properties.copy.globalIdUnavailable": "GlobalId pre tento prvok nie je dostupné",
  "properties.copy.failed": "Do schránky sa nepodarilo kopírovať",
  "properties.summary.elementCount": {
    "one": "{countDisplay} prvok",
    "few": "{countDisplay} prvky",
    "many": "{countDisplay} prvku",
    "other": "{countDisplay} prvkov"
  },
  "properties.summary.byClassHeading": "Podľa triedy",
  "properties.summary.byModelHeading": "Podľa modelu",
  "properties.summary.elementsHeading": "Prvky",
  "properties.summary.attributesHeading": "Spoločné atribúty",
  "properties.summary.propertiesHeading": "Spoločné vlastnosti",
  "properties.summary.quantitiesHeading": "Spoločné výmery",
  "properties.summary.varies": {
    "one": "(rôzne: {countDisplay} hodnota)",
    "few": "(rôzne: {countDisplay} hodnoty)",
    "many": "(rôzne: {countDisplay} hodnoty)",
    "other": "(rôzne: {countDisplay} hodnôt)"
  },
  "properties.summary.noShared": "Vybrané prvky nemajú žiadne spoločné vlastnosti ani výmery",
  "properties.summary.selectOnly": "Vybrať len {name}",
  "properties.summary.moreElements": {
    "one": "ďalší {countDisplay} prvok",
    "few": "ďalšie {countDisplay} prvky",
    "many": "ďalších {countDisplay} prvku",
    "other": "ďalších {countDisplay} prvkov"
  },
  "properties.summary.valuesCapped": "Hodnoty porovnané v prvých {limit} z {total} prvkov"
} satisfies Catalogue;
