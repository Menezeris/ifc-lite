/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM layer rows in the PropertiesPanel (D-077; AIM D-127 and D-129, #169).
 * The panel is IFC only: no AIM | IFC tab bar and no AIM card. What exists only
 * in AIM shows inside one tinted frame. Since D-381 that is a link to the history (since D-434 one to its row in the register too) of the element
 * in the platform and an earlier GlobalId when it had one: the present one is in the header and the revision belongs to the model (tree).
 * Documents inherited through zone, storey or group are in the Documents panel
 * ("Len pre výber", AimDocumentsControls). `useAimNativeHidden` stays for the
 * existing AIM-FORK wiring in PropertiesPanel and is always false. AIM D-247: pset values that are not in the
 * IFC file are pset cards in the Properties tab (AimPsetCards.tsx). Standalone
 * (non-embedded) mode renders nothing: zero upstream impact.
 */

import { Database, History } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { sendElementHistory, sendRegisterAction, useAimHostActions } from './aimHostActions';
import { useAimPanelStore } from './aimPanelStore';
import { earlierGuids } from './aimProperties';

/** Lišta overenia výmer (D-185 UI) pre kartu Quantities; tu, aby `PropertiesPanel.tsx` mal jeden import AIM. */
export { AimVerifyBar } from './AimVerifyBar';
export { useAimPanelPinned } from './aimVerifyStore';
export { AimProposalCard } from './AimProposalCard';
export { AimCheckRemarkSlot } from './AimModelCheckSlot';
// PropertiesPanel ho berie cez existujúci import tohto modulu (súbor je na strope veľkosti).
export { isReadOnlyFocus } from './aimInspectorStore';
// AIM D-247: AIM psets as cards in the Properties tab (AimPsetCards.tsx).
export { AimPsetCards } from './AimPsetCards';
export { withoutPlatformSet } from './aimProperties';
// AIM D-278: Records tab (photos, notes, documents) beside Properties.
export { AimRecordsContent, AimRecordsLink, AimRecordsTrigger, useAimRecordsTab } from './AimRecordsTab';

/** Native IFC content is never hidden since AIM D-127 (one panel, IFC). */
export function useAimNativeHidden(): boolean {
  return false;
}

/** The link to the element's history in the platform, and its earlier GlobalIds when it has any (AIM D-381). */
export function AimInspectorTabs() {
  const { t } = useTranslation();
  const embedded = useAimPanelStore((s) => s.embedded);
  const panel = useAimPanelStore((s) => s.panel);
  const announced = useAimHostActions((s) => s.elementHistory);
  const register = useAimHostActions((s) => s.register);
  if (!embedded || panel.status === 'idle') return null;
  // Only an element the platform knows has a history there.
  const hasHistory = announced && panel.status === 'ready';
  // AIM D-434: its row in the register's Databáza, in place of the buttons on the ribbon.
  const hasRow = register.includes('register_database') && panel.status === 'ready';
  const earlier = earlierGuids(panel.status === 'ready' ? panel.data.history : undefined);
  // `data-aim-inspector` marks the panel body for the chat property focus (aimPanelView.ts).
  return (
    <div data-aim-inspector hidden={!hasHistory && !hasRow && earlier.length === 0} className="mx-3 my-1 shrink-0">
      <div className="flex flex-wrap gap-x-4">
        {hasRow && (
          <button type="button" onClick={() => sendRegisterAction('register_database')} title={t('aimFork.register.elementHint')}
            className="flex min-h-8 items-center gap-1.5 text-xs font-medium text-primary hover:underline" data-aim-element-register>
            <Database className="size-3.5" aria-hidden />
            {t('aimFork.register.element')}
          </button>
        )}
        {hasHistory && (
          <button type="button" onClick={() => sendElementHistory()} title={t('aimFork.elementHistory.hint')}
            className="flex min-h-8 items-center gap-1.5 text-xs font-medium text-primary hover:underline" data-aim-element-history>
            <History className="size-3.5" aria-hidden />
            {t('aimFork.elementHistory.label')}
          </button>
        )}
      </div>
      {earlier.length > 0 && (
        <div className="border border-primary/30 bg-primary/5 px-2 py-1.5" title={t('aimFork.platformValues.earlierGuidHint')}>
          <div className="mb-1 text-xs font-bold text-primary">{t('aimFork.platformValues.earlierGuid')}</div>
          {earlier.map((h) => (
            <div key={`${h.guid}:${h.validFrom}`} className="flex items-baseline gap-2 py-0.5 text-xs" title={h.guid}>
              <span className="shrink-0 text-zinc-500">{h.validFrom} - {h.validUntil ?? ''}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-2xs">{h.guid}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
