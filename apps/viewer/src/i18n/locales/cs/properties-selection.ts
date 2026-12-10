/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

export const propertiesSelectionCs = {
  "properties.copy.valueLabel": "Kopírovat {name}",
  "properties.copy.valueTooltip": "Kopírovat {name} (Shift nebo podržení: kopírovat název=hodnota)",
  "properties.copy.copied": "Zkopírováno do schránky",
  "properties.copy.globalIdUnavailable": "GlobalId pro tento prvek není dostupné",
  "properties.copy.failed": "Do schránky se nepodařilo kopírovat",
  "properties.summary.elementCount": {
    "one": "{countDisplay} prvek",
    "few": "{countDisplay} prvky",
    "many": "{countDisplay} prvku",
    "other": "{countDisplay} prvků"
  },
  "properties.summary.byClassHeading": "Podle třídy",
  "properties.summary.byModelHeading": "Podle modelu",
  "properties.summary.elementsHeading": "Prvky",
  "properties.summary.attributesHeading": "Společné atributy",
  "properties.summary.propertiesHeading": "Společné vlastnosti",
  "properties.summary.quantitiesHeading": "Společné výměry",
  "properties.summary.varies": {
    "one": "(různé: {countDisplay} hodnota)",
    "few": "(různé: {countDisplay} hodnoty)",
    "many": "(různé: {countDisplay} hodnoty)",
    "other": "(různé: {countDisplay} hodnot)"
  },
  "properties.summary.noShared": "Vybrané prvky nemají žádné společné vlastnosti ani výměry",
  "properties.summary.selectOnly": "Vybrat jen {name}",
  "properties.summary.moreElements": {
    "one": "další {countDisplay} prvek",
    "few": "další {countDisplay} prvky",
    "many": "dalších {countDisplay} prvku",
    "other": "dalších {countDisplay} prvků"
  },
  "properties.summary.valuesCapped": "Hodnoty porovnány v prvních {limit} z {total} prvků"
} satisfies Catalogue;
