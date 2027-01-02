/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

/** LiDAR scans over the model (AIM D-345). */
export const aimForkScansFr = {
  "aimFork.scans.menuLabel": "Scans LiDAR",
  "aimFork.scans.menuHint": "Scans LiDAR (nuages de points) sur le modèle : afficher, masquer et aligner",
  "aimFork.scans.loading": "Chargement... {percent} %",
  "aimFork.scans.failed": "Non chargé : {reason}",
  "aimFork.scans.aligned": "aligné",
  "aimFork.scans.notAligned": "pas encore aligné",
  "aimFork.scans.surface": "Surface",
  "aimFork.scans.surfaceHint": "La surface en couleur du scan, comme dans l'application du téléphone. Vue de l'extérieur, les murs proches ne sont pas dessinés.",
  "aimFork.scans.points": "Points",
  "aimFork.scans.pointsHint": "Les points mesurés du scan",
  "aimFork.scans.surfaceOnly": "surface sans points, alignement impossible",
  "aimFork.scans.surfaceMaking": "surface en couleurs en préparation",
  "aimFork.scans.surfaceFailed": "la surface en couleurs n'a pas pu être créée",
  "aimFork.scans.alignTitle": "Aligner sur le modèle",
  "aimFork.scans.step1": "Cliquez le premier point dans le scan, par exemple un angle de la pièce au sol.",
  "aimFork.scans.step2": "Cliquez le second point dans le scan, le plus loin possible du premier.",
  "aimFork.scans.step3": "Cliquez maintenant le premier point dans le modèle, le même angle.",
  "aimFork.scans.step4": "Cliquez le second point dans le modèle.",
  "aimFork.scans.hintModel": "Seul le modèle est affiché. Une coupe ou un plan montre l'intérieur.",
  "aimFork.scans.missedScan": "Aucun point du scan à cet endroit. Cliquez plus près des points.",
  "aimFork.scans.missedModel": "Aucun élément du modèle à cet endroit.",
  "aimFork.scans.samePoint": "Les points sont superposés ou au même endroit. Choisissez deux points distants en plan.",
  "aimFork.scans.result": "Les points concordent à {error} cm.",
  "aimFork.scans.lengths": "Distance des points : {scan} m dans le scan, {model} m dans le modèle.",
  "aimFork.scans.poor": "C'est beaucoup. Vérifiez que les deux paires montrent les mêmes angles.",
  "aimFork.scans.save": "Enregistrer",
  "aimFork.scans.saveFailed": "Non enregistré : {reason}",
  "aimFork.scans.restart": "Recommencer",
  "aimFork.scans.flip": "Le scan est couché",
  "aimFork.scans.cancel": "Annuler",
  "aimFork.scans.card": "Scan",
  "aimFork.scans.hide": "Masquer",
  "aimFork.scans.hideHint": "Masque le scan. Il reste chargé et revient aussitôt.",
  "aimFork.scans.remove": "Retirer",
  "aimFork.scans.removeHint": "Retire le scan de la vue. Le fichier reste dans le registre.",
  "aimFork.scans.close": "Fermer",
} satisfies Catalogue;
