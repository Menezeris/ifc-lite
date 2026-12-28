/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What the record of the open photo says (AIM D-455): its words, who took it, when and where. It opens from the name of the
 * photo, so nobody has to leave the viewer to read it; the register is only for changing it.
 */

import { ChevronDown } from 'lucide-react';

import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { SiteRecord } from './siteRecordList.js';

const PANEL_ID = 'aim-photo-details';

export function AimPhotoName({ title, open, onToggle }: { title: string; open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" aria-expanded={open} aria-controls={open ? PANEL_ID : undefined} title={`${title}: ${t('aimFork.photoLook.about')}`} onClick={onToggle} data-aim-photo-name
      className="flex h-11 min-w-24 flex-1 touch-manipulation items-center gap-1 truncate pl-4 pr-2 text-left hover:bg-background/15 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring">
      <span className="truncate">{title}</span>
      <ChevronDown className={cn('h-4 w-4 shrink-0', open && 'rotate-180')} aria-hidden="true" />
    </button>
  );
}

export function AimPhotoDetails({ record, onEdit }: { record: SiteRecord; onEdit: () => void }) {
  const { t, locale } = useTranslation();
  const facts = [
    [t('aimFork.photoLook.author'), record.author],
    [t('aimFork.photoLook.taken'), record.takenAt && new Date(record.takenAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })],
    [t('aimFork.photoLook.room'), record.room],
    [t('aimFork.photoLook.element'), record.element],
  ].filter((fact) => fact[1]);
  return (
    <div id={PANEL_ID} role="group" aria-label={t('aimFork.photoLook.about')} data-aim-photo-details
      className="pointer-events-auto absolute left-0 top-0 z-10 flex max-h-full w-80 max-w-full flex-col gap-3 overflow-y-auto border bg-popover p-4 text-sm text-popover-foreground shadow-md">
      <p className={cn('whitespace-pre-wrap break-words', !record.text && 'text-muted-foreground')}>{record.text ?? t('aimFork.photoLook.noText')}</p>
      {facts.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          {facts.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <button type="button" onClick={onEdit} data-aim-photo-record
        className="min-h-6 self-start text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
        {t('aimFork.photoLook.edit')}
      </button>
    </div>
  );
}
