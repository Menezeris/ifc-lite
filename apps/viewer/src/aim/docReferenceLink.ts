/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Document reference in the IFC properties -> document of the host's library
 * (AIM, 9. 12. 2026). An IFC document carries a `Location` relative to the
 * designers' folder (`../Dokumentacia/X.pdf`), which does not exist on the
 * web. The host (AIM) uploads that file and sends it in DOCUMENTS_LOAD with
 * the IFC `Identification` in `meta["Identifikácia"]`, so the card can open the
 * stored copy in the viewer. Pure; AimDocumentReferenceLink.tsx renders.
 *
 * Order: Identification equal to the library's Identifikácia, then the file
 * name of Location (without folders and extension) equal to the library's
 * Identifikácia or to the file name of its URL. Case and diacritics ignored.
 * Only a single match counts: two candidates open nothing rather than a guess.
 */

/** The document fields the match reads (structurally a `ViewerDocument`). */
export interface LinkableDocument {
  id: string;
  url: string;
  meta?: Readonly<Record<string, string>>;
}

/** The IFC document fields the match reads (structurally a parser `DocumentInfo`). */
export interface IfcDocumentFields {
  identification?: string;
  location?: string;
}

/** `meta` key in which the AIM host sends the IFC Identification (apps/aim document-meta.ts). */
export const IDENTIFICATION_META_KEY = 'Identifikácia';

/** Lowercase, without diacritics and surrounding blanks. */
function norm(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

/**
 * The file name of a path or URL without folders, query and extension:
 * `../Dokumentacia/A_B.pdf` -> `a_b`. Percent escapes are decoded when valid.
 * Empty when nothing is left.
 */
export function fileStem(location: string): string {
  let path = location.trim().replace(/[?#].*$/, '');
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep the raw text: a lone % is a legal character in a designer's file name
  }
  const base = path.split(/[\\/]/).filter((part) => part && part !== '.' && part !== '..').pop() ?? '';
  return norm(base.replace(/\.[a-z0-9]{1,5}$/i, ''));
}

function uniqueMatch<D extends LinkableDocument>(docs: readonly D[], test: (doc: D) => boolean): D | null {
  let found: D | null = null;
  for (const doc of docs) {
    if (!test(doc)) continue;
    if (found) return null;
    found = doc;
  }
  return found;
}

/**
 * The library document the IFC document points to, or null. Web locations
 * (http, https) are not matched here: the card links them directly.
 */
export function libraryDocumentFor<D extends LinkableDocument>(
  info: IfcDocumentFields,
  library: Iterable<D>,
): D | null {
  const docs = [...library];
  if (docs.length === 0) return null;
  const identOf = (doc: D) => norm(doc.meta?.[IDENTIFICATION_META_KEY] ?? '');

  const ident = norm(info.identification ?? '');
  if (ident) {
    const byIdent = uniqueMatch(docs, (doc) => identOf(doc) === ident);
    if (byIdent) return byIdent;
  }

  const location = info.location ?? '';
  if (!location || /^https?:\/\//i.test(location)) return null;
  const stem = fileStem(location);
  if (!stem) return null;
  return uniqueMatch(docs, (doc) => identOf(doc) === stem)
    ?? uniqueMatch(docs, (doc) => !doc.url.startsWith('blob:') && fileStem(doc.url) === stem);
}
