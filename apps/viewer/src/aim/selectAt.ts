/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * SELECT { at } (AIM D-422): picks the element by its place on the screen. Candidates come from the same pick pass as
 * a click, over the whole 3D view, so an element that is hidden, cut away by a section or covered by another one is
 * never chosen. The position is the middle of the element's bounds on the screen.
 */

import type { EntityRef } from '@ifc-lite/sdk';
import { getAgentViewportHost, type AgentViewportHost } from '../lib/agent-bridge/viewport-host.js';
import { useViewerStore } from '../store/index.js';
import { fromGlobalIdFromModels } from '../store/globalId.js';
import { countTypes, orderByPlace, typeMatches, type ScreenPoint, type SelectAt } from './selectAtPlan.js';

/** The element at the asked place, or the reason why there is none (goes to `APPLIED` as an issue). */
export async function findAt(at: SelectAt, host: AgentViewportHost | undefined = getAgentViewportHost()): Promise<{ ref: EntityRef } | { issue: string }> {
  const width = host?.canvas.clientWidth ?? 0;
  const height = host?.canvas.clientHeight ?? 0;
  if (!host || width === 0 || height === 0) return { issue: 'SELECT at: 3D pohľad nie je zobrazený' };
  const options = host.getPickOptions();
  if (options.isStreaming) return { issue: 'SELECT at: model sa ešte načítava, skús znova' };

  const models = useViewerStore.getState().models;
  const seen = [...(await host.renderer.pickRect(0, 0, width, height, options))].flatMap((id) => {
    const ref = fromGlobalIdFromModels(models, id);
    const type = ref && models.get(ref.modelId)?.ifcDataStore?.entities?.getTypeName?.(ref.expressId);
    return ref && type ? [{ id, ref, type }] : [];
  });
  if (seen.length === 0) return { issue: 'SELECT at: v pohľade nie je vidieť žiadny prvok' };

  const fitting = seen.filter((s) => typeMatches(s.type, at.types));
  if (fitting.length === 0) {
    return { issue: `SELECT at: v pohľade nie je vidieť ${at.types.join(', ')} (mimo obrazu, skryté alebo zakryté); vidieť: ${countTypes(seen.map((s) => s.type))}` };
  }
  const scene = host.renderer.getScene();
  const camera = host.renderer.getCamera();
  const points = fitting.flatMap(({ id }): ScreenPoint[] => {
    const b = scene.getEntityBoundingBox(id) ?? scene.getInstancedEntityBounds(id);
    const p = b && camera.projectToScreen({ x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, z: (b.min.z + b.max.z) / 2 }, width, height);
    return p ? [{ id, x: p.x, y: p.y }] : [];
  });
  const chosen = orderByPlace(points, at.place, width, height)[at.nth - 1];
  if (!chosen) return { issue: `SELECT at: v pohľade je vidieť len ${points.length} vyhovujúcich prvkov, žiadaný je ${at.nth}.` };
  return { ref: fitting.find((f) => f.id === chosen.id)!.ref };
}
