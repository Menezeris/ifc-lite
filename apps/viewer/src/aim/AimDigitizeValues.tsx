/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Panel Vlastnosti pri Digitalizácii vo vieweri (AIM D-292 F3): po výbere potvrdenej miestnosti alebo prvku na
 * výkrese ukáže formulár z IDS projektu (povinné najprv, zoznam povolených hodnôt ako výber), uloží zmenené hodnoty
 * a vie prečítať hodnoty z vloženého textu štítka alebo tabuľky. Pláva pod tlačidlom Digitalizácia (pevná poloha,
 * aby ho lišta s posúvaním neorezala).
 */

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { BadgeCheck, Camera, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { select, useAimDigitize } from './aimDigitize.js';
import { extractValues, loadValues, markVerified, photoValues, saveValues, useAimValues } from './aimDigitizeValues.js';
import { missingRequired, type ValueRow } from './valueForm.js';

const STATE_KEY = {
  proposed: 'aimFork.digitize.values.stateProposed',
  confirmed: 'aimFork.digitize.values.stateConfirmed',
  verified: 'aimFork.digitize.values.stateVerified',
} as const;
const WIDTH = 320;
const FIELD = 'w-full rounded border bg-background px-1 py-0.5 text-2xs';

function usePlace(anchor: RefObject<HTMLElement | null>, open: boolean) {
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const at = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (r) setPlace({ top: r.bottom + 4, left: Math.max(4, Math.min(r.left, window.innerWidth - WIDTH - 8)) });
    };
    at();
    window.addEventListener('resize', at);
    return () => window.removeEventListener('resize', at);
  }, [anchor, open]);
  return place;
}

function Field({ row, value, onChange }: { row: ValueRow; value: string; onChange: (v: string) => void }) {
  if (row.allowed?.length) {
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)} className={FIELD} aria-label={row.name}>
        <option value="" />
        {row.allowed.map((a) => (
          <option key={a} value={a}>{a}</option>
        ))}
      </select>
    );
  }
  return <input value={value} onChange={(e) => onChange(e.target.value)} className={FIELD} aria-label={row.name} placeholder={row.instructions ?? undefined} />;
}

export function AimDigitizeValues({ anchor }: { anchor: RefObject<HTMLElement | null> }) {
  const { t } = useTranslation();
  const nodeId = useAimDigitize((s) => (s.tool === 'select' ? s.selectedNode : null));
  const verified = useAimDigitize((s) => s.layers?.nodes.find((n) => n.id === s.selectedNode)?.passport?.state === 'verified');
  const fileRef = useRef<HTMLInputElement>(null);
  const { form, busy, error, note } = useAimValues();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [paste, setPaste] = useState('');
  const [source, setSource] = useState<'nameplate' | 'schedule'>('nameplate');
  const place = usePlace(anchor, !!nodeId);

  useEffect(() => {
    setEdits({});
    setPaste('');
    void loadValues(nodeId);
  }, [nodeId]);

  if (!nodeId || !place) return null;
  const missing = form ? missingRequired(form.rows) : 0;
  const dirty = Object.keys(edits).length > 0;

  return createPortal(
    <div
      role="dialog"
      aria-label={t('aimFork.digitize.values.title')}
      className="fixed z-50 flex max-h-[70vh] flex-col rounded-md border bg-popover text-popover-foreground shadow-lg"
      style={{ top: place.top, left: place.left, width: WIDTH }}
      onKeyDown={(e) => e.stopPropagation()}
      data-aim-digitize-values
    >
      <div className="flex items-center gap-2 border-b px-2 py-1">
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium">{form?.name || t('aimFork.digitize.values.title')}</div>
          <div className="text-2xs text-muted-foreground">
            {form?.ifcType ?? ''}
            {missing > 0 && <span className="ml-2 text-destructive">{t('aimFork.digitize.values.missing', { count: missing })}</span>}
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void photoValues(file);
          }}
        />
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} title={t('aimFork.digitize.values.photoHint')} aria-label={t('aimFork.digitize.values.photo')} className="rounded p-0.5 hover:bg-muted disabled:opacity-50" data-aim-digitize-photo>
          <Camera className="size-3.5" aria-hidden />
        </button>
        <button type="button" disabled={busy || verified} onClick={() => void markVerified()} title={t(verified ? 'aimFork.digitize.values.stateVerified' : 'aimFork.digitize.values.verifyHint')} aria-label={t('aimFork.digitize.values.verify')} className={verified ? 'rounded p-0.5 text-primary' : 'rounded p-0.5 hover:bg-muted disabled:opacity-50'} data-aim-digitize-verify>
          <BadgeCheck className="size-3.5" aria-hidden />
        </button>
        <button type="button" onClick={() => select(null)} aria-label={t('aimFork.digitize.values.close')} className="rounded p-0.5 hover:bg-muted">
          <X className="size-3" aria-hidden />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-auto px-2 py-1">
        {!form && !error && <div className="text-2xs text-muted-foreground">{t('aimFork.digitize.values.loading')}</div>}
        {form && !form.rows.length && <div className="text-2xs text-muted-foreground">{t('aimFork.digitize.values.none')}</div>}
        {form?.rows.map((row) => (
          <label key={row.key} className="block text-2xs" title={row.pset}>
            <span className="flex gap-1">
              <span className={row.required ? 'font-medium' : ''}>{row.required ? `${row.name} *` : row.name}</span>
              {row.state && row.state in STATE_KEY && (
                <span className="text-muted-foreground">{t(STATE_KEY[row.state as keyof typeof STATE_KEY])}</span>
              )}
            </span>
            <Field row={row} value={edits[row.key] ?? row.value} onChange={(v) => setEdits((e) => ({ ...e, [row.key]: v }))} />
            {row.reason && <span className="text-destructive">{row.reason}</span>}
          </label>
        ))}
      </div>
      <div className="space-y-1 border-t px-2 py-1">
        <textarea
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          rows={2}
          placeholder={t('aimFork.digitize.values.paste')}
          aria-label={t('aimFork.digitize.values.paste')}
          className={FIELD}
        />
        <div className="flex items-center gap-1">
          <select value={source} onChange={(e) => setSource(e.target.value === 'schedule' ? 'schedule' : 'nameplate')} className="rounded border bg-background px-1 py-0.5 text-2xs" aria-label={t('aimFork.digitize.values.source')}>
            <option value="nameplate">{t('aimFork.digitize.values.sourceNameplate')}</option>
            <option value="schedule">{t('aimFork.digitize.values.sourceSchedule')}</option>
          </select>
          <button
            type="button"
            disabled={busy || !paste.trim()}
            onClick={() => void extractValues(paste, source).then((ok) => ok && setPaste(''))}
            className="rounded border px-2 py-0.5 text-2xs hover:bg-muted disabled:opacity-50"
          >
            {t('aimFork.digitize.values.read')}
          </button>
          <span className="flex-1" />
          <button
            type="button"
            disabled={busy || !dirty}
            onClick={() => void saveValues(edits).then((ok) => ok && setEdits({}))}
            className="rounded bg-primary px-2 py-0.5 text-2xs text-primary-foreground disabled:opacity-50"
            data-aim-digitize-values-save
          >
            {t('aimFork.digitize.values.save')}
          </button>
        </div>
        {(error || note) && <div className={error ? 'text-2xs text-destructive' : 'text-2xs text-muted-foreground'} role="status">{error ?? note}</div>}
      </div>
    </div>,
    document.body,
  );
}
