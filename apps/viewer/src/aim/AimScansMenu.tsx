/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The "Scans" menu of the AIM ribbon tab (AIM D-339): one row per scan with its switch, what it is tied to and the
 * alignment. Lazy from `DocumentsRibbonTab`, which passes the ribbon and menu primitives of the entry chunk.
 */

import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import type { UnderlaysMenuUi } from './AimUnderlaysMenu';
import { useAimScans, type ScanEntry } from './aimScans.js';
import { parseScanPlacement } from './scanPlacement.js';
import { startAlignment, toggleScan } from './scansRunner.js';

const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1_000_000));

export function AimScansMenu({ ui }: { ui: UnderlaysMenuUi }) {
  const { Button, menu, icon } = ui;
  const { t } = useTranslation();
  const { scans, states, canEdit, align } = useAimScans();
  /** The alignment needs a model to click in, so without one it is greyed out. */
  const modelShown = useViewerStore((s) => [...s.models.values()].some((m) => m.visible && m.pointCloudHandleId === undefined));
  const anyOn = Object.values(states).some((s) => s.status === 'on');

  const note = (scan: ScanEntry): string => {
    const state = states[scan.documentId];
    if (state?.status === 'loading') return t('aimFork.scans.loading', { percent: state.percent });
    if (state?.status === 'error') return t('aimFork.scans.failed', { reason: state.message });
    const placement = parseScanPlacement(scan.placement);
    return [
      scan.place,
      scan.sizeBytes === null ? null : `${megabytes(scan.sizeBytes)} MB`,
      placement ? t('aimFork.scans.aligned') : t('aimFork.scans.notAligned'),
    ].filter(Boolean).join(' · ');
  };

  return (
    <menu.Menu>
      <menu.Trigger asChild>
        <Button
          icon={icon}
          contentLabel={t('aimFork.scans.menuLabel')}
          contentSource="extension"
          contentId="aim-scans-menu"
          data-ribbon-extension="aim-scans-menu"
          tooltip={t('aimFork.scans.menuHint')}
          active={anyOn}
          hasMenu
        />
      </menu.Trigger>
      <menu.Content align="start" className="max-h-[28rem] w-80 overflow-y-auto">
        {scans.map((scan) => (
          <menu.CheckboxItem
            key={scan.documentId}
            checked={states[scan.documentId]?.status === 'on'}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={() => void toggleScan(scan.documentId)}
          >
            <span className="min-w-0 flex-1" data-aim-scan={scan.documentId}>
              <span className="block truncate" title={scan.name}>{scan.name}</span>
              <span className="block truncate text-2xs text-muted-foreground" title={note(scan)}>{note(scan)}</span>
            </span>
          </menu.CheckboxItem>
        ))}
        {canEdit && scans.length > 0 && (
          <>
            <menu.Separator />
            <menu.Label className="text-xs text-muted-foreground">{t('aimFork.scans.alignTitle')}</menu.Label>
            {scans.map((scan) => (
              <menu.Item key={scan.documentId} disabled={!modelShown} onSelect={() => { if (!align) void startAlignment(scan.documentId); }} className="pl-8">
                <span className="min-w-0 flex-1 truncate" data-aim-scan-align={scan.documentId}>{scan.name}</span>
              </menu.Item>
            ))}
          </>
        )}
      </menu.Content>
    </menu.Menu>
  );
}
