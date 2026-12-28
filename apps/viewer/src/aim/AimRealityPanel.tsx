/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Čo je v skutočnosti inak" (AIM D-413): the marks of the open drawing by their numbers and the one being written with its words and size. From them a
 * change is made (AIM D-462); a drawing of a package has also the text for the whole building and the way to Drawing digitization, where the agent gets them.
 */

import { useContext, useEffect, useRef } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PanelHeader } from '@/components/ui/panel-header';
import { Textarea } from '@/components/ui/textarea';
import { PanelHostHeaderContext } from '@/lib/panels/DeferredPanel';
import { settleDoubt } from './realityDictation.js';
import { AimRealityChange } from './AimRealityChange.js';
import { withChange } from './realityLoad.js';
import { AimRealityDictate } from './AimRealityDictate.js';
import { hasSize, joined, needsText, sizeOf } from './realityGeometry.js';
import { changeDraft, changeKind, dropDraft, editMark, hideLayer, marksOf, openDrawing, removeMark, saveDraft, saveWords, select, useInDigitization } from './realityLayer.js';
import { REALITY_TOOLS, useReality, type RealityDraft, type RealityMark, type RealityState, type RealityTool } from './realityLayerStore.js';

const MAX_TEXT = 500;
const MAX_WORDS = 4000;
const SAVING = 'saving';

export function AimRealityPanel() {
  const { t } = useTranslation();
  const docId = useReality((s) => s.docId);
  const layer = useReality((s) => (s.docId ? s.layers[s.docId] : null));
  const { draft, words, busy, error, nowhere, hearing, form, made } = useReality();
  const offer = useReality((s) => (s.docId ? s.offers[s.docId] : null));
  const titled = useContext(PanelHostHeaderContext); // the phone's sheet has its own title and Close
  if (!docId || !layer) return null;
  if (form) return <AimRealityChange form={form} titled={titled} />;
  const makes = layer.can_edit && !!offer?.can_make;
  const own = marksOf(layer, docId);
  const fresh = draft && !own.some((m) => m.id === draft.id) ? draft : null;
  return (
    <section className="flex h-full min-h-0 flex-col bg-background text-sm" data-aim-reality-panel aria-label={t('aimFork.reality.title')}>
      {!titled && <PanelHeader icon={<Pencil />} title={t('aimFork.reality.title')} onClose={() => void hideLayer()} />}
      <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto p-3">
        {made && <Made made={made} />}
        {offer?.into && !made && <p className="rounded-md bg-active-surface p-2 text-xs" data-aim-reality-into>{t('aimFork.reality.change.into', { ref: offer.into.ref })}</p>}
        {own.length === 0 && !fresh && !made && <p className="text-muted-foreground">{t(layer.can_edit ? 'aimFork.reality.empty' : 'aimFork.reality.none')}</p>}
        <ol className="grid gap-2">
          {own.map((m) => (draft?.id === m.id ? <Writing key={m.id} draft={draft} n={m.n} /> : <Mark key={m.id} mark={m} canEdit={layer.can_edit} />))}
          {fresh && <Writing draft={fresh} n={Math.max(0, ...own.map((m) => m.n)) + 1} />}
        </ol>
        <Others marks={layer.marks.filter((m) => m.document_id !== docId)} />
        {layer.package_id && <div className="mt-1 grid gap-1">
          <label className="grid gap-1 font-medium">
            {t('aimFork.reality.building')}
            {layer.can_edit ? (
              <Textarea rows={3} maxLength={MAX_WORDS} className="font-normal" placeholder={t('aimFork.reality.buildingPlaceholder')} readOnly={hearing?.into === 'words'}
                value={hearing?.into === 'words' ? joined(words ?? layer.text, hearing.text) : words ?? layer.text}
                onChange={(e) => useReality.setState({ words: e.target.value, wordsBefore: null })} onBlur={() => void saveWords()} data-aim-reality-words />
            ) : <span className="font-normal whitespace-pre-wrap">{layer.text || t('aimFork.reality.none')}</span>}
            <span className="text-xs font-normal text-muted-foreground">{t('aimFork.reality.buildingHint')}</span>
          </label>
          {layer.can_edit && <AimRealityDictate into="words" />}
        </div>}
      </div>
      {(error || nowhere) && (
        <p role="alert" className="border-t border-border px-3 py-2 text-xs text-destructive">
          {error ? ('key' in error ? t(`aimFork.reality.${error.key}`) : error.message) : t('aimFork.reality.nowhere')}
        </p>
      )}
      <footer className="flex flex-wrap gap-2 border-t border-border p-3">
        <Button variant="outline" className="flex-1" onClick={() => void hideLayer()} data-aim-reality-close>{t('aimFork.reality.close')}</Button>
        {layer.can_edit && layer.package_id && <Button variant={makes ? 'outline' : 'default'} className="flex-1" disabled={busy} onClick={() => void useInDigitization()} data-aim-reality-use>{t('aimFork.reality.use')}</Button>}
        {makes && <Button className="flex-1" disabled={busy || (own.length === 0 && !draft)} onClick={() => void withChange((m) => m.openForm())} data-aim-change-start>{t('aimFork.reality.change.make')}</Button>}
      </footer>
    </section>
  );
}

/** The change is a task of the platform now. */
function Made({ made }: { made: NonNullable<RealityState['made']> }) {
  const { t } = useTranslation();
  return (
    <div role="status" className="grid gap-2 rounded-md border border-[#7a2bbf] p-2" data-aim-change-made={made.id}>
      {t(made.into ? 'aimFork.reality.change.added' : 'aimFork.reality.change.made', { ref: made.ref })}
      <Button size="sm" variant="outline" className="justify-self-start" onClick={() => void withChange((m) => m.openMade())}>{t('aimFork.reality.change.open')}</Button>
    </div>
  );
}

function Badge({ n }: { n: number }) {
  return <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#7a2bbf] text-xs font-bold text-white tabular-nums">{n}</span>;
}

/** "šípka a text", "čiara, 900 mm", "čiara, bez kóty, rozmer bude odhad z kresby". */
function useKindText(): (kind: RealityTool, mm: number | null) => string {
  const { t, locale } = useTranslation();
  return (kind, mm) => {
    const size = mm !== null ? `${new Intl.NumberFormat(locale).format(mm)} mm` : kind === 'line' || kind === 'free' ? t('aimFork.reality.noSize') : '';
    return [t(`aimFork.reality.kind.${kind}`), size].filter(Boolean).join(', ');
  };
}

function Mark({ mark, canEdit }: { mark: RealityMark; canEdit: boolean }) {
  const { t } = useTranslation();
  const kindText = useKindText();
  const selected = useReality((s) => s.selected === mark.id);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' }); }, [selected]);
  const saved = mark.id !== SAVING;
  return (
    <li ref={ref} className={cn('flex items-start gap-2 rounded-md border p-2', selected ? 'border-[#7a2bbf]' : 'border-border')} data-aim-reality-item={mark.n}>
      <button type="button" className="flex min-w-0 flex-1 items-start gap-2 text-left" aria-pressed={selected} onClick={() => select(selected ? null : mark.id)}>
        <Badge n={mark.n} />
        <span className="grid min-w-0 flex-1">
          {mark.text && <span className="break-words">{mark.text}</span>}
          <span className="text-xs text-muted-foreground">{kindText(mark.kind, mark.size_mm)}</span>
        </span>
      </button>
      {canEdit && (
        <>
          <Button variant="ghost" size="icon-xs" disabled={!saved} aria-label={t('aimFork.reality.edit', { n: mark.n })} title={t('aimFork.reality.edit', { n: mark.n })}
            onClick={() => editMark(mark)} data-aim-reality-edit><Pencil className="size-3.5" aria-hidden /></Button>
          <Button variant="ghost" size="icon-xs" disabled={!saved} aria-label={t('aimFork.reality.remove', { n: mark.n })} title={t('aimFork.reality.remove', { n: mark.n })}
            onClick={() => void removeMark(mark)} data-aim-reality-remove><Trash2 className="size-3.5" aria-hidden /></Button>
        </>
      )}
    </li>
  );
}

/** What the place that was pointed at is; the words chose it, the person may change it. */
function Kind({ draft }: { draft: RealityDraft }) {
  const { t } = useTranslation();
  const kinds = REALITY_TOOLS.filter((k) => draft.shapes?.[k]);
  if (kinds.length < 2) return <>{t(`aimFork.reality.kind.${draft.kind}`)}</>;
  return (
    <select value={draft.kind} aria-label={t('aimFork.reality.kindChoice')} className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-1 text-foreground"
      onChange={(e) => changeKind(e.target.value as RealityTool)} data-aim-reality-kind>
      {kinds.map((k) => <option key={k} value={k}>{t(`aimFork.reality.kind.${k}`)}</option>)}
    </select>
  );
}

/** The mark being written: Enter saves it, Esc gives it up. */
function Writing({ draft, n }: { draft: RealityDraft; n: number }) {
  const { t, locale } = useTranslation();
  const hearing = useReality((s) => (s.hearing?.into === 'draft' ? s.hearing : null));
  const need = useReality((s) => (s.error && 'key' in s.error ? s.error.key : null));
  const first = useRef<HTMLInputElement>(null);
  const { id, points } = draft;
  // while it listens a keyboard of a phone would only cover it; on a computer the words are ready to be corrected right after
  const listens = !!hearing;
  const doubt = draft.said?.spoken.doubt;
  useEffect(() => { if (!listens && !(draft.said && matchMedia('(pointer: coarse)').matches)) first.current?.focus(); }, [id, points, listens]); // eslint-disable-line react-hooks/exhaustive-deps
  const mm = sizeOf(draft.size);
  const dim = draft.kind === 'dim';
  const size = hasSize(draft.kind);
  const words = (
    <label key="text" className="grid gap-1 text-xs font-medium">
      {t(needsText(draft.kind) ? 'aimFork.reality.text' : 'aimFork.reality.textOptional')}
      <Input ref={dim ? undefined : first} value={hearing ? joined(draft.text, hearing.text) : draft.text} readOnly={!!hearing} maxLength={MAX_TEXT} aria-invalid={need === 'needText'} placeholder={t(`aimFork.reality.example.${draft.kind}`)}
        className="font-normal" onChange={(e) => changeDraft({ text: e.target.value })} data-aim-reality-text />
    </label>
  );
  return (
    <li className="rounded-md border border-[#7a2bbf] p-2" data-aim-reality-writing>
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void saveDraft(true); }}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); dropDraft(); } }}>
        <span className="flex items-center gap-2 text-xs text-muted-foreground"><Badge n={n} /><Kind draft={draft} /></span>
        {!dim && words}
        {size && (
          <label key="size" className="grid gap-1 text-xs font-medium">
            {t(dim ? 'aimFork.reality.size' : 'aimFork.reality.sizeOptional')}
            <Input ref={dim ? first : undefined} value={draft.size} maxLength={16} aria-invalid={need === 'needSize'} placeholder="2100"
              className="font-normal" onChange={(e) => changeDraft({ size: e.target.value })} data-aim-reality-size />
            {mm && <span className="font-normal text-muted-foreground" data-aim-reality-mm>{`= ${new Intl.NumberFormat(locale).format(mm)} mm`}</span>}
          </label>
        )}
        {dim && words}
        {doubt && (
          <div role="alert" className="grid gap-1.5 rounded-md border border-amber-500 bg-amber-50 p-2 text-xs text-amber-950" data-aim-reality-doubt>
            {t('aimFork.reality.doubt', { heard: doubt.heard, meant: doubt.meant })}
            <span className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => settleDoubt(true)} data-aim-reality-denied>{t('aimFork.reality.doubtYes', { meant: doubt.meant })}</Button>
              <Button type="button" size="sm" variant="outline" className="bg-white text-amber-950" onClick={() => settleDoubt(false)} data-aim-reality-heard>{t('aimFork.reality.doubtNo', { heard: doubt.heard })}</Button>
            </span>
          </div>
        )}
        <AimRealityDictate into="draft" />
        <div className="flex gap-2">
          <Button type="submit" size="sm" data-aim-reality-save>{t('aimFork.reality.save')}</Button>
          <Button type="button" size="sm" variant="outline" onClick={dropDraft} data-aim-reality-drop>{t('aimFork.reality.drop')}</Button>
        </div>
      </form>
    </li>
  );
}

/** The layer belongs to the whole package: where else something is marked. */
function Others({ marks }: { marks: RealityMark[] }) {
  const { t } = useTranslation();
  if (marks.length === 0) return null;
  const drawings = [...new Map(marks.map((m) => [m.document_id, m.name]))];
  return (
    <div className="grid gap-1 text-xs text-muted-foreground" data-aim-reality-others>
      {t('aimFork.reality.others')}
      {drawings.map(([id, name]) => (
        <button key={id} type="button" className="min-h-6 truncate text-left text-primary hover:underline" onClick={() => openDrawing(id)}>
          {`${name} (${marks.filter((m) => m.document_id === id).length})`}
        </button>
      ))}
    </div>
  );
}
