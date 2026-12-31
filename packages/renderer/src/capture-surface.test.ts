/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** A scanned surface (AIM D-479): its colours unlit, its front side only, and no click lands on it. */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import { MESH_FLAG_ENTITY_VISIBILITY } from './entity-visibility-table.js';
import { MESH_FLAG_RTE_DRAWABLE } from './mesh-rte-uniforms.js';
import { mainShaderSource } from './shaders/main.wgsl.js';
import { texturedShaderSource } from './shaders/textured.wgsl.js';
import { MESH_FLAG_CAPTURE_SURFACE, pickThroughCaptureSurfaces, type TexturedMesh } from './textured-drawable.js';

it('only a marked draw is unlit and one-sided, and its flag is its own', () => {
  const branch = texturedShaderSource.indexOf(`if ((uniforms.flags.x & ${MESH_FLAG_CAPTURE_SURFACE}u) != 0u) {`);
  assert.ok(branch > texturedShaderSource.indexOf('let albedoTexel'), 'after the texel is read');
  assert.ok(branch > texturedShaderSource.indexOf('if (sectionClipped('), 'a section still cuts it');
  assert.ok(branch < texturedShaderSource.indexOf('srgbToLinear(baseColor)'), 'before the light');
  assert.ok(!mainShaderSource.includes('front_facing'));
  assert.equal(MESH_FLAG_CAPTURE_SURFACE & (MESH_FLAG_RTE_DRAWABLE | MESH_FLAG_ENTITY_VISIBILITY | 0xffff), 0);
});

it('a pick looks through the surfaces of scans and keeps what was hidden', () => {
  const scene = (...meshes: Partial<TexturedMesh>[]) => ({ getTexturedMeshes: () => meshes as TexturedMesh[] });
  const options = { hiddenIds: new Set([1]), isolatedIds: null };
  assert.equal(pickThroughCaptureSurfaces(scene({ expressId: 5 }), options), options);
  const through = pickThroughCaptureSurfaces(scene({ expressId: 5 }, { expressId: 9, captureSurface: true }), options);
  assert.deepEqual([...through!.hiddenIds!].sort(), [1, 9]);
  assert.equal(through!.isolatedIds, null);
  assert.deepEqual([...options.hiddenIds], [1]);
  assert.deepEqual(pickThroughCaptureSurfaces(scene({ expressId: 9, captureSurface: true }), undefined), { hiddenIds: new Set([9]) });
});
