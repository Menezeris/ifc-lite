/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Everything the upstream HierarchyPanel takes from the AIM layer, behind one
 * import line: tree decorations (D-077) and the rows of provisions (D-444). AIM LAYERS moved to its own panel (D-104).
 * HierarchyPanel sits at its module-size budget, so its AIM-FORK wiring has
 * to stay as short as possible (docs/FORK_MAINTENANCE.md).
 */

import { useCallback } from 'react';
import type { TreeNode } from '@/components/viewer/hierarchy/types';
import { useAimDecorationsStore } from './aimDecorationsStore';
import { guidForEntity } from './bridge-core';
import type { AimTreeDecoration } from './bridge-protocol';

export { provisionAppearance, revealProvisionRow } from './provisions.js';

/** Row -> GlobalId (O(1)) -> badge, only once the host sent decorations. */
export function useAimDecorationFor(models: Parameters<typeof guidForEntity>[0]): (node: TreeNode) => AimTreeDecoration | undefined {
  const decorations = useAimDecorationsStore((s) => s.decorations);
  const has = useAimDecorationsStore((s) => s.hasDecorations);
  return useCallback((node) => {
    if (!has) return undefined;
    if (node.type !== 'element' && node.type !== 'IfcSpace' && node.type !== 'group-member') return undefined;
    const modelId = node.modelIds[0];
    const expressId = node.expressIds[0];
    if (!modelId || modelId === 'legacy' || expressId === undefined) return undefined;
    const guid = guidForEntity(models, { modelId, expressId });
    return guid ? decorations[guid] : undefined;
  }, [has, decorations, models]);
}
