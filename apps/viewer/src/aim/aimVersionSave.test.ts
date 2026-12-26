/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, it } from 'node:test';
import assert from 'node:assert/strict';
import type { BuildArtifactsDeps, ChangedModelsResult, ChangesExportState } from '@/lib/export/model-changes';
import { handleEditAllowed } from './aimEditGate';
import { setAimEditAllowed } from './aimUiProfile';
import { modelVersionMessage } from './aimVersionExport';
import { savableModels, setSavableVersions, useAimVersionSave } from './aimVersionSave';

const host = (token: string) => `https://app.example/api/files/${token}/ifc/archive/p/ASR/v003.ifc.gz`;
const HOST = host('a');
const changed = (...ids: string[]): ChangedModelsResult => ({
  scheduleTargetModelId: null,
  models: ids.map((id) => ({ id, name: id, schemaVersion: 'IFC4', ifcDataStore: null, changeCount: 2, isScheduleTarget: false })),
});

afterEach(() => {
  setSavableVersions([]);
  setAimEditAllowed(false);
});

it('offers only an edited model the host lets the person save, also after its address was signed again (AIM D-394)', () => {
  setSavableVersions([host('new')]);
  const { versions } = useAimVersionSave.getState();
  const loaded = [{ modelId: 'm1', url: `${host('old')}#label=ASR` }, { modelId: 'm2', url: 'https://files.example/other.ifc' }];
  assert.deepEqual(savableModels(changed('m1', 'm2'), loaded, versions).map((m) => m.modelId), ['m1']);
  assert.deepEqual(savableModels(changed('m2'), loaded, versions), []);
});

it('forgets the versions when edits are not allowed and takes none from an older host', () => {
  const msg = { source: 'aim-bridge', type: 'EDIT_ALLOWED' };
  handleEditAllowed({ ...msg, allowed: true, versions: [HOST, 7] });
  assert.equal(useAimVersionSave.getState().versions.size, 1);
  handleEditAllowed({ ...msg, allowed: true });
  assert.equal(useAimVersionSave.getState().versions.size, 0);
  handleEditAllowed({ ...msg, allowed: false, versions: [HOST] });
  assert.equal(useAimVersionSave.getState().versions.size, 0);
});

const VIEW = { getModifiedEntityCount: () => 1 };
const stateWith = (...ids: string[]) =>
  ({
    models: new Map(ids.map((id) => [id, { id, name: `${id}.ifc`, schemaVersion: 'IFC4', ifcDataStore: {}, idOffset: 0, maxExpressId: 1 }])),
    mutationViews: new Map(ids.map((id) => [id, VIEW])),
    georefMutations: new Map(),
    dirtyModels: new Set(ids),
  }) as unknown as ChangesExportState;
const exporter = (ext: 'ifc' | 'ifczip', written: string[] = []): BuildArtifactsDeps => ({
  resolveStepDataStore: async () => ({ sourceKind: 'step' }) as never,
  exportStep: async (id) => {
    written.push(id);
    return { content: `ISO-10303-21; ${id}`, ext, mime: 'application/x-step' } as never;
  },
  exportIfcx: async () => assert.fail('not an IFCX model'),
});

it('sends the changed file of the one model, not of the others (AIM D-394)', async () => {
  const written: string[] = [];
  const msg = await modelVersionMessage({ modelId: 'm2', url: HOST, name: 'm2', changes: 1 }, stateWith('m1', 'm2'), exporter('ifc', written));
  assert.deepEqual(written, ['m2']);
  assert.equal(msg.type, 'MODEL_VERSION');
  assert.equal(msg.url, HOST);
  assert.equal(await msg.file.text(), 'ISO-10303-21; m2');
});

it('refuses an export the import cannot take', async () => {
  await assert.rejects(modelVersionMessage({ modelId: 'm1', url: HOST, name: 'm1', changes: 1 }, stateWith('m1'), exporter('ifczip')), /ifczip/);
});
