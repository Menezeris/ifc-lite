/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Before a paid correction starts (AIM D-405): what the agent will change, with which model, and what it will probably cost. */

import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useModelCheck, type CheckPackage, type CheckRun, type CheckWaiting } from './aimModelCheckStore.js';
import { startCorrection, undecided, wanted } from './aimModelCheck.js';

/** "1,5 - 3" in the language of the viewer. */
export function rangeText(values: readonly number[], locale: string, digits?: number): string {
  const format = new Intl.NumberFormat(locale, digits === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return values.map((v) => format.format(v)).join(' - ');
}

/** `claude-opus-5-6` -> `Opus 5.6`. */
export function modelName(model: string): string {
  const [, family, ...version] = model.split('-');
  return family ? `${family[0]!.toUpperCase()}${family.slice(1)} ${version.join('.')}` : model;
}

export function AimCheckCorrection({ run, waiting, pack, onClose }: { run: CheckRun; waiting: CheckWaiting; pack: CheckPackage; onClose: () => void }) {
  const { t, locale } = useTranslation();
  const busy = useModelCheck((s) => s.busy);
  const models = pack.choices.models ?? [];
  const [model, setModel] = useState(models[0] ?? run.model);
  const changes = wanted(run);
  const open = undecided(run);
  const estimate = pack.choices.corrections?.[model];
  const start = async () => {
    if (await startCorrection(waiting.package_id, run.id, model)) onClose();
  };
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent data-aim-check-dialog>
        <DialogHeader>
          <DialogTitle>{t('aimFork.check.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('aimFork.check.dialogOnly')}</DialogDescription>
        </DialogHeader>
        <ol className="max-h-56 list-decimal space-y-1 overflow-y-auto pl-5 text-sm">
          {changes.map((c) => <li key={c.key} className="break-words">{c.about && <span className="text-muted-foreground">{c.about} </span>}<span className="font-medium">{c.text}</span></li>)}
        </ol>
        {open > 0 && <p className="text-sm text-muted-foreground">{t('aimFork.check.dialogOpen', { count: open })}</p>}
        <div role="radiogroup" aria-label={t('aimFork.check.dialogModel')} className="grid gap-2">
          {models.map((m, i) => {
            const cost = pack.choices.corrections?.[m];
            return (
              <label key={m} className={cn('flex cursor-pointer items-start gap-2 rounded-md border p-2.5 text-sm', m === model ? 'border-active-border bg-active-surface' : 'border-border')}>
                <input type="radio" name="aim-check-model" value={m} checked={m === model} onChange={() => setModel(m)} className="mt-1" />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{t(i === 0 ? 'aimFork.check.modelBest' : 'aimFork.check.modelCheap', { model: modelName(m) })}</span>
                  {i > 0 && <span className="block text-xs text-muted-foreground">{t('aimFork.check.modelCheapHint')}</span>}
                </span>
                {cost && <span className="shrink-0 font-medium">{rangeText(cost.usd, locale)} USD</span>}
              </label>
            );
          })}
        </div>
        {estimate && (
          <p className="text-xs text-muted-foreground">
            {t(estimate.measured ? 'aimFork.check.dialogEstimate' : 'aimFork.check.dialogGuess', { from: estimate.minutes[0], to: estimate.minutes[1] })}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('aimFork.check.cancel')}</Button>
          <Button disabled={busy} onClick={() => void start()} data-aim-check-start>{t('aimFork.check.start')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
