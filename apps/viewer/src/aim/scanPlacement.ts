/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Placement of a LiDAR scan in the model (AIM D-338). A phone scan has its own origin and heading, so the host keeps
 * one rigid placement per scan and the original file stays as it is:
 *
 *   model point = rotation around Z * upright(file point) + translation        (metres, IFC axes, Z up)
 *
 * `upright` turns a file whose vertical axis is Y (ARKit, many PLY exports) to Z up. There is no scale: a LiDAR scan is
 * in metres, and a scale fitted from two clicks would hide a wrong pair of points. Pure, no store and no renderer; the
 * point cloud registry loads it at boot, so how a placement is found is apart, in `scanSolve.ts`.
 */

export type Point3 = readonly [number, number, number];
export type ScanUpAxis = 'z' | 'y';

export interface ScanPlacement {
  v: 1;
  /** The vertical axis of the file. */
  up: ScanUpAxis;
  /** Radians around Z, counter-clockwise seen from above. */
  rotation: number;
  translation: Point3;
  /** Metres between the picked points of the scan and of the model after the fit; the same at both pairs. */
  error?: number;
  /** The picked pairs: scan points in the file's own coordinates, model points in the model's. */
  points?: { scan: [Point3, Point3]; model: [Point3, Point3] };
}

type Offset = Readonly<{ x: number; y: number; z: number }>;

/** File axes to Z up. */
export function upright(up: ScanUpAxis, p: Point3): Point3 {
  return up === 'y' ? [p[0], -p[2], p[1]] : p;
}

export function turn(angle: number, p: Point3): Point3 {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return [p[0] * cos - p[1] * sin, p[0] * sin + p[1] * cos, p[2]];
}

/** A file point in the model's coordinates. */
export function placeScanPoint(placement: Pick<ScanPlacement, 'up' | 'rotation' | 'translation'>, p: Point3): Point3 {
  const q = turn(placement.rotation, upright(placement.up, p));
  return [q[0] + placement.translation[0], q[1] + placement.translation[1], q[2] + placement.translation[2]];
}

const toRender = (p: Point3): Point3 => [p[0], p[2], -p[1]];

/**
 * Column-major matrix from the decoded chunk frame (file axes minus `origin`, swapped to Y up like every point cloud)
 * to the render frame (`offset` = what the shared render frame subtracts). The origin is composed in f64.
 */
export function scanMatrix(placement: ScanPlacement, origin: Point3 = [0, 0, 0], offset: Offset = { x: 0, y: 0, z: 0 }): Float64Array {
  const linear = { ...placement, translation: [0, 0, 0] as Point3 };
  // The file axes behind render X, Y and Z of a decoded chunk.
  const columns = ([[1, 0, 0], [0, 0, 1], [0, -1, 0]] as Point3[]).map((axis) => toRender(placeScanPoint(linear, axis)));
  const at = toRender(placeScanPoint(placement, origin));
  return new Float64Array([
    ...columns[0], 0, ...columns[1], 0, ...columns[2], 0,
    at[0] - offset.x, at[1] - offset.y, at[2] - offset.z, 1,
  ]);
}

/** The file point behind a picked render point, for the matrix the scan is drawn with now (a rigid one). */
export function scanPointAt(matrix: ArrayLike<number>, origin: Point3, picked: { x: number; y: number; z: number }): Point3 {
  const d = [picked.x - matrix[12], picked.y - matrix[13], picked.z - matrix[14]];
  const v = [0, 4, 8].map((c) => matrix[c] * d[0] + matrix[c + 1] * d[1] + matrix[c + 2] * d[2]);
  return [v[0] + origin[0], -v[2] + origin[1], v[1] + origin[2]];
}

/** Where a file point is drawn with that matrix; the inverse of `scanPointAt`. */
export function scanPointOnScene(matrix: ArrayLike<number>, origin: Point3, p: Point3): { x: number; y: number; z: number } {
  const v = toRender([p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]]);
  const [x, y, z] = [0, 1, 2].map((r) => matrix[r] * v[0] + matrix[4 + r] * v[1] + matrix[8 + r] * v[2] + matrix[12 + r]);
  return { x, y, z };
}

/** A picked render point in the model's coordinates. */
export function modelPointAt(picked: { x: number; y: number; z: number }, offset: Offset): Point3 {
  return [picked.x + offset.x, -(picked.z + offset.z), picked.y + offset.y];
}

/** Where a model point is drawn; the inverse of `modelPointAt`. */
export function modelPointOnScene(p: Point3, offset: Offset): { x: number; y: number; z: number } {
  return { x: p[0] - offset.x, y: p[2] - offset.y, z: -p[1] - offset.z };
}

const isPoint = (v: unknown): v is Point3 => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** A stored placement from the host; null = none, or not one we understand (the scan then shows as it was scanned). */
export function parseScanPlacement(raw: unknown): ScanPlacement | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (p.v !== 1 || (p.up !== 'z' && p.up !== 'y') || typeof p.rotation !== 'number' || !Number.isFinite(p.rotation) || !isPoint(p.translation)) return null;
  return {
    v: 1, up: p.up, rotation: p.rotation, translation: p.translation,
    ...(typeof p.error === 'number' && Number.isFinite(p.error) ? { error: p.error } : {}),
  };
}
