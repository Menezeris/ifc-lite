/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Editor of a storey's height (AIM D-303): the height above ±0,000 as AIM stores it. "Show the impact" asks AIM what
 * the change moves (dry_run) before anything is saved; the heights of the storeys around it are computed by AIM.
 */

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverPortal, PopoverTrigger } from '@/components/ui/popover';
import { parseLocaleNumber, useTranslation } from '@/i18n';
import { formatLocaleNumber } from '@/i18n/intlFormat';
import { changeStorey, loadStoreys, usePassportSetup, type StoreyImpact } from './passportSetup.js';

const METRES = { minimumFractionDigits: 3, maximumFractionDigits: 3 };

export default function AimStoreyElevationEditor({ guid, name, label, fallback }: { guid: string; name: string; label: string; fallback: ReactNode }) {
  const { t, locale } = useTranslation();
  const storey = usePassportSetup((s) => s.storeys.get(guid));
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [impact, setImpact] = useState<{ value: number; what: StoreyImpact } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  useEffect(() => { void loadStoreys(); }, []);
  if (!storey?.editable) return fallback;

  const metres = (v: number | null) => (v === null ? '-' : formatLocaleNumber(locale, v, METRES));
  const value = parseLocaleNumber(locale, text);

  const openChange = (next: boolean) => {
    setOpen(next);
    setImpact(null);
    setError(null);
    if (next) setText(storey.elevation === null ? '' : formatLocaleNumber(locale, storey.elevation, METRES));
  };

  const run = async (dryRun: boolean) => {
    if (value === null || busy) return;
    setBusy(true);
    setError(null);
    try {
      const what = await changeStorey(guid, value, dryRun);
      if (dryRun) setImpact({ value, what });
      else openChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const ready = impact !== null && impact.value === value;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(!ready);
  };

  return (
    <Popover open={open} onOpenChange={openChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex shrink-0 items-center gap-1 rounded px-0.5 text-2xs font-mono tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          aria-label={t('aimFork.setup.storeyEdit', { name, height: metres(storey.elevation) })}
          title={t('aimFork.setup.storeyEditHint')}
          data-aim-storey-elevation={guid}
          onClick={(e) => e.stopPropagation()}
        >
          {label}
          <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent align="end" className="w-64 p-3" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <form onSubmit={submit} className="space-y-2">
            <label htmlFor={inputId} className="block text-xs font-medium">{t('aimFork.setup.storeyHeight', { name })}</label>
            <div className="flex items-center gap-2">
              <Input id={inputId} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} className="h-7 text-xs" />
              <span className="text-xs text-muted-foreground">m</span>
            </div>
            {ready && (
              <div className="space-y-0.5 text-xs text-muted-foreground" role="status">
                {!impact.what.changed && <p>{t('aimFork.setup.storeySame')}</p>}
                {impact.what.changed && (
                  <p>{t('aimFork.setup.storeyImpact', { drawings: impact.what.drawings, rooms: impact.what.rooms, elements: impact.what.elements })}</p>
                )}
                {impact.what.heights.map((h) => (
                  <p key={h.name}>{t('aimFork.setup.storeyHeightChange', { name: h.name, before: metres(h.before), after: metres(h.after) })}</p>
                ))}
              </div>
            )}
            {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => openChange(false)}>{t('aimFork.setup.cancel')}</Button>
              <Button type="submit" size="sm" className="h-7 text-xs" disabled={busy || value === null || (ready && !impact.what.changed)}>
                {ready ? t('aimFork.setup.save') : t('aimFork.setup.showImpact')}
              </Button>
            </div>
          </form>
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  );
}
