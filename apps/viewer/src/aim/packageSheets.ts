/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The drawings of the open drawing's package (AIM `sheet` answers `package_sheets`), so the digitizing bar can go
 * through them (Samuel 24 Dec: "tie výkresy na kontrolu z konkrétneho balíka by som si mal vedieť preklikávať aj tu
 * v prehliadači"). Drawings with proposals to check come first, then the other drawings, documents without a drawing
 * last; within each group the order AIM gives (by storey).
 */

export interface PackageSheet {
  id: string;
  name: string;
  sheetType: string | null;
  role: string | null;
  storey: string | null;
  proposed: number;
}

const MAX_SHEETS = 200;
const DOCUMENT_TYPES = new Set(['document', 'report']);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v.slice(0, 300) : null);

/** The package's drawings from the host's answer; anything malformed is left out. */
export function parsePackageSheets(raw: unknown): PackageSheet[] {
  if (!Array.isArray(raw)) return [];
  const out: PackageSheet[] = [];
  for (const r of raw.slice(0, MAX_SHEETS)) {
    if (!isObj(r) || typeof r.id !== 'string' || !r.id) continue;
    const proposed = typeof r.proposed === 'number' && Number.isFinite(r.proposed) && r.proposed > 0 ? Math.floor(r.proposed) : 0;
    out.push({ id: r.id, name: str(r.name) ?? '', sheetType: str(r.sheet_type), role: str(r.role), storey: str(r.storey), proposed });
  }
  return out;
}

/** A document without a drawing to digitize (a report, a list, or one a person set aside). */
export function isPlainDocument(s: PackageSheet): boolean {
  return !s.sheetType || DOCUMENT_TYPES.has(s.sheetType) || s.role === 'ignore';
}

/** 0 = proposals to check, 1 = another drawing, 2 = a document without a drawing. */
export function sheetGroup(s: PackageSheet): 0 | 1 | 2 {
  if (isPlainDocument(s)) return 2;
  return s.proposed > 0 ? 0 : 1;
}

/** The order the bar offers them in. */
export function orderedSheets(list: readonly PackageSheet[]): PackageSheet[] {
  return list.map((s, i) => ({ s, i })).sort((a, b) => sheetGroup(a.s) - sheetGroup(b.s) || a.i - b.i).map((x) => x.s);
}

/** The drawing before (-1) or after (+1) the open one in that order, null at the ends. */
export function neighbourSheet(list: readonly PackageSheet[], current: string | null, dir: 1 | -1): string | null {
  const order = orderedSheets(list);
  const at = order.findIndex((s) => s.id === current);
  const next = order[at === -1 ? (dir > 0 ? 0 : order.length - 1) : at + dir];
  return next ? next.id : null;
}

/**
 * The tabs after the picker put drawing `to` in place of `from` (Samuel 24 Dec: every arrow opened another tab): `to`
 * takes the place of `from`, a tab of `to` open elsewhere goes, the others stay in their order.
 */
export function replacedTabs<T extends { docId: string }>(tabs: readonly T[], from: string | null, to: T): T[] {
  const at = from === null ? -1 : tabs.findIndex((t) => t.docId === from);
  const rest = tabs.filter((t) => t.docId !== to.docId);
  if (at === -1) return [...rest, to];
  const place = rest.findIndex((t) => t.docId === from);
  return rest.map((t, i) => (i === place ? to : t));
}
