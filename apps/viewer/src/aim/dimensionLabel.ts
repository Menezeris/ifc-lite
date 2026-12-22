/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Popis kóty od hosta (AIM D-185): dĺžka, pri odčítanej časti aj koľko odčíta. Čistá logika bez Reactu. */

import type { Measurement, MeasurePoint } from '@/store/types';
import { formatDistance } from '@/components/viewer/tools/formatDistance';

/** Kratšia strana na obrazovke (px) je bez popisu, aby sa čísla neprekrývali; po priblížení sa ukáže. */
export const MIN_LABEL_PX = 56;

type P3 = { x: number; y: number; z: number };
type P2 = { x: number; y: number };
export type Project = (p: P3) => P2 | null;

/**
 * Viditeľná časť kóty na obrazovke. Bod za kamerou sa nepremietne (`null`): pri priblížení k dlhému obrysu by čiara
 * ostala visieť na starom mieste, preto sa skráti po hranicu záberu. `null` = kóta je celá mimo.
 */
export function visiblePart(start: MeasurePoint, end: MeasurePoint, project: Project | undefined): [P2, P2] | null {
  if (!project) return [{ x: start.screenX, y: start.screenY }, { x: end.screenX, y: end.screenY }];
  const at = (t: number): P3 => ({ x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t, z: start.z + (end.z - start.z) * t });
  const a = project(at(0));
  const b = project(at(1));
  if (a && b) return [a, b];
  const inside = a ? 0 : b ? 1 : [0.5, 0.25, 0.75].find((t) => project(at(t)));
  if (inside === undefined) return null;
  /** Hranica medzi viditeľným `inside` a neviditeľným koncom `out`. */
  const edge = (out: number): P2 | null => {
    let vis = inside;
    let hid = out;
    for (let i = 0; i < 20; i++) {
      const mid = (vis + hid) / 2;
      if (project(at(mid))) vis = mid;
      else hid = mid;
    }
    return project(at(vis));
  };
  const p = a ?? edge(0);
  const q = b ?? edge(1);
  return p && q ? [p, q] : null;
}

const UNIT = { m2: 'm²', m3: 'm³' } as const;

/** `null` = kóta je v tomto priblížení bez popisu. */
export function dimensionLabel(
  distance: number,
  /** Dĺžka viditeľnej časti na obrazovke. */
  px: number,
  aim: NonNullable<Measurement['aim']>,
  overrides: Record<string, string>,
  locale: string,
): string | null {
  const comma = (s: string) => (locale === 'en' ? s : s.replace('.', ','));
  const metres = (d: number) => comma(overrides.LENGTHUNIT ? formatDistance(d, overrides) : `${d.toFixed(3)} m`);
  const length = metres(distance);
  if (aim.value !== undefined && aim.unit) {
    const cut = `- ${comma(aim.value.toFixed(2))} ${UNIT[aim.unit]}`;
    // Z čoho odpočet je: hrúbka krytiny, pri obdĺžnikovom pôdoryse oba rozmery.
    if (aim.width !== undefined) return `${cut} (${length} x ${metres(aim.width)})`;
    return aim.unit === 'm3' ? `${cut} (${length})` : cut;
  }
  // Ostatné strany odčítaného prvku ležia pár cm od popisu odpočtu, čísla by sa prekryli.
  if (aim.kind === 'minus') return null;
  // Strany obrysu sú husté; výška a samostatná kóta majú popis vždy.
  return aim.kind === 'side' && px < MIN_LABEL_PX ? null : length;
}
