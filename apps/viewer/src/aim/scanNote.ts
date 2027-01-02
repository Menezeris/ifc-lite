/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The second line of a scan in the lists and on its card: what loads or failed, else its place, size and alignment. */

import type { useTranslation } from '@/i18n';
import { hasPoints, scanKey, scanViewOf, type ScanEntry, type ScanState, type ScanView } from './aimScans.js';
import { parseScanPlacement } from './scanPlacement.js';

const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1_000_000));

export function scanNote(t: ReturnType<typeof useTranslation>['t'], scan: ScanEntry, states: Record<string, ScanState>, views: Record<string, ScanView>): string {
  const view = scanViewOf(scan, views);
  const state = states[scanKey(scan.documentId, view)];
  const sizeBytes = view === 'surface' ? scan.surface?.sizeBytes ?? null : scan.sizeBytes;
  if (state?.status === 'loading') return t('aimFork.scans.loading', { percent: state.percent });
  if (state?.status === 'error') return t('aimFork.scans.failed', { reason: state.message });
  return [
    scan.place,
    sizeBytes === null ? null : `${megabytes(sizeBytes)} MB`,
    t(!hasPoints(scan) ? 'aimFork.scans.surfaceOnly' : parseScanPlacement(scan.placement) ? 'aimFork.scans.aligned' : 'aimFork.scans.notAligned'),
    scan.surfaceProgress === 'making' ? t('aimFork.scans.surfaceMaking') : scan.surfaceProgress === 'failed' ? t('aimFork.scans.surfaceFailed') : null,
  ].filter(Boolean).join(' · ');
}
