/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Podklad a dokument sú ten istý výkres (Samuel 20. 12.: "malo by to byť to isté"). Podklad z UNDERLAYS_LOAD,
 * ktorý knižnica dokumentov (DOCUMENTS_LOAD) ešte nemá, sa do nej doplní z jeho PDF, takže sa dá otvoriť ako
 * samostatná karta; a výkres otvorený ako karta (DOCUMENT_OPEN, "Skontrolovať v prehliadači") zapne svoj
 * umiestnený podklad v 3D, aby ho nebolo treba zapínať ručne v menu Podklady.
 */

import { useViewerStore } from '../store/index.js';
import type { ViewerDocument } from '../store/slices/documentsSlice.js';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { underlayOn } from './underlaysPlan.js';

/** Doplní podklad `id` do knižnice dokumentov, ak tam chýba; false, keď taký podklad nie je. */
export function ensureUnderlayDocument(id: string): boolean {
  const store = useViewerStore.getState();
  if (store.viewerDocuments.has(id)) return true;
  const drawing = store.underlayDrawings.get(id);
  if (!drawing) return false;
  store.setViewerDocuments([
    ...store.viewerDocuments.values(),
    { id, name: drawing.name, kind: 'drawing', url: drawing.pdfUrl, mime: 'application/pdf' },
  ]);
  return true;
}

/** Otvorí podklad ako kartu PDF (menu Podklady). */
export function openUnderlayDocument(id: string): void {
  if (ensureUnderlayDocument(id)) useViewerStore.getState().openDocument(id);
}

/** Zapne umiestnený podklad výkresu v 3D (aj celé podklady v 3D); neumiestnený ani neznámy nechá tak. */
export function showUnderlayOf(id: string): void {
  const drawing = useViewerStore.getState().underlayDrawings.get(id);
  if (!drawing?.placement) return;
  const u = useAimUnderlays3d.getState();
  if (u.hidden) u.setShown(true);
  if (!underlayOn(u.overrides[id])) u.setUnderlayOn(id, true);
}

/** Knižnica hosta doplnená o podklady, ktoré sú práve otvorené ako karta a host ich nepozná. */
export function withOpenUnderlayDocs(docs: readonly ViewerDocument[]): ViewerDocument[] {
  const store = useViewerStore.getState();
  const known = new Set(docs.map((d) => d.id));
  const kept = store.docTabs
    .map((tab) => tab.docId)
    .filter((id) => !known.has(id) && store.underlayDrawings.has(id))
    .flatMap((id) => store.viewerDocuments.get(id) ?? []);
  return [...docs, ...kept];
}
