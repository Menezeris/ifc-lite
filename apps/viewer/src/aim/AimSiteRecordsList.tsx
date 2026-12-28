/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What is recorded on site, one list by storey and room (AIM D-448): photos, 360 photos and notes, with the switch of their
 * pins on top and a filter by kind. A click opens the record in the host as a click on its pin does, a 360 photo beside the
 * model. The same list in the ribbon's menu and, on a phone, in Panels; `menu` = the rows of the place it stands in.
 */

import { useState } from 'react';

import { useFloorplanView } from '@/hooks/useFloorplanView';
import { useTranslation, type TranslationKey } from '@/i18n';
import { useViewerStore } from '@/store';
import { Chip, type UnderlaysMenuUi } from './AimUnderlaysMenu';
import { PIN_TONES, pinIcon, pinTone } from './capturePinLook.js';
import { anchorBoundsLookup, useModelOffset, type ModelsLike } from './capturePinPlace.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { endPhotoCamera, usePhotoCamera } from './photoCamera.js';
import { kindsOf, recordsByStorey, type SiteRecord, type SiteRecordKind } from './siteRecordList.js';

export type SiteRecordsRows = Pick<UnderlaysMenuUi['menu'], 'CheckboxItem' | 'Item' | 'Label' | 'Separator'>;

const KIND_LABEL: Record<SiteRecordKind, TranslationKey> = {
  photo: 'aimFork.siteRecords.photos',
  pano360: 'aimFork.siteRecords.panoramas',
  note: 'aimFork.siteRecords.notes',
};

const keepOpen = (event: Event) => event.preventDefault();

/** Mounted with the open list, so the rooms are measured only then. `onOpen` = a record was opened. */
export function AimSiteRecordsList({ menu, onOpen }: { menu: SiteRecordsRows; onOpen?: () => void }) {
  const { t } = useTranslation();
  const linked = usePhotoCamera((s) => s.camera !== null);
  const records = useCapturePinsStore((s) => s.records);
  const visible = useCapturePinsStore((s) => s.visible);
  const setVisible = useCapturePinsStore((s) => s.setVisible);
  const filtered = useCapturePinsStore((s) => s.filtered);
  const clickPin = useCapturePinsStore((s) => s.clickPin);
  const models = useViewerStore((s) => s.models);
  const { storeyOptions } = useFloorplanView();
  const offset = useModelOffset();
  const [chosen, setChosen] = useState<SiteRecordKind | null>(null);

  const kinds = kindsOf(records);
  const kind = kinds.some((k) => k.kind === chosen) ? chosen : null;
  const shown = kind ? records.filter((r) => r.kind === kind) : records;
  const boundsOf = anchorBoundsLookup(models as unknown as ModelsLike, shown.length);
  const heightOf = (r: SiteRecord) => {
    const y = r.world?.y ?? (r.anchorGuid ? boundsOf(r.anchorGuid)?.min.y : undefined);
    return y === undefined ? (r.level ?? null) : y + offset.y;
  };

  return (
    <div data-aim-site-records>
      {linked && (
        <menu.Item className="min-h-11" onSelect={endPhotoCamera}>
          <span data-aim-site-records-end>{t('aimFork.siteRecords.end')}</span>
        </menu.Item>
      )}
      <menu.CheckboxItem checked={visible} onSelect={keepOpen} onCheckedChange={(on) => setVisible(on)}>
        <span data-aim-site-records-pins>{t('aimFork.siteRecords.pins')}</span>
      </menu.CheckboxItem>
      {filtered && <p className="px-2 pb-1 text-xs text-muted-foreground">{t('aimFork.siteRecords.pinsFiltered')}</p>}
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-1 px-2 py-1.5" role="group" aria-label={t('aimFork.records.photos')}>
          {[{ kind: null, count: records.length }, ...kinds].map((k) => (
            <Chip key={k.kind ?? 'all'} on={kind === k.kind} onClick={() => setChosen(k.kind)} testId="aim-site-records-kind">
              {`${t(k.kind ? KIND_LABEL[k.kind] : 'aimFork.records.all')} · ${k.count}`}
            </Chip>
          ))}
        </div>
      )}
      {recordsByStorey(shown, storeyOptions, heightOf).map(({ storey, items }) => (
        <div key={typeof storey === 'string' ? storey : `${storey.elevation} ${storey.name}`}>
          <menu.Separator />
          <menu.Label className="text-xs text-muted-foreground">
            {storey === 'unplaced' ? t('aimFork.siteRecords.noPlace') : storey === 'unloaded' ? t('aimFork.siteRecords.noStorey') : storey.name}
          </menu.Label>
          {items.map((r) => (
            <menu.Item key={r.id} className="min-h-11" onSelect={() => { clickPin(r.id); onOpen?.(); }}>
              <Row record={r} />
            </menu.Item>
          ))}
        </div>
      ))}
    </div>
  );
}

function Row({ record: r }: { record: SiteRecord }) {
  const { t, locale } = useTranslation();
  // The colours and pictograms of the pins (capturePinLook), so a line and its pin are seen as one thing.
  const look: Parameters<typeof pinTone>[0] = { kind: r.kind === 'pano360' ? r.kind : 'photo', ...(r.kind === 'note' ? { note: true } : {}), ...(r.personal ? { personal: true } : {}) };
  const Icon = pinIcon(look);
  const pano = r.kind === 'pano360';
  const facts = [
    r.takenAt ? new Date(r.takenAt).toLocaleDateString(locale) : null,
    pano ? `${t('aimFork.siteRecords.panoramas')}, ${t(r.aligned ? 'aimFork.siteRecords.aligned' : 'aimFork.siteRecords.notAligned')}` : null,
    r.personal ? t('aimFork.siteRecords.personal') : null,
  ];
  return (
    <span className="flex min-w-0 items-center gap-2" data-aim-site-record={r.id}>
      <span className={`flex size-6 shrink-0 items-center justify-center rounded-md text-white ${PIN_TONES[pinTone(look, false)].badge}`}>
        <Icon className="size-3.5" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{[r.room, r.name].filter(Boolean).join(', ') || t(KIND_LABEL[r.kind])}</span>
        <span className="truncate text-xs text-muted-foreground">{facts.filter(Boolean).join(' · ')}</span>
      </span>
    </span>
  );
}
