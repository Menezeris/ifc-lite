/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The place of the layer Reality in the right column (AIM D-413). The start of the viewer has this file, so the column itself comes on first use. */

import { lazy, Suspense, type ReactNode } from 'react';
import { realityShown, useReality } from './realityLayerStore.js';

const AimRealityColumn = lazy(() => import('./AimRealityColumn.js').then((m) => ({ default: m.AimRealityColumn })));

export function AimRealitySlot({ children }: { children: ReactNode }) {
  const open = useReality((s) => s.on && s.docId !== null && realityShown(s.layers[s.docId]));
  return open ? <Suspense fallback={null}><AimRealityColumn>{children}</AimRealityColumn></Suspense> : children;
}
