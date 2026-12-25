/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What of the model can be recognised in a 360 photo of a room (AIM D-371): the corners of the room at the floor and
 * the ceiling and the frames of its doors and windows, in the viewer world (Y up, metres). The host matches them with
 * what is seen in the photo to find where the camera stood. Pure geometry over the loaded meshes; loaded on request.
 */

import type { MeshData } from '@ifc-lite/geometry';
import { useViewerStore } from '@/store';
import { toGlobalIdFromModels } from '../store/globalId.js';
import { resolveGuids } from './bridge-protocol.js';
import type { ModelsLike } from './capturePinPlace.js';

type Vec3 = { x: number; y: number; z: number };
type Plan = [number, number];

export interface PhotoRoom {
  floor: number;
  ceiling: number;
  /** The outline of the floor as [x, z] corners in order. */
  outline: Plan[];
}

export interface PhotoOpening {
  kind: 'door' | 'window';
  /** The two ends of the opening in plan, [x, z]. */
  ends: [Plan, Plan];
  bottom: number;
  top: number;
}

export interface PhotoLandmarks {
  room: PhotoRoom | null;
  openings: PhotoOpening[];
}

/** Vertices closer than this are one corner (m). */
const WELD_M = 0.01;
/** A corner that turns less than this is a point on a straight wall (radians). */
const STRAIGHT = 0.05;
/** An opening belongs to the room when its middle is this close to the room's outline: half a thick wall (m). */
const WALL_REACH_M = 0.7;
/** Without a room outline, openings this close to the photo are offered (m). */
const FREE_REACH_M = 10;
const MAX_OPENINGS = 60;
const MAX_CORNERS = 200;

function points(mesh: MeshData): Vec3[] {
  const [ox, oy, oz] = mesh.origin ?? [0, 0, 0];
  const out: Vec3[] = [];
  for (let i = 0; i + 2 < mesh.positions.length; i += 3) {
    out.push({ x: ox + mesh.positions[i], y: oy + mesh.positions[i + 1], z: oz + mesh.positions[i + 2] });
  }
  return out;
}

function area(loop: readonly Plan[]): number {
  return Math.abs(loop.reduce((sum, [x, z], i) => {
    const [nx, nz] = loop[(i + 1) % loop.length];
    return sum + x * nz - nx * z;
  }, 0)) / 2;
}

/** Drops the points that lie on a straight wall. */
export function cornersOnly(loop: readonly Plan[]): Plan[] {
  return loop.filter(([x, z], i) => {
    const [px, pz] = loop[(i + loop.length - 1) % loop.length];
    const [nx, nz] = loop[(i + 1) % loop.length];
    const turn = Math.atan2((x - px) * (nz - z) - (z - pz) * (nx - x), (x - px) * (nx - x) + (z - pz) * (nz - z));
    return Math.abs(turn) > STRAIGHT;
  });
}

/** The room's floor outline: the edges that only one floor triangle has, walked round; null when they do not close. */
export function roomOf(meshes: readonly MeshData[]): PhotoRoom | null {
  const all = meshes.map(points);
  let floor = Infinity;
  let ceiling = -Infinity;
  for (const p of all.flat()) {
    floor = Math.min(floor, p.y);
    ceiling = Math.max(ceiling, p.y);
  }
  if (!(ceiling - floor > WELD_M)) return null;
  const key = (p: Vec3) => `${Math.round(p.x / WELD_M)},${Math.round(p.z / WELD_M)}`;
  const at = new Map<string, Plan>();
  const edges = new Map<string, { a: string; b: string; uses: number }>();
  meshes.forEach((mesh, m) => {
    for (let i = 0; i + 2 < mesh.indices.length; i += 3) {
      const tri = [0, 1, 2].map((k) => all[m][mesh.indices[i + k]]);
      if (tri.some((p) => !p || p.y - floor > WELD_M)) continue;
      const keys = tri.map(key);
      tri.forEach((p, k) => at.set(keys[k], [p.x, p.z]));
      for (let k = 0; k < 3; k += 1) {
        const a = keys[k];
        const b = keys[(k + 1) % 3];
        if (a === b) continue;
        const id = a < b ? `${a}|${b}` : `${b}|${a}`;
        const edge = edges.get(id);
        if (edge) edge.uses += 1;
        else edges.set(id, { a, b, uses: 1 });
      }
    }
  });
  const next = new Map<string, string[]>();
  const link = (a: string, b: string) => next.set(a, [...(next.get(a) ?? []), b]);
  for (const { a, b, uses } of edges.values()) {
    if (uses !== 1) continue;
    link(a, b);
    link(b, a);
  }
  // A room round a column has two loops; the larger one is its walls.
  let best: Plan[] = [];
  const seen = new Set<string>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: string[] = [start];
    seen.add(start);
    for (;;) {
      const step = (next.get(loop[loop.length - 1]) ?? []).find((k) => !seen.has(k));
      if (!step) break;
      seen.add(step);
      loop.push(step);
    }
    const closed = loop.length > 2 && (next.get(loop[loop.length - 1]) ?? []).includes(start);
    const plan = loop.map((k) => at.get(k)!);
    if (closed && area(plan) > area(best)) best = plan;
  }
  const outline = cornersOnly(best);
  return outline.length > 2 && outline.length <= MAX_CORNERS ? { floor, ceiling, outline } : null;
}

/** A door or a window as an upright rectangle: its longest direction in plan and its height. */
export function openingOf(kind: PhotoOpening['kind'], meshes: readonly MeshData[]): PhotoOpening | null {
  const all = meshes.flatMap(points);
  if (all.length < 3) return null;
  let cx = 0;
  let cz = 0;
  let bottom = Infinity;
  let top = -Infinity;
  for (const p of all) {
    cx += p.x / all.length;
    cz += p.z / all.length;
    bottom = Math.min(bottom, p.y);
    top = Math.max(top, p.y);
  }
  let xx = 0;
  let zz = 0;
  let xz = 0;
  for (const p of all) {
    xx += (p.x - cx) ** 2;
    zz += (p.z - cz) ** 2;
    xz += (p.x - cx) * (p.z - cz);
  }
  const angle = Math.atan2(2 * xz, xx - zz) / 2;
  const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
  let from = Infinity;
  let to = -Infinity;
  let near = Infinity;
  let far = -Infinity;
  for (const p of all) {
    const along = (p.x - cx) * dx + (p.z - cz) * dz;
    const across = (p.z - cz) * dx - (p.x - cx) * dz;
    from = Math.min(from, along);
    to = Math.max(to, along);
    near = Math.min(near, across);
    far = Math.max(far, across);
  }
  const mid = (near + far) / 2;
  const end = (along: number): Plan => [cx + along * dx - mid * dz, cz + along * dz + mid * dx];
  return { kind, ends: [end(from), end(to)], bottom, top };
}

export function insideOutline([x, z]: Plan, outline: readonly Plan[]): boolean {
  let inside = false;
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside;
}

function distanceToOutline([x, z]: Plan, outline: readonly Plan[]): number {
  return Math.min(...outline.map(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length];
    const length = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = length > 0 ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / length)) : 0;
    return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
  }));
}

/** Tried places over the wider side of a room's box. */
const STAND_STEPS = 24;

/** `centre` when it is inside the room, else the place farthest from the walls: the middle of an L-shaped room's box is in a wall. */
export function standInside(centre: Vec3, outline: readonly Plan[]): Vec3 {
  if (insideOutline([centre.x, centre.z], outline)) return centre;
  const [xs, zs] = [outline.map(([x]) => x), outline.map(([, z]) => z)];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const step = Math.max(x1 - x0, z1 - z0) / STAND_STEPS;
  let best = centre;
  let room = 0;
  for (let x = x0 + step / 2; step > 0 && x < x1; x += step) {
    for (let z = z0 + step / 2; z < z1; z += step) {
      const free = insideOutline([x, z], outline) ? distanceToOutline([x, z], outline) : 0;
      if (free > room) [room, best] = [free, { x, y: centre.y, z }];
    }
  }
  return best;
}

/** Where to stand in the room with this GlobalId when the photo's place is not known. */
export function standInRoom(guid: string, centre: Vec3): Vec3 {
  const models = useViewerStore.getState().models as unknown as ModelsLike;
  const ref = resolveGuids(models, [guid])[0];
  if (!ref) return centre;
  const id = toGlobalIdFromModels(models, ref.modelId, ref.expressId);
  const room = roomOf([...models.values()].flatMap((m) => (m.geometryResult?.meshes ?? []).filter((mesh) => mesh.expressId === id)));
  return room ? standInside(centre, room.outline) : centre;
}

/** The openings in the room's walls (or near the photo when the room has no outline). */
export function openingsOf(openings: readonly PhotoOpening[], room: PhotoRoom | null, world: Vec3 | null): PhotoOpening[] {
  const middle = (o: PhotoOpening): Plan => [(o.ends[0][0] + o.ends[1][0]) / 2, (o.ends[0][1] + o.ends[1][1]) / 2];
  const [low, high] = room ? [room.floor, room.ceiling] : world ? [world.y, world.y] : [Infinity, -Infinity];
  return openings
    .filter((o) => o.top > low && o.bottom < high)
    .map((o) => ({ o, away: room ? distanceToOutline(middle(o), room.outline) : Math.hypot(middle(o)[0] - world!.x, middle(o)[1] - world!.z) }))
    .filter(({ away }) => away <= (room ? WALL_REACH_M : FREE_REACH_M))
    .sort((a, b) => a.away - b.away)
    .slice(0, MAX_OPENINGS)
    .map(({ o }) => o);
}

const TYPES: Record<string, PhotoOpening['kind']> = { ifcdoor: 'door', ifcdoorstandardcase: 'door', ifcwindow: 'window', ifcwindowstandardcase: 'window' };

/** The room with this GlobalId, else the one the photo stands in, and the openings in its walls. */
export function landmarksInScene(guid: string | null, world: Vec3 | null): PhotoLandmarks {
  const models = useViewerStore.getState().models as unknown as ModelsLike;
  const spaces = new Map<number, MeshData[]>();
  const openings = new Map<number, { kind: PhotoOpening['kind']; meshes: MeshData[] }>();
  for (const model of models.values()) {
    for (const mesh of model.geometryResult?.meshes ?? []) {
      const type = (mesh.ifcType ?? '').toLowerCase();
      const kind = TYPES[type];
      if (type === 'ifcspace') spaces.set(mesh.expressId, [...(spaces.get(mesh.expressId) ?? []), mesh]);
      else if (kind) openings.set(mesh.expressId, { kind, meshes: [...(openings.get(mesh.expressId)?.meshes ?? []), mesh] });
    }
  }
  const ref = guid ? resolveGuids(models, [guid])[0] : undefined;
  const own = ref ? spaces.get(toGlobalIdFromModels(models, ref.modelId, ref.expressId)) : undefined;
  let room = own ? roomOf(own) : null;
  if (!room && world) {
    for (const meshes of spaces.values()) {
      const found = roomOf(meshes);
      if (found && world.y >= found.floor && world.y <= found.ceiling && insideOutline([world.x, world.z], found.outline)) {
        room = found;
        break;
      }
    }
  }
  if (!room && !world) return { room: null, openings: [] };
  const all = [...openings.values()].map((o) => openingOf(o.kind, o.meshes)).filter((o): o is PhotoOpening => o !== null);
  return { room, openings: openingsOf(all, room, world) };
}
