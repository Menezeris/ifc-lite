/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The "Scans" menu of the AIM ribbon tab (AIM D-345): one row per scan with its switch, what it is tied to and the
 * alignment. A scan with a coloured surface (D-479) also has the switch between it and the points. Lazy from `DocumentsRibbonTab`, which passes the ribbon and menu primitives of the entry chunk.
 */

import { Fragment } from 'react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import type { UnderlaysMenuUi } from './AimUnderlaysMenu';
import { hasPoints, isScanModel, scanKey, scanViewOf, useAimScans, type ScanEntry, type ScanView } from './aimScans.js';
import { parseScanPlacement } from './scanPlacement.js';
import { showScanAs, startAlignment, toggleScan } from './scansRunner.js';

const VIEWS: readonly ScanView[] = ['surface', 'points'];
const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1_000_000));

export function AimScansMenu({ ui }: { ui: UnderlaysMenuUi }) {
  const { Button, menu, icon } = ui;
  const { t } = useTranslation();
  const { scans, states, views, canEdit, align } = useAimScans();
  /** The alignment needs a model to click in, so without one it is greyed out. */
  const modelShown = useViewerStore((s) => [...s.models.values()].some((m) => m.visible && !isScanModel(states, m.id)));
  const anyOn = Object.values(states).some((s) => s.status === 'on');

  const note = (scan: ScanEntry): string => {
    const view = scanViewOf(scan, views);
    const state = states[scanKey(scan.documentId, view)];
    const sizeBytes = view === 'surface' ? scan.surface?.sizeBytes ?? null : scan.sizeBytes;
    if (state?.status === 'loading') return t('aimFork.scans.loading', { percent: state.percent });
    if (state?.status === 'error') return t('aimFork.scans.failed', { reason: state.message });
    const placement = parseScanPlacement(scan.placement);
    return [
      scan.place,
      sizeBytes === null ? null : `${megabytes(sizeBytes)} MB`,
      !hasPoints(scan) ? t('aimFork.scans.surfaceOnly') : placement ? t('aimFork.scans.aligned') : t('aimFork.scans.notAligned'),
      scan.surfaceProgress === 'making' ? t('aimFork.scans.surfaceMaking') : scan.surfaceProgress === 'failed' ? t('aimFork.scans.surfaceFailed') : null,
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
          <Fragment key={scan.documentId}>
          <menu.CheckboxItem
            checked={states[scanKey(scan.documentId, scanViewOf(scan, views))]?.status === 'on'}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={() => void toggleScan(scan.documentId)}
          >
            <span className="min-w-0 flex-1" data-aim-scan={scan.documentId}>
              <span className="block truncate" title={scan.name}>{scan.name}</span>
              <span className="block truncate text-2xs text-muted-foreground" title={note(scan)}>{note(scan)}</span>
            </span>
          </menu.CheckboxItem>
          {scan.surface && hasPoints(scan) && VIEWS.map((view) => (
            <menu.CheckboxItem
              key={view}
              className="ml-6 text-xs"
              checked={scanViewOf(scan, views) === view}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() => void showScanAs(scan.documentId, view)}
            >
              <span data-aim-scan-view={`${scan.documentId}:${view}`} title={t(`aimFork.scans.${view}Hint`)}>{t(`aimFork.scans.${view}`)}</span>
            </menu.CheckboxItem>
          ))}
          </Fragment>
        ))}
        {canEdit && scans.some(hasPoints) && (
          <>
            <menu.Separator />
            <menu.Label className="text-xs text-muted-foreground">{t('aimFork.scans.alignTitle')}</menu.Label>
            {scans.filter(hasPoints).map((scan) => (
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
