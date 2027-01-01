/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The viewer's own Properties only where the host has none (AIM D-497); the slot then serves the check and the layer Reality. */

import type { ReactNode } from 'react';
import { useAimHostActions } from './aimHostActions.js';

export function AimHostPropertiesGate({ children }: { children: ReactNode }) {
  return useAimHostActions((s) => s.hostProperties) ? null : children;
}
