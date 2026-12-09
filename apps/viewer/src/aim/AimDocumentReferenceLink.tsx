/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Click-through from an IFC document in the properties panel to the stored
 * copy in the viewer's document library (AIM, 9. 12. 2026), mounted by AIM-FORK
 * blocks in components/viewer/properties/DocumentCard.tsx. The match is pure
 * (docReferenceLink.ts); a click opens the document as a tab next to 3D, like
 * the selection's documents in the Documents panel.
 */

import { useMemo } from 'react';
import { useViewerStore, type ViewerDocument } from '@/store';
import { libraryDocumentFor, type IfcDocumentFields } from './docReferenceLink';

/** The library document an IFC document points to, or null (no host, no match). */
export function useAimLibraryDocument(info: IfcDocumentFields): ViewerDocument | null {
  const docs = useViewerStore((s) => s.viewerDocuments);
  const { identification, location } = info;
  return useMemo(() => libraryDocumentFor({ identification, location }, docs.values()), [docs, identification, location]);
}

/** A property value that opens the library document. */
export function AimDocumentValueLink({ doc, value }: { doc: ViewerDocument; value: string }) {
  const openDocument = useViewerStore((s) => s.openDocument);
  return (
    <button
      type="button"
      onClick={() => openDocument(doc.id)}
      title={`Otvoriť dokument ${doc.name}`}
      data-aim-document-link={doc.id}
      className="text-left font-mono text-sky-600 dark:text-sky-400 underline hover:text-sky-800 dark:hover:text-sky-300 break-all"
    >
      {value}
    </button>
  );
}
