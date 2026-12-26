/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** AIM D-394: builds the changed IFC of one model and hands it to the host. Lazy from `AimSaveVersionButton.tsx`. */

import { useViewerStore } from '@/store';
import { defaultBuildArtifactsDeps } from '@/lib/export/changed-model-export';
import { buildChangedArtifacts, type BuildArtifactsDeps, type ChangesExportState } from '@/lib/export/model-changes';
import { SOURCE } from './bridge-core.js';
import type { SavableModel } from './aimVersionSave.js';

export interface ModelVersionMessage {
  source: typeof SOURCE;
  type: 'MODEL_VERSION';
  url: string;
  changes: number;
  file: Blob;
}

/** The message with the changed file; throws with the reason when the model has no plain IFC to write. */
export async function modelVersionMessage(
  model: SavableModel,
  state: ChangesExportState,
  deps: BuildArtifactsDeps = defaultBuildArtifactsDeps,
): Promise<ModelVersionMessage> {
  const one = state.models.get(model.modelId);
  const { files, skipped } = await buildChangedArtifacts({ ...state, models: new Map(one ? [[model.modelId, one]] : []) }, deps);
  const file = files[0];
  if (!file) throw new Error(skipped[0]?.reason ?? 'no changes');
  // A zip carries added pictures beside the model; an import takes one IFC file.
  if (file.ext !== 'ifc') throw new Error(`.${file.ext}`);
  return {
    source: SOURCE,
    type: 'MODEL_VERSION',
    url: model.url,
    changes: file.changeCount,
    file: new Blob([file.content as BlobPart], { type: 'application/x-step' }),
  };
}

export async function sendModelVersion(model: SavableModel, post: (msg: object) => void): Promise<void> {
  post(await modelVersionMessage(model, useViewerStore.getState()));
}
