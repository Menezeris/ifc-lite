/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Dictate, Done, take it back and the language, under a field of the layer Reality; the same as in the Quick record of the platform (AIM D-379, D-413). */

import { Mic, Square, Undo2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { finishDictation, startDictation, undoDictation } from './realityDictation.js';
import { DICTATION_LANGUAGES, useReality, type DictateInto, type DictationLanguage } from './realityLayerStore.js';

/** Languages by their own names, the same in every language of the app. */
const NAMES: Record<DictationLanguage, string> = { sk: 'Slovenčina', cs: 'Čeština', en: 'English' };

export function AimRealityDictate({ into }: { into: DictateInto }) {
  const { t } = useTranslation();
  const mic = useReality((s) => s.mic);
  const hearing = useReality((s) => (s.hearing?.into === into ? s.hearing : null));
  const undo = useReality((s) => (into === 'draft' ? !!s.draft?.said : into === 'change' ? s.form?.textBefore != null : s.wordsBefore !== null));
  if (!mic) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-normal" data-aim-reality-dictate={into}>
      {hearing ? (
        <Button type="button" size="sm" className="bg-[#7a2bbf] text-white hover:bg-[#6a22a8]" disabled={hearing.ending} onClick={() => void finishDictation()} data-aim-reality-done>
          <Square className="size-3.5 fill-current" aria-hidden />{t('aimFork.reality.dictateDone')}
        </Button>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => void startDictation(into)} data-aim-reality-mic>
          <Mic className="size-3.5" aria-hidden />{t('aimFork.reality.dictate')}
        </Button>
      )}
      {undo && !hearing && (
        <Button type="button" size="sm" variant="ghost" onClick={() => undoDictation(into)} data-aim-reality-undo>
          <Undo2 className="size-3.5" aria-hidden />{t('aimFork.reality.dictateUndo')}
        </Button>
      )}
      <select value={mic} disabled={!!hearing} aria-label={t('aimFork.reality.dictateLanguage')} title={t('aimFork.reality.dictateLanguage')}
        className={cn('h-8 rounded-md border border-border bg-background px-1', hearing && 'opacity-60')}
        onChange={(e) => void startDictation(into, e.target.value as DictationLanguage)} data-aim-reality-language>
        {DICTATION_LANGUAGES.map((l) => <option key={l} value={l}>{NAMES[l]}</option>)}
      </select>
      <span role="status" className="basis-full text-muted-foreground empty:hidden">
        {hearing && !hearing.text ? t(into === 'draft' ? 'aimFork.reality.listeningMark' : 'aimFork.reality.listening') : ''}
      </span>
    </div>
  );
}
