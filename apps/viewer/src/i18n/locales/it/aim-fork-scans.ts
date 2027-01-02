/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

/** LiDAR scans over the model (AIM D-345). */
export const aimForkScansIt = {
  "aimFork.scans.menuLabel": "Scansioni",
  "aimFork.scans.menuHint": "Scansioni LiDAR (nuvole di punti) sul modello: mostra, nascondi e allinea",
  "aimFork.scans.loading": "Caricamento... {percent} %",
  "aimFork.scans.failed": "Non caricata: {reason}",
  "aimFork.scans.aligned": "allineata",
  "aimFork.scans.notAligned": "non ancora allineata",
  "aimFork.scans.surface": "Superficie",
  "aimFork.scans.surfaceHint": "La superficie a colori della scansione, come nell'app del telefono. Vista da fuori, le pareti vicine non sono disegnate.",
  "aimFork.scans.points": "Punti",
  "aimFork.scans.pointsHint": "I punti misurati della scansione",
  "aimFork.scans.surfaceOnly": "superficie senza punti, non allineabile",
  "aimFork.scans.surfaceMaking": "superficie a colori in preparazione",
  "aimFork.scans.surfaceFailed": "impossibile creare la superficie a colori",
  "aimFork.scans.alignTitle": "Allinea al modello",
  "aimFork.scans.step1": "Fai clic sul primo punto nella scansione, ad esempio un angolo della stanza a pavimento.",
  "aimFork.scans.step2": "Fai clic sul secondo punto nella scansione, il più lontano possibile dal primo.",
  "aimFork.scans.step3": "Ora fai clic sul primo punto nel modello, lo stesso angolo.",
  "aimFork.scans.step4": "Fai clic sul secondo punto nel modello.",
  "aimFork.scans.hintModel": "Ora è visibile solo il modello. Una sezione o una pianta mostra l'interno.",
  "aimFork.scans.missedScan": "Lì non ci sono punti della scansione. Fai clic più vicino ai punti.",
  "aimFork.scans.missedModel": "Lì non ci sono elementi del modello.",
  "aimFork.scans.samePoint": "I punti sono sovrapposti o nello stesso posto. Scegli due punti distanti in pianta.",
  "aimFork.scans.result": "I punti coincidono a {error} cm.",
  "aimFork.scans.lengths": "Distanza dei punti: {scan} m nella scansione, {model} m nel modello.",
  "aimFork.scans.poor": "È molto. Controlla che le due coppie indichino gli stessi angoli.",
  "aimFork.scans.save": "Salva",
  "aimFork.scans.saveFailed": "Non salvato: {reason}",
  "aimFork.scans.restart": "Ricomincia",
  "aimFork.scans.flip": "La scansione è coricata",
  "aimFork.scans.cancel": "Annulla",
  "aimFork.scans.card": "Scansione",
  "aimFork.scans.hide": "Nascondi",
  "aimFork.scans.hideHint": "Nasconde la scansione. Resta caricata e torna subito.",
  "aimFork.scans.remove": "Rimuovi",
  "aimFork.scans.removeHint": "Rimuove la scansione dalla vista. Il file resta nel registro.",
  "aimFork.scans.close": "Chiudi",
} satisfies Catalogue;
