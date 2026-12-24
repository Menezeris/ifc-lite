/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Opens the wall editor over the PDF of a drawing (AIM D-321). */

import { useViewerStore } from '@/store';
import { useAimDigitize } from './aimDigitize.js';
import { editWalls } from './roomsEdit.js';
import { ensureUnderlayDocument } from './underlayDocument.js';

/** False when the viewer does not have the drawing as a PDF. */
export function openSheetWalls(documentId: string): boolean {
  const known = useViewerStore.getState().viewerDocuments.has(documentId) || ensureUnderlayDocument(documentId);
  if (!known) return false;
  if (useViewerStore.getState().activeDocTabId !== documentId) useViewerStore.getState().openDocument(documentId);
  // a room or an element half drawn would take the clicks meant for the walls
  useAimDigitize.setState({ tool: 'select', draft: null, selected: null });
  void editWalls(documentId, 'sheet');
  return true;
}
