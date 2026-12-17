/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * One list of the selection's documents for the Records tab (AIM D-278, Samuel 16 Dec 2026): a document shows once,
 * even when it comes both from the IFC file (an IfcDocumentReference by IfcRelAssociatesDocument) and from AIM (the
 * import paired that reference with the library document and wrote the same link, "priamo"). The row keeps both
 * sources for its detail: the IFC attributes and how AIM reaches it (direct or inherited through a zone, storey,
 * group or type). Pure, so the pairing has unit tests.
 */

import type { QueryDocument, SelectionDocument } from './documentsQuery';
import { libraryDocumentFor, type IfcDocumentFields, type LinkableDocument } from './docReferenceLink';

/** The IFC document fields the list reads (structurally a parser `DocumentInfo`). */
export interface IfcRecordDocument extends IfcDocumentFields {
  name?: string;
  description?: string;
  purpose?: string;
  intendedUse?: string;
  revision?: string;
  type?: string;
  expressId?: number;
  unresolved?: boolean;
}

export interface RecordDocumentRow<D extends LinkableDocument & QueryDocument, I extends IfcRecordDocument> {
  key: string;
  name: string;
  page?: number;
  /** The AIM entry (library document, path), when AIM knows the document. */
  aim?: SelectionDocument<D>;
  /** The IFC reference of the file, when the model carries it. */
  ifc?: I;
  /** The library document to open: the AIM entry's, else the one the IFC reference points to. */
  doc: D | null;
}

function norm(text: string | undefined): string {
  return (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

/**
 * AIM entries first (host order: direct, then inherited), each IFC reference merged into the AIM entry of the same
 * document (same library document, else same name) and preferring a direct entry; IFC references AIM does not know
 * follow as their own rows. Each AIM entry takes at most one IFC reference.
 */
export function recordDocuments<D extends LinkableDocument & QueryDocument, I extends IfcRecordDocument>(
  aimDocs: readonly SelectionDocument<D>[],
  ifcDocs: readonly I[],
  library: Iterable<D>,
): RecordDocumentRow<D, I>[] {
  const lib = [...library];
  const rows: RecordDocumentRow<D, I>[] = aimDocs.map((aim) => ({
    key: aim.key,
    name: aim.name,
    ...(aim.page ? { page: aim.page } : {}),
    aim,
    doc: aim.doc,
  }));
  const extra: RecordDocumentRow<D, I>[] = [];
  ifcDocs.forEach((ifc, index) => {
    const target = libraryDocumentFor(ifc, lib);
    const free = rows.filter((row) => !row.ifc);
    const byDoc = target ? free.filter((row) => row.doc?.id === target.id) : [];
    const names = [norm(ifc.name), norm(ifc.identification)].filter(Boolean);
    const byName = byDoc.length > 0 ? [] : free.filter((row) => names.includes(norm(row.name)));
    const candidates = byDoc.length > 0 ? byDoc : byName;
    const row = candidates.find((r) => !r.aim?.aim) ?? candidates[0];
    if (row) {
      row.ifc = ifc;
      return;
    }
    extra.push({
      key: `ifc:${ifc.expressId ?? index}`,
      name: ifc.name || ifc.identification || ifc.location || '',
      ifc,
      doc: target,
    });
  });
  return [...rows, ...extra];
}
