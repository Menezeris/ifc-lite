/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseElementTool } from './elementTool.js';

const GUID = '0123456789012345678901';
const VOLUME = 'Qto_SpaceBaseQuantities.NetVolume';
const HEIGHT = 'Qto_SpaceBaseQuantities.Height';

describe('parseElementTool', () => {
  it('verify keeps the quantities drawn beside the opened one (AIM D-520)', () => {
    assert.deepEqual(parseElementTool({ tool: 'verify', guid: GUID, target: HEIGHT, shown: [VOLUME, '', 7] }), {
      tool: 'verify', guid: GUID, target: HEIGHT, shown: [VOLUME],
    });
  });

  it('verify of a host that sends no `shown` draws only the target', () => {
    assert.deepEqual(parseElementTool({ tool: 'verify', guid: GUID, target: null }), { tool: 'verify', guid: GUID, target: null, shown: [] });
  });

  it('focus takes the elements of a type and leaves out what is no GlobalId', () => {
    assert.deepEqual(parseElementTool({ tool: 'focus', guids: [GUID, 'no', 3] }), { tool: 'focus', guids: [GUID] });
    assert.equal(parseElementTool({ tool: 'focus', guids: ['no'] }), null);
  });
});
