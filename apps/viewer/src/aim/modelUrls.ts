/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Which host URL each loaded model came from (AIM D-236). Filled by the `?models=` autoload and by
 * `MODELS_SET`; `MODELS_SET` diffs the host's next list against it. Two revisions of one model share the
 * file name (`ASR.ifc`), so the URL, not the name, is the identity. A model removed in the viewer
 * itself (hierarchy panel) drops out on the next read.
 */

import type { LoadedModelUrl } from './modelsSetPlan.js';

const modelIdByUrl = new Map<string, string>();
let heard: (() => void) | null = null;

/** The URL is remembered after the model is in the store, so who looks for a model by its URL hears of it here (AIM D-458). */
export function onModelUrl(listener: (() => void) | null): void {
  heard = listener;
}

export function rememberModelUrl(url: string, modelId: string): void {
  modelIdByUrl.set(url, modelId);
  heard?.();
}

export function forgetModelUrl(url: string): void {
  modelIdByUrl.delete(url);
}

/** Loaded models in load order; entries whose model is gone are dropped here. */
export function loadedModelUrls(hasModel: (modelId: string) => boolean): LoadedModelUrl[] {
  const loaded: LoadedModelUrl[] = [];
  for (const [url, modelId] of modelIdByUrl) {
    if (hasModel(modelId)) loaded.push({ url, modelId });
    else modelIdByUrl.delete(url);
  }
  return loaded;
}
