/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The coloured surface of a scan (AIM D-479): placed like its points, coloured with and without a texture, cut small. */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { ParsedGLB } from '@ifc-lite/cache';
import { placeScanPoint, scanMatrix, type Point3, type ScanPlacement } from './scanPlacement.js';
import { prepareScanSurface, surfaceMatrix, surfaceMeshes } from './scanSurface.js';

type Attributes = Record<string, { data: Float32Array | Uint8Array | Uint16Array; type: string; componentType: number; normalized?: boolean }>;

const PNG = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0];

/** A GLB of one mesh; `image` adds a base colour texture. */
function glb(attributes: Attributes, indices: number[], options: { image?: boolean; factor?: number[]; translation?: number[] } = {}): ParsedGLB {
  const parts: Uint8Array[] = [], bufferViews: { buffer: number; byteOffset: number; byteLength: number }[] = [], accessors: object[] = [];
  let at = 0;
  const add = (bytes: Uint8Array) => {
    bufferViews.push({ buffer: 0, byteOffset: at, byteLength: bytes.byteLength });
    const padded = new Uint8Array(Math.ceil(bytes.byteLength / 4) * 4);
    padded.set(bytes);
    parts.push(padded);
    at += padded.byteLength;
    return bufferViews.length - 1;
  };
  const accessor = (data: Uint8Array | Float32Array | Uint16Array | Uint32Array, type: string, componentType: number, count: number, normalized?: boolean) =>
    accessors.push({ bufferView: add(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)), type, componentType, count, ...(normalized ? { normalized } : {}) }) - 1;
  const lanes: Record<string, number> = { VEC2: 2, VEC3: 3, VEC4: 4 };
  const names = Object.fromEntries(Object.entries(attributes).map(([name, a]) =>
    [name, accessor(a.data, a.type, a.componentType, a.data.length / lanes[a.type], a.normalized)]));
  const index = accessor(new Uint32Array(indices), 'SCALAR', 5125, indices.length);
  const image = options.image ? add(new Uint8Array(PNG)) : null;
  const pbr = { ...(image === null ? {} : { baseColorTexture: { index: 0 } }), ...(options.factor ? { baseColorFactor: options.factor } : {}) };
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, ...(options.translation ? { translation: options.translation } : {}) }],
    meshes: [{ primitives: [{ attributes: names, indices: index, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: pbr }],
    accessors, bufferViews, buffers: [{ byteLength: at }],
    ...(image === null ? {} : { images: [{ bufferView: image, mimeType: 'image/png' }], textures: [{ source: 0 }] }),
  };
  const bin = new Uint8Array(at);
  let to = 0;
  for (const part of parts) { bin.set(part, to); to += part.byteLength; }
  return { json, bin } as unknown as ParsedGLB;
}

const file = ({ json, bin }: ParsedGLB): ArrayBuffer => {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonBytes = new Uint8Array(Math.ceil(text.length / 4) * 4).fill(32);
  jsonBytes.set(text);
  const out = new Uint8Array(12 + 8 + jsonBytes.length + 8 + bin!.length), view = new DataView(out.buffer);
  [0x46546c67, 2, out.length, jsonBytes.length, 0x4e4f534a].forEach((v, i) => view.setUint32(i * 4, v, true));
  out.set(jsonBytes, 20);
  view.setUint32(20 + jsonBytes.length, bin!.length, true);
  view.setUint32(24 + jsonBytes.length, 0x004e4942, true);
  out.set(bin!, 28 + jsonBytes.length);
  return out.buffer;
};

const f32 = (type: string, data: number[]) => ({ data: new Float32Array(data), type, componentType: 5126 });
const IDENTITY = surfaceMatrix(null, false, { x: 0, y: 0, z: 0 });
const TRIANGLE = [0, 0, 0, 1, 0, 0, 0, 1, 0];
const ZERO = { x: 0, y: 0, z: 0 };

it('a surface lies where the points of the same scan lie, whichever axis is up in the points', () => {
  const placement: ScanPlacement = { v: 1, up: 'z', rotation: 0.7, translation: [120, -40, 3] };
  const offset = { x: 100, y: 2, z: 30 };
  const m = surfaceMatrix(placement, true, offset);
  const g: Point3 = [1.5, 2.5, -4]; // the GLB: Y up
  const drawn = [0, 1, 2].map((r) => m[r] * g[0] + m[4 + r] * g[1] + m[8 + r] * g[2] + m[12 + r]);
  for (const [up, point] of [['z', [1.5, 4, 2.5]], ['y', g]] as const) {
    const [x, y, z] = placeScanPoint({ ...placement, up }, point);
    [x - offset.x, z - offset.y, -y - offset.z].forEach((v, i) => assert.ok(Math.abs(v - drawn[i]) < 1e-9, `${up} ${i}: ${v} and ${drawn[i]}`));
  }
  assert.deepEqual([...m], [...scanMatrix(placement, [0, 0, 0], offset)]);
});

it('a surface made from the points lies on them, whichever axis is up (D-482)', () => {
  const origin: Point3 = [514_000.25, 5_300_000.5, 210];
  const offset = { x: 100, y: 2, z: 30 };
  const own: Point3 = [1.5, 2.5, -4]; // of the GLB: file x, file z, minus file y, less the origin
  const point: Point3 = [own[0] + origin[0], -own[2] + origin[1], own[1] + origin[2]];
  const drawn = (m: Float64Array) => [0, 1, 2].map((r) => m[r] * own[0] + m[4 + r] * own[1] + m[8 + r] * own[2] + m[12 + r]);
  for (const up of ['z', 'y'] as const) {
    const placement: ScanPlacement = { v: 1, up, rotation: 0.7, translation: [120, -40, 3] };
    const [x, y, z] = placeScanPoint(placement, point);
    // The axis of the placement counts, not the guess that came with the surface.
    const at = drawn(surfaceMatrix(placement, true, offset, { origin, up: up === 'z' ? 'y' : 'z' }));
    [x - offset.x, z - offset.y, -y - offset.z].forEach((v, i) => assert.ok(Math.abs(v - at[i]) < 1e-6, `${up} ${i}: ${v} and ${at[i]}`));
  }
  // Without a placement it stands by its own guess.
  const near = surfaceMatrix(null, false, ZERO, { origin: [0, 0, 0], up: 'y' });
  assert.deepEqual([near[0], near[5], near[9], near[6]].map(Math.round), [1, 0, -1, 1]);
});

it('a surface nobody aligned starts at a model with map coordinates, an aligned one stays where it was put', () => {
  const far = { x: 514_571, y: 0, z: 8_683_063 };
  assert.deepEqual([...surfaceMatrix(null, false, far).slice(12, 15)], [0, 0, 0]);
  assert.equal(surfaceMatrix({ v: 1, up: 'z', rotation: 0, translation: [0, 0, 0] }, true, far)[12], -514_571);
  assert.deepEqual([...surfaceMatrix(null, false, { x: 5, y: 0, z: 0 }).slice(12, 15)].map(Math.abs), [5, 0, 0]);
});

it('colours of the vertices become a texture that gives them back at every corner', () => {
  const [mesh] = surfaceMeshes(glb({ POSITION: f32('VEC3', TRIANGLE), COLOR_0: { data: new Uint8Array([255, 0, 0, 255, 0, 200, 0, 255, 0, 0, 51, 255]), type: 'VEC4', componentType: 5121, normalized: true } }, [2, 0, 1]), IDENTITY);
  assert.equal(mesh.captureSurface, true);
  assert.ok(mesh.uvs && mesh.texture);
  const { rgba, width, height } = mesh.texture;
  const at = (corner: number) => {
    const x = mesh.uvs![corner * 2] * width - 0.5, y = mesh.uvs![corner * 2 + 1] * height - 0.5;
    assert.ok(Number.isInteger(x) && Number.isInteger(y), 'the middle of a texel');
    return [...rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];
  };
  assert.deepEqual([at(0), at(1), at(2)], [[0, 0, 51, 255], [255, 0, 0, 255], [0, 200, 0, 255]]);
  assert.deepEqual([...mesh.positions.subarray(0, 3)], [0, 1, 0]);
});

it('float colours are linear by the standard and are brightened for the screen', () => {
  const [mesh] = surfaceMeshes(glb({ POSITION: f32('VEC3', TRIANGLE), COLOR_0: f32('VEC3', [0.2140, 0, 1, 0.2140, 0, 1, 0.2140, 0, 1]) }, [0, 1, 2]), IDENTITY);
  assert.deepEqual([...mesh.texture!.rgba.subarray(0, 4)], [127, 0, 255, 255]);
});

it('a surface without colours is shaded, so that its shape is seen', () => {
  const at = (normal: number[]) => surfaceMeshes(glb({ POSITION: f32('VEC3', TRIANGLE), NORMAL: f32('VEC3', [...normal, ...normal, ...normal]) }, [0, 1, 2]), IDENTITY)[0].texture!.rgba[0];
  assert.ok(at([0, 1, 0]) > at([1, 0, 0]));
});

it('a textured surface keeps its photo, and a large one is cut into pieces without losing a triangle', () => {
  const n = 101, position: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i < n * n; i++) { position.push(i % n, 0, Math.floor(i / n)); uv.push((i % n) / n, Math.floor(i / n) / n); }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const meshes = surfaceMeshes(glb({ POSITION: f32('VEC3', position), TEXCOORD_0: f32('VEC2', uv) }, index, { image: true, translation: [10, 0, 0] }), IDENTITY);
  assert.equal(meshes.length, 4);
  assert.equal(meshes.reduce((sum, m) => sum + m.indices.length, 0), index.length);
  let area = 0;
  for (const mesh of meshes) {
    assert.ok(mesh.textureRef && !mesh.texture && mesh.captureSurface);
    assert.ok(mesh.expressId > mesh.textureRef.textureId, 'the ids of the next model start above ours');
    assert.ok(mesh.positions.length / 3 < n * n / 2, 'only its own vertices');
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => mesh.indices[t + k]);
      const p = (v: number, axis: number) => mesh.positions[v * 3 + axis];
      area += Math.abs((p(b, 0) - p(a, 0)) * (p(c, 2) - p(a, 2)) - (p(c, 0) - p(a, 0)) * (p(b, 2) - p(a, 2))) / 2;
      assert.ok(Math.abs(mesh.uvs![a * 2] * n - (p(a, 0) - 10)) < 1e-3, 'the vertex kept its place in the photo');
    }
  }
  assert.ok(Math.abs(area - (n - 1) ** 2) < 1e-6);
});

it('the prepared surface is in the frame of the scene, so the loader does not move it once more', async () => {
  const frame = { originShift: ZERO, wasmRtcOffset: { x: 500, y: 600, z: 7 }, wasmRtcFrame: { x: 500, y: 600, z: 7, needsShift: true } };
  const buffer = file(glb({ POSITION: f32('VEC3', TRIANGLE), COLOR_0: f32('VEC3', new Array(9).fill(1)) }, [0, 1, 2]));
  const place = { placement: { v: 1, up: 'z', rotation: 0, translation: [501, 602, 7] } as ScanPlacement, aligned: true, frame: frame as never };
  const result = await prepareScanSurface(buffer, async () => null, () => false, place);
  assert.deepEqual(result?.geometryResult.meshes[0].origin, [1, 0, -2]);
  assert.deepEqual(result?.geometryResult.coordinateInfo.wasmRtcOffset, frame.wasmRtcOffset);
  assert.equal(await prepareScanSurface(buffer, async () => null, () => true, place), null);
});
