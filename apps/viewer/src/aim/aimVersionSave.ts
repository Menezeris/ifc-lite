/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-394 (Samuel 26 Dec): the edits of an unlocked delivered model go to the host as the next version of that model.
 * The host names in `EDIT_ALLOWED {versions}` the addresses of the models whose edits the person may save; the button
 * (`AimSaveVersionButton.tsx`) shows only when one of them has edits. The changed file is built by upstream's export of
 * changed models and sent as `MODEL_VERSION {url, changes, file}`; asking for a note, the upload and the confirm are the
 * host's. The edits stay in the viewer, so nothing is lost when the person does not go on.
 */

import { create } from 'zustand';
import type { ChangedModelsResult } from '@/lib/export/model-changes';
import { hostFileIdentity } from './hostFiles.js';
import type { LoadedModelUrl } from './modelsSetPlan.js';

const MAX_VERSIONS = 64;

interface VersionSaveState {
  /** Addresses (as `fileOf` gives them) of the models whose edits may be saved as a version. */
  versions: ReadonlySet<string>;
}

export const useAimVersionSave = create<VersionSaveState>(() => ({ versions: new Set() }));

/** The file of a model address: neither the token, renewed while the page is open, nor the label belongs to it. */
const fileOf = (url: string): string => hostFileIdentity(url).split('#')[0];

/** The `versions` of an EDIT_ALLOWED message; an older host sends none. */
export function setSavableVersions(raw: unknown): void {
  const urls = Array.isArray(raw) ? raw.slice(0, MAX_VERSIONS).filter((u): u is string => typeof u === 'string') : [];
  const versions = new Set(urls.map(fileOf));
  const before = useAimVersionSave.getState().versions;
  if (versions.size === before.size && [...versions].every((v) => before.has(v))) return;
  useAimVersionSave.setState({ versions });
}

export interface SavableModel {
  modelId: string;
  url: string;
  name: string;
  changes: number;
}

/** The models with edits that may become a version, in the order of the scene. */
export function savableModels(
  changed: ChangedModelsResult,
  loaded: readonly LoadedModelUrl[],
  versions: ReadonlySet<string>,
): SavableModel[] {
  return changed.models.flatMap((model) => {
    const url = loaded.find((l) => l.modelId === model.id)?.url;
    return url && versions.has(fileOf(url))
      ? [{ modelId: model.id, url, name: model.name, changes: model.changeCount }]
      : [];
  });
}
