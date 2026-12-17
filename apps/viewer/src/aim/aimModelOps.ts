/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Live operations on AIM's own models (AIM D-296). The AI connector (and later Tvorba) models with ifc-lite SDK
 * operations; AIM runs each on its headless engine, logs it and tells the host, which posts
 * `AIM_MODEL_OPS {model, steps, highlight, by, seq, replay}` here. The steps run with the very same SDK calls
 * (`bim.store.add*`, `bim.mutate.*`, `bim.store.removeEntity`), so the scene changes in place: no model reload.
 *
 * - Entities are named by GlobalId; a created element carries the server's GlobalId, so a replay makes the same one.
 * - The steps are AIM's history, not the person's edits: they leave the local undo stack untouched (the person's
 *   Ctrl+Z must not take back what the AI or a colleague did; AIM undoes through its log).
 * - `replay` = the model just loaded and gets its whole log; nothing flashes then.
 */

import type { BimContext, EntityRef } from '@ifc-lite/sdk';

// Loaded lazily by AimBridge on the first message: it imports nothing the entry imports (the bridge passes the
// store, the GlobalId lookup and the bridge source in), so the entry bundle does not grow.

export const AIM_MODEL_OPS = 'AIM_MODEL_OPS' as const;

type Vec3 = [number, number, number];
export type ModelOpStep =
  | { kind: 'add'; element: 'beam' | 'column' | 'wall' | 'slab'; guid: string; storey: string; params: Record<string, unknown> }
  | { kind: 'set_attribute'; guid: string; name: string; value: string }
  | { kind: 'set_property'; guid: string; pset: string; name: string; value: string | number | boolean }
  | { kind: 'delete_property'; guid: string; pset: string; name: string }
  | { kind: 'remove'; guid: string }
  | { kind: 'reload' };

export interface AimModelOpsMessage {
  source: string;
  type: typeof AIM_MODEL_OPS;
  model: string;
  steps: ModelOpStep[];
  highlight: string[];
  by: string | null;
  seq: number;
  replay?: boolean;
}

const STEP_KINDS = new Set(['add', 'set_attribute', 'set_property', 'delete_property', 'remove']);
const MAX_STEPS = 5000;

export function isAimModelOpsMessage(data: unknown, source: string): data is AimModelOpsMessage {
  if (!data || typeof data !== 'object') return false;
  const m = data as Partial<AimModelOpsMessage>;
  return m.source === source && m.type === AIM_MODEL_OPS && typeof m.model === 'string'
    && Array.isArray(m.steps) && m.steps.length <= MAX_STEPS && Array.isArray(m.highlight)
    && m.steps.every((s) => !!s && typeof s === 'object' && STEP_KINDS.has((s as { kind?: string }).kind ?? ''));
}

/** What a step runs against: the viewer's SDK and a GlobalId lookup over the loaded models. */
export interface StepTarget {
  bim: Pick<BimContext, 'store' | 'mutate'>;
  /** A live entity of the scene by GlobalId (a file entity), null when absent. */
  resolve(guid: string): EntityRef | null;
}

/**
 * GlobalId -> ref of elements created by steps, per host model code (the parsed index of the file does not know
 * them). A replay starts the model's map again: the scene was loaded anew.
 */
const created = new Map<string, Map<string, EntityRef>>();
const removed = new Set<string>();

function createdOf(model: string): Map<string, EntityRef> {
  let m = created.get(model);
  if (!m) {
    m = new Map();
    created.set(model, m);
  }
  return m;
}

function find(model: string, guid: string, target: StepTarget): EntityRef | null {
  const own = createdOf(model).get(guid);
  if (own) return own;
  if (removed.has(`${model}/${guid}`)) return null;
  return target.resolve(guid);
}

function need(model: string, guid: string, target: StepTarget): EntityRef {
  const ref = find(model, guid, target);
  if (!ref) throw new Error(`element ${guid} is not in the scene`);
  return ref;
}

/** Runs one step; answers the refs to flash. */
export function runStep(model: string, step: ModelOpStep, target: StepTarget): EntityRef[] {
  const { bim } = target;
  switch (step.kind) {
    case 'add': {
      const storey = need(model, step.storey, target);
      const params = { ...step.params, GlobalId: step.guid } as never;
      const out = step.element === 'beam' ? bim.store.addBeam(storey.modelId, storey.expressId, params)
        : step.element === 'column' ? bim.store.addColumn(storey.modelId, storey.expressId, params)
          : step.element === 'slab' ? bim.store.addSlab(storey.modelId, storey.expressId, params)
            : bim.store.addWall(storey.modelId, storey.expressId, params);
      const ref = ('expressId' in (out as object) ? out : (out as unknown as { wall: EntityRef }).wall) as EntityRef;
      createdOf(model).set(step.guid, ref);
      removed.delete(`${model}/${step.guid}`);
      return [ref];
    }
    case 'set_attribute': {
      const ref = need(model, step.guid, target);
      bim.mutate.setAttribute(ref, step.name, step.value);
      return [ref];
    }
    case 'set_property': {
      const ref = need(model, step.guid, target);
      bim.mutate.setProperty(ref, step.pset, step.name, step.value);
      return [ref];
    }
    case 'delete_property': {
      const ref = need(model, step.guid, target);
      bim.mutate.deleteProperty(ref, step.pset, step.name);
      return [];
    }
    case 'remove': {
      const ref = need(model, step.guid, target);
      bim.store.removeEntity(ref);
      createdOf(model).delete(step.guid);
      removed.add(`${model}/${step.guid}`);
      return [];
    }
    case 'reload':
      return [];
  }
}

/** The viewer store, as far as the local undo stacks go (passed in by the bridge). */
export interface UndoStore {
  getState(): { undoStacks?: Map<string, unknown[]> };
  setState(patch: { undoStacks: Map<string, unknown[]> }): void;
}

/** Lengths of the local undo stacks, to take back what the steps pushed there. */
function undoLengths(store: UndoStore | undefined): Map<string, number> {
  const stacks = store?.getState().undoStacks;
  return new Map([...(stacks ?? new Map<string, unknown[]>()).entries()].map(([k, v]) => [k, v.length]));
}
function dropUndoSince(store: UndoStore | undefined, before: Map<string, number>): void {
  const stacks = store?.getState().undoStacks;
  if (!store || !stacks) return;
  let changed = false;
  const next = new Map<string, unknown[]>();
  for (const [k, v] of stacks) {
    const keep = before.get(k) ?? 0;
    if (v.length > keep) changed = true;
    next.set(k, v.length > keep ? v.slice(0, keep) : v);
  }
  if (changed) store.setState({ undoStacks: next });
}

export interface ApplyOutcome {
  applied: number;
  failed: Array<{ index: number; reason: string }>;
  flash: EntityRef[];
}

/** Runs a message's steps in order; a step that fails is reported and the rest still run (the server checked them). */
export function applyModelOps(msg: AimModelOpsMessage, target: StepTarget, store?: UndoStore): ApplyOutcome {
  if (msg.replay) {
    created.delete(msg.model);
    for (const key of [...removed]) if (key.startsWith(`${msg.model}/`)) removed.delete(key);
  }
  const before = undoLengths(store);
  const failed: ApplyOutcome['failed'] = [];
  const wanted = new Set(msg.replay ? [] : msg.highlight);
  const flash = new Map<string, EntityRef>();
  msg.steps.forEach((step, index) => {
    try {
      const refs = runStep(msg.model, step, target);
      if ('guid' in step && wanted.has(step.guid)) for (const ref of refs) flash.set(`${ref.modelId}:${ref.expressId}`, ref);
    } catch (err) {
      failed.push({ index, reason: err instanceof Error ? err.message : String(err) });
    }
  });
  dropUndoSince(store, before);
  return { applied: msg.steps.length - failed.length, failed, flash: [...flash.values()] };
}

const FLASH_COLOR = '#ff8a00';
const FLASH_MS = 1600;

/** Bridge entry: true when the message was live model operations (handled). */
export function handleModelOps(
  data: unknown,
  bim: BimContext,
  env: { source: string; resolve: (guid: string) => EntityRef | null; store: UndoStore },
): boolean {
  if (!isAimModelOpsMessage(data, env.source)) return false;
  const out = applyModelOps(data, { bim, resolve: env.resolve }, env.store);
  if (out.failed.length > 0) console.warn('[AIM] live model operations not applied', out.failed);
  if (out.flash.length > 0) {
    // A short flash so the person sees what changed (and who: `by` is in the host's toast).
    try {
      bim.viewer.colorize(out.flash, FLASH_COLOR);
      setTimeout(() => {
        try { bim.viewer.resetColors(out.flash); } catch { /* the scene may be gone */ }
      }, FLASH_MS);
    } catch { /* colour is cosmetic */ }
  }
  return true;
}

/** Tests only. */
export function resetModelOpsState(): void {
  created.clear();
  removed.clear();
}

export type { Vec3 };
