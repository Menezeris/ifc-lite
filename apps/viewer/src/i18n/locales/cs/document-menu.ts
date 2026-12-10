/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

export const documentMenuCs = {
  "documentMenu.namePrompt": "Název dokumentu",
  "documentMenu.copySuffix": "{name} (kopie)",
  "documentMenu.imported": "Importovaný dokument \"{name}\"",
  "documentMenu.importFailed": "Dokument se nepodařilo importovat",
  "documentMenu.importFailedWithReason": "Dokument se nepodařilo importovat: {reason}",
  "documentMenu.actions": "Akce dokumentu",
  "documentMenu.actionsTitle": "Přejmenovat, duplikovat, smazat, exportovat nebo importovat dokument",
  "documentMenu.rename": "Přejmenovat",
  "documentMenu.duplicate": "Duplikovat",
  "documentMenu.delete": "Smazat",
  "documentMenu.exportTemplate": "Exportovat šablonu…",
  "documentMenu.importTemplate": "Importovat šablonu…"
} satisfies Catalogue;
