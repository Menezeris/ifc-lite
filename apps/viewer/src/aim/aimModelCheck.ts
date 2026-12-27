/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What the check of a model does (AIM D-405): reads what waits, writes answers and remarks, starts a correction, approves or gives back, and shows the
 * elements and drawings a question is about. Every read and write goes through the host (`PASSPORT_REQUEST` check_*, digitize-protocol.ts), so the rights
 * are those of the person in the platform. State is in `aimModelCheckStore.ts`.
 */

import { useViewerStore } from '@/store';
import { liftStartFold } from '@/components/viewer/welcome/useEmptyStartFold';
import { mobilePanelHost } from '@/lib/layout/form-factor';
import { request } from './aimDigitize.js';
import { guidForEntity } from './bridge-core.js';
import { normalizeDocRegion, useAimDocRegionStore } from './docRegion.js';
import { loadedModelUrls } from './modelUrls.js';
import { modelKey } from './storeyTreeFlat.js';
import { useAimViewTabs, withTabs } from './viewTabsStore.js';
import {
  EMPTY_CHECK, checkRests, checkShown, checkWorks, numbered, useModelCheck,
  type CheckHint, type CheckNews, type CheckPackage, type CheckRun, type CheckSource, type CheckVerdict, type CheckWaiting,
} from './aimModelCheckStore.js';

const TICK_MS = 5000;
/** While the agent works: its progress. While only the list is open: what somebody else wrote. */
const PACE = { works: 10_000, open: 30_000 };
/** The host selects what it was asked to show in more steps when the model loads first. */
const SHOWN_MS = 2500;
const RUN_OF_URL = /\/agent\/[^/]+\/([0-9a-f-]{36})\/model\.ifc/u;

const get = () => useModelCheck.getState();
const set = (patch: Partial<ReturnType<typeof get>>) => useModelCheck.setState(patch);
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

// ---------- reading ----------

let listSeq = 0;
const packageSeq = new Map<string, number>();
let timer: ReturnType<typeof setInterval> | null = null;
let readAt = 0;
let unwatch: (() => void) | null = null;

export async function refreshWaits(): Promise<void> {
  if (!get().announced) return;
  const seq = ++listSeq;
  readAt = Date.now();
  try {
    const data = (await request('check_list', {})) as { available?: boolean; runs?: CheckWaiting[]; page?: boolean };
    if (seq !== listSeq || !get().announced) return;
    const waits = Array.isArray(data.runs) ? data.runs : [];
    const { packageId, opened } = get();
    set({ waits, page: data.page === true, available: data.available === true, opened: waits.find((w) => w.package_id === packageId) ?? opened });
  } catch (err) {
    console.warn('[aim-bridge] check_list failed', err);
  }
  pace();
}

/** The runs of one package; an answer that is older than a later question is dropped. */
export async function loadPackage(packageId: string): Promise<CheckPackage | null> {
  const seq = (packageSeq.get(packageId) ?? 0) + 1;
  packageSeq.set(packageId, seq);
  try {
    const data = (await request('check_state', { package_id: packageId })) as CheckPackage;
    if (packageSeq.get(packageId) !== seq || !get().announced) return get().packages[packageId] ?? null;
    set({ packages: { ...get().packages, [packageId]: data } });
    return data;
  } catch (err) {
    if (packageSeq.get(packageId) === seq) set({ error: messageOf(err) });
    return null;
  }
}

/** Somebody wrote in the check on the page of the package, or the person came back to this window. */
export async function checkChanged(): Promise<void> {
  const { packageId, packages } = get();
  await Promise.all([refreshWaits(), ...(packageId && packages[packageId] ? [loadPackage(packageId)] : [])]);
  await afterApproval();
}

/** The approved model is written into the project: the scene gets it instead of the one that waited, and the check closes. What stayed open is a click away. */
async function afterApproval(): Promise<void> {
  const { open, packageId, packages, opened } = get();
  const run = packageId ? packages[packageId]?.runs[0] : undefined;
  if (!open || !opened || !run) return;
  if (run.status !== 'approved') return set({ draft: true });
  if (!run.intake?.applied_at || !get().draft) return;
  closeCheck();
  await request('check_show', target(opened.model, opened, [])).catch((err: unknown) => console.warn('[aim-bridge] check_show failed', err));
}

const writes = (run: CheckRun | undefined) => run?.status === 'approved' && !run.intake?.applied_at && !run.intake?.error;

function pace(): void {
  const { announced, open, waits } = get();
  const wanted = announced && (open || waits.some(checkWorks));
  if (wanted && timer === null) timer = setInterval(tick, TICK_MS);
  if (!wanted && timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function tick(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  const { waits, packageId, packages } = get();
  const works = waits.some(checkWorks) || (packageId !== null && writes(packages[packageId]?.runs[0]));
  if (Date.now() - readAt >= (works ? PACE.works : PACE.open) - TICK_MS / 2) void checkChanged();
}

const onFocus = () => void checkChanged();

export function setAnnounced(announced: boolean): void {
  if (!announced) {
    listSeq += 1;
    packageSeq.clear();
    unwatch?.();
    unwatch = null;
    globalThis.removeEventListener?.('focus', onFocus);
    useModelCheck.setState(EMPTY_CHECK, true);
    pace();
    return;
  }
  if (!get().announced) {
    set({ announced: true });
    globalThis.addEventListener?.('focus', onFocus);
    unwatch = useViewerStore.subscribe((now, was) => {
      if (now.selectedEntity !== was.selectedEntity) selected();
    });
  }
  void refreshWaits();
}

// ---------- the model in the scene ----------

const runOfModel = (modelId: string): string | null => {
  const { models } = useViewerStore.getState();
  const url = loadedModelUrls((id) => models.has(id)).find((m) => m.modelId === modelId)?.url;
  return (url && RUN_OF_URL.exec(url)?.[1]) || null;
};

const inScene = (runId: string): boolean => {
  const { models } = useViewerStore.getState();
  return loadedModelUrls((id) => models.has(id)).some((m) => RUN_OF_URL.exec(m.url)?.[1] === runId);
};

/** What waits for the model an element is of; a model whose correction runs is told apart, it takes no remarks now. */
export function waitingOf(modelId: string): { waiting: CheckWaiting; corrected: boolean } | null {
  const runId = runOfModel(modelId);
  const { waits } = get();
  if (!runId) {
    // the approved model takes remarks for its next correction (AIM D-414, D-417)
    const name = useViewerStore.getState().models.get(modelId)?.name;
    const approved = name === undefined ? undefined : waits.find((w) => w.status === 'approved' && w.model === modelKey(name).replace(/\.ifc$/iu, ''));
    return approved ? { waiting: approved, corrected: false } : null;
  }
  const own = waits.find((w) => w.id === runId && w.status === 'review');
  if (own) return { waiting: own, corrected: false };
  const correction = waits.find((w) => w.parent_id === runId && checkWorks(w));
  return correction ? { waiting: correction, corrected: true } : null;
}

const target = (model: string, waiting: CheckWaiting, guids: readonly string[]) => ({
  model, guids: [...guids], ...(waiting.beside ? { beside: waiting.beside } : {}),
});

/** The model that is there to look at: the one that waits, the one before a correction that has none yet, or the approved one in the project. */
const lookedAt = (run: { id: string; parent_id: string | null; status: string }, waiting: CheckWaiting) =>
  run.status === 'approved' ? waiting.model : `draft.${run.status === 'review' ? run.id : (run.parent_id ?? run.id)}`;

/** The model of the run is in the scene. */
export const looksAt = (w: CheckWaiting): boolean =>
  w.status === 'approved' ? [...useViewerStore.getState().models.keys()].some((id) => waitingOf(id)?.waiting.id === w.id)
    : inScene(w.status === 'review' ? w.id : (w.parent_id ?? w.id));

// ---------- the list ----------

/** Without a model the right column is folded; the list lifts the fold and gives it back when it closes. */
let lifted = false;
const openColumn = () => {
  lifted = liftStartFold('right') || lifted;
  useViewerStore.getState().openPanelInHome('properties', 'programmatic');
};

/** The run the button opens by itself: of the model in the scene, else the only one somebody waits for, else the only one. One that waits goes first. */
function nearest(shown: CheckWaiting[]): CheckWaiting | undefined {
  const loaded = [...useViewerStore.getState().models.keys()].map((id) => waitingOf(id)?.waiting).filter((w) => w !== undefined);
  const active = shown.filter((w) => !checkRests(w));
  const near = loaded.find((w) => !checkRests(w));
  if (near) return near;
  if (active.length > 0) return active.length === 1 && loaded.length === 0 ? active[0] : undefined;
  return loaded[0] ?? (shown.length === 1 && !get().page ? shown[0] : undefined);
}

/** Opens the list in the right column; `packageId` null = the nearest run, or a choice. */
export async function openCheck(packageId: string | null = null): Promise<void> {
  const shown = checkShown(get().waits);
  const waiting = packageId ? shown.find((w) => w.package_id === packageId) : nearest(shown);
  set({ open: true, view: 'list', error: null, packageId: waiting?.package_id ?? null, opened: waiting ?? null, draft: waiting !== undefined && waiting.status !== 'approved', tab: null, question: null });
  openColumn();
  pace();
  if (!waiting) return;
  // an approved model does not push another one out of the scene, the panel offers it (AIM D-417)
  if (waiting.status !== 'approved' && !looksAt(waiting)) void showModel(waiting);
  await loadPackage(waiting.package_id);
}

export const showModel = (waiting: CheckWaiting): Promise<void> =>
  request('check_show', target(lookedAt(waiting, waiting), waiting, [])).then(() => undefined, (err: unknown) => set({ error: messageOf(err) }));

/** Drawing digitization of the platform: the package of this model, or the list where a new one begins (AIM D-417). Starts nothing. */
export async function openPage(model: string | null = null): Promise<void> {
  set({ error: null });
  try {
    await request('check_page', model === null ? {} : { model });
  } catch (err) {
    set({ error: messageOf(err) });
  }
}

/** Back to the choice of a model. */
export function pickAnother(): void {
  set({ packageId: null, opened: null, tab: null, question: null, error: null });
}

export function closeCheck(): void {
  set({ open: false, view: 'list', packageId: null, opened: null, tab: null, question: null, error: null });
  const { startFoldLifted, setStartFoldLifted } = useViewerStore.getState();
  if (lifted) setStartFoldLifted({ ...startFoldLifted, right: false });
  lifted = false;
  pace();
}

/** The ribbon button: open, back to the list from an element or from another panel, or closed. */
export function toggleCheck(): void {
  const { open, view } = get();
  const vs = useViewerStore.getState();
  const visible = vs.sidebarActivePanel === 'properties' && !vs.rightPanelCollapsed;
  if (!open) void openCheck();
  else if (!visible || view === 'element') backToList();
  else closeCheck();
}

export function backToList(): void {
  set({ view: 'list' });
  openColumn();
}

// ---------- showing ----------

let shownGuids: ReadonlySet<string> = new Set();
let shownUntil = 0;

/** On a phone the sheet covers the model and the drawings: what is asked for must be seen, the way back is Panely > Kontrola. */
function uncover(): void {
  const { isMobile, formFactor, setRightPanelCollapsed } = useViewerStore.getState();
  if (isMobile && mobilePanelHost(formFactor) === 'sheet') setRightPanelCollapsed(true);
}

/** The elements of a question, a remark or a change in 3D: the list stays, only a click of the person goes to the properties. */
export async function showElements(guids: readonly string[], question: string | null = null): Promise<void> {
  const { opened, packageId, packages } = get();
  const run = packageId ? packages[packageId]?.runs[0] : undefined;
  if (!opened || !run || guids.length === 0) return;
  shownGuids = new Set(guids);
  shownUntil = Number.POSITIVE_INFINITY;
  set({ question: question ?? get().question, error: null });
  try {
    await withTabs((m) => {
      // 3D under a drawing over the whole area would move unseen
      const tabs = useAimViewTabs.getState();
      if (tabs.activeId.startsWith('doc:') && tabs.besideId === null && tabs.layout === 'single') m.activate(tabs.sceneId);
    });
    await request('check_show', target(lookedAt(run, opened), opened, guids));
    uncover();
  } catch (err) {
    shownUntil = 0;
    set({ error: messageOf(err) });
  }
}

function selected(): void {
  const { open, view } = get();
  const { selectedEntity, models } = useViewerStore.getState();
  if (!open || view === 'element' || !selectedEntity) return;
  const guid = guidForEntity(models, selectedEntity);
  if (guid && shownGuids.has(guid) && Date.now() < shownUntil) {
    shownUntil = Math.min(shownUntil, Date.now() + SHOWN_MS);
    return;
  }
  set({ view: 'element' });
}

/** A drawing beside the model, at the place of the question; false = the viewer does not have it. */
export async function showDrawing(source: CheckSource, question: string | null = null): Promise<boolean> {
  const vs = useViewerStore.getState();
  if (!vs.viewerDocuments.has(source.document_id)) return false;
  if (question) set({ question });
  useAimViewTabs.setState({ bridgeDocId: source.document_id });
  vs.openDocument(source.document_id, { page: source.page });
  await withTabs((m) => m.showDoc(source.document_id, 'split'));
  const [x0, y0, x1, y1] = source.box ?? [0, 0, 1, 1];
  const region = source.box ? normalizeDocRegion({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }) : null;
  if (region) useAimDocRegionStore.getState().requestRegion(source.document_id, region, source.page);
  useAimDocRegionStore.getState().setHighlights(source.document_id, region ? [region] : [], source.page);
  uncover();
  return true;
}

// ---------- writing ----------

/** One write at a time; what the platform says is read again, also after a refusal. */
async function write(packageId: string, work: () => Promise<unknown>): Promise<boolean> {
  if (get().busy) return false;
  set({ busy: true, error: null });
  let failed: string | null = null;
  try {
    await work();
  } catch (err) {
    failed = messageOf(err);
  }
  await Promise.all([loadPackage(packageId), refreshWaits()]);
  set({ busy: false, ...(failed !== null ? { error: failed } : {}) });
  return failed === null;
}

const act = (packageId: string, runId: string, body: Record<string, unknown>) =>
  write(packageId, () => request('check_act', { package_id: packageId, run_id: runId, act: body }));

export interface CheckAnswer { id: string; verdict: CheckVerdict | null; note?: string }

export const answerQuestions = (packageId: string, runId: string, answers: CheckAnswer[]) => act(packageId, runId, { action: 'answer', answers });

/** A new remark ({text, guid?, guids?, name?}), another wording ({id, text}), or one taken back ({id, text: null}). */
export type RemarkWrite = { text: string; guid?: string; guids?: string[]; name?: string } | { id: string; text: string | null };
export const writeRemark = (packageId: string, runId: string, remark: RemarkWrite) => act(packageId, runId, { action: 'remark', remarks: [remark] });

export const decideRun = (packageId: string, runId: string, action: 'approve' | 'cancel' | 'resume' | 'revert', leaveOpen = false) =>
  act(packageId, runId, { action, ...(leaveOpen ? { leave_open: true } : {}) }).then(async (ok) => {
    const { opened } = get();
    if (ok && action === 'revert' && opened) {
      const run = get().packages[packageId]?.runs[0];
      set({ tab: null, question: null });
      if (run) await request('check_show', target(lookedAt(run, opened), opened, [])).catch(() => undefined);
      if (run?.status === 'approved') closeCheck();
    }
    if (ok && action === 'approve') await afterApproval();
    return ok;
  });

/** The paid correction: the answers to correct and the remarks go to the agent. */
export const startCorrection = async (packageId: string, runId: string, model: string): Promise<boolean> => {
  const ok = await write(packageId, () => request('check_start', { package_id: packageId, run_id: runId, model }));
  if (ok) set({ tab: null, question: null });
  return ok;
};

export function setDraft(key: string, text: string | null): void {
  const { [key]: _old, ...rest } = get().drafts;
  set({ drafts: text === null ? rest : { ...rest, [key]: text } });
}

// ---------- what the panels count ----------

export const undecided = (run: CheckRun): number => run.questions.filter((q) => !q.answer).length;

/** What would stay open on the approved model (AIM D-414): questions without a yes, and remarks. */
export function openPoints(run: CheckRun): { unanswered: number; later: number; changes: number; all: number } {
  const given = (verdict: CheckVerdict) => run.questions.filter((q) => q.answer?.verdict === verdict).length;
  const parts = { unanswered: undecided(run), later: given('later'), changes: given('fix') + run.remarks.length };
  return { ...parts, all: parts.unanswered + parts.later + parts.changes };
}

/** What the model would take away from the project: only a yes lets such a model in. */
export const isLoss = (q: { code?: string }): boolean => q.code === 'rooms_gone' || q.code === 'elements_gone';

/** Answers and remarks are taken by a model that waits and by an approved one. */
export const takesWords = (run: CheckRun): boolean => run.status === 'review' || (run.status === 'approved' && !writes(run));

export interface Wanted {
  n: number;
  key: string;
  /** The question, or the name of the element; empty = the whole model. */
  about: string;
  text: string;
  /** The requests about the same elements, by their numbers here. */
  same: number[];
  /** What another answer keeps on the same elements. */
  kept: string[];
  unclear: boolean;
}

/**
 * What a correction would do, in the order the agent gets it: the answers to correct, the remarks and what is new in the layer Reality (AIM D-413), with
 * what is worth a look before it is paid for. `say` = the words of a mark in the language of the viewer.
 */
export function wanted(run: CheckRun, news: readonly CheckNews[] = [], say: (news: CheckNews) => string = (n) => n.note): Wanted[] {
  const rows = [
    ...numbered(run).filter((q) => q.answer?.verdict === 'fix').map((q) => ({ key: q.id, about: q.text, text: q.answer?.note ?? '' })),
    ...run.remarks.map((r) => ({ key: r.id, about: r.name ?? '', text: r.text })),
    ...news.map((r, i) => ({ key: `reality:${i}`, about: r.name ?? '', text: say(r) })),
  ].map((row, i) => ({ ...row, n: i + 1 }));
  const hints = run.hints ?? [];
  const numberOf = (id: string) => rows.find((r) => r.key === id)?.n;
  const words = (id: string) => {
    const q = run.questions.find((x) => x.id === id);
    return q ? [q.text, q.answer?.note].filter(Boolean).join(' ') : '';
  };
  return rows.map((row) => {
    const own = hints.filter((h) => h.ids.includes(row.key));
    const others = (kind: CheckHint['kind']) => [...new Set(own.filter((h) => h.kind === kind).flatMap((h) => h.ids))].filter((id) => id !== row.key);
    return {
      ...row,
      same: others('same').map(numberOf).filter((n) => n !== undefined).sort((a, b) => a - b),
      kept: others('kept').map(words).filter(Boolean),
      unclear: own.some((h) => h.kind === 'unclear'),
    };
  });
}

export const doubtful = (row: Wanted): boolean => row.unclear || row.same.length > 0 || row.kept.length > 0;
