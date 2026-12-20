/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Náhľad návrhov v 3D pred potvrdením (AIM D-292, Samuel 17 Dec: "vidieť, ako vyzerajú vo vieweri"): čistá
 * geometria bez store. Návrh miestnosti (obrys v bodoch PDF) cez kalibráciu strany (affine strana -> IFC metre)
 * a výšku podlažia dá hranol (dolný a horný obrys a zvislé hrany), návrh prvku zvislú úsečku v jeho bode.
 * Vrstva ich nakreslí čiarkovane nad scénou; nič sa nezapisuje do modelu.
 */

import { ifcToWorld, pageToIfcMetres, type Affine2x3 } from '@ifc-lite/drawing-underlay';
import { candidatePin, type DigitizeCandidate, type Pt } from './digitizePlan.js';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface GhostPlacement {
  affine: Affine2x3;
  /** Výška podlažia (IFC Z, m). */
  storeyZ: number;
}

export interface Ghost {
  id: string;
  kind: 'room' | 'element';
  /** Úsečky vo svete renderera: dvojice bodov. */
  segments: Array<[Vec3, Vec3]>;
  /** Kde stojí popis (stred hore). */
  labelAt: Vec3;
}

/** Výška náhľadu miestnosti (m), keď podlažie nemá vlastnú. */
export const GHOST_ROOM_HEIGHT = 2.7;
/** Výška zvislej úsečky prvku (m). */
export const GHOST_ELEMENT_HEIGHT = 1.2;

function toWorld(placement: GhostPlacement, p: Pt, z: number, offset: Vec3): Vec3 {
  const ifc = pageToIfcMetres(placement.affine, { x: p[0], y: p[1] });
  return ifcToWorld(ifc, z, offset);
}

const finite = (v: Vec3) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

/** Náhľady navrhnutých miestností a prvkov strany; návrh s neplatnými bodmi sa vynechá. */
export function proposalGhosts(
  candidates: readonly DigitizeCandidate[],
  page: number,
  placement: GhostPlacement,
  offset: Vec3,
  roomHeight = GHOST_ROOM_HEIGHT,
): Ghost[] {
  const out: Ghost[] = [];
  const z0 = placement.storeyZ;
  for (const c of candidates) {
    // a proposal already in the model is a real element of the light IFC, no ghost (Samuel 20 Dec, feedback 23)
    if (c.page !== page || c.state !== 'proposed' || c.node_id) continue;
    if (c.kind === 'room' && Array.isArray(c.outline_pt[0])) {
      const ring = c.outline_pt as Pt[];
      if (ring.length < 3) continue;
      const low = ring.map((p) => toWorld(placement, p, z0, offset));
      const high = ring.map((p) => toWorld(placement, p, z0 + roomHeight, offset));
      if (![...low, ...high].every(finite)) continue;
      const segments: Array<[Vec3, Vec3]> = [];
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        segments.push([low[i], low[j]], [high[i], high[j]], [low[i], high[i]]);
      }
      out.push({ id: c.id, kind: 'room', segments, labelAt: toWorld(placement, candidatePin(c), z0 + roomHeight, offset) });
    } else {
      const pin = candidatePin(c);
      const a = toWorld(placement, pin, z0, offset);
      const b = toWorld(placement, pin, z0 + GHOST_ELEMENT_HEIGHT, offset);
      if (!finite(a) || !finite(b)) continue;
      out.push({ id: c.id, kind: 'element', segments: [[a, b]], labelAt: b });
    }
  }
  return out;
}
