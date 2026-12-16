/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Čistá matematika lišty Digitalizácia (AIM D-292 F1): body výkresu v bodoch PDF (počiatok vľavo dole, y hore, ako
 * ich AIM drží v `_plan` a v návrhoch) na percentá strany, poradie kontroly a farba istoty. Rovnaké pravidlá ako
 * kontrola výkresov v shelli (`packages/app/src/lib/passport-sheets.ts`), aby sa Enter/Delete/Tab správali rovnako.
 */

export type Pt = [number, number];

export interface DigitizeCandidate {
  id: string;
  page: number;
  kind: 'room' | 'element';
  outline_pt: Pt[] | Pt;
  label: string | null;
  long_name: string | null;
  ifc_type: string | null;
  confidence: number | null;
  state: 'proposed' | 'rejected' | 'confirmed';
}

export interface DigitizeNode {
  id: string;
  object_type: 'space' | 'asset';
  name: string | null;
  plan: { page: number; outline_pt?: Pt[]; at_pt?: Pt };
}

export interface DigitizeLayers {
  candidates: DigitizeCandidate[];
  nodes: DigitizeNode[];
  findings: Array<{ code: string; ids: string[]; detail?: string }>;
}

/** Strana PDF: `view` z pdf.js ([x0, y0, x1, y1] v bodoch). */
export type PageBox = [number, number, number, number];

const isPt = (v: unknown): v is Pt => Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number';

/** Bod PDF na percentá strany (vľavo hore = 0 %, 0 %). */
export function toPercent(box: PageBox, p: Pt): { x: number; y: number } {
  const w = box[2] - box[0];
  const h = box[3] - box[1];
  if (!(w > 0) || !(h > 0)) return { x: 0, y: 0 };
  return { x: ((p[0] - box[0]) / w) * 100, y: ((box[3] - p[1]) / h) * 100 };
}

/** Obrys v percentách pre SVG `points` vo viewBox 0..100. */
export function ringPoints(box: PageBox, ring: Pt[]): string {
  return ring.map((p) => {
    const q = toPercent(box, p);
    return `${round(q.x)},${round(q.y)}`;
  }).join(' ');
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Bod návrhu: bod prvku, pri miestnosti stred jej rohov. */
export function candidatePin(c: Pick<DigitizeCandidate, 'outline_pt'>): Pt {
  if (isPt(c.outline_pt)) return c.outline_pt;
  const ring = c.outline_pt as Pt[];
  if (ring.length === 0) return [0, 0];
  const sum = ring.reduce<Pt>((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
  return [sum[0] / ring.length, sum[1] / ring.length];
}

/** Návrhy na kontrolu na strane: najnižšia istota prvá, potom zhora zľava. */
export function reviewOrder(candidates: DigitizeCandidate[], page: number): DigitizeCandidate[] {
  return candidates
    .filter((c) => c.page === page && c.state === 'proposed')
    .sort((a, b) => {
      const ca = a.confidence ?? 0;
      const cb = b.confidence ?? 0;
      if (ca !== cb) return ca - cb;
      const pa = candidatePin(a);
      const pb = candidatePin(b);
      return pb[1] - pa[1] || pa[0] - pb[0];
    });
}

/** Ďalší návrh po `currentId` (Tab), dokola; bez aktuálneho prvý. */
export function nextCandidate(order: DigitizeCandidate[], currentId: string | null, step: 1 | -1 = 1): string | null {
  if (order.length === 0) return null;
  const at = order.findIndex((c) => c.id === currentId);
  if (at < 0) return order[0].id;
  return order[(at + step + order.length) % order.length].id;
}

/** Pásmo istoty: nízka (červená), stredná (oranžová), vysoká (zelená); ručné a neznáme ako vysoká. */
export function confidenceBand(confidence: number | null): 'low' | 'medium' | 'high' {
  if (confidence === null) return 'high';
  if (confidence < 0.5) return 'low';
  if (confidence < 0.8) return 'medium';
  return 'high';
}

/** Vrstvy od hosta: len to, čo vie vrstva nakresliť (tvar overený, zlé položky vynechané). */
export function parseLayers(raw: unknown): DigitizeLayers {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = (v: unknown) => (Array.isArray(v) ? (v as Array<Record<string, unknown>>) : []);
  const candidates = list(obj.candidates).filter((c) =>
    typeof c.id === 'string' && typeof c.page === 'number' && (c.kind === 'room' || c.kind === 'element')
    && (isPt(c.outline_pt) || (Array.isArray(c.outline_pt) && (c.outline_pt as unknown[]).every(isPt))),
  ) as unknown as DigitizeCandidate[];
  const nodes = list(obj.nodes).filter((n) => {
    const plan = n.plan as Record<string, unknown> | undefined;
    return typeof n.id === 'string' && !!plan && typeof plan.page === 'number';
  }) as unknown as DigitizeNode[];
  const findings = list(obj.findings).filter((f) => typeof f.code === 'string' && Array.isArray(f.ids)) as unknown as DigitizeLayers['findings'];
  return { candidates, nodes, findings };
}
