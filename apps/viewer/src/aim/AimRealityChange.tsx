/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The form of a change (AIM D-462): the elements it is about, why the building differs, the day it holds from and the words. */

import type { ReactNode } from 'react';
import { Crosshair, Pencil } from 'lucide-react';
import { useTranslation, type TranslationKey } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PanelHeader } from '@/components/ui/panel-header';
import { Textarea } from '@/components/ui/textarea';
import { AimRealityDictate } from './AimRealityDictate.js';
import { addPicked, chooseElement, chooseMark, closeForm, editForm, sendForm, showElement } from './realityChange.js';
import { joined } from './realityGeometry.js';
import { CHANGE_REASONS, useReality, type ChangeForm } from './realityLayerStore.js';

const MAX_TEXT = 4000;
const TITLE = 'mb-1 text-xs font-semibold text-muted-foreground';

export function AimRealityChange({ form, titled }: { form: ChangeForm; titled: boolean }) {
  const { t } = useTranslation();
  const { busy, error, hearing } = useReality();
  const layer = useReality((s) => s.layers[form.document_id]);
  const into = useReality((s) => s.offers[form.document_id]?.into ?? null);
  const own = (layer?.marks ?? []).filter((m) => m.document_id === form.document_id);
  const says = hearing?.into === 'change' ? hearing : null;
  return (
    <form className="flex h-full min-h-0 flex-col bg-background text-sm" data-aim-change-form aria-label={t('aimFork.reality.change.title')}
      onSubmit={(e) => { e.preventDefault(); void sendForm((r) => t(`aimFork.reality.change.reason.${r}` as TranslationKey)); }}>
      {!titled && <PanelHeader icon={<Pencil />} title={t('aimFork.reality.change.title')} onClose={closeForm} />}
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-3">
        {into && <p className="rounded-md bg-active-surface p-2 text-xs" data-aim-reality-into>{t('aimFork.reality.change.into', { ref: into.ref })}</p>}
        {own.length > 1 && (
          <fieldset>
            <legend className={TITLE}>{t('aimFork.reality.change.marks')}</legend>
            {own.map((m) => (
              <Check key={m.id} checked={form.marks.includes(m.id)} onChange={(v) => chooseMark(m.id, v)}>
                {`${m.n}. ${m.text || t(`aimFork.reality.kind.${m.kind}`)}`}
              </Check>
            ))}
          </fieldset>
        )}
        <fieldset data-aim-change-elements>
          <legend className={TITLE}>{t('aimFork.reality.change.elements')}</legend>
          {form.options === null && <p className="text-muted-foreground">{t('aimFork.reality.change.looking')}</p>}
          {form.options?.length === 0 && <p className="text-muted-foreground">{t('aimFork.reality.change.noElement')}</p>}
          {form.options?.map((o) => (
            <div key={o.guid} className="flex items-center gap-1">
              <Check checked={o.chosen} onChange={(v) => chooseElement(o.guid, v)} guid={o.guid}>
                {o.label || t(`aimFork.reality.change.${o.kind as 'storey'}`)}
                {o.label && o.kind !== 'element' && <span className="text-xs text-muted-foreground">{` (${t(`aimFork.reality.change.${o.kind}`)})`}</span>}
              </Check>
              {o.kind !== 'storey' && (
                <Button type="button" variant="ghost" size="icon-xs" aria-label={t('aimFork.reality.change.show', { name: o.label })} title={t('aimFork.reality.change.show', { name: o.label })}
                  onClick={() => showElement(o.guid)}><Crosshair className="size-3.5" aria-hidden /></Button>
              )}
            </div>
          ))}
          {form.picked.length > 0 ? (
            <Button type="button" size="sm" variant="outline" className="mt-1 h-auto min-h-8 whitespace-normal text-left" onClick={addPicked} data-aim-change-add>
              {t('aimFork.reality.change.add', { name: form.picked.map((p) => p.label).slice(0, 3).join(', ') })}
            </Button>
          ) : <p className="mt-1 text-xs text-muted-foreground">{t('aimFork.reality.change.pick')}</p>}
        </fieldset>
        {!into?.reason && <fieldset>
          <legend className={TITLE}>{t('aimFork.reality.change.why')}</legend>
          {CHANGE_REASONS.map((r) => (
            <label key={r} className="flex min-h-8 items-center gap-2">
              <input type="radio" name="aim-change-reason" className="size-4 shrink-0 accent-[#7a2bbf]" checked={form.reason === r} onChange={() => editForm({ reason: r })} data-aim-change-reason={r} />
              {t(`aimFork.reality.change.reason.${r}`)}
            </label>
          ))}
        </fieldset>}
        {form.reason === 'change' && (
          <label className="grid gap-1 text-xs font-medium">
            {t('aimFork.reality.change.since')}
            <Input type="date" value={form.day} className="font-normal" onChange={(e) => editForm({ day: e.target.value })} data-aim-change-day />
          </label>
        )}
        {!into && (
          <div className="grid gap-1">
            <label className="grid gap-1 text-xs font-medium">
              {t('aimFork.reality.textOptional')}
              <Textarea rows={3} maxLength={MAX_TEXT} className="font-normal" placeholder={t('aimFork.reality.change.example')} readOnly={!!says}
                value={says ? joined(form.text, says.text) : form.text} onChange={(e) => editForm({ text: e.target.value })} data-aim-change-text />
            </label>
            <AimRealityDictate into="change" />
          </div>
        )}
      </div>
      {error && <p role="alert" className="border-t border-border px-3 py-2 text-xs text-destructive">{'key' in error ? t(`aimFork.reality.${error.key}`) : error.message}</p>}
      <footer className="flex flex-wrap gap-2 border-t border-border p-3">
        <Button type="button" variant="outline" className="flex-1" onClick={closeForm} data-aim-change-back>{t('aimFork.reality.change.back')}</Button>
        <Button type="submit" className="flex-1" disabled={busy} data-aim-change-send>{into ? t('aimFork.reality.change.addTo', { ref: into.ref }) : t('aimFork.reality.change.make')}</Button>
      </footer>
    </form>
  );
}

function Check({ checked, onChange, guid, children }: { checked: boolean; onChange: (v: boolean) => void; guid?: string; children: ReactNode }) {
  return (
    <label className="flex min-h-8 min-w-0 flex-1 items-center gap-2">
      <input type="checkbox" className="size-4 shrink-0 accent-[#7a2bbf]" checked={checked} onChange={(e) => onChange(e.target.checked)} data-aim-change-element={guid} />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  );
}
