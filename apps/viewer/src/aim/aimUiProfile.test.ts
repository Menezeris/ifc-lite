/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The AIM profile (`?ui=aim`, aimUiProfile.ts). The sync guard: every id the profile
 * names still exists upstream, so a rename in an upstream sync fails here instead of
 * quietly showing the feature again in AIM.
 */

import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FEATURE_CATALOGUE } from '@/lib/features/catalogue';
import { isFeatureEnabled, resetFeaturesForTest } from '@/lib/features';
import { WORKSPACE_PANELS } from '@/lib/panels/registry';
import { isPanelAvailable, isPanelOffered } from '@/lib/panels/availability';
import {
  AIM_FEATURES_OFF,
  AIM_HIDDEN_COMMANDS,
  AIM_RAIL_HIDDEN_PANELS,
  aimFeatureSelection,
  isAimHiddenCommand,
  isAimShownDrawingDrawer,
  setAimUiProfileForTest,
} from './aimUiProfile';

afterEach(() => {
  setAimUiProfileForTest(null);
  resetFeaturesForTest();
});

describe('AIM UI profile', () => {
  it('names only catalogue features, and keeps third-party data on', () => {
    const ids = new Set<string>(FEATURE_CATALOGUE.map((f) => f.id));
    for (const id of AIM_FEATURES_OFF) assert.ok(ids.has(id), `${id} is in the feature catalogue`);
    assert.ok(!(AIM_FEATURES_OFF as readonly string[]).includes('privacy.third-party'), 'the georef map and bSDD need it');
  });

  it('names only registered panels (commands: aimUiProfile.commands.test.ts)', () => {
    const panels = new Set<string>(WORKSPACE_PANELS.map((p) => p.id));
    for (const id of AIM_RAIL_HIDDEN_PANELS) assert.ok(panels.has(id), `${id} is a workspace panel`);
  });

  it('changes nothing outside the profile', () => {
    setAimUiProfileForTest(false);
    assert.equal(aimFeatureSelection(), undefined);
    assert.equal(isAimHiddenCommand('vis:reset-colors'), false);
    assert.equal(isPanelOffered('drawing-underlay'), true);
    assert.equal(isPanelAvailable('appearance'), true);
    assert.equal(isAimShownDrawingDrawer({ id: 'underlays' }), true);
  });

  it('hides the features, commands and rail panels in the profile', () => {
    setAimUiProfileForTest(true);
    resetFeaturesForTest(aimFeatureSelection());
    assert.equal(isFeatureEnabled('files.local'), false);
    assert.equal(isFeatureEnabled('edit.model'), true, 'authoring stays (Samuel 16 Dec)');
    assert.equal(isFeatureEnabled('privacy.third-party'), true);
    for (const id of AIM_HIDDEN_COMMANDS) assert.equal(isAimHiddenCommand(id), true, id);
    // Podklady still open from the AIM tab, but the rail lists no fork panel.
    assert.equal(isPanelAvailable('drawing-underlay'), true);
    for (const id of AIM_RAIL_HIDDEN_PANELS) assert.equal(isPanelOffered(id as never), false, id);
    assert.equal(isPanelOffered('hierarchy'), true);
  });

  it('leaves out upstream drawing underlays: Appearance panel and the Drawing Underlays drawer', () => {
    setAimUiProfileForTest(true);
    resetFeaturesForTest(aimFeatureSelection());
    assert.equal(isFeatureEnabled('view.appearance'), false);
    assert.equal(isPanelAvailable('appearance'), false);
    assert.equal(isAimShownDrawingDrawer({ id: 'underlays' }), false);
    for (const id of ['overrides', 'sheet', 'scan']) assert.equal(isAimShownDrawingDrawer({ id }), true, id);
    // Our Podklady stay (the 2D drawings feature carries them).
    assert.equal(isFeatureEnabled('view.drawings'), true);
    assert.equal(isPanelAvailable('drawing-underlay'), true);
  });
});
