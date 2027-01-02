/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Vypínač "Moja poloha" (AIM D-161 bod 8, #282): zapne alebo vypne bodku a smer kamery na PDF.
 * Ukáže sa len pri dokumente s kalibrovaným pôdorysom (nie pri reze). Stav drží `aimPlanPosition.ts`,
 * ten istý ako `SET_PLAN_POSITION` z chatu. Samuel 16 Dec: "nefunguje" - zapnutý stav nebolo vidieť
 * (štýl), bodka pri kamere mimo výkresu chýbala (teraz je na okraji, planPosition.ts) a pri priblížení
 * mohla byť mimo obrazovky, preto zapnutie bodku posunie do zorného poľa.
 */

import { LocateFixed } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { useAimPlanPosition } from './aimPlanPosition.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';

/** Po zapnutí posunie PDF tak, aby bolo bodku vidieť (značka sa vykreslí až po ďalšom snímku). */
function revealMarker(docId: string): void {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const marker = document.querySelector<HTMLElement>(`[data-aim-plan-marker][data-doc-id="${CSS.escape(docId)}"]`);
    marker?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }));
}

/** Zapne alebo vypne polohu; zapnutie posunie otvorený výkres na bodku. */
export function switchPlanPosition(docId: string): void {
  const { enabled, setEnabled } = useAimPlanPosition.getState();
  setEnabled(!enabled);
  if (!enabled) revealMarker(docId);
}

export function AimPlanPositionToggle({ docId }: { docId: string }) {
  const { t } = useTranslation();
  const plan = useViewerStore((s) => {
    const p = s.underlayDrawings.get(docId)?.placement;
    return !!p && !p.plane;
  });
  const enabled = useAimPlanPosition((s) => s.enabled);
  if (!plan) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={() => switchPlanPosition(docId)}
      title={t('aimFork.planPosition.hint')}
      className={docButtonClass(enabled ? 'on' : 'idle')}
      data-aim-plan-position-toggle
    >
      <LocateFixed className={DOC_ICON} aria-hidden />
      {t('aimFork.planPosition.label')}
    </button>
  );
}
