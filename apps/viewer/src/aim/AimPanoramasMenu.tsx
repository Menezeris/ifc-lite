/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Ribbon, tab AIM, "360 photos" (AIM D-421; Samuel 27 Dec: "z ribbonu AIM by sa to spustalo"): the list of 360 photos by
 * storey, one opens in the host beside the model. While a photo is linked the button is pressed and ends it. The primitives
 * come from the entry chunk by `ui`, as for the Underlays menu.
 */

import { Rotate3d } from 'lucide-react';

import { useFloorplanView } from '@/hooks/useFloorplanView';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import type { UnderlaysMenuUi } from './AimUnderlaysMenu';
import { anchorBoundsLookup, useModelOffset, type ModelsLike } from './capturePinPlace.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { panoramasByStorey, type Panorama } from './panoramaList.js';
import { endPhotoCamera, usePhotoCamera } from './photoCamera.js';

export function AimPanoramasMenu({ ui }: { ui: UnderlaysMenuUi }) {
  const linked = usePhotoCamera((s) => s.camera !== null);
  const { t } = useTranslation();
  const { Button, menu } = ui;
  const button = (
    <Button
      icon={Rotate3d}
      contentLabel={t('aimFork.panoramas.label')}
      contentSource="extension"
      contentId="aim-panoramas"
      data-ribbon-extension="aim-panoramas"
      tooltip={t(linked ? 'aimFork.panoramas.endHint' : 'aimFork.panoramas.hint')}
      active={linked}
      {...(linked ? { onClick: endPhotoCamera } : {})}
    />
  );
  if (linked) return button;
  return (
    <menu.Menu>
      <menu.Trigger asChild>{button}</menu.Trigger>
      <menu.Content align="start" className="max-h-96 w-80 overflow-y-auto">
        <PanoramaRows menu={menu} />
      </menu.Content>
    </menu.Menu>
  );
}

/** Mounted with the open menu, so the rooms are measured only then. */
function PanoramaRows({ menu }: { menu: UnderlaysMenuUi['menu'] }) {
  const { t, locale } = useTranslation();
  const panoramas = useCapturePinsStore((s) => s.panoramas);
  const clickPin = useCapturePinsStore((s) => s.clickPin);
  const models = useViewerStore((s) => s.models);
  const { storeyOptions } = useFloorplanView();
  const offset = useModelOffset();
  const boundsOf = anchorBoundsLookup(models as unknown as ModelsLike, panoramas.length);
  const heightOf = (p: Panorama) => {
    const y = p.world?.y ?? (p.anchorGuid ? boundsOf(p.anchorGuid)?.min.y : undefined);
    return y === undefined ? null : y + offset.y;
  };
  const day = (at: string) => new Date(at).toLocaleDateString(locale);
  return panoramasByStorey(panoramas, storeyOptions, heightOf).map(({ storey, items }) => (
    <div key={storey?.elevation ?? 'none'}>
      <menu.Label>{storey?.name ?? t('aimFork.panoramas.noStorey')}</menu.Label>
      {items.map((p) => (
        <menu.Item key={p.id} className="min-h-11" onSelect={() => clickPin(p.id)}>
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{[p.room, p.name].filter(Boolean).join(', ') || t('aimFork.photoMode.label')}</span>
            <span className="text-xs text-muted-foreground">
              {[p.takenAt ? day(p.takenAt) : null, t(p.aligned ? 'aimFork.panoramas.aligned' : 'aimFork.panoramas.notAligned')].filter(Boolean).join(' · ')}
            </span>
          </span>
        </menu.Item>
      ))}
    </div>
  ));
}
