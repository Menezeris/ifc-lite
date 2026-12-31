/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

/** AIM fork: the 3D | 2D switch (catalogues/aim-fork-plan2d.en.ts) for this locale. */
export const aimForkPlan2dFr = {
  'aimFork.plan2d.switch': "Vue 3D ou 2D",
  'aimFork.plan2d.to3d': "Revenir à la vue 3D précédente",
  'aimFork.plan2d.to2d': "Plan : le modèle en direct vu de dessus, coupé à 1,2 m du sol",
  'aimFork.plan2d.editing': "Indisponible pendant la modification du modèle",
  'aimFork.plan2d.storey': "Étage",
  'aimFork.plan2d.look': "Aspect",
  'aimFork.plan2d.look.clean': "Épuré",
  'aimFork.plan2d.look.model': "Couleurs du modèle",
  'aimFork.plan2d.pdf': "Plan PDF de l'étage",
  'aimFork.plan2d.pdf.off': "Sans PDF",
  'aimFork.plan2d.pdf.under': "PDF sous la coupe",
  'aimFork.plan2d.pdf.beside': "PDF à côté",
  'aimFork.plan2d.pdf.notCalibrated': "PDF sous la coupe (non calibré)",
  'aimFork.plan2d.noPdf': "L'étage n'a pas de plan PDF",
  'aimFork.plan2d.elsewhere': "L'élément choisi est à l'étage {storey} : y aller",
  'aimFork.plan2d.working': "Tracé du plan...",
  'aimFork.plan2d.tooBig': "Modèle trop grand pour le plan épuré, le modèle est affiché",
  'aimFork.plan2d.failed': "Le plan épuré n'a pas pu être tracé, le modèle est affiché",
} satisfies Catalogue;
