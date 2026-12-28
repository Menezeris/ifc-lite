/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The host follows what is visible in 3D (AIM D-424): its table shows only those rows, over the whole
 * project instead of the open model alone. While `VISIBLE_WATCH {active: true}` holds, the viewer answers
 * `VISIBLE_ELEMENTS {guids, models}` at once and after every change of what is visible.
 *
 * The visible set is the one Lists and the basket use (`basketVisibleSet.ts`). An assembly has no mesh of
 * its own (a curtain wall, a stair), so the wholes of the visible parts are named too. `ownIsolation` =
 * the isolation in the scene was made by the host from its own table: it must not filter that table again.
 */

import { isSpatialStructureTypeName, RelationshipType } from '@ifc-lite/data';
import type { EntityRef } from '../store/index.js';

export interface VisibleWatchMessage { active: boolean; ownIsolation: boolean }

/** The host's message, or null when its shape is wrong. */
export function readVisibleWatch(data: unknown): VisibleWatchMessage | null {
  const msg = data as { active?: unknown; ownIsolation?: unknown } | null;
  if (typeof msg?.active !== 'boolean' || !['undefined', 'boolean'].includes(typeof msg.ownIsolation)) return null;
  return { active: msg.active, ownIsolation: msg.ownIsolation === true };
}

/** Minimal view of a loaded model (FederatedModel satisfies it). */
export interface VisibleModel {
  ifcDataStore?: {
    entities: { getGlobalId(expressId: number): string; getTypeName(expressId: number): string };
    relationships?: { getRelated(id: number, type: RelationshipType, direction: 'forward' | 'inverse'): number[] };
  } | null;
}

/** GlobalIds of the visible elements and of the wholes they are parts of, each once. */
export function visibleGuids(models: ReadonlyMap<string, VisibleModel>, refs: readonly EntityRef[]): string[] {
  const guids = new Set<string>();
  const wholes = new Map<string, Set<number>>();
  for (const ref of refs) {
    const store = models.get(ref.modelId)?.ifcDataStore;
    if (!store) continue;
    const guid = store.entities.getGlobalId(ref.expressId);
    if (guid) guids.add(guid);
    let seen = wholes.get(ref.modelId);
    if (!seen) wholes.set(ref.modelId, (seen = new Set()));
    let id: number | undefined = ref.expressId;
    while ((id = store.relationships?.getRelated(id, RelationshipType.Aggregates, 'inverse')[0]) !== undefined) {
      // `seen` also ends a cycle in a broken file.
      if (seen.has(id) || isSpatialStructureTypeName(store.entities.getTypeName(id))) break;
      seen.add(id);
      const whole = store.entities.getGlobalId(id);
      if (whole) guids.add(whole);
    }
  }
  return [...guids];
}

export interface VisibleWatchDeps<S> {
  getState: () => S;
  subscribe: (fn: () => void) => () => void;
  /** Geometry still streams in: the set grows with every batch, so the answer waits for the end. */
  busy: (state: S) => boolean;
  /** Changes when the visible set may have changed; cheap next to reading the set. */
  fingerprint: (state: S) => string;
  read: (state: S, ownIsolation: boolean) => { guids: string[]; models: number };
  post: (answer: { guids: string[]; models: number }) => void;
  /** Runs `fn` once after a moment; returns its cancel. */
  later: (fn: () => void) => () => void;
}

export interface VisibleWatch {
  set: (message: VisibleWatchMessage) => void;
  stop: () => void;
}

export function createVisibleWatch<S>(deps: VisibleWatchDeps<S>): VisibleWatch {
  let current: VisibleWatchMessage | null = null;
  let unsubscribe: (() => void) | null = null;
  let cancel: (() => void) | null = null;
  let told: string | null = null;

  const tell = () => {
    cancel = null;
    if (!current) return;
    const state = deps.getState();
    if (deps.busy(state)) return; // the end of the stream is a store change too
    const key = `${current.ownIsolation}:${deps.fingerprint(state)}`;
    if (key === told) return;
    told = key;
    deps.post(deps.read(state, current.ownIsolation));
  };
  const schedule = () => { cancel ??= deps.later(tell); };
  const stop = () => {
    current = null;
    told = null;
    unsubscribe?.();
    cancel?.();
    unsubscribe = cancel = null;
  };

  return {
    set: (message) => {
      if (!message.active) return stop();
      // Asked again with the same setting = the host lost the answer (it was reloaded): tell it once more.
      if (current?.ownIsolation === message.ownIsolation) told = null;
      current = message;
      unsubscribe ??= deps.subscribe(schedule);
      schedule();
    },
    stop,
  };
}
