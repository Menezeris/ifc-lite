/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Digitalizácia výkresov vo vieweri (AIM D-292 F1): stav lišty na záložke výkresu a žiadosti na hosta
 * (`PASSPORT_REQUEST`). Výrobcom pasportu ostáva Digitalizácia výkresov AIM; viewer je len jej obrazovka:
 * každé potvrdenie a zamietnutie zapíše host cez passport API s právami prihláseného človeka. Kým je lišta
 * zapnutá, každých 30 s sa pýta na rozpracovaný model (`wip`); novú zapísanú verziu host načíta sám.
 */

import { create } from 'zustand';
import { idsHostPost } from './idsHost.js';
import { buildPassportRequest, isPassportResult, type PassportAction } from './digitize-protocol.js';
import { nextCandidate, parseLayers, reviewOrder, type DigitizeLayers, type Pt } from './digitizePlan.js';
import type { SheetMeta } from './sheetMeta.js';
import { parsePackageSheets, type PackageSheet } from './packageSheets.js';

const TIMEOUT_MS = 60_000;
const WIP_POLL_MS = 30_000;

/** Čo vieme o dokumente: ešte nevieme, nie je to výkres na digitalizáciu, alebo je (a jeho názov). */
export type SheetKnown = { kind: 'unknown' } | { kind: 'none' } | {
  kind: 'sheet'; name: string; calibrated: number[]; siblings?: PackageSheet[];
  /** The package whose model the drawing agent builds: nothing is digitized by hand on its drawings (AIM D-444). */
  agent?: string;
};

/** A drawing of a package the agent builds; its id, else null. */
export const agentPackageOf = (known: SheetKnown | undefined): string | null => (known?.kind === 'sheet' ? (known.agent ?? null) : null);

export type WipPhase = 'none' | 'building' | 'review' | 'failed' | 'ready';

/** F2: výber návrhov, kreslenie miestnosti (klik po rohoch) alebo prvku (klik, typ z palety). */
export type DigitizeTool = 'select' | 'room' | 'element' | 'calibrate';

export interface DigitizeState {
  /** Odpoveď `sheet` pre každý dokument, aby sa neopakovala pri každom prepnutí záložky. */
  sheets: Record<string, SheetKnown>;
  /** Dokument, na ktorom je lišta zapnutá (jedna naraz). */
  activeDoc: string | null;
  /** Posledný otvorený výkres Digitalizácie (pre prepínač režimu na ribbone AIM). */
  lastSheet: string | null;
  page: number;
  layers: DigitizeLayers | null;
  selected: string | null;
  busy: boolean;
  error: string | null;
  wip: WipPhase;
  tool: DigitizeTool;
  /** Kláves typu prvku z palety (ELEMENT_PALETTE). */
  elementKey: string;
  /** Rozkreslená miestnosť: rohy v bodoch PDF a jej strana. */
  draft: { page: number; points: Pt[] } | null;
  /** Vybraná potvrdená miestnosť alebo prvok (uzol AIM). */
  selectedNode: string | null;
  /** Podlažie a mierka výkresu (uložené alebo návrh), F2. */
  meta: SheetMeta | null;
  /** Kalibrované strany aktívneho výkresu (bez kalibrácie sa nedá kresliť). */
  calibrated: number[];
  /** Riadok nástrojov nad výkresom otvorený alebo zatvorený človekom; null = otvorí sa, len keď ho výkres potrebuje. */
  toolsOpen: boolean | null;
  /** Veľkosť strán v bodoch PDF, ako ju prečítal pdf.js (AIM ju potrebuje pri neindexovanom výkrese). */
  pageSizes: Record<number, Pt>;
}

export const useAimDigitize = create<DigitizeState>()(() => ({
  sheets: {}, activeDoc: null, lastSheet: null, page: 1, layers: null, selected: null, busy: false, error: null, wip: 'none',
  tool: 'select', elementKey: '1', draft: null, selectedNode: null, meta: null, calibrated: [], pageSizes: {}, toolsOpen: null,
}));

let seq = 0;
const pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
let wipTimer: ReturnType<typeof setInterval> | null = null;

export function request(action: PassportAction, payload: Record<string, unknown>): Promise<unknown> {
  const post = idsHostPost();
  if (!post) return Promise.reject(new Error('Viewer nie je pripojený k AIM.'));
  const id = `passport-${Date.now().toString(36)}-${++seq}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('AIM neodpovedal.'));
    }, TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    post(buildPassportRequest(id, action, payload) as unknown as Record<string, unknown>);
  });
}

/** `PASSPORT_RESULT` od hosta (most ho sem pošle). */
export function handlePassportResult(raw: unknown): void {
  if (!isPassportResult(raw)) return;
  const p = pending.get(raw.id);
  if (!p) return;
  pending.delete(raw.id);
  clearTimeout(p.timer);
  if (raw.ok) p.resolve(raw.data);
  else p.reject(Object.assign(new Error(raw.error ?? raw.code ?? 'Žiadosť zlyhala.'), { code: raw.code }));
}

/** Odpojenie mosta: čakajúce žiadosti zlyhajú, lišta sa vypne. */
export function stopDigitize(): void {
  for (const [, p] of pending) {
    clearTimeout(p.timer);
    p.reject(new Error('Spojenie s AIM sa prerušilo.'));
  }
  pending.clear();
  setActive(null);
  noneAt.clear();
  useAimDigitize.setState({ sheets: {} });
}

const RUNNING = new Set(['planning', 'confirmed', 'applying']);
const NEEDS_PERSON = new Set(['awaiting_confirmation', 'stale']);

/** Fáza rozpracovaného modelu z odpovede `wip` (ako záložka Model v shelli). */
export function wipPhaseOf(state: unknown): WipPhase {
  const s = state && typeof state === 'object' ? (state as Record<string, unknown>) : {};
  const last = s.last && typeof s.last === 'object' ? (s.last as Record<string, unknown>) : null;
  const status = typeof last?.status === 'string' ? last.status : null;
  if (status && RUNNING.has(status)) return 'building';
  if (status && NEEDS_PERSON.has(status)) return 'review';
  if (status === 'failed') return 'failed';
  return s.built ? 'ready' : 'none';
}

const pageList = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && n > 0) : []);

/** Kedy sa naposledy zistilo, že dokument nie je výkres Digitalizácie (aby sa "nie" nedržalo celú reláciu). */
const noneAt = new Map<string, number>();
/** "Nie" platí len chvíľu: výkres mohol prísť do balíka až po prvom otvorení (Samuel 20. 12., keep-alive viewer). */
const NONE_TTL_MS = 15_000;

/**
 * Je dokument digitalizovaný výkres? "Áno" platí celú reláciu; "nie" alebo chyba len NONE_TTL_MS, potom sa pri
 * ďalšom otvorení pýta znova. Chyba spojenia sa zapíše do konzoly (predtým sa tvárila ako "nie je výkres").
 */
export async function probeSheet(docId: string): Promise<void> {
  const prev = useAimDigitize.getState().sheets[docId];
  if (prev?.kind === 'sheet' || prev?.kind === 'unknown') return;
  if (prev?.kind === 'none' && Date.now() - (noneAt.get(docId) ?? 0) < NONE_TTL_MS) return;
  useAimDigitize.setState((s) => ({ sheets: { ...s.sheets, [docId]: { kind: 'unknown' } } }));
  let known: SheetKnown = { kind: 'none' };
  try {
    const data = (await request('sheet', { document_id: docId })) as { sheet?: { name?: unknown; calibrated_pages?: unknown } | null; package_sheets?: unknown; agent_package?: unknown } | null;
    if (data?.sheet) known = {
      kind: 'sheet',
      name: typeof data.sheet.name === 'string' ? data.sheet.name : '',
      calibrated: pageList(data.sheet.calibrated_pages),
      siblings: parsePackageSheets(data.package_sheets),
      ...(typeof data.agent_package === 'string' ? { agent: data.agent_package } : {}),
    };
  } catch (err) {
    console.warn('[aim digitize] sheet probe failed', err);
    known = { kind: 'none' };
  }
  if (known.kind === 'none') noneAt.set(docId, Date.now());
  const byHand = known.kind === 'sheet' && !known.agent;
  useAimDigitize.setState((s) => ({ sheets: { ...s.sheets, [docId]: known }, ...(byHand ? { lastSheet: docId } : {}) }));
  // D-292 (Samuel 16 Dec): výkres z Digitalizácie sa otvorí rovno v režime digitalizácie, kým ho človek nevypne.
  if (restsForAgent(known)) return;
  if (byHand && !useAimDigitize.getState().activeDoc && !dismissed.has(docId)) setActive(docId);
}

/**
 * Host otvoril dokument (DOCUMENT_OPEN, napr. "Skontrolovať v prehliadači" v kroku Kontrola): zistí sa znova, či je
 * to výkres Digitalizácie, a ak áno, zapne sa na ňom režim, aj keď bol predtým vypnutý alebo bola otvorená iná
 * karta. Karta už otvorená z predošlého kliku inak nové zisťovanie nespustí (efekt lišty beží len pri novom id).
 */
export async function openSheetFromHost(docId: string): Promise<void> {
  const prev = useAimDigitize.getState().sheets[docId];
  if (prev?.kind === 'none') {
    noneAt.delete(docId);
    useAimDigitize.setState((s) => {
      const { [docId]: _gone, ...rest } = s.sheets;
      return { sheets: rest };
    });
  }
  await probeSheet(docId);
  const known = useAimDigitize.getState().sheets[docId];
  if (known?.kind !== 'sheet' || restsForAgent(known)) return;
  dismissed.delete(docId);
  if (useAimDigitize.getState().activeDoc !== docId) setActive(docId);
}

/** A drawing of the agent's package came to the front: the tools by hand go away with the drawing they were on. */
function restsForAgent(known: SheetKnown): boolean {
  if (!agentPackageOf(known)) return false;
  if (useAimDigitize.getState().activeDoc) setActive(null);
  useAimDigitize.setState({ lastSheet: null });
  return true;
}

/** Výkresy, na ktorých človek režim vypol: znova sa nezapne sám. */
const dismissed = new Set<string>();

/**
 * Karta výkresu prišla dopredu (Samuel 20. 12.: návrhy neboli vidieť): známy výkres Digitalizácie, ktorý človek
 * nevypol, prevezme režim, aj keď bol zapnutý na inom výkrese. Predtým sa zapínal len pri prvom zistení a len bez
 * iného aktívneho výkresu.
 */
export function activateIfSheet(docId: string): void {
  const st = useAimDigitize.getState();
  const known = st.sheets[docId];
  if (known?.kind !== 'sheet' || restsForAgent(known)) return;
  if (st.lastSheet === null) useAimDigitize.setState({ lastSheet: docId });
  if (dismissed.has(docId) || st.activeDoc === docId) return;
  setActive(docId);
}

/** Prepínač režimu "Digitalizácia výkresov" (ribbon AIM aj lišta dokumentu): vypne ho, alebo zapne na výkrese. */
export function toggleDigitize(docId?: string): void {
  const { activeDoc, lastSheet } = useAimDigitize.getState();
  if (activeDoc && (!docId || docId === activeDoc)) {
    dismissed.add(activeDoc);
    setActive(null);
    return;
  }
  const target = docId ?? lastSheet;
  if (!target || agentPackageOf(useAimDigitize.getState().sheets[target])) return;
  dismissed.delete(target);
  setActive(target);
}

/** The model version the proposals on the screen come from; a newer one means they were decided elsewhere. */
let builtSeen: { doc: string; built: string } | null = null;

/** Audit 24 Dec: rooms confirmed in the platform page stayed "to review" here until the drawing was opened again. */
function followBuilt(doc: string, state: unknown): void {
  const raw = state && typeof state === 'object' ? (state as { built?: { intake_id?: unknown } | null }).built?.intake_id : null;
  const built = typeof raw === 'string' ? raw : '';
  const newer = builtSeen?.doc === doc && builtSeen.built !== built;
  // busy: the version stays unseen, so the next tick reads it
  if (newer && useAimDigitize.getState().busy) return;
  builtSeen = { doc, built };
  if (!newer) return;
  void reload();
  void refreshSiblings(doc);
}

/** The counts in the drawing switcher, read again. */
async function refreshSiblings(doc: string): Promise<void> {
  try {
    const data = (await request('sheet', { document_id: doc })) as { package_sheets?: unknown } | null;
    const siblings = parsePackageSheets(data?.package_sheets);
    useAimDigitize.setState((s) => {
      const known = s.sheets[doc];
      return known?.kind === 'sheet' ? { sheets: { ...s.sheets, [doc]: { ...known, siblings } } } : {};
    });
  } catch {
    /* the old counts stay, the next model version asks again */
  }
}

export async function tickWip(): Promise<void> {
  try {
    // the drawing names its package to AIM: the model of that package is built and shown (laptop 24 Dec)
    const doc = useAimDigitize.getState().activeDoc;
    const data = (await request('wip', doc ? { document_id: doc } : {})) as { state?: unknown } | null;
    useAimDigitize.setState({ wip: wipPhaseOf(data?.state) });
    if (doc && doc === useAimDigitize.getState().activeDoc) followBuilt(doc, data?.state);
  } catch {
    /* čitateľ alebo bez služby IFC: lišta funguje, model sa len nestavia */
  }
}

/** Zapne lištu na dokumente (alebo vypne pri `null`). */
export function setActive(docId: string | null): void {
  if (wipTimer) clearInterval(wipTimer);
  wipTimer = null;
  useAimDigitize.setState({
    activeDoc: docId, layers: null, selected: null, error: null, busy: false, tool: 'select', draft: null, selectedNode: null,
    meta: null, pageSizes: {},
    // opened by the person it stays open on the next drawing, closed it opens again for a drawing that needs it
    toolsOpen: useAimDigitize.getState().toolsOpen || null,
    calibrated: (() => {
      const known = docId ? useAimDigitize.getState().sheets[docId] : undefined;
      return known?.kind === 'sheet' ? known.calibrated : [];
    })(),
  });
  if (!docId) return;
  void reload();
  void tickWip();
  wipTimer = setInterval(() => void tickWip(), WIP_POLL_MS);
}

export function setPage(page: number): void {
  if (useAimDigitize.getState().page !== page) useAimDigitize.setState({ page, selected: null });
}

export async function reload(): Promise<void> {
  const doc = useAimDigitize.getState().activeDoc;
  if (!doc) return;
  try {
    const raw = await request('layers', { document_id: doc });
    if (useAimDigitize.getState().activeDoc === doc) useAimDigitize.setState({ layers: parseLayers(raw), error: null });
  } catch (err) {
    useAimDigitize.setState({ error: err instanceof Error ? err.message : String(err) });
  }
}

export function select(id: string | null): void {
  useAimDigitize.setState({ selected: id, ...(id ? { selectedNode: null } : {}) });
}

/** Tab / Shift+Tab: ďalší návrh na strane v poradí kontroly. */
export function step(dir: 1 | -1): void {
  const { layers, page, selected } = useAimDigitize.getState();
  if (!layers) return;
  useAimDigitize.setState({ selected: nextCandidate(reviewOrder(layers.candidates, page), selected, dir) });
}

/** What goes with the acceptance of a proposal (its outline changed by hand, roomOutlineEdit.ts); null = not now. */
type AnswerFields = (candidateId: string) => Promise<Record<string, unknown> | null>;
let answerFields: AnswerFields = async () => ({});
export function setAnswerFields(fn: AnswerFields): void {
  answerFields = fn;
}

/** Enter (potvrdiť) alebo Delete (zamietnuť) vybraný návrh; potom ďalší a nové vrstvy. */
export async function decide(action: 'confirm' | 'reject'): Promise<void> {
  const { activeDoc, layers, page, selected, busy } = useAimDigitize.getState();
  if (!activeDoc || !layers || !selected || busy) return;
  const fields = action === 'confirm' ? await answerFields(selected) : {};
  if (!fields) return;
  const order = reviewOrder(layers.candidates, page);
  const next = order.length > 1 ? nextCandidate(order, selected) : null;
  useAimDigitize.setState({ busy: true, error: null });
  try {
    await request(action, { document_id: activeDoc, candidate_id: selected, ...(Object.keys(fields).length > 0 ? { fields } : {}) });
    useAimDigitize.setState({ selected: next === selected ? null : next });
    await reload();
    if (action === 'confirm') void tickWip();
  } catch (err) {
    useAimDigitize.setState({ error: err instanceof Error ? err.message : String(err) });
  } finally {
    useAimDigitize.setState({ busy: false });
  }
}

/**
 * Potvrdí alebo zamietne návrhy zo zoznamu (jeden alebo všetky na strane, Samuel 17 Dec) jeden po druhom; prvá chyba
 * zastaví zvyšok a ukáže sa na lište, už rozhodnutý návrh sa preskočí. Vrstvy sa načítajú raz na konci.
 */
export async function decideMany(ids: string[], action: 'confirm' | 'reject'): Promise<number> {
  const { activeDoc, busy } = useAimDigitize.getState();
  if (!activeDoc || busy || ids.length === 0) return 0;
  useAimDigitize.setState({ busy: true, error: null });
  let done = 0;
  try {
    for (const id of ids) {
      try {
        await request(action, { document_id: activeDoc, candidate_id: id });
        done += 1;
      } catch (err) {
        // decided meanwhile by someone else or in the platform page: nothing to do, the rest goes on (audit 24 Dec)
        if ((err as { code?: unknown }).code !== 'proposal_closed') throw err;
      }
    }
  } catch (err) {
    useAimDigitize.setState({ error: err instanceof Error ? err.message : String(err) });
  } finally {
    const { selected } = useAimDigitize.getState();
    useAimDigitize.setState({ busy: false, ...(selected && ids.includes(selected) ? { selected: null } : {}) });
    await reload();
    if (action === 'confirm' && done > 0) void tickWip();
  }
  return done;
}
