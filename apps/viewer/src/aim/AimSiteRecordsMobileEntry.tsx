/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Photos and notes" in the list of panels of the narrow layout (AIM D-448): a phone has no ribbon, so the pins could not be
 * switched on and the 360 photos not found there. The line unfolds the ribbon's list in place. Only when the host sent some.
 */

import { lazy, Suspense, useState, type ReactNode } from 'react';
import { ChevronDown, Images } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { SiteRecordsRows } from './AimSiteRecordsList';
import { useCapturePinsStore } from './capturePinsStore.js';

const AimSiteRecordsList = lazy(() => import('./AimSiteRecordsList').then((m) => ({ default: m.AimSiteRecordsList })));

const ROW = 'flex min-h-11 w-full items-center gap-3 px-4 py-1 text-left text-sm touch-manipulation active:bg-muted';

/** The rows of a menu as plain ones: the list of panels is no menu. */
const ROWS: SiteRecordsRows = {
  CheckboxItem: ({ checked, onCheckedChange, children }) => (
    <label className={ROW}>
      <input type="checkbox" className="size-4 accent-primary" checked={!!checked} onChange={(e) => onCheckedChange?.(e.target.checked)} />
      {children}
    </label>
  ),
  Item: ({ onSelect, children }) => <button type="button" className={ROW} onClick={() => onSelect?.(new Event('select'))}>{children}</button>,
  Label: ({ children }: { children: ReactNode }) => <div className="px-4 pt-2 text-xs font-medium text-muted-foreground">{children}</div>,
  Separator: () => <div className="mt-1 border-t border-border/70" />,
};

export function AimSiteRecordsMobileEntry({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const some = useCapturePinsStore((s) => s.records.length > 0);
  const [open, setOpen] = useState(false);
  if (!some) return null;
  return (
    <li className="border-b border-border/70">
      <button type="button" data-aim-site-records-mobile aria-expanded={open} onClick={() => setOpen((v) => !v)} className={ROW}>
        <Images className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="flex-1">{t('aimFork.records.photos')}</span>
        <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <Suspense fallback={null}><AimSiteRecordsList menu={ROWS} onOpen={onOpen} /></Suspense>}
    </li>
  );
}
