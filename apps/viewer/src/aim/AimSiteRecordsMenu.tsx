/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Ribbon, tab AIM, "Photos and notes" (AIM D-448; Samuel 28 Dec: "360 fotky a piny mi tiez pride ako duplikat"): one button
 * for what is recorded on site, in place of "Pins" and "360 photos". Its menu is AimSiteRecordsList. The button is pressed
 * while the pins are on or a 360 photo is linked. The primitives come from the entry chunk by `ui`, as for Underlays.
 */

import { Images } from 'lucide-react';

import { useTranslation } from '@/i18n';
import { AimSiteRecordsList } from './AimSiteRecordsList.js';
import type { UnderlaysMenuUi } from './AimUnderlaysMenu';
import { useCapturePinsStore } from './capturePinsStore.js';
import { usePhotoCamera } from './photoCamera.js';

export function AimSiteRecordsMenu({ ui }: { ui: UnderlaysMenuUi }) {
  const linked = usePhotoCamera((s) => s.camera !== null);
  const visible = useCapturePinsStore((s) => s.visible);
  const { t } = useTranslation();
  const { Button, menu } = ui;
  return (
    <menu.Menu>
      <menu.Trigger asChild>
        <Button
          icon={Images}
          contentLabel={t('aimFork.records.photos')}
          contentSource="extension"
          contentId="aim-site-records"
          data-ribbon-extension="aim-site-records"
          tooltip={t('aimFork.siteRecords.hint')}
          active={linked || visible}
          hasMenu
        />
      </menu.Trigger>
      <menu.Content align="start" className="max-h-[28rem] w-80 overflow-y-auto">
        <AimSiteRecordsList menu={menu} />
      </menu.Content>
    </menu.Menu>
  );
}
