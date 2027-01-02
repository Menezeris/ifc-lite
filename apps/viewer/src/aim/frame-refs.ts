/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Priblíženie kamery na prvky z FOCUS / SELECT (AIM D-102). Miestnosť
 * (IfcSpace) a zóna sú predvolene skryté, takže `flyTo` nemalo čo zarámovať
 * a kamera ostala stáť, kým agent tvrdil opak. Skrytú triedu cieľa preto
 * najprv zapne (ako hľadanie a strom viewera), počká, kým má cieľ v scéne
 * geometriu, a až potom priblíži; bez geometrie zapíše problém pre `APPLIED`.
 */

import type { BimContext, EntityRef } from '@ifc-lite/sdk';
import { useViewerStore } from '../store/index.js';
import { toGlobalIdFromModels } from '../store/globalId.js';
import { groupTypesToReveal } from './frame-gates.js';
import { revealTypes } from './provisions.js';

/** Čaká na geometriu cieľa po zapnutí triedy (scéna sa prekreslí až v ďalších snímkach). */
const WAIT_MS = 1500;
const POLL_MS = 50;
/** Animácia priblíženia (`frameBounds` 300 ms) + snímka: `APPLIED` tak nesie konečnú polohu kamery. */
const FLY_MS = 350;

/** Only what the scene can draw now: `resolvePresentationIds` would keep the ids of a hidden class, so nobody waited (D-323). */
function renderableIds(refs: readonly EntityRef[]): number[] {
  const state = useViewerStore.getState();
  const picked = refs.map((r) => toGlobalIdFromModels(state.models, r.modelId, r.expressId));
  const resolve = state.cameraCallbacks?.resolveHighlightIds;
  return resolve ? resolve(picked) : picked;
}

/** Zapne skryté triedy (miestnosti, zóny) prvkov, aby boli v scéne (D-102; z Lens a SHOW D-119). */
export function revealGatesForRefs(refs: Iterable<EntityRef>): void {
  revealTypes([...new Set(typesOf(refs))]);
}

/** The same for a group that is shown alone: a storey does not switch on the volumes of its rooms (AIM D-515). */
export function revealGatesForGroup(refs: Iterable<EntityRef>): void {
  revealTypes([...new Set(groupTypesToReveal(typesOf(refs)))]);
}

function typesOf(refs: Iterable<EntityRef>): string[] {
  const state = useViewerStore.getState();
  const types: string[] = [];
  for (const r of refs) {
    const store = state.models.get(r.modelId)?.ifcDataStore ?? state.ifcDataStore;
    const type = store?.entities?.getTypeName?.(r.expressId);
    if (type) types.push(type);
  }
  return types;
}

export async function frameRefs(
  bim: BimContext,
  refs: readonly EntityRef[],
  label: string,
  noteIssue: (text: string) => void,
  sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  group = false,
): Promise<void> {
  if (group) revealGatesForGroup(refs);
  else revealGatesForRefs(refs);
  const state = useViewerStore.getState();
  // Bez prepínača ide priblíženie hneď; po zapnutí triedy až keď má cieľ v scéne geometriu.
  const resolvable = Boolean(state.cameraCallbacks?.resolveHighlightIds);
  for (let waited = 0; resolvable && renderableIds(refs).length === 0; waited += POLL_MS) {
    if (waited >= WAIT_MS) {
      noteIssue(`${label}: kamera sa nepohla, prvok nemá vo vieweri viditeľnú geometriu`);
      return;
    }
    await sleep(POLL_MS);
  }
  bim.viewer.flyTo([...refs]);
  await sleep(FLY_MS);
}
