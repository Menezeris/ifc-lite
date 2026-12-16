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
import { AIM_HIDDEN_COMMANDS, aimFeatureSelection, setAimEditAllowed, setAimUiProfileForTest } from './aimUiProfile';
import { AUTHOR_GROUPS, availableRibbonTabs } from '@/components/viewer/ribbon/ribbon-tabs';

afterEach(() => {
  setAimUiProfileForTest(null);
  setAimEditAllowed(false);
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

it('shows the Author tab and edit tools in AIM only while the host allows edits (AIM D-291 point 16)', () => {
  const author = () => availableRibbonTabs().some((tab) => tab.id === 'author');
  setAimUiProfileForTest(false);
  resetFeaturesForTest();
  assert.equal(author(), true, 'outside AIM the tab stays');
  setAimUiProfileForTest(true);
  resetFeaturesForTest(aimFeatureSelection());
  assert.equal(author(), false, 'AIM without EDIT_ALLOWED: no Author tab');
  for (const id of Object.values(AUTHOR_GROUPS).flat()) {
    assert.equal(isSurfaceCommandAvailable(command(id)), false, `${id} hidden`);
  }
  assert.equal(isSurfaceCommandAvailable(command('tool:edit-mode')), false, 'edit mode hidden');
  assert.equal(isSurfaceCommandAvailable(command('model:reposition')), false, 'placement hidden');
  assert.equal(isSurfaceCommandAvailable(command('view:world')), true, 'non-edit commands stay');
  setAimEditAllowed(true);
  assert.equal(author(), true, 'an open model: the Author tab is back');
  assert.equal(isSurfaceCommandAvailable(command('tool:edit-mode')), true, 'edit mode back');
});
