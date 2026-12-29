/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The tools of the layer Reality (AIM D-413), a row of their own under the bar of the drawing, and the layer on its pages. */

import { useEffect } from 'react';
import { ArrowUpRight, Circle, Cloud, Mic, Minus, Pencil, Ruler, Square, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useViewerStore } from '@/store';
import { DOC_ICON, docButtonClass } from './docToolbar.js';
import { attachReality } from './realityDraw.js';
import { pickTool, setVoice } from './realityLayer.js';
import { withChange } from './realityLoad.js';
import { REALITY_TOOLS, useReality, type RealityTool } from './realityLayerStore.js';

const ICON: Record<RealityTool, LucideIcon> = { cross: X, line: Minus, free: Pencil, dim: Ruler, arrow: ArrowUpRight, rect: Square, ellipse: Circle, cloud: Cloud };
const PRESSED = 'border-[#7a2bbf] bg-[#7a2bbf] text-white hover:bg-[#7a2bbf] hover:text-white';

export function AimRealityTools({ docId, pane, canEdit }: { docId: string; pane: () => HTMLElement | null; canEdit: boolean }) {
  const { t, locale } = useTranslation();
  const tool = useReality((s) => s.tool);
  const mic = useReality((s) => s.mic !== null);
  const voice = useReality((s) => s.voice);
  useEffect(() => {
    const root = pane();
    return root ? attachReality(root, docId, locale) : undefined;
    // `pane` reads a ref of the bar, the element is the same for the life of this component
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, locale]);
  // on a phone the list folds away after each mark, so the way on is here (AIM D-462)
  const folded = useViewerStore((s) => s.isMobile && s.rightPanelCollapsed);
  const drawn = useReality((s) => (s.offers[docId]?.can_make ? (s.layers[docId]?.marks ?? []).filter((m) => m.document_id === docId).length : 0));
  if (!canEdit) return null;
  const own = tool && t(`aimFork.reality.toolHint.${tool}`);
  const hint = own ? (voice ? `${own} ${t('aimFork.reality.voiceWith')}` : own) : t(voice ? 'aimFork.reality.voiceAlone' : 'aimFork.reality.unchanged');
  return (
    <div role="toolbar" aria-label={t('aimFork.reality.tools')} className="flex basis-full flex-wrap items-center gap-1 border-t border-border px-2 py-0.5" data-aim-reality-tools>
      {mic && (
        <>
          <button type="button" aria-pressed={voice} title={t('aimFork.reality.voiceTitle')} onClick={() => setVoice(!voice)} data-aim-reality-voice
            className={cn(docButtonClass('idle'), voice && PRESSED)}>
            <Mic className={DOC_ICON} aria-hidden />
            {t(voice ? 'aimFork.reality.voiceOn' : 'aimFork.reality.voice')}
          </button>
          <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
        </>
      )}
      {REALITY_TOOLS.map((id) => {
        const Icon = ICON[id];
        return (
          <button key={id} type="button" aria-pressed={tool === id} title={t(`aimFork.reality.toolHint.${id}`)} onClick={() => pickTool(id)} data-aim-reality-tool={id}
            className={cn(docButtonClass('idle'), tool === id && PRESSED)}>
            <Icon className={DOC_ICON} aria-hidden />
            {t(`aimFork.reality.tool.${id}`)}
          </button>
        );
      })}
      <span className="px-1 text-2xs text-muted-foreground">{hint}</span>
      {folded && drawn > 0 && (
        <button type="button" onClick={() => void withChange((m) => m.openForm())} data-aim-change-next
          className={cn(docButtonClass('idle'), 'ml-auto min-h-8 border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground')}>
          {t('aimFork.reality.change.make')}
        </button>
      )}
    </div>
  );
}
