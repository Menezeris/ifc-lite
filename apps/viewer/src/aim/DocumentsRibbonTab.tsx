/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Ribbon · AIM tab (tab id `documents`, labelled "AIM" since D-089): the
 * fork's own ribbon tab, gathering the AIM-layer surfaces that upstream's
 * five tabs have no home for:
 *
 *   · Register: the platform's information register beside the model, Databáza for the selection and Súbory of the
 *     selected element (AIM D-291 point 15), only when the host announced them
 *   · Underlays  — georeferenced PDF drawing underlays (D-072); in the AIM profile one "Podklady" menu
 *     with the drawings by storey, their 3D eyes and "Umiestniť do modelu" (AimUnderlaysMenu.tsx, AIM 18 Dec)
 *   · Scans: LiDAR scans of the project over the models, on/off and the two-point alignment (AIM D-345), only when
 *     the host sent some
 *   · (Documents and the requirements library left the tab on 12 Dec: the platform shell around the
 *     viewer opens both, so the viewer does not offer a second entry point)
 *   · (the 3D | 2D | Split switch moved to the view tab bar above the center, AIM D-132)
 *   · AIM vrstvy: the AIM derivations layer (D-089, DerivationsRibbonGroup.tsx), one
 *     menu with the relations eye and one eye per rule (AIM 16 Dec 2026; the rules
 *     panel in the rail and the GitHub "Prepočítať" link left the tab)
 *   · ICDD export/check (D-181): left out in the AIM profile (`?ui=aim`), the
 *     platform has its own ICDD page
 *   · Digitalizácia: the mode switch and, while it is on, the review and drawing tools of the drawing (D-292,
 *     Samuel 17 Dec; AimDigitizeControls, moved here from the drawing tab bar)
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
import { Boxes, Camera, ClipboardCheck, Database, FolderOpen, ScanLine, FileUp, History, ListChecks, Map as MapIcon, MapPin, Network, Package, QrCode, RotateCcw, Ruler, Scan, SquareDashed } from 'lucide-react';
import { useViewerStore } from '@/store';
import { useCapturePinsStore } from './capturePinsStore';
import {
  RibbonGroup,
  RibbonGroupDivider,
  RibbonContentLargeButton,
} from '@/components/viewer/ribbon/primitives';
import { RibbonCommandLargeButton } from '@/components/viewer/ribbon/command-button';
import type { SurfaceCommandContext } from '@/components/viewer/surface-commands';
import { useAimDerivationsStore } from './aimDerivationsStore';
import { isAimUiProfile } from './aimUiProfile';
import type { DerivationsRibbonUi } from './DerivationsRibbonGroup';
import type { IcddRibbonUi } from './AimIcddRibbonGroup';
import type { VerifyRibbonUi } from './AimVerifyRibbonGroup';
import type { ModelsRibbonUi } from './AimModelsRibbonGroup';
import type { UnderlaysMenuUi } from './AimUnderlaysMenu';
import { sendDigitization, sendHostAction, sendQrLabel, sendQuickRecord, sendRegisterAction, useAimHostActions } from './aimHostActions';
import { toggleDigitize, useAimDigitize } from './aimDigitize.js';
import { useTranslation } from '@/i18n';
import { useAimScans } from './aimScans';
import { checkLabel, useCheckButton } from './AimModelCheckSlot';
import { withModelCheck } from './aimModelCheckStore.js';
import { useAimVerify } from './aimVerifyStore';
import { requestIcddCheck, requestIcddExport, useAimIcdd } from './aimIcddStore';
import { isBusy } from './icddPlan';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

// Lazy: the Derivations group (D-089) loads when the AIM tab is first opened.
// It gets the entry-chunk primitives and icons from here, not by import.
const DerivationsRibbonGroup = lazy(() =>
  import('./DerivationsRibbonGroup').then((m) => ({ default: m.DerivationsRibbonGroup })),
);
// Lazy: the controls of Digitalizácia (D-292, Samuel 17 Dec: its own group here, not in the drawing tab bar).
const AimDigitizeControls = lazy(() =>
  import('./AimDigitizeBar').then((m) => ({ default: m.AimDigitizeControls })),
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
// Lazy: the Podklady menu of the AIM profile (AIM 18 Dec), drawings by storey instead of the rail panel.
const AimUnderlaysMenu = lazy(() =>
  import('./AimUnderlaysMenu').then((m) => ({ default: m.AimUnderlaysMenu })),
);
// Lazy: the menu of LiDAR scans (AIM D-345).
const AimScansMenu = lazy(() =>
  import('./AimScansMenu').then((m) => ({ default: m.AimScansMenu })),
);
// Lazy: the 360 photos of the project (AIM D-421), the same menu primitives.
const AimPanoramasMenu = lazy(() =>
  import('./AimPanoramasMenu').then((m) => ({ default: m.AimPanoramasMenu })),
);
const MODELS_UI: ModelsRibbonUi = {
  Group: RibbonGroup,
  Button: RibbonContentLargeButton,
  icons: { models: Boxes, import: FileUp, versions: History, load_last: RotateCcw },
};
const DERIVATIONS_UI: DerivationsRibbonUi = {
  Group: RibbonGroup,
  Button: RibbonContentLargeButton,
  menu: {
    Menu: DropdownMenu,
    Trigger: DropdownMenuTrigger,
    Content: DropdownMenuContent,
    CheckboxItem: DropdownMenuCheckboxItem,
    Label: DropdownMenuLabel,
    Separator: DropdownMenuSeparator,
  } as DerivationsRibbonUi['menu'],
  icon: Network,
  provisionsIcon: SquareDashed,
};

const UNDERLAYS_UI: UnderlaysMenuUi = {
  Group: RibbonGroup,
  Button: RibbonContentLargeButton,
  menu: {
    Menu: DropdownMenu,
    Trigger: DropdownMenuTrigger,
    Content: DropdownMenuContent,
    CheckboxItem: DropdownMenuCheckboxItem,
    Item: DropdownMenuItem,
    Label: DropdownMenuLabel,
    Separator: DropdownMenuSeparator,
  } as UnderlaysMenuUi['menu'],
  icon: MapIcon,
};

const SCANS_UI: UnderlaysMenuUi = { ...UNDERLAYS_UI, icon: Scan };

export function DocumentsRibbonTab() {
  // The underlay panel is a single-tenant sidebar panel like every other
  // one, so their store flag IS the latched state (same read the mobile
  // toolbar uses); `toggleWorkspacePanel` handles the docking rules.
  const underlayPanelVisible = useViewerStore((s) => s.underlayPanelVisible);

  const icddHostReady = useAimIcdd((st) => st.hostReady);
  const hostActions = useAimHostActions((st) => st.actions);
  const registerActions = useAimHostActions((st) => st.register);
  const qrLabel = useAimHostActions((st) => st.qrLabel);
  const digitizationAnnounced = useAimHostActions((st) => st.digitization);
  const { t } = useTranslation();
  const hasScans = useAimScans((st) => st.scans.length > 0);
  // AIM D-405, D-419: the runs of the drawing agent, always there; with a model begun by steps and no run the button of the steps is the way
  const found = useCheckButton();
  const check = found && (found.runs || found.active || !digitizationAnnounced) ? found : null;
  const checkButton = check && (
    <RibbonContentLargeButton
      icon={ClipboardCheck}
      contentLabel={checkLabel(t, check)}
      contentSource="extension"
      contentId="aim-model-check"
      data-ribbon-extension="aim-model-check"
      tooltip={t('aimFork.check.buttonHint')}
      active={check.active}
      onClick={() => void withModelCheck((m) => m.toggleCheck())}
    />
  );
  const quickRecord = useAimHostActions((st) => st.quickRecord);
  const digitizeOn = useAimDigitize((st) => st.activeDoc !== null);
  const digitizeSheet = useAimDigitize((st) => st.activeDoc ?? st.lastSheet);
  // AIM D-278: photo and note pins are off by default; the toggle shows them all in 3D and on plans.
  const hasPins = useCapturePinsStore((st) => st.pins.length > 0);
  const hasPanoramas = useCapturePinsStore((st) => st.panoramas.length > 0);
  const pinsVisible = useCapturePinsStore((st) => st.visible);
  const icddBusy = useAimIcdd((st) => isBusy(st.run));
  const verifyBusy = useAimVerify((st) => (st.runAll?.busy ? st.runAll.check : null));
  const derivationsLayer = useAimDerivationsStore((s) => s.layer);
  const relationsVisible = useAimDerivationsStore((s) => s.relationsVisible);
  const hiddenRuleIds = useAimDerivationsStore((s) => s.hiddenRuleIds);
  // The library buttons run the same registered `panel:*` commands as the
  // command palette (surface-commands-panels.ts), so ribbon and palette share
  // one label and one action.
  const commandContext: Omit<SurfaceCommandContext, 'surface'> = {
    activateRightPanel: (panel) => useViewerStore.getState().toggleWorkspacePanel(panel, 'ribbon'),
  };

  return (
    <>
      {(registerActions.includes('register_database') || registerActions.includes('register_files')) && (
        <>
          {/* D-291 point 15 (viewer plan, 16 Dec): the register's two parts beside the model, for the selection. */}
          <RibbonGroup label={t('aimFork.register.group')}>
            {registerActions.includes('register_database') && <RibbonContentLargeButton
              icon={Database}
              contentLabel={t('aimFork.register.database')}
              contentSource="extension"
              contentId="aim-register-database"
              data-ribbon-extension="aim-register-database"
              tooltip={t('aimFork.register.databaseHint')}
              onClick={() => sendRegisterAction('register_database')}
            />}
            {registerActions.includes('register_files') && <RibbonContentLargeButton
              icon={FolderOpen}
              contentLabel={t('aimFork.register.files')}
              contentSource="extension"
              contentId="aim-register-files"
              data-ribbon-extension="aim-register-files"
              tooltip={t('aimFork.register.filesHint')}
              onClick={() => sendRegisterAction('register_files')}
            />}
            {qrLabel && <RibbonContentLargeButton
              icon={QrCode}
              contentLabel={t('aimFork.qrLabel.label')}
              contentSource="extension"
              contentId="aim-qr-label"
              data-ribbon-extension="aim-qr-label"
              tooltip={t('aimFork.qrLabel.hint')}
              onClick={() => sendQrLabel()}
            />}
          </RibbonGroup>

          <RibbonGroupDivider />
        </>
      )}

      {hostActions.length > 0 && (
        <>
          <Suspense fallback={null}>
            <AimModelsRibbonGroup ui={MODELS_UI} actions={hostActions} onAction={sendHostAction} />
          </Suspense>

          <RibbonGroupDivider />
        </>
      )}

      {(quickRecord || hasPins || hasPanoramas) && (
        <>
          {/* AIM D-404: the platform's Quick record for the selection; the pins of what is recorded beside it. */}
          <RibbonGroup label={t('aimFork.quickRecord.group')}>
            {quickRecord && <RibbonContentLargeButton
              icon={Camera}
              contentLabel={t('aimFork.quickRecord.label')}
              contentSource="extension"
              contentId="aim-quick-record"
              data-ribbon-extension="aim-quick-record"
              tooltip={t('aimFork.quickRecord.hint')}
              onClick={() => sendQuickRecord()}
            />}
            {hasPins && (
              <RibbonContentLargeButton
                icon={MapPin}
                contentLabel={t('aimFork.records.pinsLabel')}
                contentSource="extension"
                contentId="aim-capture-pins"
                data-ribbon-extension="aim-capture-pins"
                tooltip={t('aimFork.records.pinsHint')}
                active={pinsVisible}
                onClick={() => useCapturePinsStore.getState().setVisible(!pinsVisible)}
              />
            )}
            {hasPanoramas && (
              <Suspense fallback={null}>
                <AimPanoramasMenu ui={UNDERLAYS_UI} />
              </Suspense>
            )}
          </RibbonGroup>

          <RibbonGroupDivider />
        </>
      )}

      {!digitizeSheet && (digitizationAnnounced || check) && (
        <>
          {/* Samuel 23 Dec: with the passport model in the scene, its package of drawings is one click away. */}
          <RibbonGroup label={t('aimFork.digitize.group')}>
            {digitizationAnnounced && <RibbonContentLargeButton
              icon={ScanLine}
              contentLabel={t(check ? 'aimFork.digitize.steps' : 'aimFork.digitize.mode')}
              contentSource="extension"
              contentId="aim-digitize-open"
              data-ribbon-extension="aim-digitize-open"
              tooltip={t('aimFork.digitize.openHint')}
              onClick={() => sendDigitization()}
            />}
            {checkButton}
          </RibbonGroup>

          <RibbonGroupDivider />
        </>
      )}

      {digitizeSheet && (
        <>
          {/* D-292 (Samuel 16 Dec): the mode "Digitalizácia výkresov" is visible and switched here. */}
          <RibbonGroup label={t('aimFork.digitize.group')}>
            <RibbonContentLargeButton
              icon={ScanLine}
              contentLabel={t('aimFork.digitize.mode')}
              contentSource="extension"
              contentId="aim-digitize-mode"
              data-ribbon-extension="aim-digitize-mode"
              tooltip={t(digitizeOn ? 'aimFork.digitize.modeOnHint' : 'aimFork.digitize.modeOffHint')}
              active={digitizeOn}
              onClick={() => toggleDigitize()}
            />
            {digitizationAnnounced && (
              <RibbonContentLargeButton
                icon={ListChecks}
                contentLabel={t('aimFork.digitize.steps')}
                contentSource="extension"
                contentId="aim-digitize-open"
                data-ribbon-extension="aim-digitize-open"
                tooltip={t('aimFork.digitize.openHint')}
                onClick={() => sendDigitization()}
              />
            )}
            {checkButton}
            {digitizeOn && (
              <Suspense fallback={null}>
                <AimDigitizeControls docId={digitizeSheet} ribbon />
              </Suspense>
            )}
          </RibbonGroup>

          <RibbonGroupDivider />
        </>
      )}

      <RibbonGroup label={t('aimFork.library.group')}>
        {isAimUiProfile() ? (
          <Suspense fallback={null}>
            <AimUnderlaysMenu ui={UNDERLAYS_UI} />
          </Suspense>
        ) : (
          <RibbonCommandLargeButton
            commandId="panel:drawing-underlay"
            icon={MapIcon}
            tooltip="Drawing underlays — georeferenced PDF plans"
            active={underlayPanelVisible}
            commandContext={commandContext}
          />
        )}
        {hasScans && (
          <Suspense fallback={null}>
            <AimScansMenu ui={SCANS_UI} />
          </Suspense>
        )}
      </RibbonGroup>

      <RibbonGroupDivider />

      <Suspense fallback={null}>
        <DerivationsRibbonGroup
          ui={DERIVATIONS_UI}
          layer={derivationsLayer}
          relationsVisible={relationsVisible}
          hiddenRuleIds={hiddenRuleIds}
          onToggleRelations={() => useAimDerivationsStore.getState().toggleRelationsVisible()}
          onToggleRule={(ruleId) => useAimDerivationsStore.getState().toggleRuleVisible(ruleId)}
        />
      </Suspense>

      {!isAimUiProfile() && (
        <>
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
        </>
      )}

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
