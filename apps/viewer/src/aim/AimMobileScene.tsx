/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Narrow (mobile) layout, AIM D-259: the two ways between the 3D view and the open documents. The mobile layout has
 * no view tab bar, so the document strip gets a "3D" tab in front (`AimMobileSceneTab`) and the 3D view gets a chip
 * that brings the open document back (`AimMobileDocReturn`). The host's `VIEW_TABS activate` 3D sets the same flag
 * (`mobileScene` in `viewTabsStore.ts`), so a selection from a page shows in 3D although a document is open.
 */

import { Box, FileText } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { TAB_3D } from './viewTabsLayout.js';
import { useAimViewTabs } from './viewTabsStore.js';

/** First tab of the mobile document strip: back to the 3D view, the documents stay open. */
export function AimMobileSceneTab() {
  const { t } = useTranslation();
  const isMobile = useViewerStore((s) => s.isMobile);
  if (!isMobile) return null;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={false}
      title={t('aimFork.mobileScene.show3d')}
      data-testid="aim-mobile-scene-tab"
      onClick={() => useAimViewTabs.setState({ mobileScene: true })}
      className="flex shrink-0 items-center gap-1 border-r bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted/70"
    >
      <Box className="size-3" aria-hidden />
      {TAB_3D.label}
    </button>
  );
}

/** Chip over the 3D view while documents are open behind it: one tap returns to the active document. */
export function AimMobileDocReturn() {
  const { t } = useTranslation();
  const name = useViewerStore((s) => (s.activeDocTabId ? s.viewerDocuments.get(s.activeDocTabId)?.name : undefined));
  const label = name ?? t('aimFork.mobileScene.documents');
  return (
    <button
      type="button"
      title={t('aimFork.mobileScene.backToDocument')}
      data-testid="aim-mobile-doc-return"
      onClick={() => useAimViewTabs.setState({ mobileScene: false })}
      className="absolute left-1/2 top-2 z-20 flex max-w-[70%] -translate-x-1/2 items-center gap-1 rounded-full border bg-background/95 px-3 py-1 text-[11px] shadow-sm hover:bg-muted"
    >
      <FileText className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
    </button>
  );
}
