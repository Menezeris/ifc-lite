/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What the host's Properties panel needs of the viewer (AIM D-515), loaded with the first message:
 *   ELEMENT_TOOL {tool: 'edit', guid, pset, property, value}  writes one value of the file, `null` takes it away;
 *   ELEMENT_TOOL {tool: 'read', guids}                        answered by ELEMENT_READ (elementRead.ts);
 *   ELEMENT_TOOL {tool: 'verify', guid, target}               draws how a quantity was verified, `null` ends it;
 *   MODEL_EDITS {edits: [{guid, pset, property, value}]}      back to the host: the values changed and not saved yet,
 *                                                             after every change, so Undo of the viewer is told too.
 * The edit goes through the same store action as the viewer's own editor, with its permission gate and its Undo.
 */

import { PropertyValueType } from '@ifc-lite/data';
import { useViewerStore } from '../store/index.js';
import { isAimEditAllowed } from './aimUiProfile';
import { guidForEntity } from './bridge-core.js';
import { resolveGuids } from './bridge-protocol.js';
import { readElements } from './elementRead.js';
import { useAimVerify } from './aimVerifyStore.js';
import { clearShown, forgetVerification, loadVerification, showTarget } from './aimVerify.js';

const GUID = /^[0-9A-Za-z_$]{22}$/;
const MAX_NAME = 255;
const MAX_TEXT = 4000;
/** More edits than this are made by a tool over the whole model; the host then shows only these. */
export const MAX_EDITS = 5000;

type Scalar = string | number | boolean;
export type ElementTool =
  | { tool: 'edit'; guid: string; pset: string; property: string; value: Scalar | null }
  | { tool: 'verify'; guid: string; target: string | null }
  | { tool: 'read'; guids: string[] };

export interface ModelEdit { guid: string; pset: string; property: string; value: Scalar | null }

const isName = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= MAX_NAME;
const isScalar = (v: unknown): v is Scalar =>
  typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= MAX_TEXT);

export function parseElementTool(raw: unknown): ElementTool | null {
  const m = raw as Record<string, unknown>;
  if (m.tool === 'read') {
    const guids = Array.isArray(m.guids) ? m.guids.filter((g): g is string => typeof g === 'string' && GUID.test(g)).slice(0, MAX_EDITS) : [];
    return guids.length > 0 ? { tool: 'read', guids } : null;
  }
  if (typeof m.guid !== 'string' || !GUID.test(m.guid)) return null;
  if (m.tool === 'verify') return m.target === null || isName(m.target) ? { tool: 'verify', guid: m.guid, target: m.target } : null;
  if (m.tool !== 'edit' || !isName(m.pset) || !isName(m.property)) return null;
  return m.value === null || isScalar(m.value) ? { tool: 'edit', guid: m.guid, pset: m.pset, property: m.property, value: m.value } : null;
}

const typeOf = (value: Scalar): PropertyValueType =>
  typeof value === 'boolean' ? PropertyValueType.Boolean : typeof value === 'number' ? PropertyValueType.Real : PropertyValueType.Label;

/** Writes the value; false = the model is not in the scene or not open for edits. */
export function editValue({ guid, pset, property, value }: Extract<ElementTool, { tool: 'edit' }>): boolean {
  const s = useViewerStore.getState();
  const [ref] = resolveGuids(s.models, [guid]);
  const view = ref && isAimEditAllowed() ? s.getMutationView(ref.modelId) : null;
  if (!ref || !view) return false;
  const now = view.getForEntity(ref.expressId).find((p) => p.name === pset)?.properties.find((p) => p.name === property);
  // a number written where the file has a text stays a text, and the measure of the file stays too
  const done = value === null
    ? s.deleteProperty(ref.modelId, ref.expressId, pset, property)
    : s.setProperty(ref.modelId, ref.expressId, pset, property, value, now && typeof now.value === typeof value ? now.type : typeOf(value));
  if (!done) return false;
  s.bumpMutationVersion();
  return true;
}

/** The values changed in the viewer as they stand now, a change taken back by Undo is not among them. */
export function modelEdits(): ModelEdit[] {
  const { models, mutationViews } = useViewerStore.getState();
  const out: ModelEdit[] = [];
  for (const [modelId, view] of mutationViews) {
    const seen = new Set<string>();
    for (const m of view.getMutations()) {
      if (!m.psetName || !m.propName) continue;
      const key = `${m.entityId} ${m.psetName} ${m.propName}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const live = view.getPropertyMutation(m.entityId, m.psetName, m.propName);
      const guid = live && guidForEntity(models, { modelId, expressId: m.entityId });
      if (!live || !guid) continue;
      const value = live.operation === 'DELETE' ? null : live.value;
      if (value !== null && !isScalar(value)) continue;
      out.push({ guid, pset: m.psetName, property: m.propName, value });
      if (out.length >= MAX_EDITS) return out;
    }
  }
  return out;
}

let post: ((msg: object) => void) | null = null;
let stop: (() => void) | null = null;
let told = '[]';

function tell(): void {
  const edits = modelEdits();
  const text = JSON.stringify(edits);
  if (text === told) return;
  told = text;
  post?.({ source: 'aim-bridge', type: 'MODEL_EDITS', edits });
}

/** Follows the edits for the host from now on. */
export function watchEdits(to: (msg: object) => void): void {
  post = to;
  if (stop) return;
  let soon: ReturnType<typeof setTimeout> | undefined;
  const off = useViewerStore.subscribe((s, prev) => {
    if (s.mutationVersion === prev.mutationVersion && s.models === prev.models && s.mutationViews === prev.mutationViews) return;
    clearTimeout(soon);
    soon = setTimeout(tell, 100);
  });
  stop = () => { clearTimeout(soon); off(); };
  tell();
}

export function stopElementTool(): void {
  stop?.();
  stop = null;
  post = null;
  told = '[]';
}

async function verify(guid: string, target: string | null): Promise<void> {
  if (target === null) {
    if (useAimVerify.getState().open === null) return;
    useAimVerify.setState({ open: null });
    clearShown();
    forgetVerification();
    return;
  }
  await loadVerification(guid);
  useAimVerify.setState({ open: target });
  showTarget(target);
}

export function runElementTool(raw: unknown, answer: (msg: object) => void): void {
  const ask = parseElementTool(raw);
  if (!ask) return console.warn('[aim-bridge] ELEMENT_TOOL: invalid message', raw);
  if (ask.tool === 'read') answer({ source: 'aim-bridge', type: 'ELEMENT_READ', ...readElements(ask.guids) });
  else if (ask.tool === 'verify') void verify(ask.guid, ask.target);
  else if (!editValue(ask)) console.warn('[aim-bridge] ELEMENT_TOOL: the model is not open for edits', ask.guid);
}
