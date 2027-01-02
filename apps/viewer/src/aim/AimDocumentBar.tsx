/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The buttons of the PDF document bar in the AIM host, in one order and one look (Samuel 16 Dec, docToolbar.ts):
 * model group "Podlažie v 3D" / "Prvky strany v 3D", "Značky" (which texts of the drawing have an element, D-536), "Umiestniť do modelu" for a drawing not placed yet, then a
 * divider, (the underlay and "Moja poloha" are on the tab itself since D-488; the narrow viewer has no tabs, so there
 * they stay here), "Téma BCF" and, on a digitized drawing, the layer "Skutočnosť" (D-413) and "Digitalizácia" (D-292). Returned as a fragment: the buttons stay direct children of the pane's strip row,
 * which AimDocumentIssue relies on to find the open PDF's pages.
 */

import { AimDocumentShow3d } from './AimDocumentShow3d';
import { AimDocumentLabels } from './AimDocumentLabels';
import { AimDocumentIssue } from './AimDocumentIssue';
import { AimDocumentUnderlayToggle } from './AimDocumentUnderlayToggle';
import { AimPlanPositionToggle } from './AimPlanPositionToggle';
import { AimDigitizeBar } from './AimDigitizeBar';
import { AimRealityBar } from './AimRealityBar';
import { useAimPanelStore } from './aimPanelStore';
import { useViewerStore } from '@/store';

export function AimDocumentBar({ docId }: { docId: string }) {
  const embedded = useAimPanelStore((s) => s.embedded);
  const narrow = useViewerStore((s) => s.isMobile);
  return (
    <>
      <AimDocumentShow3d docId={docId} />
      <AimDocumentLabels docId={docId} />
      <AimDocumentUnderlayToggle docId={docId} placedToo={narrow} />
      {narrow && <AimPlanPositionToggle docId={docId} />}
      {embedded && <span className="mx-1 my-1.5 w-px shrink-0 self-stretch bg-border" aria-hidden />}
      <AimDocumentIssue key={docId} docId={docId} />
      <AimRealityBar key={`reality-${docId}`} docId={docId} />
      <AimDigitizeBar docId={docId} />
    </>
  );
}
