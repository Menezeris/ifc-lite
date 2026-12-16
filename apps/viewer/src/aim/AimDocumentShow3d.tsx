/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Ukázať v 3D" at the end of the document tab strip (D-104 step 4 in the AIM
 * repo), mounted by an AIM-FORK block in components/documents/DocumentPane.tsx
 * (PdfDocumentView.tsx sits at its module-size budget). A click sends
 * DOCUMENT_SHOW_3D with the page being read (the tab's view state in the
 * store); the host resolves
 * the elements that page (or, without own elements, the whole document) refers
 * to and shows them as an X-ray lens. A document bound to a storey (plan) goes
 * the other way (D-145): the storey is isolated (Solo) and the Section tool opens
 * (Add a plane), both existing viewer functions; no host round trip.
 * Rendered only inside the AIM host and only for documents the host sent.
 */

import { Box, Building2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { applyLevelDisplayMode } from '@/store/levelDisplay';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import { postAimDocumentShow3d, useAimPanelStore } from './aimPanelStore';
import { show3dTarget } from './documentsQuery';
import { soloRefs } from './show3dSoloPlan';
import { DOC_ICON, docButtonClass } from './docToolbar.js';

/**
 * The label says what the click does (Samuel 16 Dec): "Podlažie 1NP v 3D" for a drawing bound to a storey,
 * "Prvky strany v 3D" otherwise. It used to be one "Ukázať v 3D" for both.
 */
export function AimDocumentShow3d({ docId }: { docId: string }) {
  const { t } = useTranslation();
  const embedded = useAimPanelStore((s) => s.embedded);
  const page = useViewerStore((s) => s.docTabs.find((t) => t.docId === docId)?.view.page ?? 1);
  const storeyGuid = useViewerStore((s) => s.viewerDocuments.get(docId)?.storeyGuid);
  const { storeyOptions } = useFloorplanView();
  const target = show3dTarget(docId, page);
  if (!embedded || !target) return null;
  const solo = soloRefs(storeyGuid, storeyOptions.map((o) => ({ guid: o.guid, ...o.info })));
  const storeyName = solo ? storeyOptions.find((o) => o.guid === storeyGuid)?.name : undefined;
  const show = () => {
    if (!solo) return postAimDocumentShow3d(target);
    applyLevelDisplayMode('solo', solo);
    useViewerStore.getState().setActiveTool('section', 'programmatic');
  };
  const Icon = solo ? Building2 : Box;
  return (
    <button
      type="button"
      onClick={show}
      title={solo ? t('aimFork.docBar.storey3dHint') : t('aimFork.docBar.page3dHint', { page })}
      className={docButtonClass('idle')}
      data-aim-document-show-3d
    >
      <Icon className={DOC_ICON} aria-hidden />
      {solo ? t('aimFork.docBar.storey3d', { storey: storeyName ?? '' }) : t('aimFork.docBar.page3d')}
    </button>
  );
}
