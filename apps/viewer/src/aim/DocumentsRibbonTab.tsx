/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Ribbon · AIM tab (tab id `documents`, labelled "AIM" since D-089): the
 * fork's own ribbon tab, gathering the AIM-layer surfaces that upstream's
 * five tabs have no home for:
 *
 *   · Documents  — the project document library (D-075), `documents` panel
 *   · Underlays  — georeferenced PDF drawing underlays (D-072)
 *   · (the 3D | 2D | Split switch moved to the view tab bar above the center, AIM D-132)
 *   · Derivations: the AIM derivations layer (D-089, DerivationsRibbonGroup.tsx),
 *     whose rules open the `aim-layers` panel (D-104)
 *   · Overovanie: model-wide verification checks (D-185 UI, AimVerifyRibbonGroup.tsx)
 *   · Models: host model tools, only the actions the host announced (AIM D-236, AimModelsRibbonGroup.tsx)
 *
 * Nothing new and nothing moved out from under anyone: every button drives
 * the same store action the classic toolbar and the sidebar rail already
 * drive, so both toolbar styles keep offering the identical command set.
 * Since the ribbon became the default toolbar (upstream #1880), these were
 * reachable there only via the sidebar rail — this tab is the missing
 * ribbon-side entry point.
 *
 * The tab body lives here, under `src/aim/`, so upstream (which has no such
 * file) can never conflict with it; the two-line wiring into the ribbon
 * itself is bracketed with `AIM-FORK` sentinels — see docs/FORK_MAINTENANCE.md.
 */

import { lazy, Suspense } from 'react';
import { BookCheck, Boxes, Camera, FileUp, Files, History, Map as MapIcon, Package, RotateCcw, Ruler } from 'lucide-react';
import { DisplayAll, HideSelected, List, Refresh } from '@/icons';
import { useViewerStore } from '@/store';
import {
  RibbonGroup,
  RibbonGroupDivider,
  RibbonContentLargeButton,
} from '@/components/viewer/ribbon/primitives';
import { RibbonCommandLargeButton } from '@/components/viewer/ribbon/command-button';
import type { SurfaceCommandContext } from '@/components/viewer/surface-commands';
import { useAimDerivationsStore } from './aimDerivationsStore';
import { useAimViewTabs } from './viewTabsStore';
import { safeManageUrl } from './derivations';
import type { DerivationsRibbonUi } from './DerivationsRibbonGroup';
import type { IcddRibbonUi } from './AimIcddRibbonGroup';
import type { VerifyRibbonUi } from './AimVerifyRibbonGroup';
import type { ModelsRibbonUi } from './AimModelsRibbonGroup';
import { sendHostAction, useAimHostActions } from './aimHostActions';
import { useSiteNotePlace } from './siteNotePlace';
import { useTranslation } from '@/i18n';
import { useAimVerify } from './aimVerifyStore';
import { requestIcddCheck, requestIcddExport, useAimIcdd } from './aimIcddStore';
import { isBusy } from './icddPlan';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

// Lazy: the Derivations group (D-089) loads when the AIM tab is first opened.
// It gets the entry-chunk primitives and icons from here, not by import.
const DerivationsRibbonGroup = lazy(() =>
  import('./DerivationsRibbonGroup').then((m) => ({ default: m.DerivationsRibbonGroup })),
);
// Lazy: the ICDD group (D-181) with its menu primitives from the entry chunk.
const AimIcddRibbonGroup = lazy(() =>
  import('./AimIcddRibbonGroup').then((m) => ({ default: m.AimIcddRibbonGroup })),
);
const ICDD_UI: IcddRibbonUi = {
  Group: RibbonGroup,
  Button: RibbonContentLargeButton,
  menu: { Menu: DropdownMenu, Trigger: DropdownMenuTrigger, Content: DropdownMenuContent, Item: DropdownMenuItem } as IcddRibbonUi['menu'],
  icon: Package,
};
// Lazy: the Overovanie group (D-185 UI), same menu primitives as ICDD.
const AimVerifyRibbonGroup = lazy(() =>
  import('./AimVerifyRibbonGroup').then((m) => ({ default: m.AimVerifyRibbonGroup })),
);
const VERIFY_UI: VerifyRibbonUi = { ...ICDD_UI, icon: Ruler };
// Lazy: the Models group (AIM D-236), shown once the host announced its actions.
const AimModelsRibbonGroup = lazy(() =>
  import('./AimModelsRibbonGroup').then((m) => ({ default: m.AimModelsRibbonGroup })),
);
const MODELS_UI: ModelsRibbonUi = {
  Group: RibbonGroup,
  Button: RibbonContentLargeButton,
  icons: { models: Boxes, import: FileUp, versions: History, load_last: RotateCcw },
};
const DERIVATIONS_UI: DerivationsRibbonUi = {
  Group: RibbonGroup,
  Button: RibbonContentLargeButton,
  icons: { shown: DisplayAll, hidden: HideSelected, rules: List, recompute: Refresh },
};

export function DocumentsRibbonTab() {
  // The two fork panels are single-tenant sidebar panels like every other
  // one, so their store flag IS the latched state (same read the mobile
  // toolbar uses); `toggleWorkspacePanel` handles the docking rules.
  const documentsPanelVisible = useViewerStore((s) => s.documentsPanelVisible);
  const underlayPanelVisible = useViewerStore((s) => s.underlayPanelVisible);

  const icddHostReady = useAimIcdd((st) => st.hostReady);
  const hostActions = useAimHostActions((st) => st.actions);
  const { t } = useTranslation();
  const siteNotes = useSiteNotePlace((st) => st.available);
  const siteNotePlacing = useSiteNotePlace((st) => st.placing);
  const reqTabActive = useAimViewTabs((s) => s.activeId === 'req' || s.besideId === 'req');
  const icddBusy = useAimIcdd((st) => isBusy(st.run));
  const verifyBusy = useAimVerify((st) => (st.runAll?.busy ? st.runAll.check : null));
  const derivationsLayer = useAimDerivationsStore((s) => s.layer);
  const relationsVisible = useAimDerivationsStore((s) => s.relationsVisible);
  // AIM layers are a workspace panel of the AIM rail group (D-104), toggled like the library panels.
  const layersOpen = useViewerStore((s) => s.sidebarActivePanel === 'aim-layers');
  const toggleLayers = () => useViewerStore.getState().toggleWorkspacePanel('aim-layers', 'ribbon');
  // The library buttons run the same registered `panel:*` commands as the
  // command palette (surface-commands-panels.ts), so ribbon and palette share
  // one label and one action.
  const commandContext: Omit<SurfaceCommandContext, 'surface'> = {
    activateRightPanel: (panel) => useViewerStore.getState().toggleWorkspacePanel(panel, 'ribbon'),
  };

  return (
    <>
      {hostActions.length > 0 && (
        <>
          <Suspense fallback={null}>
            <AimModelsRibbonGroup ui={MODELS_UI} actions={hostActions} onAction={sendHostAction} />
          </Suspense>

          <RibbonGroupDivider />
        </>
      )}

      {siteNotes && (
        <>
          {/* Site notes (AIM D-272): the next pick in 3D or on a plan page is the note's place. */}
          <RibbonGroup label={t('aimFork.siteNote.group')}>
            <RibbonContentLargeButton
              icon={Camera}
              contentLabel={t('aimFork.siteNote.label')}
              contentSource="extension"
              contentId="aim-site-note"
              data-ribbon-extension="aim-site-note"
              tooltip={t('aimFork.siteNote.hint')}
              active={siteNotePlacing}
              onClick={() => {
                const store = useSiteNotePlace.getState();
                if (store.placing) store.cancel();
                else store.start();
              }}
            />
          </RibbonGroup>

          <RibbonGroupDivider />
        </>
      )}

      <RibbonGroup label="Library">
        <RibbonCommandLargeButton
          commandId="panel:documents"
          icon={Files}
          tooltip="Project documents (PDFs & images) — open as tabs"
          active={documentsPanelVisible}
          commandContext={commandContext}
        />
        <RibbonCommandLargeButton
          commandId="panel:drawing-underlay"
          icon={MapIcon}
          tooltip="Drawing underlays — georeferenced PDF plans"
          active={underlayPanelVisible}
          commandContext={commandContext}
        />
        {/* Knižnica požiadaviek (D-182): karta s IDS z knižnice a z projektu; záložky sú lenivé. */}
        <RibbonContentLargeButton
          icon={BookCheck}
          contentLabel="Requirements library"
          contentSource="extension"
          contentId="aim-requirements-library"
          data-ribbon-extension="aim-requirements-library"
          tooltip="Requirements library: IDS from the library, assigned to the project, into IDS Studio and Data validation"
          active={reqTabActive}
          onClick={() => void import('./reqlibTab').then((m) => m.openRequirementsLibrary())}
        />
      </RibbonGroup>

      <RibbonGroupDivider />

      <Suspense fallback={null}>
        <DerivationsRibbonGroup
          ui={DERIVATIONS_UI}
          layer={derivationsLayer}
          manageUrl={safeManageUrl(derivationsLayer?.manageUrl)}
          relationsVisible={relationsVisible}
          layersOpen={layersOpen}
          onToggleRelations={() => useAimDerivationsStore.getState().toggleRelationsVisible()}
          onToggleLayers={toggleLayers}
        />
      </Suspense>

      <RibbonGroupDivider />

      <Suspense fallback={null}>
        <AimIcddRibbonGroup
          ui={ICDD_UI}
          hostAvailable={icddHostReady}
          busy={icddBusy}
          onExport={requestIcddExport}
          onCheck={requestIcddCheck}
        />
      </Suspense>

      <RibbonGroupDivider />

      <Suspense fallback={null}>
        <AimVerifyRibbonGroup
          ui={VERIFY_UI}
          hostAvailable={icddHostReady}
          busyCheck={verifyBusy}
        />
      </Suspense>
    </>
  );
}
