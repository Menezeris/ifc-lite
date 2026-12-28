/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Where a run of the drawing agent stands, in one line: the list of runs (AIM D-419) and the ribbon over a drawing of its package (AIM D-444). */

import { useTranslation } from '@/i18n';
import { checkCount, checkWorks, type CheckWaiting } from './aimModelCheckStore.js';

export function RunState({ waiting: w }: { waiting: CheckWaiting }) {
  const { t } = useTranslation();
  if (checkWorks(w)) return t(w.parent_id === null ? 'aimFork.check.statusBuilds' : 'aimFork.check.statusWorks');
  if (w.status === 'failed') return t('aimFork.check.statusFailed');
  if (w.status === 'approved') return <Approved at={w.approved_at} left={checkCount(w)} />;
  return w.open > 0 ? t('aimFork.check.statusOpen', { count: w.open }) : t('aimFork.check.statusDecided');
}

/** "Schválené 27. 12. 2026. Otvorené body: 3"; an older host does not say when. */
export function Approved({ at, left }: { at: string | null | undefined; left: number }) {
  const { t, locale } = useTranslation();
  const day = dayOf(at, locale);
  if (!day) return left > 0 ? t('aimFork.check.statusApprovedOpen', { count: left }) : t('aimFork.check.statusApproved');
  return `${t('aimFork.check.approvedOn', { date: day })}${left > 0 ? ` ${t('aimFork.check.openLeft', { count: left })}` : ''}`;
}

export const dayOf = (at: string | null | undefined, locale: string): string => {
  const time = at ? Date.parse(at) : NaN;
  return Number.isNaN(time) ? '' : new Date(time).toLocaleDateString(locale);
};
