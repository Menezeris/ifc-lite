/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Podklady na karte modelu (AIM D-488, Samuel 1 Jan; predtým zoznam na karte AIM, 18 Dec): tlačidlo s počtom zapnutých
 * výkresov a zoznam výkresov podľa podlaží.
 *
 *   - skeny, ktoré sú na scéne (D-479): vypnúť alebo odobrať z pohľadu (`AimScanRows.tsx`);
 *   - výkresy zoskupené podľa podlažia kalibrácie (od najvyššieho), potom podlažia mimo scény, rezy a
 *     neumiestnené (`underlayGroups.ts`); zaškrtnutie = podklad v modeli v tejto relácii (bez zápisu do DB,
 *     ten istý stav ako ikona na karte výkresu a `SET_UNDERLAYS_3D` z chatu, `aimUnderlays3d.ts`);
 *   - "vedľa" dá výkres do dlaždice vedľa modelu, "otvoriť" na vlastnú kartu;
 *   - neumiestnený výkres: "Umiestniť do modelu" otvorí panel podkladov rovno v kalibrácii; prekalibrovanie,
 *     jemné doladenie a priehľadnosť sú v paneli ("Spravovať podklady").
 *
 * Výkres sa nahráva v Registri (dokument s podlažím), nie tu.
 */

import { lazy, Suspense, useMemo, type ComponentType, type ReactNode } from 'react';
import { ChevronDown, Columns2, FileText, Layers } from 'lucide-react';
import * as dropdown from '@/components/ui/dropdown-menu';
import type { RibbonGroup, RibbonContentLargeButton } from '@/components/viewer/ribbon/primitives';
import { useViewerStore } from '@/store';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import { useTranslation, type TranslationKey } from '@/i18n';
import { isScanLoaded, isScanShown, useAimScans } from './aimScans.js';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { underlayOn } from './underlaysPlan.js';
import { openUnderlayPanel, requestUnderlayCalibration } from './aimUnderlayPanel';
import { groupUnderlaysByStorey, type UnderlayGroupKind } from './underlayGroups';
import { ensureUnderlayDocument, openUnderlayDocument } from './underlayDocument.js';
import { docBeside } from './viewTabsApply.js';
import { cn } from '@/lib/utils';
import {
  UNDERLAY_STATUSES,
  packageOptions,
  passesUnderlayFilter,
  useUnderlayMeta,
  type PackageFilter,
  type StatusFilter,
  type UnderlayStatus,
} from './underlayMeta.js';

/** Scans on the scene (D-479): module only when there is one. */
const AimScanRows = lazy(() => import('./AimScanRows.js').then((m) => ({ default: m.AimScanRows })));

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
    Item: ComponentType<{ onSelect?: (event: Event) => void; disabled?: boolean; className?: string; title?: string; children: ReactNode }>;
    Label: ComponentType<{ className?: string; children: ReactNode }>;
    Separator: ComponentType<Record<string, never>>;
  };
  icon: ComponentType;
}

/** Tlačidlá v riadku výkresu (Samuel 20. 12.): podklad nezapnú, len ukážu PDF vedľa modelu alebo na karte. */
function RowButtons({ id, Item }: { id: string; Item: UnderlaysMenuUi['menu']['Item'] }) {
  const { t } = useTranslation();
  const button = (kind: 'beside' | 'open', Icon: typeof FileText, run: () => void) => (
    <Item
      className="inline-flex shrink-0 items-center gap-1 rounded px-1 py-0.5 text-2xs text-muted-foreground"
      title={t(kind === 'open' ? 'aimFork.underlays.openPdf' : 'aimFork.underlays.besideHint')}
      onSelect={run}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span {...{ [`data-aim-underlay-${kind}`]: id }}>{t(`aimFork.underlays.${kind}`)}</span>
    </Item>
  );
  return (
    <>
      {button('beside', Columns2, () => {
        if (ensureUnderlayDocument(id)) void docBeside(id, (issue) => console.warn('[aim-underlays]', issue));
      })}
      {button('open', FileText, () => openUnderlayDocument(id))}
    </>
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

const MENU = {
  Menu: dropdown.DropdownMenu, Trigger: dropdown.DropdownMenuTrigger, Content: dropdown.DropdownMenuContent,
  CheckboxItem: dropdown.DropdownMenuCheckboxItem, Item: dropdown.DropdownMenuItem, Label: dropdown.DropdownMenuLabel, Separator: dropdown.DropdownMenuSeparator,
};

/** `menu` is replaced only by the tests (no portal there). */
export function AimUnderlaysMenu({ menu = MENU as UnderlaysMenuUi['menu'] }: { menu?: UnderlaysMenuUi['menu'] }) {
  const { t } = useTranslation();
  const drawings = useViewerStore((s) => s.underlayDrawings);
  const { storeyOptions } = useFloorplanView();
  const hidden = useAimUnderlays3d((s) => s.hidden);
  const overrides = useAimUnderlays3d((s) => s.overrides);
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
  const isOn = (id: string) => !hidden && underlayOn(overrides[id]);
  const on = [...drawings.values()].filter((d) => d.placement && isOn(d.id)).map((d) => d.id);
  const hasScans = useAimScans((s) => s.scans.some((x) => isScanLoaded(x.documentId, s.states)));
  const scansOn = useAimScans((s) => s.scans.filter((x) => isScanShown(x.documentId, s.states)).length);
  const count = on.length + scansOn;

  return (
    <menu.Menu>
      <menu.Trigger asChild>
        <button
          type="button"
          title={t('aimFork.underlays.menuHint')}
          aria-label={`${t('aimFork.underlays.menuLabel')} (${count})`}
          className={cn(
            'flex h-5 shrink-0 items-center gap-0.5 rounded border px-1 text-2xs',
            count > 0 ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'text-muted-foreground hover:bg-muted',
          )}
          data-testid="aim-underlays-menu"
        >
          <Layers className="size-3" aria-hidden />
          {count > 0 && count}
          <ChevronDown className="size-3" aria-hidden />
        </button>
      </menu.Trigger>
      <menu.Content align="start" className="max-h-[28rem] w-96 overflow-y-auto">
        {hasScans && <Suspense fallback={null}><AimScanRows menu={menu} /></Suspense>}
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
        {groups.map((group, i) => (
          <div key={group.key} data-aim-underlay-group={group.kind}>
            {(i > 0 || filterable) && <menu.Separator />}
            <menu.Label className="text-xs text-muted-foreground">
              {group.storey ? group.storey.name : t(GROUP_LABEL[group.kind as Exclude<UnderlayGroupKind, 'storey'>])}
            </menu.Label>
            {group.items.map((d) =>
              d.placement ? (
                <div key={d.id} className="flex items-center">
                  <menu.CheckboxItem
                    checked={isOn(d.id)}
                    onSelect={keepOpen}
                    onCheckedChange={() => setUnderlaysOn([d.id], !isOn(d.id))}
                    className="min-w-0 flex-1"
                  >
                    <span className="min-w-0 flex-1 truncate" title={d.name} data-aim-underlay={d.id}>{d.name}</span>
                    {filterable && <RowStatus status={meta.get(d.id)?.status ?? 'reference'} />}
                  </menu.CheckboxItem>
                  <RowButtons id={d.id} Item={menu.Item} />
                </div>
              ) : (
                <div key={d.id} className="flex items-center">
                  <menu.Item onSelect={() => requestUnderlayCalibration(d.id)} className="min-w-0 flex-1 pl-8">
                    <span className="flex min-w-0 flex-1 items-center gap-2" data-aim-underlay={d.id}>
                      <span className="min-w-0 flex-1 truncate" title={d.name}>{d.name}</span>
                      {filterable && <RowStatus status={meta.get(d.id)?.status ?? 'reference'} />}
                      <span className="shrink-0 text-2xs text-primary">{t('aimFork.underlays.place')}</span>
                    </span>
                  </menu.Item>
                  <RowButtons id={d.id} Item={menu.Item} />
                </div>
              ),
            )}
          </div>
        ))}
        <menu.Separator />
        {on.length > 0 ? (
          <menu.Item onSelect={() => setUnderlaysOn(on, false)}>{t('aimFork.underlays.allOff')}</menu.Item>
        ) : placed.length > 1 && (
          <menu.Item onSelect={() => setUnderlaysOn(placed, true)}>{t('aimFork.underlays.all', { count: placed.length })}</menu.Item>
        )}
        <menu.Item onSelect={() => openUnderlayPanel()}>{t('aimFork.underlays.manage')}</menu.Item>
      </menu.Content>
    </menu.Menu>
  );
}
