/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * `MODELS_SET {urls}` from the AIM host (AIM D-236): incremental loading instead of a remount of the
 * whole viewer on every model selection change. Lazy from AimBridge.
 *
 * - The desired list is diffed against the loaded models (`modelsSetPlan.ts`, `modelUrls.ts`).
 * - Every added model is downloaded first, all at once. When a URL is refused or a download fails, the
 *   change is dropped: the error goes the existing way (load error card, `LOAD_PROGRESS` error) and the
 *   scene stays as it was.
 * - Then removed models unload through the federation's `removeModel` (the hierarchy panel's "Remove
 *   model"): the store drops the model and the next scene reshape frees its GPU buffers. Added models
 *   are parsed one at a time in list order, through the parsed-model cache, each with `LOAD_PROGRESS`
 *   and `FIRST_GEOMETRY`. Camera, selection and panels are not touched here.
 * - One change runs at a time. A newer list replaces a queued one; the running change finishes first.
 * - `onSettled` fires after every change, also a no-op or a failed one, so the host never waits.
 *
 * Nothing from the entry chunk is imported: the federation, store and allowlist come in `deps`.
 */

import type { SOURCE } from './bridge-core.js';
import {
  AIM_CACHE_MIN_SIZE, downloadAimModel, nextFrameOrTimeout, postToHost, progressThrottle,
  type LoadPhase, type LoadProgressMessage,
} from './autoloadModels.js';
import { docFirst } from './docFirst.js';
import { fetchModelFile } from './hostFileCache.js';
import { aimModelFileName } from './modelFile.js';
import { pruneModelCache, type PruneTarget } from './cachePrune.js';
import { forgetModelUrl, loadedModelUrls, rememberModelUrl } from './modelUrls.js';
import { dedupeUrls, isNoopPlan, planModelsSet } from './modelsSetPlan.js';
import { rememberModelLabel } from './storeyTreeFlat.js';

/** Cap of the list, the same as the `?models=` autoload (`AUTOLOAD_MAX_MODELS`). */
export const MODELS_SET_MAX_URLS = 16;

export interface ModelsSetMessage {
  source: typeof SOURCE;
  type: 'MODELS_SET';
  urls: string[];
}

export function isModelsSetMessage(data: unknown): data is ModelsSetMessage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as { source?: unknown; type?: unknown; urls?: unknown };
  if (msg.source !== 'aim-bridge' || msg.type !== 'MODELS_SET') return false;
  if (!Array.isArray(msg.urls) || msg.urls.length > MODELS_SET_MAX_URLS) return false;
  return msg.urls.every((u) => typeof u === 'string');
}

export interface ModelsSetDeps {
  addModel: (file: File, options: { federatedCache: { minSize: number } }) => Promise<string | null>;
  removeModel: (modelId: string) => void;
  hasModel: (modelId: string) => boolean;
  /** Absolute URLs the viewer may fetch (same origin or the model allowlist); refused ones are left out. */
  allowUrls: (urls: string[]) => string[];
  /** Error card of the viewer; `retry` repeats the whole change. */
  fail: (err: unknown, retry: (() => void) | null) => void;
  watchProgress: (fn: (percent: number) => void) => () => void;
  /** Change started (the bridge holds its commands and its own MODELS_LOADED latch). */
  onStart: () => void;
  /** Change settled: the bridge announces MODELS_LOADED. */
  onSettled: () => void;
  fetch?: (url: string) => Promise<Response>;
  post?: (msg: LoadProgressMessage) => void;
  nextFrame?: () => Promise<void>;
  prune?: (targets: PruneTarget[]) => Promise<unknown>;
}

export interface ModelsSetRunner {
  /** Queue the desired list; resolves when the queue is empty. */
  request: (urls: string[]) => Promise<void>;
}

class RefusedUrlError extends Error {
  constructor(count: number) {
    super(`${count} model URL(s) refused (not same-origin and not on the model allowlist)`);
    this.name = 'RefusedUrlError';
  }
}

export function createModelsSetRunner(deps: ModelsSetDeps): ModelsSetRunner {
  const doFetch = deps.fetch ?? ((u: string) => fetchModelFile(u));
  const post = deps.post ?? postToHost;
  const nextFrame = deps.nextFrame ?? nextFrameOrTimeout;
  let pending: string[] | null = null;
  let running: Promise<void> | null = null;

  const reporter = (url: string, index: number, total: number) => {
    const model = aimModelFileName(new URL(url));
    return progressThrottle((phase: LoadPhase, percent: number) =>
      post({ source: 'aim-bridge', type: 'LOAD_PROGRESS', model, phase, percent, index, total }));
  };

  async function parseOne(url: string, file: File, index: number, total: number, report: (phase: LoadPhase, percent: number) => void, retry: () => void): Promise<PruneTarget | null> {
    const u = new URL(url);
    rememberModelLabel(u, aimModelFileName(u)); // register name for the tree (storeyTreeFlat.ts)
    await docFirst.settled(); // an opened drawing is drawn before the parse (AIM D-305)
    report('process', 0);
    const unwatch = deps.watchProgress((p) => report('process', p));
    try {
      const id = await deps.addModel(file, { federatedCache: { minSize: AIM_CACHE_MIN_SIZE } });
      if (!id) {
        report('error', 0); // addModel reported the error itself
        return null;
      }
      rememberModelUrl(url, id);
      await nextFrame();
      post({ source: 'aim-bridge', type: 'FIRST_GEOMETRY', model: aimModelFileName(new URL(url)), index, total });
      report('done', 100);
      return { fileName: file.name, fileSize: file.size };
    } catch (err) {
      report('error', 0);
      deps.fail(err, retry);
      return null;
    } finally {
      unwatch();
    }
  }

  async function apply(urls: string[]): Promise<void> {
    const wanted = dedupeUrls(urls);
    const allowed = deps.allowUrls(wanted);
    const retry = () => { void request(urls); };
    if (allowed.length < wanted.length) {
      deps.fail(new RefusedUrlError(wanted.length - allowed.length), null);
      return;
    }

    const loadedNow = loadedModelUrls(deps.hasModel);
    const plan = planModelsSet(loadedNow, allowed);
    if (isNoopPlan(plan)) return;

    const total = plan.add.length;
    const reports = plan.add.map((url, i) => reporter(url, i, total));
    const downloads = plan.add.map((url, i) => downloadAimModel(doFetch, new URL(url), reports[i]));
    const files = await Promise.allSettled(downloads);
    const failed = files.findIndex((r) => r.status === 'rejected');
    if (failed >= 0) {
      files.forEach((r, i) => { if (r.status === 'rejected') reports[i]('error', 0); });
      deps.fail((files[failed] as PromiseRejectedResult).reason, retry);
      return;
    }

    for (const { url, modelId } of loadedNow) {
      if (!plan.remove.includes(modelId)) continue;
      deps.removeModel(modelId);
      forgetModelUrl(url);
    }

    const loaded: PruneTarget[] = [];
    for (let i = 0; i < total; i++) {
      const file = (files[i] as PromiseFulfilledResult<File>).value;
      const target = await parseOne(plan.add[i], file, i, total, reports[i], retry);
      if (target) loaded.push(target);
    }
    if (loaded.length > 0) void (deps.prune ?? pruneModelCache)(loaded);
  }

  async function drain(): Promise<void> {
    while (pending) {
      const next = pending;
      pending = null;
      deps.onStart();
      try {
        await apply(next);
      } catch (err) {
        deps.fail(err, null);
      } finally {
        deps.onSettled();
      }
    }
    running = null;
  }

  function request(urls: string[]): Promise<void> {
    pending = urls;
    running ??= drain();
    return running;
  }

  return { request };
}
