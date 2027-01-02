/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

/** LiDAR scans over the model (AIM D-345). */
export const aimForkScansDe = {
  "aimFork.scans.menuLabel": "LiDAR-Scans",
  "aimFork.scans.menuHint": "LiDAR-Scans (Punktwolken) über dem Modell: anzeigen, ausblenden und ausrichten",
  "aimFork.scans.loading": "Wird geladen... {percent} %",
  "aimFork.scans.failed": "Nicht geladen: {reason}",
  "aimFork.scans.aligned": "ausgerichtet",
  "aimFork.scans.notAligned": "noch nicht ausgerichtet",
  "aimFork.scans.surface": "Oberfläche",
  "aimFork.scans.surfaceHint": "Die farbige Oberfläche des Scans wie in der App des Telefons. Von außen gesehen fehlen die näheren Wände.",
  "aimFork.scans.points": "Punkte",
  "aimFork.scans.pointsHint": "Die gemessenen Punkte des Scans",
  "aimFork.scans.surfaceOnly": "Oberfläche ohne Punkte, nicht ausrichtbar",
  "aimFork.scans.surfaceMaking": "farbige Oberfläche wird erstellt",
  "aimFork.scans.surfaceFailed": "farbige Oberfläche konnte nicht erstellt werden",
  "aimFork.scans.alignTitle": "Am Modell ausrichten",
  "aimFork.scans.step1": "Klicken Sie den ersten Punkt im Scan an, z. B. eine Raumecke am Boden.",
  "aimFork.scans.step2": "Klicken Sie den zweiten Punkt im Scan an, möglichst weit vom ersten entfernt.",
  "aimFork.scans.step3": "Klicken Sie nun den ersten Punkt im Modell an, dieselbe Ecke.",
  "aimFork.scans.step4": "Klicken Sie den zweiten Punkt im Modell an.",
  "aimFork.scans.hintModel": "Jetzt wird nur das Modell angezeigt. Ein Schnitt oder Grundriss zeigt das Innere.",
  "aimFork.scans.missedScan": "Dort ist kein Scanpunkt. Klicken Sie näher an die Punkte.",
  "aimFork.scans.missedModel": "Dort ist kein Bauteil des Modells.",
  "aimFork.scans.samePoint": "Die Punkte liegen übereinander oder an derselben Stelle. Wählen Sie zwei im Grundriss getrennte Punkte.",
  "aimFork.scans.result": "Die Punkte passen auf {error} cm.",
  "aimFork.scans.lengths": "Abstand der Punkte: {scan} m im Scan, {model} m im Modell.",
  "aimFork.scans.poor": "Das ist viel. Prüfen Sie, ob beide Paare dieselben Ecken zeigen.",
  "aimFork.scans.save": "Speichern",
  "aimFork.scans.saveFailed": "Nicht gespeichert: {reason}",
  "aimFork.scans.restart": "Neu beginnen",
  "aimFork.scans.flip": "Der Scan liegt auf der Seite",
  "aimFork.scans.cancel": "Abbrechen",
  "aimFork.scans.card": "Scan",
  "aimFork.scans.hide": "Ausblenden",
  "aimFork.scans.hideHint": "Blendet den Scan aus. Er bleibt geladen und ist sofort wieder da.",
  "aimFork.scans.remove": "Entfernen",
  "aimFork.scans.removeHint": "Entfernt den Scan aus der Ansicht. Die Datei bleibt im Register.",
  "aimFork.scans.close": "Schließen",
} satisfies Catalogue;
