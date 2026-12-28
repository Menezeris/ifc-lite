/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** What a model of the drawing agent is called (AIM D-444, D-458): its discipline and the package of drawings it was made from; the package is no model. */

import type { useTranslation } from '@/i18n';
import type { CheckWaiting } from './aimModelCheckStore.js';

const DISCIPLINES = ['ARS', 'STA', 'TZB', 'VZT', 'ZTI', 'ELT', 'POZ', 'STF'] as const;

export function modelNameOf(t: ReturnType<typeof useTranslation>['t'], waiting: CheckWaiting): { discipline: string; name: string } {
  const known = DISCIPLINES.find((code) => code === waiting.discipline);
  // the package a further model lies in, whose row is called "<package> VZT"
  const own = ` ${waiting.discipline}`;
  return {
    discipline: known ? t(`aimFork.check.discipline.${known}`) : waiting.discipline,
    name: waiting.beside && waiting.package.endsWith(own) ? waiting.package.slice(0, -own.length) : waiting.package,
  };
}

/** "Architecture Building A" in one line of text. */
export const modelTitle = (t: ReturnType<typeof useTranslation>['t'], waiting: CheckWaiting): string => Object.values(modelNameOf(t, waiting)).join(' ');
