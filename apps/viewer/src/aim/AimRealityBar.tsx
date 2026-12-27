/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The layer Reality in the bar of a digitized drawing (AIM D-413): the switch between the drawing as it is and the drawing with the layer, and with the
 * layer on a row of tools. The list of the marks stands in the right column in place of Properties (`AimRealitySlot`). Nothing of it shows on a document
 * that is no drawing of a package, or to a reader of a drawing without marks.
 */

import { lazy, Suspense, useEffect, useRef } from 'react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useAimDigitize } from './aimDigitize.js';
import { withReality } from './realityLoad.js';
import { realityShown, useReality } from './realityLayerStore.js';

const AimRealityTools = lazy(() => import('./AimRealityTools.js').then((m) => ({ default: m.AimRealityTools })));

const SIDE = 'flex h-full items-center px-2 text-2xs whitespace-nowrap transition-colors';

export function AimRealityBar({ docId }: { docId: string }) {
  const { t } = useTranslation();
  const sheet = useAimDigitize((s) => s.sheets[docId]?.kind === 'sheet');
  const layer = useReality((s) => s.layers[docId]);
  const on = useReality((s) => s.on);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sheet) return;
    let gone = false;
    let unmount: (() => void) | undefined;
    void withReality((m) => { if (!gone) unmount = m.mountDrawing(docId); });
    return () => { gone = true; unmount?.(); };
  }, [sheet, docId]);

  if (!sheet || !realityShown(layer)) return null;
  const count = layer.marks.filter((m) => m.document_id === docId).length;
  return (
    <>
      <div ref={ref} role="group" aria-label={t('aimFork.reality.switch')} className="my-0.5 flex h-6 shrink-0 items-center self-center overflow-hidden rounded border border-border bg-background" data-aim-reality-switch>
        <button type="button" aria-pressed={!on} onClick={() => void withReality((m) => m.hideLayer())}
          className={cn(SIDE, on ? 'text-muted-foreground hover:bg-muted' : 'bg-muted font-medium text-foreground')} data-aim-reality-off>
          {t('aimFork.reality.original')}
        </button>
        <button type="button" aria-pressed={on} title={t('aimFork.reality.hint')} onClick={() => void withReality((m) => m.showLayer())}
          className={cn(SIDE, on ? 'bg-[#7a2bbf] font-medium text-white' : 'text-muted-foreground hover:bg-muted')} data-aim-reality-on>
          {count > 0 ? t('aimFork.reality.layerCount', { count }) : t('aimFork.reality.layer')}
        </button>
      </div>
      {/* the bar's parent is the pane of the drawing: its pages are inside it */}
      {on && <Suspense fallback={null}><AimRealityTools docId={docId} pane={() => ref.current?.parentElement?.parentElement ?? null} canEdit={layer.can_edit} /></Suspense>}
    </>
  );
}
