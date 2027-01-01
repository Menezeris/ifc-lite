/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Podklad v 3D" / "Umiestniť do modelu" in the PDF document tab bar (Samuel 16 Dec). A placed drawing switches
 * its underlay in 3D on and off: the same session state as the eye in the underlay list (`setUnderlayOn`, no DB
 * write, D-133 start off). A host PDF that is not placed yet starts the 2-point calibration on the document's storey,
 * exactly as the list's Calibrate does (drawing view + calibration draft), and opens the underlay panel that holds
 * the calibration steps until the in-scene calibration tool replaces it.
 * With the tab bar the switch is on the tab (`placedToo` false, AimDocTabActions.tsx, D-488).
 * Rendered only inside the AIM host.
 */

import { Layers, MapPinned } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import { toast } from '@/components/ui/toast';
import { useAimPanelStore } from './aimPanelStore';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { underlayOn } from './underlaysPlan.js';
import { docBarUnderlayMode, placeTargetStorey } from './docBarUnderlay.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';

export function AimDocumentUnderlayToggle({ docId, placedToo }: { docId: string; placedToo: boolean }) {
  const { t } = useTranslation();
  const embedded = useAimPanelStore((s) => s.embedded);
  const doc = useViewerStore((s) => s.viewerDocuments.get(docId));
  const placed = useViewerStore((s) => !!s.underlayDrawings.get(docId)?.placement);
  const on = useAimUnderlays3d((s) => !s.hidden && underlayOn(s.overrides[docId]));
  const { storeyOptions, enterDrawingView } = useFloorplanView();
  const mode = embedded ? docBarUnderlayMode({ docId, kind: doc?.kind, placed }) : null;
  if (!mode || !doc) return null;

  if (mode === 'toggle' && !placedToo) return null;
  if (mode === 'toggle') {
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => useAimUnderlays3d.getState().setUnderlayOn(docId, !on)}
        title={t(on ? 'aimFork.docBar.underlayOffHint' : 'aimFork.docBar.underlayOnHint')}
        className={docButtonClass(on ? 'on' : 'idle')}
        data-aim-document-underlay
      >
        <Layers className={DOC_ICON} aria-hidden />
        {t('aimFork.docBar.underlay')}
      </button>
    );
  }

  const place = () => {
    const target = placeTargetStorey(doc.storeyGuid, storeyOptions);
    if (!target) {
      toast.error(t('aimFork.docBar.placeNoModel'));
      return;
    }
    const s = useViewerStore.getState();
    if (!s.underlayDrawings.has(docId)) s.upsertUnderlayDrawing({ id: docId, name: doc.name, pdfUrl: doc.url, placement: null });
    const page = s.docTabs.find((tab) => tab.docId === docId)?.view.page ?? 1;
    enterDrawingView(target.info);
    s.startUnderlayCalibration(docId, page, { guid: target.guid, z: target.elevation });
    s.openPanelInHome('drawing-underlay', 'programmatic');
  };
  return (
    <button
      type="button"
      onClick={place}
      title={t('aimFork.docBar.placeHint')}
      className={docButtonClass('idle')}
      data-aim-document-place
    >
      <MapPinned className={DOC_ICON} aria-hidden />
      {t('aimFork.docBar.place')}
    </button>
  );
}
