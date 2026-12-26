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
  /** Samuel 20 Dec (feedback 23): a proposal already in the model has its node (pset Tect_Digitization Stav=Návrh). */
  node_id?: string | null;
  /** Čo o návrhu povedala kontrola AI (návrh nakreslený cez výkres, AIM D-292): chybné/neisté s dôvodom, alebo doplnené. */
  ai_check?: DigitizeCheck | null;
  /** Sent back to the AI with a comment (Samuel 23 Dec): waits for the next reading of the drawing. */
  rework_note_id?: string | null;
  /** `manual` = a person drew it. */
  source?: string;
  printed_area_m2?: number | null;
}

export interface DigitizeCheck {
  verdict: 'wrong' | 'unsure' | 'missing';
  issue?: 'not_in_drawing' | 'wrong_place' | 'wrong_size' | 'wrong_type' | 'wrong_label' | 'two_in_one' | 'other';
  note?: string | null;
}

export interface DigitizeNode {
  id: string;
  object_type: 'space' | 'asset';
  name: string | null;
  ifc_guid?: string | null;
  /** `_passport` uzla; `state: verified` po kontrole na mieste (R15). */
  passport?: { state?: string } | null;
  plan: { page: number; outline_pt?: Pt[]; at_pt?: Pt; rotation_deg?: number; area_m2?: number; printed_area_m2?: number | null };
}

export interface DigitizeLayers {
  candidates: DigitizeCandidate[];
  nodes: DigitizeNode[];
  findings: Array<{ code: string; ids: string[]; detail?: string }>;
}

/** Strana PDF: `view` z pdf.js ([x0, y0, x1, y1] v bodoch). */
export type PageBox = [number, number, number, number];

/**
 * The page box the points are measured in: from the page's lower left corner, as the sheet job stores them (PyMuPDF
 * `page.rect`, y flipped). pdf.js `page.view` keeps the PDF's own origin, which drawing exports often centre on 0
 * (OCB: -1630,-842 .. 1630,842), and every proposal then showed half a page to the right and up (Samuel 22 Dec).
 */
export function pageBoxOf(view: ArrayLike<number>): PageBox {
  return [0, 0, view[2] - view[0], view[3] - view[1]];
}

const isPt = (v: unknown): v is Pt => Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number';

/** Bod PDF na percentá strany (vľavo hore = 0 %, 0 %). */
export function toPercent(box: PageBox, p: Pt): { x: number; y: number } {
  const w = box[2] - box[0];
  const h = box[3] - box[1];
  if (!(w > 0) || !(h > 0)) return { x: 0, y: 0 };
  return { x: ((p[0] - box[0]) / w) * 100, y: ((box[3] - p[1]) / h) * 100 };
}

/** Percentá strany (klik) späť na bod PDF, zaokrúhlený na stotiny bodu. */
export function fromPercent(box: PageBox, x: number, y: number): Pt {
  const w = box[2] - box[0];
  const h = box[3] - box[1];
  return [round2(box[0] + (x / 100) * w), round2(box[3] - (y / 100) * h)];
}

const round2 = (v: number) => Math.round(v * 100) / 100;


/** Prvky z palety ako v shelli (klávesy 1 až 8); USERDEFINED nesie aj object_type. */
export const ELEMENT_PALETTE: ReadonlyArray<{ ifc_type: string; predefined_type?: string; object_type?: string; key: string }> = [
  { ifc_type: 'IfcAirTerminal', predefined_type: 'DIFFUSER', key: '1' },
  { ifc_type: 'IfcFan', key: '2' },
  { ifc_type: 'IfcDamper', predefined_type: 'FIREDAMPER', key: '3' },
  { ifc_type: 'IfcSpaceHeater', predefined_type: 'RADIATOR', key: '4' },
  { ifc_type: 'IfcElectricDistributionBoard', predefined_type: 'DISTRIBUTIONBOARD', key: '5' },
  { ifc_type: 'IfcValve', predefined_type: 'ISOLATING', key: '6' },
  { ifc_type: 'IfcFireSuppressionTerminal', predefined_type: 'USERDEFINED', object_type: 'FireExtinguisher', key: '7' },
  { ifc_type: 'IfcUnitaryEquipment', predefined_type: 'SPLITSYSTEM', key: '8' },
];

/** Uzol podľa GlobalId (výber v 3D -> výkres). */
/** Is the node a proposal written into the model and not yet accepted? Its candidate is what the drawing shows. */
export function isProposedNode(n: DigitizeNode): boolean {
  return n.passport?.state === 'proposed';
}

/** The open proposal whose node this is, or null. */
export function candidateOfNode(candidates: readonly DigitizeCandidate[], nodeId: string): DigitizeCandidate | null {
  return candidates.find((c) => c.state === 'proposed' && c.node_id === nodeId) ?? null;
}

export function nodeOfGuid(nodes: DigitizeNode[], guid: string | null): DigitizeNode | null {
  if (!guid) return null;
  return nodes.find((n) => n.ifc_guid === guid) ?? null;
}

/** Where a proposal lies now: its room or element of the model when a person already moved it there (D-321). */
export function placedCandidate(c: DigitizeCandidate, nodes: readonly DigitizeNode[]): DigitizeCandidate {
  const plan = c.node_id ? nodes.find((n) => n.id === c.node_id)?.plan : undefined;
  const at = c.kind === 'room' ? plan?.outline_pt : plan?.at_pt;
  return at ? { ...c, outline_pt: at } : c;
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
