/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Pure diff of `MODELS_SET` (AIM D-236): the host sends the full desired list of model URLs, the viewer
 * compares it with what is loaded. Added URLs load in the host's order (D-178: parsing stays one at a
 * time), removed ones unload. A reorder alone changes nothing: federated models are not re-parsed to
 * follow the list, and the same list again is a no-op.
 */

export interface LoadedModelUrl {
  url: string;
  modelId: string;
}

export interface ModelsSetPlan {
  /** Model ids to unload. */
  remove: string[];
  /** URLs to load, in the order of the desired list. */
  add: string[];
}

/** First occurrence wins; blank entries are dropped. */
export function dedupeUrls(urls: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    const url = raw.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
  }
  return out;
}

export function planModelsSet(loaded: readonly LoadedModelUrl[], desired: readonly string[]): ModelsSetPlan {
  const wanted = dedupeUrls(desired);
  const wantedSet = new Set(wanted);
  const loadedUrls = new Set(loaded.map((m) => m.url));
  return {
    remove: loaded.filter((m) => !wantedSet.has(m.url)).map((m) => m.modelId),
    add: wanted.filter((url) => !loadedUrls.has(url)),
  };
}

export function isNoopPlan(plan: ModelsSetPlan): boolean {
  return plan.remove.length === 0 && plan.add.length === 0;
}
