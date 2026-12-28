/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The tools of the layer Reality (AIM D-413), a row of their own under the bar of the drawing, and the layer on its pages. */

import { useEffect } from 'react';
import { ArrowUpRight, Mic, Minus, Pencil, Ruler, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { DOC_ICON, docButtonClass } from './docToolbar.js';
import { attachReality } from './realityDraw.js';
import { pickTool } from './realityLayer.js';
import { REALITY_TOOLS, useReality, type RealityPick } from './realityLayerStore.js';

const ICON: Record<RealityPick, LucideIcon> = { say: Mic, cross: X, line: Minus, free: Pencil, dim: Ruler, arrow: ArrowUpRight };

export function AimRealityTools({ docId, pane, canEdit }: { docId: string; pane: () => HTMLElement | null; canEdit: boolean }) {
  const { t, locale } = useTranslation();
  const tool = useReality((s) => s.tool);
  const mic = useReality((s) => s.mic !== null);
  useEffect(() => {
    const root = pane();
    return root ? attachReality(root, docId, locale) : undefined;
    // `pane` reads a ref of the bar, the element is the same for the life of this component
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, locale]);
  if (!canEdit) return null;
  return (
    <div role="toolbar" aria-label={t('aimFork.reality.tools')} className="flex basis-full flex-wrap items-center gap-1 border-t border-border px-2 py-0.5" data-aim-reality-tools>
      {([...(mic ? ['say'] as const : []), ...REALITY_TOOLS]).map((id) => {
        const Icon = ICON[id];
        return (
          <button key={id} type="button" aria-pressed={tool === id} title={t(`aimFork.reality.toolHint.${id}`)} onClick={() => pickTool(id)} data-aim-reality-tool={id}
            className={cn(docButtonClass('idle'), tool === id && 'border-[#7a2bbf] bg-[#7a2bbf] text-white hover:bg-[#7a2bbf] hover:text-white')}>
            <Icon className={DOC_ICON} aria-hidden />
            {t(`aimFork.reality.tool.${id}`)}
          </button>
        );
      })}
      <span className="px-1 text-2xs text-muted-foreground">{t(tool ? `aimFork.reality.toolHint.${tool}` : 'aimFork.reality.unchanged')}</span>
    </div>
  );
}
