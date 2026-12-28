/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Start options and defaults of the AIM profile (aim/aimUiProfile.ts), called from
 * `main.tsx`. Separate from the profile table because it reads the store, and the
 * table is read by the command and panel gates.
 */

import type { ViewerBootstrapOptions } from '@/bootstrap';
import { useViewerStore } from '@/store';
import { RIBBON_CONTEXTUAL_TABS_STORAGE_KEY } from '@/store/constants';
import { aimFeatureSelection, isAimUiProfile } from './aimUiProfile';
import { startPanelsClosed } from './aimPanelsStart.js';
import { provisionsStartOff } from './provisions.js';

/** `mountViewer` options: the AIM feature selection, nothing outside the profile. */
export function aimViewerOptions(): ViewerBootstrapOptions {
  const features = aimFeatureSelection();
  return features ? { config: { version: 1, features } } : {};
}

/**
 * "Follow work" (the ribbon jumping to Elements on a selection) starts off in AIM
 * unless the user chose it before. Only the store is set; the user's own choice
 * is what gets stored.
 */
export function applyAimUiDefaults(): void {
  if (!isAimUiProfile()) return;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(RIBBON_CONTEXTUAL_TABS_STORAGE_KEY);
  } catch {
    stored = null;
  }
  provisionsStartOff(); // no box over the model at the start (AIM D-411, D-444)
  startPanelsClosed(); // no side panel opens by itself (AIM D-454)
  if (stored === null) useViewerStore.setState({ ribbonContextualTabs: false });
}
