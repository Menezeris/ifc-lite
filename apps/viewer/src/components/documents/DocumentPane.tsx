/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Center document pane (D-075): the tab strip + active document body,
 * mounted as a collapsible Panel beside the 3D viewport (ViewerLayout).
 *
 * Only the ACTIVE tab's viewer is mounted — switching tabs unmounts the
 * previous viewer and thereby drops its rasters/canvases (the memory
 * contract from D-075); the lightweight view state (page/zoom) lives in the
 * store and is restored on return. Middle-click closes a tab, like a
 * browser.
 */

import { useMemo } from 'react';
import { X } from 'lucide-react';
import { useViewerStore } from '@/store';
import { cn } from '@/lib/utils';
import { PdfDocumentView } from './PdfDocumentView';
import { ImageDocumentView } from './ImageDocumentView';
// >>> AIM-FORK: "Ukázať v 3D" for the page being read, answered by the AIM host (D-104 step 4); "Pripomienka" on a page region (D-158)
// one bar with one look: storey/page in 3D, underlay in 3D or place in model, my position, comment (16 Dec)
import { AimDocumentBar } from '@/aim/AimDocumentBar';
import { AimMobileSceneTab } from '@/aim/AimMobileScene'; // "3D" tab of the mobile strip (AIM D-259)
// <<< AIM-FORK

// >>> AIM-FORK: on desktop the view tab bar lists the documents, so the pane hides its own strip (AIM D-132)
export function DocumentPane({ hideTabs = false }: { hideTabs?: boolean } = {}) {
// <<< AIM-FORK
  const docs = useViewerStore((s) => s.viewerDocuments);
  const tabs = useViewerStore((s) => s.docTabs);
  const activeId = useViewerStore((s) => s.activeDocTabId);
  const setActive = useViewerStore((s) => s.setActiveDocTab);
  const closeTab = useViewerStore((s) => s.closeDocTab);

  const activeDoc = useMemo(
    () => (activeId ? (docs.get(activeId) ?? null) : null),
    [docs, activeId],
  );

  if (tabs.length === 0) return null;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden border-l bg-background">
      {/* >>> AIM-FORK: the tab strip shares its row with "Ukázať v 3D" (D-104 step 4); D-132 tab bar replaces the strip.
          The row wraps, so in a narrow pane (Split, ~700 px) the drawing's buttons and the Digitalizácia tools go on to the
          next line instead of being cut off at the right edge (Samuel 22 Dec). */}
      <div className="flex flex-wrap items-stretch border-b" data-aim-doc-strip>
      <div role="tablist" aria-label="Open documents" className={cn('flex min-w-0 flex-1 basis-48 items-stretch overflow-x-auto', hideTabs && 'hidden')}>
        <AimMobileSceneTab />
      {/* <<< AIM-FORK */}
        {tabs.map((tab) => {
          const doc = docs.get(tab.docId);
          const active = tab.docId === activeId;
          return (
            <div
              key={tab.docId}
              className={cn(
                'flex max-w-44 shrink-0 items-center border-r',
                active ? 'bg-background' : 'bg-muted/40 hover:bg-muted/70',
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                title={doc?.name}
                onClick={() => setActive(tab.docId)}
                onAuxClick={(e) => {
                  if (e.button === 1) closeTab(tab.docId);
                }}
                className={cn(
                  'min-w-0 truncate py-1 pl-2 pr-1 text-[11px]',
                  active ? 'font-medium' : 'text-muted-foreground',
                )}
              >
                {doc?.name ?? tab.docId}
              </button>
              <button
                type="button"
                aria-label={`Close ${doc?.name ?? 'document'}`}
                onClick={() => closeTab(tab.docId)}
                className="mr-1 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
      {/* >>> AIM-FORK: elements of the page in 3D, rendered only inside the AIM host (D-104 step 4) */}
      {activeId && <AimDocumentBar docId={activeId} />}
      </div>
      {/* <<< AIM-FORK */}
      <div className="min-h-0 flex-1">
        {/* Route on `kind` alone — both ingestion points (the host adapter
            and the local file picker) already classify; a second extension
            sniff here would just be a divergent copy of that rule. */}
        {activeDoc &&
          (activeDoc.kind === 'image' ? (
            <ImageDocumentView key={activeDoc.id} url={activeDoc.url} name={activeDoc.name} />
          ) : (
            <PdfDocumentView key={activeDoc.id} docId={activeDoc.id} url={activeDoc.url} />
          ))}
      </div>
    </div>
  );
}
