/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Druh, podlažie a mierka výkresu na lište Digitalizácie (AIM D-292 F2). Kým AIM výkres nemá uložený, ukáže návrh
 * a tlačidlo Uložiť; zmena v zozname sa uloží hneď. "Nové podlažie..." otvorí pole na názov (Enter pridá).
 */

import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useAimDigitize } from './aimDigitize.js';
import { addStorey, loadMeta, saveMeta } from './aimDigitizeSheet.js';
import { scaleOptions, SHEET_TYPES, type SheetType } from './sheetMeta.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';

const NEW = '__new__';
const FIELD = 'mx-1 my-0.5 shrink-0 self-center rounded border bg-background px-1 py-0.5 text-2xs';

export function AimDigitizeSheetMeta() {
  const { t } = useTranslation();
  const doc = useAimDigitize((s) => s.activeDoc);
  const meta = useAimDigitize((s) => s.meta);
  const busy = useAimDigitize((s) => s.busy);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');

  useEffect(() => {
    setNaming(false);
    if (doc) void loadMeta();
  }, [doc]);

  if (!meta) return null;
  return (
    <>
      <select
        value={meta.sheetType}
        disabled={busy || !meta.storeyId}
        onChange={(e) => void saveMeta({ sheetType: e.target.value as SheetType })}
        aria-label={t('aimFork.digitize.sheetType')}
        title={t('aimFork.digitize.sheetTypeHint')}
        className={FIELD}
        data-aim-digitize-sheet-type
      >
        {SHEET_TYPES.map((k) => (
          <option key={k} value={k}>{t(`aimFork.digitize.sheetTypes.${k}`)}</option>
        ))}
      </select>
      {naming ? (
        <input
          autoFocus
          value={name}
          maxLength={60}
          placeholder={t('aimFork.digitize.storeyNewName')}
          aria-label={t('aimFork.digitize.storeyNew')}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && name.trim()) {
              setNaming(false);
              void addStorey(name);
            } else if (e.key === 'Escape') setNaming(false);
            e.stopPropagation();
          }}
          onBlur={() => setNaming(false)}
          className={`${FIELD} w-40`}
          data-aim-digitize-storey-new
        />
      ) : (
        <select
          value={meta.storeyId ?? ''}
          disabled={busy}
          onChange={(e) => {
            if (e.target.value === NEW) {
              setName('');
              setNaming(true);
            } else if (e.target.value) void saveMeta({ storeyId: e.target.value });
          }}
          aria-label={t('aimFork.digitize.storey')}
          title={t('aimFork.digitize.storey')}
          className={FIELD}
          data-aim-digitize-storey
        >
          {!meta.storeyId && <option value="">{t('aimFork.digitize.storeyNone')}</option>}
          {meta.storeys.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
          <option value={NEW}>{t('aimFork.digitize.storeyNew')}</option>
        </select>
      )}
      <select
        value={meta.scale ?? ''}
        disabled={busy || !meta.storeyId}
        onChange={(e) => void saveMeta({ scale: e.target.value ? Number(e.target.value) : null })}
        aria-label={t('aimFork.digitize.scale')}
        title={t('aimFork.digitize.scale')}
        className={FIELD}
        data-aim-digitize-scale
      >
        <option value="">{t('aimFork.digitize.scaleNone')}</option>
        {scaleOptions(meta.scale).map((n) => (
          <option key={n} value={n}>{`1:${n}`}</option>
        ))}
      </select>
      {!meta.confirmed && (
        <button
          type="button"
          disabled={busy || !meta.storeyId}
          onClick={() => void saveMeta({})}
          title={`${t('aimFork.digitize.proposed')}. ${t('aimFork.digitize.saveSheetHint')}`}
          className={docButtonClass('idle')}
          data-aim-digitize-save-sheet
        >
          <Save className={DOC_ICON} aria-hidden />
          {t('aimFork.digitize.saveSheet')}
        </button>
      )}
    </>
  );
}
