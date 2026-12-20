/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Dve voľby navrchu výberu podlažia v paneli podkladov v AIM profile (doc "Podklady výkresov", otázka 6):
 * "Všetky podlažia" (predvolené) a "Bez podlažia / rezy". Mimo profilu nič, výber ostáva upstream.
 */

import { useTranslation } from '@/i18n';
import { isAimUiProfile } from './aimUiProfile';
import { UNDERLAY_FILTER_ALL, UNDERLAY_FILTER_NONE } from './underlayGroups';

export function AimStoreyFilterOptions() {
  const { t } = useTranslation();
  if (!isAimUiProfile()) return null;
  return (
    <>
      <option value={UNDERLAY_FILTER_ALL}>{t('aimFork.underlays.filterAll')}</option>
      <option value={UNDERLAY_FILTER_NONE}>{t('aimFork.underlays.filterNone')}</option>
    </>
  );
}
