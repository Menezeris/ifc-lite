/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The card of the scan a click selected (AIM D-479, Samuel 2 Jan 2027: "neda sa kliknut na ten pointcloud aby som ho
 * odpojil"): which scan it is, surface or points, hide, take off the view and the alignment. Mounted by CapturePinLayer
 * only while a scan is selected.
 */

import { useEffect } from 'react';
import { EyeOff, Move3d, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { hasPoints, isScanModel, scanViewOf, useAimScans } from './aimScans.js';
import { scanNote } from './scanNote.js';
import { removeScan } from './scanSelect.js';
import { showScanAs, startAlignment, toggleScan } from './scansRunner.js';

export function AimScanCard() {
  const { t } = useTranslation();
  const { scans, states, views, canEdit, align, selected, select } = useAimScans();
  const modelShown = useViewerStore((s) => [...s.models.values()].some((m) => m.visible && !isScanModel(states, m.id)));
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') select(null); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [select]);
  const scan = scans.find((s) => s.documentId === selected);
  if (!scan || align) return null;
  const id = scan.documentId;
  const view = scanViewOf(scan, views);
  return (
    <div
      role="dialog"
      aria-label={`${t('aimFork.scans.card')}: ${scan.name}`}
      data-aim-scan-card={id}
      className="pointer-events-auto absolute left-1/2 top-3 z-30 w-96 max-w-[92%] -translate-x-1/2 space-y-2 rounded-lg border border-border bg-background p-3 text-xs text-foreground shadow-lg"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold" title={scan.name}>{t('aimFork.scans.card')}: {scan.name}</p>
          <p className="text-muted-foreground">{t(`aimFork.scans.${view}`)} · {scan.format.toUpperCase()} · {scanNote(t, scan, states, views)}</p>
        </div>
        <Button variant="ghost" size="icon-sm" className="-mr-1 -mt-1 shrink-0" aria-label={t('aimFork.scans.close')} onClick={() => select(null)}><X aria-hidden /></Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" title={t('aimFork.scans.hideHint')} onClick={() => void toggleScan(id)}><EyeOff aria-hidden />{t('aimFork.scans.hide')}</Button>
        <Button variant="outline" size="sm" title={t('aimFork.scans.removeHint')} onClick={() => removeScan(id)}><X aria-hidden />{t('aimFork.scans.remove')}</Button>
        {canEdit && hasPoints(scan) && (
          <Button variant="outline" size="sm" disabled={!modelShown} onClick={() => void startAlignment(id)}><Move3d aria-hidden />{t('aimFork.scans.alignTitle')}</Button>
        )}
        {scan.surface && hasPoints(scan) && (
          <span role="group" aria-label={`${t('aimFork.scans.surface')} / ${t('aimFork.scans.points')}`} className="flex gap-1">
            {(['surface', 'points'] as const).map((v) => (
              <Button key={v} variant="toggle" size="sm" aria-pressed={view === v} title={t(`aimFork.scans.${v}Hint`)} onClick={() => void showScanAs(id, v)}>{t(`aimFork.scans.${v}`)}</Button>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
