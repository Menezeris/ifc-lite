/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** What stands in the tabs of the check (AIM D-405, `AimModelCheckPanel.tsx`): questions, remarks, drawings and what a correction changed. */

import { useState, type ReactNode } from 'react';
import { Check, FileText, PenLine } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { numbered, remarkGuids, useModelCheck, type CheckChange, type CheckCompare, type CheckQuestion, type CheckRemark, type CheckRun, type CheckVerdict, type CheckWaiting } from './aimModelCheckStore.js';
import { withReality } from './realityLoad.js';
import { answerQuestions, setDraft, showDrawing, showElements, writeRemark, type CheckAnswer } from './aimModelCheck.js';
import { isLoss, takesWords } from './aimModelCheckRun.js';

export const MAX_WORDS = 2000;
const LINK = 'min-h-6 text-xs font-medium text-primary underline-offset-2 hover:underline disabled:opacity-50';

/** Words the person writes; they are kept while the person looks at something else. */
export function WordsForm({ draft, start = '', label, placeholder, onSave, onCancel }: {
  draft: string; start?: string; label: string; placeholder: string; onSave: (text: string) => Promise<boolean>; onCancel: () => void;
}) {
  const { t } = useTranslation();
  const text = useModelCheck((s) => s.drafts[draft] ?? start);
  const busy = useModelCheck((s) => s.busy);
  const close = () => { setDraft(draft, null); onCancel(); };
  return (
    <div className="grid gap-1.5">
      <Textarea autoFocus rows={3} maxLength={MAX_WORDS} aria-label={label} placeholder={placeholder} value={text} onChange={(e) => setDraft(draft, e.target.value)} />
      <div className="flex gap-2">
        <Button size="sm" disabled={busy || !text.trim()} onClick={() => void onSave(text.trim()).then((ok) => { if (ok) close(); })}>{t('aimFork.check.save')}</Button>
        <Button size="sm" variant="ghost" onClick={close}>{t('aimFork.check.cancel')}</Button>
      </div>
    </div>
  );
}

function Card({ active = false, children, ...rest }: { active?: boolean; children: ReactNode } & Record<`data-${string}`, string>) {
  return <li {...rest} className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 rounded-md border bg-card p-2.5', active ? 'border-active-border ring-1 ring-active-border' : 'border-border')}>{children}</li>;
}

function ShowElements({ guids, question }: { guids: string[] | undefined; question?: string }) {
  const { t } = useTranslation();
  if (!guids?.length) return null;
  return <button type="button" className={LINK} onClick={() => void showElements(guids, question ?? null)} data-aim-check-show>{t('aimFork.check.show3d')}</button>;
}

// ---------- questions ----------

export function QuestionsList({ run, waiting }: { run: CheckRun; waiting: CheckWaiting }) {
  const { t } = useTranslation();
  const busy = useModelCheck((s) => s.busy);
  const canEdit = waiting.can.edit && takesWords(run);
  const answer = (answers: CheckAnswer[]) => answerQuestions(waiting.package_id, run.id, answers);
  const all = numbered(run);
  const chosen = all.filter((q) => q.kind === 'choice');
  const openChoices = chosen.filter((q) => !q.answer);
  if (all.length === 0) return <p className="text-muted-foreground">{t('aimFork.check.noQuestions')}</p>;
  return (
    <div className="grid gap-3">
      <ol className="grid gap-2">
        {all.filter((q) => q.kind !== 'choice').map((q) => <Question key={q.id} question={q} canEdit={canEdit} onAnswer={answer} />)}
      </ol>
      {chosen.length > 0 && (
        <details className="grid gap-2 border-t border-border pt-3" data-aim-check-choices>
          <summary className="cursor-pointer font-medium">{t('aimFork.check.choices', { count: chosen.length })}</summary>
          <p className="my-2 text-xs text-muted-foreground">{t('aimFork.check.choicesHint')}</p>
          {canEdit && openChoices.length > 0 && (
            <Button size="sm" variant="outline" className="mb-2" disabled={busy} onClick={() => void answer(openChoices.map((q) => ({ id: q.id, verdict: 'ok' })))}>
              {t('aimFork.check.choicesOk')}
            </Button>
          )}
          <ol className="grid gap-2">{chosen.map((q) => <Question key={q.id} question={q} canEdit={canEdit} onAnswer={answer} />)}</ol>
        </details>
      )}
    </div>
  );
}

function Question({ question, canEdit, onAnswer }: { question: CheckQuestion & { n: number }; canEdit: boolean; onAnswer: (answers: CheckAnswer[]) => Promise<boolean> }) {
  const { t } = useTranslation();
  const active = useModelCheck((s) => s.question === question.id);
  const busy = useModelCheck((s) => s.busy);
  const pack = useModelCheck((s) => s.packageId);
  const draft = `question:${pack}:${question.id}`;
  const [writing, setWriting] = useState(() => useModelCheck.getState().drafts[draft] !== undefined);
  const [changing, setChanging] = useState(false);
  const { answer, options = [] } = question;
  const give = async (verdict: CheckVerdict, note?: string) => {
    const ok = await onAnswer([{ id: question.id, verdict, ...(note ? { note } : {}) }]);
    if (ok) setChanging(false);
    return ok;
  };
  const asking = canEdit && (!answer || changing);
  return (
    <Card active={active} data-aim-check-question={question.id}>
      <button type="button" className="text-left font-medium break-words" onClick={() => void showElements(question.guids ?? [], question.id)}>
        {question.n}. {question.text}
      </button>
      {!!question.evidence?.length && (
        <ul className="list-disc pl-5 text-xs text-muted-foreground">
          {question.evidence.map((e) => <li key={e.text} className="break-words">{e.text}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-x-4">
        <ShowElements guids={question.guids} question={question.id} />
        <ShowDrawing question={question} />
      </div>
      {answer && !changing && (
        <p className="flex items-start gap-1.5 text-xs">
          <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 flex-1 break-words">
            {answer.verdict === 'later' ? t('aimFork.check.answerLater') : answer.verdict === 'fix' ? t('aimFork.check.answerFix', { note: answer.note }) : answer.note ? t('aimFork.check.answerOkNote', { note: answer.note }) : t('aimFork.check.answerOk')}
          </span>
          {canEdit && <button type="button" className={LINK} disabled={busy} onClick={() => setChanging(true)}>{t('aimFork.check.change')}</button>}
        </p>
      )}
      {asking && !writing && (
        <div className="grid gap-1.5">
          {options.map((o) => (
            <Button key={o.text} variant="outline" size="sm" disabled={busy} className="h-auto min-h-8 justify-between gap-2 whitespace-normal py-1.5 text-left"
              aria-pressed={answer?.note === o.text} onClick={() => void give(o.model ? 'ok' : 'fix', o.text)} data-aim-check-option={o.model ? 'model' : ''}>
              <span className="min-w-0 break-words">{o.text}</span>
              {o.model && <span className="shrink-0 text-muted-foreground">{t('aimFork.check.inModel')}</span>}
            </Button>
          ))}
          <div className="flex flex-wrap gap-1.5">
            {options.length === 0 && <Button variant="outline" size="sm" disabled={busy} onClick={() => void give('ok')}>{t('aimFork.check.isRight')}</Button>}
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setWriting(true)}>{t(options.length > 0 ? 'aimFork.check.other' : 'aimFork.check.correctIt')}</Button>
            {!isLoss(question) && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void give('later')} data-aim-check-later>{t('aimFork.check.later')}</Button>}
            {changing && <Button variant="ghost" size="sm" onClick={() => setChanging(false)}>{t('aimFork.check.cancel')}</Button>}
          </div>
        </div>
      )}
      {asking && writing && (
        <WordsForm draft={draft} start={answer?.verdict === 'fix' ? answer.note : ''} label={t('aimFork.check.howItIs')} placeholder={t('aimFork.check.howItIs')}
          onSave={(note) => give('fix', note)} onCancel={() => setWriting(false)} />
      )}
    </Card>
  );
}

function ShowDrawing({ question }: { question: CheckQuestion }) {
  const { t } = useTranslation();
  const documents = useViewerStore((s) => s.viewerDocuments);
  const [missing, setMissing] = useState(false);
  const places = question.source ?? [];
  if (places.length === 0) return null;
  return (
    <>
      {places.map((p) => (
        <button key={`${p.document_id}:${p.page}`} type="button" className={LINK} data-aim-check-drawing
          onClick={() => void showDrawing(p, question.id).then((ok) => setMissing(!ok))}>
          {places.length === 1 ? t('aimFork.check.showDrawing') : t('aimFork.check.showDrawingOf', { name: documents.get(p.document_id)?.name ?? '' })}
        </button>
      ))}
      {missing && <span className="w-full text-xs text-destructive">{t('aimFork.check.noDrawing')}</span>}
    </>
  );
}

// ---------- remarks ----------

export function RemarksList({ run, waiting, layer = false }: { run: CheckRun; waiting: CheckWaiting; layer?: boolean }) {
  const { t } = useTranslation();
  const canEdit = waiting.can.edit && takesWords(run);
  return (
    <div className="grid gap-3">
      <p className="text-xs text-muted-foreground">{t(canEdit ? 'aimFork.check.remarksHint' : 'aimFork.check.remarksRead')}</p>
      {run.remarks.length > 0 && (
        <ul className="grid gap-2">{run.remarks.map((r) => <Card key={r.id} data-aim-check-remark={r.id}><Remark remark={r} run={run} waiting={waiting} named /></Card>)}</ul>
      )}
      {layer && <DrawReality run={run} />}
    </div>
  );
}

/** Opens the drawing beside the model with the layer Reality on. */
const drawReality = (id: string) => void showDrawing({ document_id: id, page: 1 }).then((ok) => (ok ? withReality((m) => m.showLayer()) : undefined));

/** The way to the layer Reality from the remarks (AIM D-444, Samuel 28 Dec: "kde teraz tie skutocnosti nakreslim?"): the open drawing, or another one. */
function DrawReality({ run }: { run: CheckRun }) {
  const { t } = useTranslation();
  const documents = useViewerStore((s) => s.viewerDocuments);
  const front = useViewerStore((s) => s.activeDocTabId);
  const [picked, setPicked] = useState<string | null>(null);
  const drawings = run.documents.filter((d) => documents.has(d.id));
  const doc = [picked, front].find((id) => drawings.some((d) => d.id === id)) ?? drawings[0]?.id;
  if (!doc) return null;
  return (
    <Card data-aim-check-draw="">
      <span className="font-medium">{t('aimFork.check.realityTitle')}</span>
      <span className="text-xs text-muted-foreground">{t('aimFork.check.realityHow')}</span>
      <div className="flex flex-wrap gap-2">
        <select value={doc} onChange={(e) => setPicked(e.target.value)} aria-label={t('aimFork.check.realityPick')}
          className="min-h-8 w-0 min-w-0 flex-1 basis-40 truncate rounded border border-border bg-background px-2 text-xs">
          {drawings.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <Button size="sm" onClick={() => drawReality(doc)} data-aim-check-draw-open><PenLine aria-hidden />{t('aimFork.check.reality')}</Button>
      </div>
    </Card>
  );
}

/** One remark: its words, and for who may write another wording or taking it back. */
export function Remark({ remark, run, waiting, named = false }: { remark: CheckRemark; run: CheckRun; waiting: CheckWaiting; named?: boolean }) {
  const { t } = useTranslation();
  const busy = useModelCheck((s) => s.busy);
  const [writing, setWriting] = useState(false);
  const canEdit = waiting.can.edit && takesWords(run);
  const guids = remarkGuids(remark);
  const write = (text: string | null) => writeRemark(waiting.package_id, run.id, { id: remark.id, text });
  if (writing) {
    return <WordsForm draft={`remark:${remark.id}`} start={remark.text} label={t('aimFork.check.remark')} placeholder={t('aimFork.check.remarkPlaceholder')} onSave={write} onCancel={() => setWriting(false)} />;
  }
  return (
    <div className="grid gap-1 text-sm">
      {named && <span className="text-xs text-muted-foreground">{remark.name ?? t(guids.length > 0 ? 'aimFork.check.element' : 'aimFork.check.wholeModel')}</span>}
      <span className="break-words whitespace-pre-wrap">{remark.text}</span>
      <span className="flex flex-wrap gap-x-4">
        {named && <ShowElements guids={guids} />}
        {canEdit && <button type="button" className={LINK} disabled={busy} onClick={() => setWriting(true)}>{t('aimFork.check.edit')}</button>}
        {canEdit && <button type="button" className={LINK} disabled={busy} onClick={() => void write(null)}>{t('aimFork.check.delete')}</button>}
      </span>
    </div>
  );
}

// ---------- drawings ----------

/** `layer` = the person can draw how the building really is, so each drawing opens with the layer Reality in one click (AIM D-419). */
export function DrawingsList({ run, layer = false }: { run: CheckRun; layer?: boolean }) {
  const { t } = useTranslation();
  const documents = useViewerStore((s) => s.viewerDocuments);
  const activeDoc = useViewerStore((s) => s.activeDocTabId);
  return (
    <div className="grid gap-2">
      <p className="text-xs text-muted-foreground">{t('aimFork.check.drawingsHint')}</p>
      <ul className="grid gap-1">
        {run.documents.map((d) => (
          <li key={d.id} className="flex items-stretch gap-1">
            <Button variant="toggle" className="h-auto min-h-9 min-w-0 flex-1 justify-start whitespace-normal text-left" aria-pressed={activeDoc === d.id} disabled={!documents.has(d.id)}
              title={documents.has(d.id) ? undefined : t('aimFork.check.noDrawing')} onClick={() => void showDrawing({ document_id: d.id, page: 1 })} data-aim-check-document={d.id}>
              <FileText aria-hidden /><span className="min-w-0 break-words">{d.name}</span>
            </Button>
            {layer && (
              <Button variant="outline" className="h-auto min-h-9 shrink-0 px-2 text-xs" disabled={!documents.has(d.id)} title={t('aimFork.reality.hint')}
                onClick={() => drawReality(d.id)} data-aim-check-reality={d.id}>
                {t('aimFork.check.reality')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- what a correction changed ----------

export function ChangesList({ compare }: { compare: CheckCompare }) {
  const { t } = useTranslation();
  if (compare.failed) return <p className="text-muted-foreground">{t('aimFork.check.compareFailed')}</p>;
  const changes = compare.changes ?? [];
  const outside = changes.filter((c) => c.for.length === 0);
  return (
    <div className="grid gap-3">
      <ol className="grid gap-2">
        {(compare.points ?? []).map((p) => {
          const own = changes.filter((c) => c.for.includes(p.n));
          const done = p.changed > 0 && p.state !== 'not_done' && p.state !== 'partly';
          return (
            <Card key={p.n} data-aim-check-point={String(p.n)}>
              <span className="font-medium break-words">{p.n}. {[p.name, p.note || p.text].filter(Boolean).join(': ')}</span>
              <span className={cn('text-xs', done ? 'text-primary' : 'text-destructive')}>
                {done ? t('aimFork.check.pointDone', { count: p.changed }) : p.changed > 0 ? t('aimFork.check.pointPartly', { count: p.changed }) : t('aimFork.check.pointNot')}
              </span>
              {p.said && <span className="text-xs break-words text-muted-foreground">{p.said}</span>}
              <Rows changes={own} />
            </Card>
          );
        })}
      </ol>
      <div className="grid gap-2 border-t border-border pt-3" data-aim-check-outside={String(compare.outside ?? 0)}>
        <span className="font-medium">{(compare.outside ?? 0) > 0 ? t('aimFork.check.outside', { count: compare.outside ?? 0 }) : t('aimFork.check.outsideNone')}</span>
        <span className="text-xs text-muted-foreground">{t('aimFork.check.outsideHint')}</span>
        <Rows changes={outside} />
      </div>
    </div>
  );
}

const ROWS_SHOWN = 5;

function Rows({ changes }: { changes: CheckChange[] }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (changes.length === 0) return null;
  const there = changes.filter((c) => c.change !== 'removed').map((c) => c.guid);
  return (
    <>
      <ul className="grid gap-1 text-xs">
        {(all ? changes : changes.slice(0, ROWS_SHOWN)).map((c) => (
          <li key={`${c.guid}:${c.change}`} className="break-words">
            <span className="font-medium">{c.name || c.class}</span>{c.storey ? `, ${c.storey}` : ''}: <What change={c} />
          </li>
        ))}
      </ul>
      <span className="flex flex-wrap gap-x-4">
        <ShowElements guids={there} />
        {changes.length > ROWS_SHOWN && !all && <button type="button" className={LINK} onClick={() => setAll(true)}>{t('aimFork.check.showAll', { count: changes.length })}</button>}
      </span>
    </>
  );
}

const FIELDS = ['material', 'bearing', 'external', 'type', 'name', 'storey', 'openings', 'level', 'size', 'shape', 'place', 'data'] as const;
type Field = (typeof FIELDS)[number];
/** Their values say something to a person; of the others only that they changed. */
const TOLD: ReadonlySet<string> = new Set(['material', 'bearing', 'external', 'type', 'name', 'storey', 'openings', 'level']);

function What({ change }: { change: CheckChange }) {
  const { t } = useTranslation();
  if (change.change !== 'changed') return t(change.change === 'added' ? 'aimFork.check.added' : 'aimFork.check.removed');
  const value = (v: unknown): string =>
    v === null || v === undefined || v === '' ? t('aimFork.check.none') : typeof v === 'boolean' ? t(v ? 'aimFork.check.yes' : 'aimFork.check.no') : Array.isArray(v) ? v.map(value).join(', ') : String(v);
  return (change.fields ?? []).filter((f) => (FIELDS as readonly string[]).includes(f.key)).map((f) => {
    const field = t(`aimFork.check.field.${f.key as Field}`);
    return TOLD.has(f.key) ? t('aimFork.check.fromTo', { field, from: value(f.from), to: value(f.to) }) : field;
  }).join('; ');
}
