/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The height of a storey in the model tree (AIM D-303, step 2): in a light IFC built from drawings the height is a
 * button that changes it in the AIM project. Any other model keeps the upstream label (`children`). The editor and the
 * project's storeys load lazily, only when such a model is in the scene.
 */

import { lazy, Suspense, type ReactNode } from 'react';
import { useViewerStore } from '@/store';
import { guidForEntity } from './bridge-core.js';
import { isAimEmbedded } from './aimEmbedded.js';
import { modelLabel } from './storeyTreeFlat.js';

const Editor = lazy(() => import('./AimStoreyElevationEditor'));

/** The label AIM gives a light IFC built from drawings (`#label=PASSPORT 02`). */
export const isPassportLabel = (label: string): boolean => /^PASSPORT(?:[\s_-]|$)/iu.test(label);

interface StoreyNode {
  name: string;
  modelIds: string[];
  expressIds: number[];
}

export function AimStoreyElevation({ node, label, children }: { node: StoreyNode; label: string; children: ReactNode }) {
  const modelId = node.modelIds.length === 1 ? node.modelIds[0] : null;
  const guid = useViewerStore((s) => {
    const model = modelId ? s.models.get(modelId) : undefined;
    if (!modelId || !model || !isAimEmbedded() || !isPassportLabel(modelLabel(model.name))) return null;
    return guidForEntity(s.models, { modelId, expressId: node.expressIds[0] }) ?? null;
  });
  if (!guid) return children;
  return (
    <Suspense fallback={children}>
      <Editor guid={guid} name={node.name} label={label} fallback={children} />
    </Suspense>
  );
}
