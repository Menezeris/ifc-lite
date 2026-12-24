/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AimBridge side of the host's model messages (AIM D-236), one handler per bridge mount:
 * - `MODELS_SET`: waits for the `?models=` autoload, loads `modelsSet.ts` lazily, validates the message
 *   there and runs every change through one runner. While a change runs, MODELS_LOADED comes from its end
 *   (`onSettled`, also for an empty or unchanged list), not from the bridge's model-count latch, which
 *   the bridge holds like during the autoload.
 * - `SCANS_LOAD`, `SCAN_SHOW`, `SCAN_SAVED`: LiDAR scans beside the models (AIM D-339, `scansRunner.ts`, lazy).
 * - `HOST_ACTIONS`: the actions the host handles, for the AIM ribbon group "Models" (`aimHostActions.ts`).
 */

import type { AutoloadLatch } from './autoloadLatch.js';
import type { BridgeModelsDeps } from './AimBridgeMount.js';
import type { ModelsSetRunner } from './modelsSet.js';
import { handleEditAllowed } from './aimEditGate.js';
import { setAimEditAllowed } from './aimUiProfile';
import { announcedRegister, announcesDigitization, announcesQrLabel, announcesRecordsGallery, parseHostActions, setHostActionPost, setHostActions } from './aimHostActions.js';
import { SITE_NOTE_ACTION, useSiteNotePlace } from './siteNotePlace.js';

let modelsSet: Promise<typeof import('./modelsSet.js')> | null = null;
const loadModelsSet = () => (modelsSet ??= import('./modelsSet.js'));

let scans: Promise<typeof import('./scansRunner.js')> | null = null;

export interface ModelsSetBridge {
  autoload: AutoloadLatch;
  /** Stable forwarders to the latest federation hooks (AimBridgeMount). */
  models: BridgeModelsDeps;
  post: (msg: object) => void;
  onStart: () => void;
  onSettled: () => void;
}

export interface ModelsSetHandler {
  /** true = the message was MODELS_SET, HOST_ACTIONS or about scans and is handled. */
  handle: (data: unknown) => boolean;
  dispose: () => void;
}

const typed = (data: unknown, type: string) =>
  !!data && typeof data === 'object' && (data as { type?: unknown }).type === type && (data as { source?: unknown }).source === 'aim-bridge';

export function createModelsSetHandler(bridge: ModelsSetBridge): ModelsSetHandler {
  let runner: ModelsSetRunner | null = null;
  const { models } = bridge;
  setHostActionPost(bridge.post);

  const run = (raw: unknown) => {
    loadModelsSet().then((m) => {
      if (!m.isModelsSetMessage(raw)) {
        console.warn('[aim-bridge] MODELS_SET: invalid message', raw);
        return;
      }
      runner ??= m.createModelsSetRunner({
        ...models,
        post: bridge.post,
        onStart: bridge.onStart,
        onSettled: bridge.onSettled,
      });
      return runner.request(raw.urls);
    }).catch((err: unknown) => console.warn('[aim-bridge] MODELS_SET failed', err));
  };

  const handle = (data: unknown): boolean => {
    // AIM D-291 point 16: the Author tab and edit tools only for a model open for edits.
    if (handleEditAllowed(data)) return true;
    if (typed(data, 'HOST_ACTIONS')) {
      const actions = parseHostActions(data);
      if (actions) setHostActions(actions, announcesRecordsGallery(data), announcedRegister(data), announcesDigitization(data), announcesQrLabel(data));
      // Site notes (AIM D-272) ride the same announcement; the button starts a viewer-side place mode.
      const raw = (data as { actions?: unknown }).actions;
      useSiteNotePlace.getState().setAvailable(Array.isArray(raw) && raw.includes(SITE_NOTE_ACTION));
      return true;
    }
    if (typed(data, 'SCANS_LOAD') || typed(data, 'SCAN_SHOW') || typed(data, 'SCAN_SAVED')) {
      (scans ??= import('./scansRunner.js'))
        .then((m) => m.handleScansMessage(data as { type?: unknown }, { models, post: bridge.post }))
        .catch((err: unknown) => console.warn('[aim-bridge] scans failed', err));
      return true;
    }
    if (!typed(data, 'MODELS_SET')) return false;
    // The initial autoload owns the scene until it ends; onComplete fires at once when it already ended.
    if (bridge.autoload.active) bridge.autoload.onComplete(() => run(data));
    else run(data);
    return true;
  };

  return {
    handle,
    dispose: () => {
      setHostActionPost(null);
      setAimEditAllowed(false);
      void scans?.then((m) => m.stopScans());
    },
  };
}
