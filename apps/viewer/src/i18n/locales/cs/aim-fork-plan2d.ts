/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

/** AIM fork: the 3D | 2D switch (catalogues/aim-fork-plan2d.en.ts) for this locale. */
export const aimForkPlan2dCs = {
  'aimFork.plan2d.switch': "Pohled 3D nebo 2D",
  'aimFork.plan2d.to3d': "Zpět na původní 3D pohled",
  'aimFork.plan2d.to2d': "Půdorys: živý model shora s řezem 1,2 m nad podlahou",
  'aimFork.plan2d.editing': "Během úprav modelu nelze přepnout",
  'aimFork.plan2d.storey': "Podlaží",
  'aimFork.plan2d.look': "Vzhled",
  'aimFork.plan2d.look.clean': "Čistý",
  'aimFork.plan2d.look.model': "Barvy modelu",
  'aimFork.plan2d.pdf': "PDF výkres podlaží",
  'aimFork.plan2d.pdf.off': "Bez PDF",
  'aimFork.plan2d.pdf.under': "PDF pod řezem",
  'aimFork.plan2d.pdf.beside': "PDF vedle",
  'aimFork.plan2d.pdf.notCalibrated': "PDF pod řezem (není kalibrované)",
  'aimFork.plan2d.noPdf': "Podlaží nemá PDF výkres",
  'aimFork.plan2d.elsewhere': "Vybraný prvek je v podlaží {storey}: přepnout",
  'aimFork.plan2d.working': "Kreslím půdorys...",
  'aimFork.plan2d.tooBig': "Na čistý půdorys je model příliš velký, ukazuji model",
  'aimFork.plan2d.failed': "Čistý půdorys se nepodařilo nakreslit, ukazuji model",
} satisfies Catalogue;
