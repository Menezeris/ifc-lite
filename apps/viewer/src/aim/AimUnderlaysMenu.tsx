/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Ribbon - karta AIM - "Podklady" ako rozbaľovací zoznam (AIM profil `?ui=aim`; doc "Podklady výkresov:
 * ifc-lite vs AIM", doplnok 16. 12. 13:03, Samuel 18 Dec "rozbehni to, všetky"): v AIM nie je náš panel
 * v pravom paneli, podklady sa ovládajú odtiaľto.
 *
 *   - navrchu prepínač "Zobraziť v 3D" (ten istý stav ako `SET_UNDERLAYS_3D` z chatu, `aimUnderlays3d.ts`);
 *   - výkresy zoskupené podľa podlažia kalibrácie (od najvyššieho), potom podlažia mimo scény, rezy a
 *     neumiestnené (`underlayGroups.ts`); oko pri výkrese = podklad v 3D v tejto relácii (bez zápisu do DB,
 *     ako oko v paneli);
 *   - neumiestnený výkres: "Umiestniť do modelu" otvorí panel podkladov rovno v kalibrácii; prekalibrovanie,
 *     jemné doladenie a priehľadnosť sú v paneli ("Spravovať podklady").
 *
 * Výkres sa nahráva v Registri (dokument s podlažím), nie tu. Lenivo z `DocumentsRibbonTab`, ktorý podá
 * primitíva ribbonu a menu zo vstupného chunku (docs/FORK_MAINTENANCE.md).
 */

import { useMemo, type ComponentType, type ReactNode } from 'react';
import { FileText } from 'lucide-react';
import type { RibbonGroup, RibbonContentLargeButton } from '@/components/viewer/ribbon/primitives';
import { useViewerStore } from '@/store';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import { useTranslation, type TranslationKey } from '@/i18n';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { underlayOn } from './underlaysPlan.js';
import { toggleAimUnderlay } from './AimUnderlayRowNoteLive';
import { openUnderlayPanel, requestUnderlayCalibration } from './aimUnderlayPanel';
import { groupUnderlaysByStorey, type UnderlayGroupKind } from './underlayGroups';
import { openUnderlayDocument } from './underlayDocument.js';

export interface UnderlaysMenuUi {
  Group: typeof RibbonGroup;
  Button: typeof RibbonContentLargeButton;
  menu: {
    Menu: ComponentType<{ children: ReactNode }>;
    Trigger: ComponentType<{ asChild?: boolean; children: ReactNode }>;
    Content: ComponentType<{ align?: 'start' | 'center' | 'end'; className?: string; children: ReactNode }>;
    CheckboxItem: ComponentType<{
      checked?: boolean;
      onSelect?: (event: Event) => void;
      onCheckedChange?: (checked: boolean) => void;
      className?: string;
      children: ReactNode;
    }>;
    Item: ComponentType<{ onSelect?: (event: Event) => void; className?: string; children: ReactNode }>;
    Label: ComponentType<{ className?: string; children: ReactNode }>;
    Separator: ComponentType<Record<string, never>>;
  };
  icon: ComponentType;
}

/**
 * Výkres aj ako samostatná karta PDF (Samuel 20. 12.): tlačidlo v riadku nezapne podklad, len otvorí kartu.
 */
function PdfButton({ id, label }: { id: string; label: string }) {
  return (
    <button
      type="button"
      className="ml-1 inline-flex shrink-0 items-center gap-1 rounded px-1 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground"
      title={label}
      aria-label={label}
      data-aim-underlay-pdf={id}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openUnderlayDocument(id);
      }}
    >
      <FileText className="h-3 w-3" aria-hidden="true" />
      PDF
    </button>
  );
}

/** Menu ostane otvorené pri prepínaní ôk, ako zoznam vrstiev. */
const keepOpen = (event: Event) => event.preventDefault();

const GROUP_LABEL: Record<Exclude<UnderlayGroupKind, 'storey'>, TranslationKey> = {
  'other-storey': 'aimFork.underlays.groupOther',
  sections: 'aimFork.underlays.groupSections',
  unplaced: 'aimFork.underlays.groupUnplaced',
};

export function AimUnderlaysMenu({ ui }: { ui: UnderlaysMenuUi }) {
  const { Button, menu, icon } = ui;
  const { t } = useTranslation();
  const drawings = useViewerStore((s) => s.underlayDrawings);
  const panelOpen = useViewerStore((s) => s.underlayPanelVisible);
  const { storeyOptions } = useFloorplanView();
  const hidden = useAimUnderlays3d((s) => s.hidden);
  const overrides = useAimUnderlays3d((s) => s.overrides);
  const setShown = useAimUnderlays3d((s) => s.setShown);
  const groups = useMemo(() => groupUnderlaysByStorey([...drawings.values()], storeyOptions), [drawings, storeyOptions]);
  const anyOn = !hidden && Object.values(overrides).some((o) => underlayOn(o));

  return (
    <menu.Menu>
      <menu.Trigger asChild>
        <Button
          icon={icon}
          contentLabel={t('aimFork.underlays.menuLabel')}
          contentSource="extension"
          contentId="aim-underlays-menu"
          data-ribbon-extension="aim-underlays-menu"
          tooltip={t('aimFork.underlays.menuHint')}
          active={anyOn || panelOpen}
          hasMenu
        />
      </menu.Trigger>
      <menu.Content align="start" className="max-h-[28rem] w-80 overflow-y-auto">
        <menu.CheckboxItem checked={!hidden} onSelect={keepOpen} onCheckedChange={(on) => setShown(on)}>
          {t('aimFork.underlays3d.label')}
        </menu.CheckboxItem>
        {groups.length === 0 && (
          <p className="px-2 py-2 text-xs text-muted-foreground" data-testid="aim-underlays-menu-empty">
            {t('aimFork.underlays.empty')}
          </p>
        )}
        {groups.map((group) => (
          <div key={group.key} data-aim-underlay-group={group.kind}>
            <menu.Separator />
            <menu.Label className="text-xs text-muted-foreground">
              {group.storey ? group.storey.name : t(GROUP_LABEL[group.kind as Exclude<UnderlayGroupKind, 'storey'>])}
            </menu.Label>
            {group.items.map((d) =>
              d.placement ? (
                <menu.CheckboxItem
                  key={d.id}
                  checked={underlayOn(overrides[d.id])}
                  onSelect={keepOpen}
                  onCheckedChange={() => toggleAimUnderlay(d.id)}
                >
                  <span className="min-w-0 flex-1 truncate" title={d.name} data-aim-underlay={d.id}>{d.name}</span>
                  <PdfButton id={d.id} label={t('aimFork.underlays.openPdf')} />
                </menu.CheckboxItem>
              ) : (
                <menu.Item key={d.id} onSelect={() => requestUnderlayCalibration(d.id)} className="pl-8">
                  <span className="flex min-w-0 flex-1 items-center gap-2" data-aim-underlay={d.id}>
                    <span className="min-w-0 flex-1 truncate" title={d.name}>{d.name}</span>
                    <span className="shrink-0 text-2xs text-primary">{t('aimFork.underlays.place')}</span>
                    <PdfButton id={d.id} label={t('aimFork.underlays.openPdf')} />
                  </span>
                </menu.Item>
              ),
            )}
          </div>
        ))}
        <menu.Separator />
        <menu.Item onSelect={() => openUnderlayPanel()}>{t('aimFork.underlays.manage')}</menu.Item>
      </menu.Content>
    </menu.Menu>
  );
}
