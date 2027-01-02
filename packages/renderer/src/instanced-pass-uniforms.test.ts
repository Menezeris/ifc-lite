/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The opaque instanced pass and its transparent sub-pass share one submission,
 * so whatever was written last into a shared uniform buffer is what BOTH read.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import { RenderPipeline } from './pipeline.js';

Object.assign(globalThis, {
  GPUShaderStage: { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 },
  GPUBufferUsage: { COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, STORAGE: 128 },
  GPUTextureUsage: { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 },
});

const FLAGS_BYTE = 176;

function pipelineWithMemory() {
  const texture = { createView: () => ({}), destroy() {} };
  const device = {
    limits: { maxSampleCount: 1, maxTextureDimension2D: 8192, maxBufferSize: 256 * 1024 * 1024 },
    createTexture: () => texture,
    createBuffer: ({ size }: { size: number }) => ({ memory: new Uint8Array(size), destroy() {} }),
    createBindGroupLayout: () => ({}), createPipelineLayout: () => ({}),
    createBindGroup: (descriptor: GPUBindGroupDescriptor) => descriptor,
    createSampler: () => ({}), createShaderModule: () => ({}), createRenderPipeline: () => ({}),
    queue: {
      writeBuffer: (buffer: { memory: Uint8Array }, offset: number, data: ArrayBufferView) => {
        buffer.memory.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), offset);
      },
    },
  } as unknown as GPUDevice;
  const host = { getDevice: () => device, getFormat: () => 'bgra8unorm' } as unknown as ConstructorParameters<typeof RenderPipeline>[0];
  return new RenderPipeline(host, 4, 4);
}

/** flags.x a draw with this group 0 reads once every queued write has landed. */
function flagsAtSubmit(group: GPUBindGroup): number {
  const [entry] = (group as unknown as { entries: { resource: { buffer: { memory: Uint8Array } } }[] }).entries;
  return new DataView(entry.resource.buffer.memory.buffer).getUint32(FLAGS_BYTE, true);
}

it('keeps the opaque instanced flags when the transparent sub-pass writes its own', () => {
  const pipeline = pipelineWithMemory();
  const row = new Float32Array(pipeline.getUniformBufferSize() / 4);
  pipeline.writeRawUniforms(row, 0x4);
  pipeline.writeRawUniforms(row, 0x4 | 0x8, pipeline.instancedTransparentUniforms.target());
  assert.equal(flagsAtSubmit(pipeline.getBindGroup()), 0x4, 'the opaque pass must not read the transparent flag');
  assert.equal(flagsAtSubmit(pipeline.instancedTransparentUniforms.group()), 0x4 | 0x8);
});

it('the renderer draws the transparent sub-pass with that row', () => {
  const source = readFileSync(new URL('./renderer.ts', import.meta.url), 'utf8');
  const pass = source.slice(source.indexOf('if (instancedTransparent) {'));
  assert.match(pass.slice(0, pass.indexOf('bindSectionExclusions')), /instancedTransparentUniforms\.target\(\)[\s\S]*instancedTransparentUniforms\.group\(\)/);
});
