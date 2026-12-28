/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Before a paid correction starts (AIM D-405): what the agent will change, with which model, and what it will probably cost. */

import { TriangleAlert } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { useModelCheck, type CheckNews, type CheckPackage, type CheckRun, type CheckWaiting } from './aimModelCheckStore.js';
import { startCorrection } from './aimModelCheck.js';
import { doubtful, undecided, wanted, type Wanted } from './aimModelCheckRun.js';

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

/** What a mark of the layer Reality asks for (AIM D-413), also when the person wrote no words to it. */
export function useNewsWords(): (news: CheckNews) => string {
  const { t, locale } = useTranslation();
  return ({ note, mark, gone }) => {
    if (!mark) return note;
    const kind = t(`aimFork.reality.asked.${mark.kind}`);
    const text = [mark.kind === 'cross' && note ? `${kind}: ${note}` : note || kind, mark.size_mm ? `${rangeText([mark.size_mm], locale)} mm` : ''].filter(Boolean).join(', ');
    return gone ? t('aimFork.reality.asked.gone', { text }) : text;
  };
}

/** The AI model of the next correction: the one the person picked in the panel or in the dialog, else the recommended one. */
function useAiModel(pack: CheckPackage, run: CheckRun): string {
  const picked = useModelCheck((s) => s.aiModel);
  const models = pack.choices.models ?? [];
  return picked && models.includes(picked) ? picked : (models[0] ?? run.model);
}

const purposeKey = (pack: CheckPackage, model: string) => (model === pack.choices.models?.[0] ? 'aimFork.check.modelBest' : 'aimFork.check.modelCheap');

/** In the panel, above the button: the chosen AI model and its price, with the switch to another one. */
export function AiModelSelect({ run, pack }: { run: CheckRun; pack: CheckPackage }) {
  const { t, locale } = useTranslation();
  const model = useAiModel(pack, run);
  const price = (m: string) => {
    const cost = pack.choices.corrections?.[m];
    return cost ? `${rangeText(cost.usd, locale)} USD` : '';
  };
  return (
    <Select value={model} onValueChange={(aiModel) => useModelCheck.setState({ aiModel })}>
      <SelectTrigger aria-label={t('aimFork.check.dialogModel')} data-aim-check-ai-model={model} className="text-xs">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-2">
          <span className="font-medium">{modelName(model)}</span>
          <span className="text-muted-foreground">{price(model)}</span>
        </div>
      </SelectTrigger>
      <SelectContent>
        {(pack.choices.models ?? []).map((m) => (
          <SelectItem key={m} value={m} className="text-xs">{[modelName(m), t(purposeKey(pack, m)), price(m)].filter(Boolean).join(', ')}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function AimCheckCorrection({ run, waiting, pack, onClose }: { run: CheckRun; waiting: CheckWaiting; pack: CheckPackage; onClose: () => void }) {
  const { t, locale } = useTranslation();
  const busy = useModelCheck((s) => s.busy);
  const error = useModelCheck((s) => s.error);
  const model = useAiModel(pack, run);
  const changes = wanted(run, pack.reality?.news, useNewsWords());
  const doubts = changes.filter(doubtful);
  const open = undecided(run);
  const estimate = pack.choices.corrections?.[model];
  const start = async () => {
    if (await startCorrection(waiting.package_id, run.id, model)) onClose();
  };
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent scrollBody className="max-w-3xl" data-aim-check-dialog>
        <DialogHeader>
          <DialogTitle>{t('aimFork.check.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('aimFork.check.dialogOnly', { count: changes.length })}</DialogDescription>
        </DialogHeader>
        {doubts.length > 0 && (
          <p className="flex items-center gap-2 rounded-md border border-warn-border bg-warn-surface px-3 py-2 text-sm font-medium text-warn" data-aim-check-doubts>
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            {t('aimFork.check.hintTop', { numbers: doubts.map((d) => d.n).join(', ') })}
          </p>
        )}
        <DialogBody className="rounded-md border border-border">
          <table className="w-full table-fixed border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-12 px-3 py-2 text-right font-medium">{t('aimFork.check.columnNumber')}</th>
                <th scope="col" className="w-2/5 px-3 py-2 font-medium">{t('aimFork.check.columnAbout')}</th>
                <th scope="col" className="px-3 py-2 font-medium">{t('aimFork.check.columnChange')}</th>
              </tr>
            </thead>
            <tbody>{changes.map((c) => <Row key={c.key} row={c} />)}</tbody>
          </table>
        </DialogBody>
        <div role="radiogroup" aria-label={t('aimFork.check.dialogModel')} className="divide-y divide-border rounded-md border border-border">
          {(pack.choices.models ?? []).map((m) => {
            const cost = pack.choices.corrections?.[m];
            return (
              <label key={m} className={cn('flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm', m === model && 'bg-active-surface')}>
                <input type="radio" name="aim-check-model" value={m} checked={m === model} onChange={() => useModelCheck.setState({ aiModel: m })} />
                <span className="min-w-0 flex-1"><span className="font-medium">{modelName(m)}</span> - {t(purposeKey(pack, m))}</span>
                {cost && <span className="shrink-0 tabular-nums">{rangeText(cost.usd, locale)} USD</span>}
              </label>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          {[open > 0 ? t('aimFork.check.dialogOpen', { count: open }) : '', estimate ? t('aimFork.check.dialogEstimate', { from: estimate.minutes[0], to: estimate.minutes[1] }) : ''].filter(Boolean).join(' ')}
        </p>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('aimFork.check.cancel')}</Button>
          <Button disabled={busy} onClick={() => void start()} data-aim-check-start>{t('aimFork.check.start')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row({ row }: { row: Wanted }) {
  const { t } = useTranslation();
  const notes = [
    row.unclear ? t('aimFork.check.hintUnclear') : '',
    row.same.length > 0 ? t('aimFork.check.hintSame', { numbers: row.same.join(', ') }) : '',
    ...row.kept.map((text) => t('aimFork.check.hintKept', { text })),
  ].filter(Boolean);
  return (
    <tr className="border-t border-border align-top" data-aim-check-row={row.n}>
      <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{row.n}</td>
      <td className="px-3 py-2 break-words text-muted-foreground">{row.about || t('aimFork.check.wholeModel')}</td>
      <td className="px-3 py-2 break-words whitespace-pre-wrap">
        {row.text}
        {notes.map((note) => (
          <span key={note} className="mt-1 flex items-start gap-1.5 text-xs font-medium text-warn" data-aim-check-hint>
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden /><span className="min-w-0">{note}</span>
          </span>
        ))}
      </td>
    </tr>
  );
}
