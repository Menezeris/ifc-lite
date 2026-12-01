/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createModelsSetRunner, isModelsSetMessage, MODELS_SET_MAX_URLS, type ModelsSetDeps } from './modelsSet.js';
import { loadedModelUrls } from './modelUrls.js';
import type { LoadProgressMessage } from './autoloadModels.js';

// AIM D-236: the host sends the full model list, the viewer loads only the difference.

const BASE = 'https://x.example/storage/v1/object/public/ifc/archive';
const A = `${BASE}/A/v001.ifc.gz`;
const B = `${BASE}/B/v001.ifc.gz`;
const IFC = 'ISO-10303-21;\nEND-ISO-10303-21;\n';

function harness(opts: { failUrl?: string; refuse?: string } = {}) {
  const scene = new Map<string, string>(); // modelId -> file name, stands in for the federation
  const log: string[] = [];
  const posts: LoadProgressMessage[] = [];
  const failures: unknown[] = [];
  let seq = 0;
  const deps: ModelsSetDeps = {
    addModel: async (file) => {
      const id = `m${++seq}`;
      scene.set(id, file.name);
      log.push(`add ${file.name}`);
      return id;
    },
    removeModel: (id) => { log.push(`remove ${scene.get(id)}`); scene.delete(id); },
    hasModel: (id) => scene.has(id),
    allowUrls: (urls) => urls.filter((u) => u !== opts.refuse),
    fail: (err) => { failures.push(err); },
    watchProgress: () => () => {},
    onStart: () => log.push('start'),
    onSettled: () => log.push(`settled ${scene.size}`),
    fetch: async (url) => (url === opts.failUrl ? new Response('', { status: 404, statusText: 'Not Found' }) : new Response(IFC)),
    post: (m) => posts.push(m),
    nextFrame: async () => {},
    prune: async () => {},
  };
  return { deps, scene, log, posts, failures };
}

describe('MODELS_SET runner (AIM D-236)', () => {
  it('loads one model, then a second, then unloads the first', async () => {
    const h = harness();
    const run = createModelsSetRunner(h.deps);
    await run.request([A]);
    assert.deepEqual([...h.scene.values()], ['A.ifc']);
    await run.request([A, B]);
    assert.deepEqual([...h.scene.values()], ['A.ifc', 'B.ifc']);
    await run.request([B]);
    assert.deepEqual([...h.scene.values()], ['B.ifc']);
    assert.deepEqual(h.log, ['start', 'add A.ifc', 'settled 1', 'start', 'add B.ifc', 'settled 2', 'start', 'remove A.ifc', 'settled 1']);
    assert.ok(h.posts.some((m) => m.type === 'FIRST_GEOMETRY' && m.model === 'B.ifc' && m.index === 0 && m.total === 1));
    assert.deepEqual(loadedModelUrls(h.deps.hasModel).map((m) => m.url), [B]);
  });

  it('the same list again settles without touching the scene', async () => {
    const h = harness();
    const run = createModelsSetRunner(h.deps);
    await run.request([A, B]);
    h.log.length = 0;
    await run.request([B, A]);
    assert.deepEqual(h.log, ['start', 'settled 2']);
  });

  it('an empty list unloads all models', async () => {
    const h = harness();
    const run = createModelsSetRunner(h.deps);
    await run.request([A, B]);
    await run.request([]);
    assert.equal(h.scene.size, 0);
    assert.equal(h.log.at(-1), 'settled 0');
  });

  it('a failed download drops the change: nothing is removed and the error is reported', async () => {
    const h = harness({ failUrl: B });
    const run = createModelsSetRunner(h.deps);
    await run.request([A]);
    await run.request([B]);
    assert.deepEqual([...h.scene.values()], ['A.ifc']);
    assert.equal(h.failures.length, 1);
    assert.ok(h.posts.some((m) => m.type === 'LOAD_PROGRESS' && m.model === 'B.ifc' && m.phase === 'error'));
    assert.equal(h.log.at(-1), 'settled 1');
  });

  it('a refused URL drops the change before any download', async () => {
    const h = harness({ refuse: B });
    const run = createModelsSetRunner(h.deps);
    await run.request([A]);
    await run.request([B]);
    assert.deepEqual([...h.scene.values()], ['A.ifc']);
    assert.equal(h.failures.length, 1);
  });

  it('a list queued during a change replaces older queued lists', async () => {
    const h = harness();
    const run = createModelsSetRunner(h.deps);
    const first = run.request([A]);
    run.request([A, B]);
    run.request([B]);
    await first;
    assert.deepEqual([...h.scene.values()], ['B.ifc']);
    assert.equal(h.log.filter((l) => l === 'start').length, 2);
  });

  it('validates the message shape', () => {
    assert.ok(isModelsSetMessage({ source: 'aim-bridge', type: 'MODELS_SET', urls: [A] }));
    assert.ok(isModelsSetMessage({ source: 'aim-bridge', type: 'MODELS_SET', urls: [] }));
    assert.equal(isModelsSetMessage({ source: 'aim-bridge', type: 'MODELS_SET', urls: [1] }), false);
    assert.equal(isModelsSetMessage({ source: 'x', type: 'MODELS_SET', urls: [A] }), false);
    assert.equal(isModelsSetMessage({ source: 'aim-bridge', type: 'MODELS_SET', urls: Array(MODELS_SET_MAX_URLS + 1).fill(A) }), false);
  });
});
