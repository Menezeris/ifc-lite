/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The check of a model of the drawing agent, in the right column in place of Properties (AIM D-405, Samuel 27 Dec): what the drawings left open, the
 * remarks of the person, the drawings, and at the bottom one way on: the paid correction or the approval. Opened and closed by the ribbon button Digitalizácia (AIM D-411);
 * it closes once the model is approved, and can be opened again at any time (AIM D-414, D-417). The cards are in `AimModelCheckCards.tsx`, what they do in `aimModelCheck.ts`.
 */

import { useContext, useState } from 'react';
import { ArrowLeft, ClipboardCheck, ExternalLink, LoaderCircle } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { useDialogs } from '@/components/ui/confirm-dialog';
import { PanelHeader } from '@/components/ui/panel-header';
import { PanelHostHeaderContext } from '@/lib/panels/DeferredPanel';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useViewerStore } from '@/store';
import { cn } from '@/lib/utils';
import { checkCount, checkRests, checkShown, checkWorks, useModelCheck, type CheckRun, type CheckTab, type CheckWaiting } from './aimModelCheckStore.js';
import { closeCheck, decideRun, doubtful, isLoss, looksAt, openCheck, openPage, openPoints, pickAnother, setDraft, showModel, takesWords, undecided, wanted, writeRemark } from './aimModelCheck.js';
import { AiModelSelect, AimCheckCorrection, rangeText, useNewsWords } from './AimCheckCorrection.js';
import { ChangesList, DrawingsList, MAX_WORDS, QuestionsList, RemarksList } from './AimModelCheckCards.js';

/** The draft of the remark on the whole model. */
const MORE = 'model';

export function AimModelCheckPanel() {
  const { t } = useTranslation();
  const opened = useModelCheck((s) => s.opened);
  const waits = useModelCheck((s) => s.waits);
  const pack = useModelCheck((s) => (s.packageId ? s.packages[s.packageId] : undefined));
  const page = useModelCheck((s) => s.page);
  const error = useModelCheck((s) => s.error);
  const run = pack?.runs[0];
  const titled = useContext(PanelHostHeaderContext); // the phone's sheet has its own title and Close
  return (
    <section className="flex h-full min-h-0 flex-col bg-background text-sm" data-aim-model-check aria-label={t('aimFork.check.title')}>
      {!titled && <PanelHeader icon={<ClipboardCheck />} title={t('aimFork.check.title')} onClose={closeCheck} />}
      {!opened && <Runs waits={waits} page={page} />}
      {opened && (
        <div className="border-b border-border px-3 py-2 text-xs text-muted-foreground">
          {(page || checkShown(waits).length > 1) && (
            <button type="button" onClick={pickAnother} className="mb-1 flex min-h-6 items-center gap-1 font-medium text-primary hover:underline">
              <ArrowLeft className="size-3.5" aria-hidden />{t('aimFork.check.another')}
            </button>
          )}
          <span className="font-medium text-foreground">{opened.package}</span>. {run ? <Status run={run} /> : null}
          {(page || opened.status === 'approved') && (
            <span className="mt-1 flex flex-wrap gap-x-4">
              {opened.status === 'approved' && <ShowModel waiting={opened} />}
              {page && <PageLink model={opened.model} label={t('aimFork.check.page')} />}
            </span>
          )}
        </div>
      )}
      {opened && !run && !error && <p className="p-3 text-muted-foreground">{t('aimFork.check.loading')}</p>}
      {opened && run && (checkWorks(run) ? <Working run={run} waiting={opened} /> : <Body key={run.id} run={run} waiting={opened} />)}
      {error && <p role="alert" className="border-t border-border px-3 py-2 text-xs text-destructive">{error}</p>}
    </section>
  );
}

function Status({ run }: { run: CheckRun }) {
  const { t } = useTranslation();
  const open = undecided(run);
  if (checkWorks(run)) return t('aimFork.check.statusWorks');
  if (run.status === 'failed') return t('aimFork.check.statusFailed');
  const left = openPoints(run).all;
  if (run.status === 'approved') {
    if (!run.intake?.applied_at) return t('aimFork.check.statusSaving');
    return <Approved at={run.intake.applied_at} left={left} />;
  }
  if (open > 0) return t('aimFork.check.statusOpen', { count: open });
  return t(run.parent_id ? 'aimFork.check.statusCorrected' : 'aimFork.check.statusDecided');
}

/** "Schválené 27. 12. 2026. Otvorené body: 3"; an older host does not say when. */
function Approved({ at, left }: { at: string | null | undefined; left: number }) {
  const { t, locale } = useTranslation();
  const day = dayOf(at, locale);
  if (!day) return left > 0 ? t('aimFork.check.statusApprovedOpen', { count: left }) : t('aimFork.check.statusApproved');
  return `${t('aimFork.check.approvedOn', { date: day })}${left > 0 ? ` ${t('aimFork.check.openLeft', { count: left })}` : ''}`;
}

const dayOf = (at: string | null | undefined, locale: string): string => {
  const time = at ? Date.parse(at) : NaN;
  return Number.isNaN(time) ? '' : new Date(time).toLocaleDateString(locale);
};

const LINK = 'flex min-h-6 items-center gap-1 font-medium text-primary hover:underline';

/** The approved model when another one is in the scene, or none. */
function ShowModel({ waiting }: { waiting: CheckWaiting }) {
  const { t } = useTranslation();
  useViewerStore((s) => s.models);
  if (looksAt(waiting)) return null;
  return <button type="button" className={LINK} onClick={() => void showModel(waiting)} data-aim-check-model>{t('aimFork.check.showModel')}</button>;
}

function PageLink({ model, label }: { model: string | null; label: string }) {
  return (
    <button type="button" className={LINK} onClick={() => void openPage(model)} data-aim-check-page={model ?? ''}>
      {label}<ExternalLink className="size-3.5" aria-hidden />
    </button>
  );
}

/** The runs of the project (AIM D-417): what works or waits first, the finished ones greyed under it. A first run has no model to look at yet, so it leads to its page. */
function Runs({ waits, page }: { waits: CheckWaiting[]; page: boolean }) {
  const { t, locale } = useTranslation();
  const rows = [...waits.filter((w) => !checkRests(w)), ...waits.filter(checkRests)];
  return (
    <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3">
      {rows.length === 0 && <p className="text-muted-foreground">{t(page ? 'aimFork.check.noRuns' : 'aimFork.check.nothing')}</p>}
      {rows.length > 0 && (
        <ul className="grid gap-2">
          {rows.map((w) => {
            const first = w.parent_id === null && checkWorks(w);
            return (
              <li key={w.id}>
                <button type="button" disabled={first && !page} data-aim-check-package={w.package_id} data-aim-check-rests={checkRests(w)}
                  onClick={() => void (first ? openPage(w.model) : openCheck(w.package_id))}
                  className={cn('grid w-full gap-0.5 rounded-md border border-border p-2.5 text-left hover:bg-accent', checkRests(w) && 'bg-muted/40 text-muted-foreground')}>
                  <span className="font-medium break-words">{w.package}</span>
                  <span className="text-xs break-words text-muted-foreground">
                    {first ? t('aimFork.check.statusBuilds') : checkWorks(w) ? t('aimFork.check.statusWorks') : w.status === 'failed' ? t('aimFork.check.statusFailed')
                      : w.status === 'approved' ? <Approved at={w.approved_at} left={checkCount(w)} />
                      : w.open > 0 ? t('aimFork.check.statusOpen', { count: w.open }) : t('aimFork.check.statusDecided')}
                  </span>
                  <span className="text-xs break-words text-muted-foreground">
                    {[`${w.model}.ifc`, dayOf(w.created_at, locale) && t('aimFork.check.runOf', { date: dayOf(w.created_at, locale) })].filter(Boolean).join(', ')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {page && (
        <div className="grid gap-1 border-t border-border pt-3 text-xs text-muted-foreground">
          <PageLink model={null} label={t('aimFork.check.pageAll')} />
          <p>{t('aimFork.check.pageAllHint')}</p>
        </div>
      )}
    </div>
  );
}

const MINUTE = 60_000;

/** The agent corrects: how far it is and what it cost. The model before the correction stays in the scene. */
function Working({ run, waiting }: { run: CheckRun; waiting: CheckWaiting }) {
  const { t, locale } = useTranslation();
  const busy = useModelCheck((s) => s.busy);
  const estimate = useModelCheck((s) => s.packages[waiting.package_id]?.choices.corrections?.[run.model]);
  const minutes = run.started_at ? Math.max(0, Math.round((Date.now() - Date.parse(run.started_at)) / MINUTE)) : 0;
  const most = estimate?.minutes[1] ?? 0;
  return (
    <>
      <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3">
        <div className="grid gap-2 rounded-md border border-border p-2.5" data-aim-check-working>
          <span className="flex items-center gap-2 font-medium">
            <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
            {run.progress.at(-1)?.text ?? t('aimFork.check.starting')}
          </span>
          {most > 0 && (
            <span className="block h-1.5 w-full overflow-hidden rounded bg-muted" aria-hidden>
              <span className="block h-full bg-primary" style={{ width: `${Math.min(95, Math.round((minutes / most) * 100))}%` }} />
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {estimate
              ? t('aimFork.check.spentOf', { minutes, most, spent: rangeText([run.spent_usd], locale, 2), usd: rangeText(estimate.usd, locale) })
              : t('aimFork.check.spent', { minutes, spent: rangeText([run.spent_usd], locale, 2) })}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">{t('aimFork.check.workingHint')}</p>
      </div>
      {waiting.can.edit && (
        <footer className="border-t border-border p-3">
          <Button variant="outline" className="w-full" disabled={busy || run.cancel_requested} data-aim-check-stop
            onClick={() => void decideRun(waiting.package_id, run.id, 'cancel')}>
            {t(run.cancel_requested ? 'aimFork.check.stopping' : 'aimFork.check.stop')}
          </Button>
        </footer>
      )}
    </>
  );
}

function Body({ run, waiting }: { run: CheckRun; waiting: CheckWaiting }) {
  const { t } = useTranslation();
  const picked = useModelCheck((s) => s.tab);
  const layer = useModelCheck((s) => s.packages[waiting.package_id]?.reality !== undefined);
  const compare = run.parent_id ? run.checks?.compare : undefined;
  const open = run.status === 'approved' ? run.questions.filter((q) => q.answer?.verdict !== 'ok').length : undecided(run);
  const tab: CheckTab = picked ?? (run.status === 'approved' && open === 0 ? 'remarks' : compare ? 'changes' : 'questions');
  const label = (key: 'questions' | 'remarks' | 'drawings', count: number) =>
    count > 0 ? t(`aimFork.check.tab.${key}Count`, { count }) : t(`aimFork.check.tab.${key}`);
  return (
    <>
      <Tabs value={tab} onValueChange={(v) => useModelCheck.setState({ tab: v as CheckTab })} className="shrink-0 px-3 pt-2">
        <TabsList scrollable className="w-full justify-start [&>button]:px-2 [&>button]:text-xs">
          {compare && <TabsTrigger value="changes">{t('aimFork.check.tab.changes')}</TabsTrigger>}
          <TabsTrigger value="questions">{label('questions', open)}</TabsTrigger>
          <TabsTrigger value="remarks">{label('remarks', run.remarks.length)}</TabsTrigger>
          <TabsTrigger value="drawings">{label('drawings', run.documents.length)}</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="min-h-0 flex-1 overflow-y-auto p-3" data-aim-check-tab={tab}>
        {tab === 'changes' && compare && <ChangesList compare={compare} />}
        {tab === 'questions' && <QuestionsList run={run} waiting={waiting} />}
        {tab === 'remarks' && <RemarksList run={run} waiting={waiting} />}
        {tab === 'drawings' && <DrawingsList run={run} layer={layer && waiting.can.edit} />}
      </div>
      <Decision run={run} waiting={waiting} />
    </>
  );
}

/** One main button at a time: correct while something is to be changed, approve when nothing is. The approval can leave the rest open (AIM D-414). */
function Decision({ run, waiting }: { run: CheckRun; waiting: CheckWaiting }) {
  const { t } = useTranslation();
  const { confirmDialog } = useDialogs();
  const [asking, setAsking] = useState(false);
  const busy = useModelCheck((s) => s.busy);
  const more = useModelCheck((s) => s.drafts[MORE] ?? '');
  const pack = useModelCheck((s) => s.packages[waiting.package_id]);
  const { edit, build } = waiting.can;
  const news = pack?.reality?.news ?? [];
  const changes = wanted(run, news, useNewsWords());
  const doubts = changes.filter(doubtful);
  const open = undecided(run);
  const broken = (run.checks?.schema_errors?.length ?? 0) > 0;
  const id = waiting.package_id;
  const approved = run.status === 'approved';
  const points = openPoints(run);
  const left = points.all + (more.trim() ? 1 : 0);
  const lost = run.questions.filter((q) => isLoss(q) && q.answer?.verdict !== 'ok').length;
  if (approved && (run.intake?.error || !takesWords(run))) {
    return run.intake?.error ? <p role="alert" className="border-t border-border p-3 text-xs text-destructive">{run.intake.error}</p> : null;
  }
  if (!edit && !build) return <p className="border-t border-border p-3 text-xs text-muted-foreground">{t('aimFork.check.readOnly')}</p>;
  const failed = run.status === 'failed';
  const correcting = changes.length > 0 || more.trim() !== '';
  // the layer Reality can be drawn further for the next model, so its marks are not among the open points of an approval (AIM D-413)
  const revert = async () => {
    if (await confirmDialog({ title: t('aimFork.check.revert'), description: t('aimFork.check.revertAsk'), confirmLabel: t('aimFork.check.revert') })) await decideRun(id, run.id, 'revert');
  };
  // what was written for the agent is a remark on the whole model, saved before the person is asked about the price
  const saveMore = async () => {
    if (!more.trim()) return true;
    if (!(await writeRemark(id, run.id, { text: more.trim() }))) return false;
    setDraft(MORE, null);
    return true;
  };
  const correct = async () => { if (await saveMore()) setAsking(true); };
  const approve = async () => {
    if (left === 0) return void decideRun(id, run.id, 'approve');
    if (!(await saveMore())) return;
    const changesLeft = points.changes + (more.trim() ? 1 : 0);
    const what = [
      points.unanswered > 0 ? `${t('aimFork.check.statusOpen', { count: points.unanswered })}.` : '',
      points.later > 0 ? `${t('aimFork.check.answerLater')}: ${points.later}.` : '',
      changesLeft > 0 ? t('aimFork.check.requested', { count: changesLeft }) : '',
    ].filter(Boolean).join(' ');
    if (await confirmDialog({ title: t('aimFork.check.approveOpenAsk'), description: `${what} ${t('aimFork.check.approveOpenText')}`, confirmLabel: t('aimFork.check.approve') })) {
      await decideRun(id, run.id, 'approve', true);
    }
  };
  const blocked = broken || lost > 0 || !build;
  const approval = approved || failed ? null : (
    <Button variant={correcting ? 'outline' : 'default'} disabled={busy || blocked} onClick={() => void approve()} data-aim-check-approve>
      {left > 0 ? t('aimFork.check.approveWithOpen', { count: left }) : t('aimFork.check.approve')}
    </Button>
  );
  return (
    <footer className="grid gap-2 border-t border-border p-3">
      {failed && <p className="text-xs text-destructive">{run.error ?? t('aimFork.check.statusFailed')}</p>}
      {failed && edit && build && (
        <Button disabled={busy || !pack?.available} onClick={() => void decideRun(id, run.id, 'resume')}>{t('aimFork.check.resume')}</Button>
      )}
      {!failed && edit && (
        <label className="grid gap-1 text-xs font-medium">
          {t(approved ? 'aimFork.check.nextRemark' : 'aimFork.check.more')}
          <Textarea rows={2} maxLength={MAX_WORDS} className="min-h-0 font-normal" placeholder={t('aimFork.check.morePlaceholder')} value={more}
            onChange={(e) => setDraft(MORE, e.target.value || null)} data-aim-check-more />
        </label>
      )}
      {approved && more.trim() !== '' && (
        <Button variant="outline" disabled={busy} onClick={() => void saveMore()} data-aim-check-more-save>{t('aimFork.check.nextSave')}</Button>
      )}
      {approved && edit && !correcting && <p className="text-xs text-muted-foreground">{t('aimFork.check.nextHint')}</p>}
      {!failed && correcting && (
        <>
          {pack?.available && edit && build && <AiModelSelect run={run} pack={pack} />}
          <Button disabled={busy || !edit || !build || !pack?.available} onClick={() => void correct()} data-aim-check-correct>{t('aimFork.check.correct')}</Button>
          <p className="text-xs text-muted-foreground">
            {!pack?.available ? t('aimFork.check.noAgent') : !edit || !build ? t('aimFork.check.noBuild')
              : [t('aimFork.check.requested', { count: changes.length + (more.trim() ? 1 : 0) }), open > 0 ? t('aimFork.check.dialogOpen', { count: open }) : '',
                news.length > 0 ? t('aimFork.reality.asked.news', { count: news.length }) : ''].filter(Boolean).join(' ')}
          </p>
          {doubts.length > 0 && <p className="text-xs font-medium text-warn">{t('aimFork.check.hintTop', { numbers: doubts.map((d) => d.n).join(', ') })}</p>}
          {approval}
        </>
      )}
      {!failed && !correcting && !approved && (
        <>
          {approval}
          <p className="text-xs text-muted-foreground">
            {broken ? t('aimFork.check.broken') : lost > 0 ? t('aimFork.check.approveLost', { count: lost }) : !build ? t('aimFork.check.noBuild') : left > 0 ? t('aimFork.check.approveOpen', { count: left }) : t('aimFork.check.approveHint')}
          </p>
        </>
      )}
      {run.parent_id && edit && !approved && (
        <Button variant="outline" disabled={busy} onClick={() => void revert()} data-aim-check-revert>{t('aimFork.check.revert')}</Button>
      )}
      {asking && pack && <AimCheckCorrection run={run} waiting={waiting} pack={pack} onClose={() => setAsking(false)} />}
    </footer>
  );
}
