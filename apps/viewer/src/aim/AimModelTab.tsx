/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Everything about the model on its own tab (AIM D-488, Samuel 1 Jan): 3D | 2D, in 2D one list with the storey, the
 * height of the cut and the look, and the drawings that lie under the model. With a document in front only 3D | 2D
 * stays: a click brings the model back in that view.
 */

import { useEffect, useState, type ComponentPropsWithoutRef } from 'react';
import { Check, ChevronDown, Minus, Plus } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import { formatLocaleNumber, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useViewerStore } from '@/store';
import { AimUnderlaysMenu } from './AimUnderlaysMenu.js';
import { enterPlan, leavePlan, planStorey } from './plan2d.js';
import { PLAN_LOOKS, usePlan2d } from './plan2dStore.js';
import { PLAN_CUT, toPlanCut } from './planProtocol.js';
import { activate } from './viewTabsApply.js';
import { useAimViewTabs } from './viewTabsStore.js';

const warn = (issue: string) => console.warn('[aim-plan-2d]', issue);
export const TAB_BUTTON = 'flex h-5 shrink-0 items-center gap-0.5 rounded border px-1 text-2xs transition-colors';
const meters = (locale: string, m: number) => `${formatLocaleNumber(locale, m, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} m`;

/** `1,2 m`, `1.2` and `1,2` all mean the same, whatever the language. */
const typed = (text: string) => Number(text.replace(/\s*m\s*$/i, '').replace(',', '.') || NaN);

/** Room for the model's tab, px: its name and the switch, with the model in front also the lists. */
export function modelTabWidth(covered: boolean, storey: string | null): number {
  const BASE = 142;
  const UNDERLAYS = 50;
  if (covered) return BASE;
  return BASE + UNDERLAYS + (storey === null ? 0 : Math.min(200, 62 + storey.length * 6));
}

export function AimModelTab({ covered }: { covered: boolean }) {
  const { t } = useTranslation();
  const { storeyOptions: storeys } = useFloorplanView();
  const storey = usePlan2d((s) => s.storey);
  const editing = useViewerStore((s) => s.workspaceMode === 'model');
  const sceneId = useAimViewTabs((s) => s.sceneId);
  const open2d = () => {
    const target = planStorey(storeys);
    if (target && !enterPlan(target, { fromTree: true })) warn('the height range of the model is not known yet');
  };
  const side = (on: boolean, label: '3D' | '2D', title: string, onClick: () => void) => (
    <button
      type="button"
      aria-pressed={on && !covered}
      title={title}
      disabled={editing}
      onClick={() => {
        if (covered) activate(sceneId);
        if (!on) onClick();
      }}
      className={cn(
        'h-full px-1.5 text-2xs disabled:opacity-50',
        !on ? 'text-muted-foreground hover:bg-muted' : covered ? 'bg-muted text-foreground' : 'bg-primary font-medium text-primary-foreground',
      )}
    >
      {label}
    </button>
  );
  return (
    <span className="flex shrink-0 items-center gap-1 pr-1.5">
      {storeys.length > 0 && (
        <span role="group" aria-label={t('aimFork.plan2d.switch')} className="flex h-5 shrink-0 items-stretch overflow-hidden rounded border" data-testid="aim-plan-2d">
          {side(storey === null, '3D', t('aimFork.plan2d.to3d'), leavePlan)}
          {side(storey !== null, '2D', t(editing ? 'aimFork.plan2d.editing' : 'aimFork.plan2d.to2d'), open2d)}
        </span>
      )}
      {!covered && storey && <PlanMenu />}
      {!covered && <AimUnderlaysMenu />}
    </span>
  );
}

/** Storey, height of the cut and look in one list. */
function PlanMenu() {
  const { t, locale } = useTranslation();
  const { storeyOptions: storeys } = useFloorplanView();
  const { storey, look, cutM } = usePlan2d();
  if (!storey) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={cn(TAB_BUTTON, 'max-w-48 hover:bg-muted')} title={t('aimFork.plan2d.menu')} data-testid="aim-plan-2d-menu">
          <span className="truncate">{storey.name}</span>
          <span className="shrink-0">{`· ${meters(locale, cutM)}`}</span>
          <ChevronDown className="size-3 shrink-0" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[28rem] w-56 overflow-y-auto">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t('aimFork.plan2d.storey')}</DropdownMenuLabel>
        {storeys.map((s) => (
          <Choice key={s.key} on={s.guid === storey.guid} onSelect={() => { enterPlan(s); }}>{s.name}</Choice>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t('aimFork.plan2d.cut')}</DropdownMenuLabel>
        <CutHeight value={cutM} onChange={(next) => { enterPlan(storey, { cutM: next }); }} />
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t('aimFork.plan2d.look')}</DropdownMenuLabel>
        {PLAN_LOOKS.map((l) => (
          <Choice key={l} on={l === look} onSelect={() => usePlan2d.setState({ look: l })}>{t(`aimFork.plan2d.look.${l}`)}</Choice>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Choice({ on, onSelect, children }: { on: boolean } & Pick<ComponentPropsWithoutRef<typeof DropdownMenuItem>, 'onSelect' | 'children'>) {
  return (
    <DropdownMenuItem role="menuitemradio" aria-checked={on} onSelect={onSelect} className={cn(on && 'font-medium text-primary')}>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {on && <Check className="size-3.5 shrink-0" aria-hidden />}
    </DropdownMenuItem>
  );
}

/** Steps of 10 cm, any height can be typed. The list stays open, so the plan is seen while the cut moves. */
export function CutHeight({ value, onChange }: { value: number; onChange: (next: number) => void }) {
  const { t, locale } = useTranslation();
  const shown = meters(locale, value);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const put = (v: number) => {
    const next = toPlanCut(v);
    if (next === null || next === value) return setText(shown);
    onChange(next);
  };
  const step = (by: number, label: string, Icon: typeof Plus) => (
    <button
      type="button"
      aria-label={label}
      disabled={toPlanCut(value + by) === value}
      onClick={() => put(value + by)}
      className="flex size-7 items-center justify-center rounded border hover:bg-muted disabled:opacity-50"
    >
      <Icon className="size-3" aria-hidden />
    </button>
  );
  return (
    // The menu takes letters and arrows for its own items; here they belong to the field.
    <div className="flex items-center gap-1.5 px-2 py-1" onKeyDown={(e) => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); }}>
      {step(-PLAN_CUT.step, t('aimFork.plan2d.cutLower'), Minus)}
      <input
        aria-label={t('aimFork.plan2d.cut')}
        inputMode="decimal"
        className="h-7 w-20 rounded border bg-background text-center text-xs"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={() => put(typed(text))}
        onKeyDown={(e) => { if (e.key === 'Enter') put(typed(text)); }}
        data-testid="aim-plan-2d-cut"
      />
      {step(PLAN_CUT.step, t('aimFork.plan2d.cutHigher'), Plus)}
    </div>
  );
}
