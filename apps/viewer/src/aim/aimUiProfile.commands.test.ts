/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The AIM profile (`?ui=aim`) against the command registry: every hidden command is
 * still registered (sync guard), and the registry's one gate hides exactly those.
 * Split from aimUiProfile.test.ts because the registry needs the Vite icon hooks.
 */

import { afterEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { resetFeaturesForTest } from '@/lib/features';
import { SURFACE_COMMANDS } from '@/components/viewer/surface-command-registry';
import { isSurfaceCommandAvailable } from '@/components/viewer/surface-command-features';
import { AIM_HIDDEN_COMMANDS, aimFeatureSelection, setAimUiProfileForTest } from './aimUiProfile';

afterEach(() => {
  setAimUiProfileForTest(null);
  resetFeaturesForTest();
});

const command = (id: string) => {
  const found = SURFACE_COMMANDS.find((c) => c.id === id);
  assert.ok(found, `${id} is registered`);
  return found;
};

it('hides the AIM commands only in the profile, and keeps 3D world and Follow work', () => {
  setAimUiProfileForTest(false);
  resetFeaturesForTest();
  for (const id of AIM_HIDDEN_COMMANDS) assert.equal(isSurfaceCommandAvailable(command(id)), true, `${id} outside AIM`);
  setAimUiProfileForTest(true);
  resetFeaturesForTest(aimFeatureSelection());
  for (const id of AIM_HIDDEN_COMMANDS) assert.equal(isSurfaceCommandAvailable(command(id)), false, `${id} in AIM`);
  assert.equal(isSurfaceCommandAvailable(command('view:world')), true, '3D world stays');
  assert.equal(isSurfaceCommandAvailable(command('view:follow-work')), true, 'Follow work stays, off by default');
  assert.equal(isSurfaceCommandAvailable(command('file:open')), false, 'local files are off');
});
