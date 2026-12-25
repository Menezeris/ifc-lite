/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Name of an IFC class for a person (AIM, laptop 24 Dec): translated where the catalogue has it, else split into words. */

import type { TranslationKey } from '@/i18n';
import { aimForkWallsEn } from '@/i18n/catalogues/aim-fork-walls.en';

export function ifcClassName(ifcType: string | null | undefined, t?: (key: TranslationKey) => string): string {
  if (!ifcType) return '';
  const key = `aimFork.class.${ifcType}`;
  if (t && key in aimForkWallsEn) return t(key as TranslationKey);
  return ifcType.replace(/^Ifc/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
}
