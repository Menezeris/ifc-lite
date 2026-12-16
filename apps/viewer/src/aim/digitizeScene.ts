/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Výber medzi výkresom a 3D pri Digitalizácii (AIM D-292 F2): potvrdená miestnosť alebo prvok na výkrese vyberie
 * ten istý prvok v rozpracovanom modeli (GlobalId uzla AIM = GlobalId v light IFC), a výber v 3D povie výkresu,
 * ktorý uzol zvýrazniť. Iba akcie store (ako `selectGuidsIn3d` v docEntitiesScene), bez `aimMultiSelect`.
 */

import { useViewerStore } from '@/store';
import { toGlobalIdFromModels } from '@/store/globalId';
import { guidForEntity, resolveGuids } from './bridge-protocol.js';

/** Vyberie prvok podľa GlobalId v 3D; false, ak ho načítaný model ešte nemá (model sa práve prestavuje). */
export function selectGuidIn3d(guid: string): boolean {
  const state = useViewerStore.getState();
  const refs = resolveGuids(state.models, [guid]);
  if (!refs.length) return false;
  state.clearSelection();
  state.addEntitiesToSelection(refs);
  state.setSelectedEntityIds(refs.map((r) => toGlobalIdFromModels(state.models, r.modelId, r.expressId)));
  return true;
}

/** GlobalId prvku vybraného v 3D, alebo null. */
export function selectedGuid(): string | null {
  const state = useViewerStore.getState();
  return state.selectedEntity ? guidForEntity(state.models, state.selectedEntity) ?? null : null;
}
