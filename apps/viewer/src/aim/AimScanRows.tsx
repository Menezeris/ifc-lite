/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Scans in the list of the model's tab (AIM D-479, Samuel 2 Jan 2027), beside the drawings under the model: those that
 * are on the scene, each with its switch and "take off". All scans of the project are in the AIM ribbon (`AimScansMenu`).
 * Lazy from `AimUnderlaysMenu`.
 */

import { X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import type { UnderlaysMenuUi } from './AimUnderlaysMenu';
import { isScanLoaded, isScanShown, scanKey, scanViewOf, useAimScans } from './aimScans.js';
import { scanNote } from './scanNote.js';
import { removeScan } from './scanSelect.js';
import { toggleScan } from './scansRunner.js';

export function AimScanRows({ menu }: { menu: UnderlaysMenuUi['menu'] }) {
  const { t } = useTranslation();
  const { scans, states, views, align } = useAimScans();
  return (
    <>
      <menu.Label className="text-xs text-muted-foreground">{t('aimFork.scans.menuLabel')}</menu.Label>
      {scans.filter((scan) => isScanLoaded(scan.documentId, states)).map((scan) => {
        const loading = states[scanKey(scan.documentId, scanViewOf(scan, views))]?.status === 'loading';
        const note = scanNote(t, scan, states, views);
        return (
          <div key={scan.documentId} className="flex items-center">
            <menu.CheckboxItem
              checked={isScanShown(scan.documentId, states)}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() => void toggleScan(scan.documentId)}
              className="min-w-0 flex-1"
            >
              <span className="min-w-0 flex-1" data-aim-scan-row={scan.documentId}>
                <span className="block truncate" title={scan.name}>{scan.name}</span>
                <span className="block truncate text-2xs text-muted-foreground" title={note}>{note}</span>
              </span>
            </menu.CheckboxItem>
            {!loading && !align && (
              <menu.Item
                className="inline-flex shrink-0 items-center gap-1 rounded px-1 py-0.5 text-2xs text-muted-foreground"
                title={t('aimFork.scans.removeHint')}
                onSelect={(e) => { e.preventDefault(); removeScan(scan.documentId); }}
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span data-aim-scan-remove={scan.documentId}>{t('aimFork.scans.remove')}</span>
              </menu.Item>
            )}
          </div>
        );
      })}
      <menu.Separator />
    </>
  );
}
