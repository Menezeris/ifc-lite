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
import {
  UNDERLAY_STATUSES,
  packageOptions,
  passesUnderlayFilter,
  useUnderlayMeta,
  type PackageFilter,
  type StatusFilter,
  type UnderlayStatus,
} from './underlayMeta.js';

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
    Item: ComponentType<{ onSelect?: (event: Event) => void; disabled?: boolean; className?: string; children: ReactNode }>;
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

const STATUS_LABEL: Record<UnderlayStatus, TranslationKey> = {
  digitized: 'aimFork.underlays.statusDigitized',
  in_progress: 'aimFork.underlays.statusInProgress',
  reference: 'aimFork.underlays.statusReference',
};

const STATUS_DOT: Record<UnderlayStatus, string> = {
  digitized: 'bg-emerald-500',
  in_progress: 'bg-amber-500',
  reference: 'bg-muted-foreground/40',
};

/** Farebná bodka stavu výkresu (spracovaný, v digitalizácii, len referenčný). */
function StatusDot({ status, label }: { status: UnderlayStatus; label: string }) {
  return (
    <span
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[status]}`}
      title={label}
      aria-label={label}
      data-aim-underlay-status={status}
    />
  );
}

function RowStatus({ status }: { status: UnderlayStatus }) {
  const { t } = useTranslation();
  return (
    <span className="ml-1 inline-flex">
      <StatusDot status={status} label={t(STATUS_LABEL[status])} />
    </span>
  );
}

/** Tlačidlo filtra v menu: nezatvára menu a nepúšťa kláves do vyhľadávania položiek menu. */
export function Chip({ on, onClick, children, testId }: { on: boolean; onClick: () => void; children: ReactNode; testId?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      data-testid={testId}
      className={`rounded-full border px-2 py-0.5 text-2xs pointer-coarse:min-h-11 pointer-coarse:px-3 ${
        on ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted'
      }`}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

const samePackage = (a: PackageFilter, b: PackageFilter) =>
  typeof a === 'object' && typeof b === 'object' ? a.id === b.id : a === b;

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
  const setUnderlaysOn = useAimUnderlays3d((s) => s.setUnderlaysOn);
  const meta = useUnderlayMeta((s) => s.meta);
  const pkg = useUnderlayMeta((s) => s.pkg);
  const status = useUnderlayMeta((s) => s.status);
  const setPackageFilter = useUnderlayMeta((s) => s.setPackageFilter);
  const setStatusFilter = useUnderlayMeta((s) => s.setStatusFilter);
  const packages = useMemo(() => packageOptions(meta, [...drawings.keys()]), [meta, drawings]);
  // The filter shows only when there is something to tell apart: a package, or drawings in different states.
  const statuses = useMemo(
    () => new Set([...drawings.keys()].map((id) => meta.get(id)?.status ?? 'reference')),
    [meta, drawings],
  );
  const filterable = packages.length > 0 || statuses.size > 1;
  const shown = useMemo(
    () => [...drawings.values()].filter((d) => passesUnderlayFilter(meta.get(d.id), pkg, status)),
    [drawings, meta, pkg, status],
  );
  const groups = useMemo(() => groupUnderlaysByStorey(shown, storeyOptions), [shown, storeyOptions]);
  const outsidePackages = useMemo(
    () => [...drawings.keys()].some((id) => !meta.get(id)?.packageId),
    [meta, drawings],
  );
  const packageChoices: { value: PackageFilter; label: string }[] = [
    { value: 'all', label: t('aimFork.underlays.filterAny') },
    ...packages.map((p) => ({ value: { id: p.id } as PackageFilter, label: `${p.name} (${p.count})` })),
    ...(outsidePackages && packages.length > 0 ? [{ value: 'none' as PackageFilter, label: t('aimFork.underlays.filterNoPackage') }] : []),
  ];
  const statusChoices: StatusFilter[] = ['all', ...UNDERLAY_STATUSES.filter((s) => statuses.has(s))];
  const filtered = pkg !== 'all' || status !== 'all';
  const placed = shown.filter((d) => d.placement).map((d) => d.id);
  const allOn = !hidden && placed.every((id) => underlayOn(overrides[id]));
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
        {placed.length > 1 && (
          <menu.CheckboxItem checked={allOn} onSelect={keepOpen} onCheckedChange={() => setUnderlaysOn(placed, !allOn)}>
            <span data-aim-underlays-all>{t('aimFork.underlays.all', { count: placed.length })}</span>
          </menu.CheckboxItem>
        )}
        {filterable && (
          <div className="space-y-1.5 px-2 py-1.5" data-testid="aim-underlays-filter">
            {packages.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-2xs text-muted-foreground">{t('aimFork.underlays.filterPackage')}</span>
                {packageChoices.map((c) => (
                  <Chip
                    key={typeof c.value === 'object' ? c.value.id : c.value}
                    on={samePackage(pkg, c.value)}
                    onClick={() => setPackageFilter(c.value)}
                    testId="aim-underlays-filter-package"
                  >
                    {c.label}
                  </Chip>
                ))}
              </div>
            )}
            {statusChoices.length > 2 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-2xs text-muted-foreground">{t('aimFork.underlays.filterStatus')}</span>
                {statusChoices.map((s) => (
                  <Chip key={s} on={status === s} onClick={() => setStatusFilter(s)} testId="aim-underlays-filter-status">
                    {s === 'all' ? (
                      t('aimFork.underlays.filterAny')
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <StatusDot status={s} label={t(STATUS_LABEL[s])} />
                        {t(STATUS_LABEL[s])}
                      </span>
                    )}
                  </Chip>
                ))}
              </div>
            )}
          </div>
        )}
        {groups.length === 0 && (
          <p className="px-2 py-2 text-xs text-muted-foreground" data-testid="aim-underlays-menu-empty">
            {filtered && drawings.size > 0 ? t('aimFork.underlays.filterEmpty') : t('aimFork.underlays.empty')}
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
                  {filterable && <RowStatus status={meta.get(d.id)?.status ?? 'reference'} />}
                  <PdfButton id={d.id} label={t('aimFork.underlays.openPdf')} />
                </menu.CheckboxItem>
              ) : (
                <menu.Item key={d.id} onSelect={() => requestUnderlayCalibration(d.id)} className="pl-8">
                  <span className="flex min-w-0 flex-1 items-center gap-2" data-aim-underlay={d.id}>
                    <span className="min-w-0 flex-1 truncate" title={d.name}>{d.name}</span>
                    <span className="shrink-0 text-2xs text-primary">{t('aimFork.underlays.place')}</span>
                    {filterable && <RowStatus status={meta.get(d.id)?.status ?? 'reference'} />}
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
