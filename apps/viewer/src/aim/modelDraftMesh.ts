/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The see-through bodies of the drafts in the scene (AIM D-480), so walls in front of them hide them as they will hide the element. */

import type { MeshData } from '@ifc-lite/geometry';
import { prismGhostMesh } from '@/lib/commands/modeling/ghost-shapes.js';
import type { Workplane } from '@/lib/commands/modeling/types.js';
import { type DraftPart, type ModelDraft, ringOf, toWorld, type World } from './modelDraft.js';

/** Own band of ids: above every real federated id (2e9), below the previews of the modelling commands. */
const DRAFT_GHOST_BASE = 0x7e000000;

type Rgba = [number, number, number, number];
const BODY: Record<'open' | 'agreed' | 'removes', Rgba> = { open: [0.15, 0.39, 0.92, 0.45], agreed: [0.09, 0.64, 0.29, 0.45], removes: [0.86, 0.15, 0.15, 0.45] };

/** Colour of the lines on the overlay, the same meaning as the body. */
export const LINE = { open: '#2563eb', agreed: '#16a34a', removes: '#dc2626' } as const;
export const toneOf = (draft: Pick<ModelDraft, 'status'>, part: Pick<DraftPart, 'removes'>): keyof typeof LINE =>
  part.removes ? 'removes' : draft.status === 'approved' || draft.status === 'building' || draft.status === 'done' ? 'agreed' : 'open';

/** `prismGhostMesh` needs only the way from the plan to the scene and the direction up. */
const plan = (offset: World) => ({
  localToRender: (p: [number, number, number]) => { const q = toWorld(p, offset); return [q.x, q.y, q.z]; },
  plane: { normal: [0, 1, 0] },
}) as unknown as Workplane;

export function draftMeshes(shown: ReadonlyArray<{ draft: ModelDraft; parts: readonly DraftPart[]; offset: World }>): MeshData[] {
  let next = DRAFT_GHOST_BASE;
  return shown.flatMap(({ draft, parts, offset }) => parts.flatMap((part) => {
    const mesh = prismGhostMesh(plan(offset), ringOf(part), part.at[2], part.at[2] + part.height, next++);
    return mesh ? [{ ...mesh, color: [...BODY[toneOf(draft, part)]] as Rgba }] : [];
  }));
}
