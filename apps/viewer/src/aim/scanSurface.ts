/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The coloured surface of a scan (AIM D-479): a GLB of a phone app, made for the renderer the way that app shows it.
 *
 * - It is placed like the points of the same scan: a GLB is always Y up, the rest of the placement is shared. The one the
 *   platform made from the points (D-482) has all of their placement, the vertical axis too.
 * - The colours of a scan are photographs with the light already in them, so the pieces are marked `captureSurface`:
 *   drawn unlit, from the front side only (one looks into a room from outside through its near walls), never selected.
 * - Colours at the vertices (no texture) are written into a small texture, because only textured meshes are drawn so.
 * - It is cut into small pieces, so that measuring tests a few thousand triangles and not the whole room.
 *
 * Loaded with the first surface, never at boot.
 */

import { parseGLB, parseGLBImageResources, parseGLBToMeshData, readGLBAccessor, type ParsedGLB } from '@ifc-lite/cache';
import type { CoordinateInfo, MeshData, MeshTexture } from '@ifc-lite/geometry';
import { createMinimalGlbDataStore } from '@/hooks/ingest/viewerModelIngest';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { calculateMeshBounds, createCoordinateInfo } from '@/utils/localParsingUtils';
import { attachTextureBitmaps, type TextureBitmapStore } from '@/utils/textureResources';
import type { SurfaceFrame } from './aimScans.js';
import { scanMatrix, type ScanPlacement } from './scanPlacement.js';

type Decode = (archive: { originalResources: Map<string, Uint8Array> }) => Promise<TextureBitmapStore | null>;

/** Triangles of one piece. */
const PIECE = 8192;
/** The largest texture every WebGPU device takes. */
const MAX_TEXTURE = 8192;
/** Metres; further from the model than this, a scan nobody aligned yet is drawn at the model (like its points). */
const FAR = 1000;

/** Column-major matrix from a GLB point to the render frame; `aligned` = the placement was picked on the model. */
export function surfaceMatrix(placement: ScanPlacement | null, aligned: boolean, offset: { x: number; y: number; z: number }, frame: SurfaceFrame | null = null): Float64Array {
  const { rotation, translation } = placement ?? { rotation: 0, translation: [0, 0, 0] as const };
  // `scanMatrix` starts at decoded points: file X, file Z, minus file Y. A GLB point is one with the file axes swapped back,
  // and a surface made from the points (D-482) has their frame as it is, so it is stood up like them.
  const m = scanMatrix({ v: 1, up: frame ? placement?.up ?? frame.up : 'z', rotation, translation }, frame?.origin ?? [0, 0, 0], offset);
  if (!aligned && Math.hypot(m[12], m[13], m[14]) > FAR) m.fill(0, 12, 15);
  return m;
}

const toSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/**
 * RGB of every vertex, 0 to 1, as shown on a screen. glTF defines them linear and exporters that keep to it write
 * floats or 16 bits; the 8-bit ones are the plain colours of the photos (the Open3D and trimesh way).
 */
function vertexColors(glb: ParsedGLB, bin: Uint8Array, accessor: number): Float32Array {
  const raw = readGLBAccessor(glb.json, bin, accessor);
  const lanes = glb.json.accessors?.[accessor]?.type === 'VEC4' ? 4 : 3;
  const scale = raw instanceof Uint8Array ? 1 / 255 : raw instanceof Uint16Array ? 1 / 65535 : 1;
  const out = new Float32Array((raw.length / lanes) * 3);
  for (let v = 0; v * 3 < out.length; v++) {
    for (let c = 0; c < 3; c++) {
      const value = Math.min(1, Math.max(0, raw[v * lanes + c] * scale));
      out[v * 3 + c] = raw instanceof Uint8Array ? value : toSrgb(value);
    }
  }
  return out;
}

/** The surfaces of the file in its own coordinates, the colours of the vertices beside those without a texture. */
function readSurfaces(glb: ParsedGLB, bin: Uint8Array): { mesh: MeshData; colors: Float32Array | null }[] {
  const { json } = glb;
  const colors: (Float32Array | null)[] = [];
  const read = new Map<number, Float32Array>();
  // The order in which the parser gives the meshes: nodes, then their triangle primitives.
  for (const node of json.nodes ?? []) {
    for (const primitive of (node.mesh === undefined ? undefined : json.meshes?.[node.mesh])?.primitives ?? []) {
      if ((primitive.mode ?? 4) !== 4 || primitive.attributes.POSITION === undefined) continue;
      const material = primitive.material === undefined ? undefined : json.materials?.[primitive.material];
      const accessor = material?.pbrMetallicRoughness?.baseColorTexture ? undefined : primitive.attributes.COLOR_0;
      if (accessor !== undefined && !read.has(accessor)) read.set(accessor, vertexColors(glb, bin, accessor));
      colors.push(accessor === undefined ? null : read.get(accessor) ?? null);
    }
  }
  // The parser refuses colours without a texture; from here on they are ours.
  for (const mesh of json.meshes ?? []) for (const primitive of mesh.primitives) delete primitive.attributes.COLOR_0;
  return parseGLBToMeshData(json, bin).map((mesh, i) => ({ mesh, colors: colors[i] ?? null }));
}

/** Rotates and moves a mesh to the render frame, positions around the scan's own origin to keep them precise. */
function placeMesh(mesh: MeshData, m: Float64Array): MeshData {
  const [ox, oy, oz] = mesh.origin ?? [0, 0, 0];
  const turn = (source: Float32Array, x: number, y: number, z: number) => {
    const out = new Float32Array(source.length);
    for (let i = 0; i < source.length; i += 3) {
      const a = source[i] + x, b = source[i + 1] + y, c = source[i + 2] + z;
      for (let r = 0; r < 3; r++) out[i + r] = m[r] * a + m[4 + r] * b + m[8 + r] * c;
    }
    return out;
  };
  return { ...mesh, positions: turn(mesh.positions, ox, oy, oz), normals: turn(mesh.normals, 0, 0, 0), origin: [m[12], m[13], m[14]] };
}

/** First corners of the triangles, in groups of neighbours: the longest side of a group is halved until it is small. */
function cut(mesh: MeshData): Uint32Array[] {
  const { positions, indices } = mesh;
  const corners = Uint32Array.from({ length: indices.length / 3 }, (_, i) => i * 3);
  const done: Uint32Array[] = [];
  const open = [corners];
  for (let group = open.pop(); group; group = open.pop()) {
    if (group.length <= PIECE) {
      if (group.length > 0) done.push(group);
      continue;
    }
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const t of group) {
      for (let a = 0; a < 3; a++) {
        const v = positions[indices[t] * 3 + a];
        if (v < min[a]) min[a] = v;
        if (v > max[a]) max[a] = v;
      }
    }
    const size = max.map((v, a) => v - min[a]);
    const axis = size.indexOf(Math.max(...size));
    const at = (t: number) => positions[indices[t] * 3 + axis];
    group.sort((a, b) => at(a) - at(b));
    const half = group.length >> 1;
    open.push(group.subarray(0, half), group.subarray(half));
  }
  return done;
}

/** One textured piece, with only the vertices it uses. */
function texturedPiece(mesh: MeshData, group: Uint32Array): MeshData {
  const { positions, normals, uvs, indices } = mesh;
  const index = new Map<number, number>();
  const own = new Uint32Array(group.length * 3);
  group.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const v = indices[t + k];
      let to = index.get(v);
      if (to === undefined) index.set(v, to = index.size);
      own[i * 3 + k] = to;
    }
  });
  const pick = (source: Float32Array, lanes: number) => {
    const out = new Float32Array(index.size * lanes);
    for (const [from, to] of index) for (let c = 0; c < lanes; c++) out[to * lanes + c] = source[from * lanes + c];
    return out;
  };
  return { ...mesh, positions: pick(positions, 3), normals: pick(normals, 3), indices: own, ...(uvs ? { uvs: pick(uvs, 2) } : {}) };
}

/** Texel centres of a triangle's corners in its cell of 2 by 2; the fourth texel completes the plane of the colours. */
const CORNERS = [[0.5, 0.5], [1.5, 0.5], [0.5, 1.5]] as const;

/** One piece with the colours of its vertices in a texture, exact inside every triangle. */
function paintedPiece(mesh: MeshData, group: Uint32Array, colorOf: (vertex: number, lane: number) => number): MeshData {
  const cells = Math.ceil(Math.sqrt(group.length)), size = cells * 2;
  const rgba = new Uint8Array(size * size * 4).fill(255);
  const count = group.length * 3;
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), uvs = new Float32Array(count * 2);
  group.forEach((t, i) => {
    const x = (i % cells) * 2, y = Math.floor(i / cells) * 2;
    const vertices = [0, 1, 2].map((k) => mesh.indices[t + k]);
    vertices.forEach((v, k) => {
      const to = i * 3 + k;
      positions.set(mesh.positions.subarray(v * 3, v * 3 + 3), to * 3);
      normals.set(mesh.normals.subarray(v * 3, v * 3 + 3), to * 3);
      uvs[to * 2] = (x + CORNERS[k][0]) / size;
      uvs[to * 2 + 1] = (y + CORNERS[k][1]) / size;
    });
    for (let lane = 0; lane < 3; lane++) {
      const [a, b, c] = vertices.map((v) => colorOf(v, lane));
      [a, b, c, b + c - a].forEach((value, k) => {
        rgba[((y + (k >> 1)) * size + x + (k & 1)) * 4 + lane] = Math.round(Math.min(1, Math.max(0, value)) * 255);
      });
    }
  });
  const texture: MeshTexture = { rgba, width: size, height: size, repeatS: false, repeatT: false };
  return { ...mesh, positions, normals, uvs, texture, indices: Uint32Array.from({ length: count }, (_, i) => i) };
}

/** A surface without any colours gets the light of a fixed lamp: unlit and in one colour nobody would see its shape. */
const shaded = (normals: Float32Array) => (v: number) =>
  0.65 + 0.35 * Math.abs(normals[v * 3] * 0.36 + normals[v * 3 + 1] * 0.8 + normals[v * 3 + 2] * 0.48);

/** Every piece of the file, placed and marked; the whole surface is one object of the scene. */
export function surfaceMeshes(glb: ParsedGLB, matrix: Float64Array): MeshData[] {
  if (!glb.bin) throw new Error('GLB has no binary buffer');
  // Above the texture ids: the federation moves both by the same number and another model must not get ours.
  const expressId = (glb.json.textures?.length ?? 0) + 1;
  return readSurfaces(glb, glb.bin).flatMap(({ mesh, colors }) => {
    const placed: MeshData = { ...placeMesh(mesh, matrix), expressId, captureSurface: true };
    if (placed.uvs && placed.textureRef) return cut(placed).map((group) => texturedPiece(placed, group));
    const shade = colors ? null : shaded(placed.normals);
    const colorOf = colors ? (v: number, lane: number) => colors[v * 3 + lane] : (v: number) => shade?.(v) ?? 1;
    return cut(placed).map((group) => paintedPiece(placed, group, colorOf));
  });
}

/** An atlas larger than the graphics card takes is made smaller, not refused. */
async function fitTextures(bitmaps: TextureBitmapStore | null): Promise<void> {
  for (const [path, bitmap] of bitmaps ?? []) {
    const scale = MAX_TEXTURE / Math.max(bitmap.width, bitmap.height);
    if (scale >= 1) continue;
    const small = await createImageBitmap(bitmap, { resizeWidth: Math.floor(bitmap.width * scale), resizeHeight: Math.floor(bitmap.height * scale), resizeQuality: 'high' });
    bitmaps?.set(path, small);
  }
}

/** The GLB branch of the loader for a surface; `frame` = the frame the models on the scene are drawn in. */
export async function prepareScanSurface(
  buffer: ArrayBuffer, decode: Decode, isStale: () => boolean,
  place: { placement: ScanPlacement | null; aligned: boolean; frame: CoordinateInfo | null; own?: SurfaceFrame | null },
) {
  const glb = parseGLB(new Uint8Array(buffer));
  if (!glb.bin) throw new Error('GLB has no binary buffer');
  const bitmaps = await decode({ originalResources: parseGLBImageResources(glb.json, glb.bin) });
  await fitTextures(bitmaps);
  if (isStale()) return null;
  const { frame } = place;
  const meshes = surfaceMeshes(glb, surfaceMatrix(place.placement, place.aligned, totalYupOffset(frame), place.own));
  if (meshes.length === 0) throw new Error('glb-empty');
  attachTextureBitmaps(meshes, bitmaps);
  if (meshes.some((mesh) => mesh.textureRef && !mesh.textureBitmap)) throw new Error('GLB: embedded texture could not be decoded');
  const { bounds, stats } = calculateMeshBounds(meshes);
  return {
    dataStore: createMinimalGlbDataStore(buffer, 1),
    geometryResult: {
      meshes, ...stats,
      // Already in the frame of the scene, so the loader does not move it there again.
      coordinateInfo: {
        ...createCoordinateInfo(bounds),
        ...(frame ? { originShift: frame.originShift, wasmRtcOffset: frame.wasmRtcOffset, wasmRtcFrame: frame.wasmRtcFrame } : {}),
      },
    },
    schemaVersion: 'IFC4' as const,
  };
}
