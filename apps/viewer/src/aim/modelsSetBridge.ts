/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AimBridge side of the host's model messages (AIM D-236), one handler per bridge mount:
 * - `MODELS_SET`: waits for the `?models=` autoload, loads `modelsSet.ts` lazily, validates the message
 *   there and runs every change through one runner. While a change runs, MODELS_LOADED comes from its end
 *   (`onSettled`, also for an empty or unchanged list), not from the bridge's model-count latch, which
 *   the bridge holds like during the autoload.
 * - `SCANS_LOAD`, `SCAN_SHOW`, `SCAN_SAVED`: LiDAR scans beside the models (AIM D-345, `scansRunner.ts`, lazy).
 * - `VISIBLE_WATCH`: the host follows what is visible in 3D (AIM D-424, `visibleWatch.ts`, loaded lazily).
 * - `HOST_ACTIONS`: the actions the host handles, for the AIM ribbon group "Models" (`aimHostActions.ts`).
 */

import type { AutoloadLatch } from './autoloadLatch.js';
import type { BridgeModelsDeps } from './AimBridgeMount.js';
import type { ModelsSetRunner } from './modelsSet.js';
import { handleEditAllowed } from './aimEditGate.js';
import { setSavableVersions } from './aimVersionSave.js';
import { isAimEditAllowed, setAimEditAllowed } from './aimUiProfile';
import { foldPropertiesOfHost } from './ownProperties.js';
import { announcedRegister, announcesDigitization, announcesElementHistory, announcesModelCheck, announcesProperties, announcesTree, announcesQrLabel, announcesQuickRecord, announcesRecordsGallery, parseHostActions, setHostActionPost, setHostActions } from './aimHostActions.js';
import { announceModelCheck } from './aimModelCheckStore.js';
import { handleSiteNotePick } from './siteNotePlace.js';

let modelsSet: Promise<typeof import('./modelsSet.js')> | null = null;
const loadModelsSet = () => (modelsSet ??= import('./modelsSet.js'));

let scans: Promise<typeof import('./scansRunner.js')> | null = null;
let elementTool: Promise<typeof import('./elementTool.js')> | null = null;
const loadElementTool = () => (elementTool ??= import('./elementTool.js'));
let visible: Promise<typeof import('./visibleWatchBridge.js')> | null = null;
const loadVisible = () => (visible ??= import('./visibleWatchBridge.js'));

export interface ModelsSetBridge {
  autoload: AutoloadLatch;
  /** Stable forwarders to the latest federation hooks (AimBridgeMount). */
  models: BridgeModelsDeps;
  post: (msg: object) => void;
  onStart: () => void;
  onSettled: () => void;
}

export interface ModelsSetHandler {
  /** true = the message was one of the above and is handled. */
  handle: (data: unknown) => boolean;
  dispose: () => void;
}

const typed = (data: unknown, type: string) =>
  !!data && typeof data === 'object' && (data as { type?: unknown }).type === type && (data as { source?: unknown }).source === 'aim-bridge';

export function createModelsSetHandler(bridge: ModelsSetBridge): ModelsSetHandler {
  let runner: ModelsSetRunner | null = null;
  const { models } = bridge;
  setHostActionPost(bridge.post);
  const unfold = foldPropertiesOfHost(); // AIM D-497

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
    if (handleEditAllowed(data)) {
      // AIM D-497: the host's Properties show what was changed here and not saved yet
      if (isAimEditAllowed()) void loadElementTool().then((m) => m.watchEdits(bridge.post)).catch((err: unknown) => console.warn('[aim-bridge] edits failed', err));
      return true;
    }
    if (typed(data, 'ELEMENT_TOOL')) {
      void loadElementTool().then((m) => m.runElementTool(data, bridge.post)).catch((err: unknown) => console.warn('[aim-bridge] ELEMENT_TOOL failed', err));
      return true;
    }
    // AIM D-404: the Quick record asks for the exact place of a record.
    if (handleSiteNotePick(data)) return true;
    if (typed(data, 'HOST_ACTIONS')) {
      const actions = parseHostActions(data);
      if (actions) setHostActions(actions, announcesRecordsGallery(data), announcedRegister(data), announcesDigitization(data), announcesQrLabel(data), announcesElementHistory(data), announcesQuickRecord(data), announcesProperties(data), announcesTree(data));
      announceModelCheck(announcesModelCheck(data)); // AIM D-405
      return true;
    }
    if (typed(data, 'VISIBLE_WATCH')) {
      void loadVisible().then((m) => m.runVisibleWatch(data, bridge.post)).catch((err: unknown) => console.warn('[aim-bridge] VISIBLE_WATCH failed', err));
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
      unfold();
      setHostActionPost(null);
      void visible?.then((m) => m.stopVisibleWatch());
      announceModelCheck(false);
      setAimEditAllowed(false);
      void elementTool?.then((m) => m.stopElementTool());
      void scans?.then((m) => m.stopScans());
      setSavableVersions([]);
    },
  };
}
