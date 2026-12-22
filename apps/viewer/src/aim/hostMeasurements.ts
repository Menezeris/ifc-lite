/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Kóty od hosta v nástroji Measure (AIM D-124) bez väzby na store viewera:
 * prevod IFC svet -> render rámec a pamäť kót od hosta. Store dosadí
 * `measureShow.ts`; test ho dáva zo `createMeasurementSlice`.
 */

import type { MeasurePoint, Measurement } from '@/store/types';
import type { ViewInboundMessage } from './view-protocol.js';
import { ifcPointToRender, type Vec3 } from './viewFrame.js';

declare module '@/store/types' {
  /** Kóta od hosta: kreslí ju `AimDimension.tsx` (dĺžka a odpočet, bez rozpisu osí); meranie používateľa pole nemá. */
  interface Measurement {
    aim?: { kind?: 'side' | 'height' | 'minus'; value?: number; unit?: 'm2' | 'm3'; width?: number };
  }
}

export type MeasureMessage = Extract<ViewInboundMessage, { type: 'MEASURE_SHOW' }>;

/** Úsek od hosta; `kind`, `value` a `unit` nesú kóty overenia výmer (D-185), z nich je popis. */
export type HostSegment = MeasureMessage['segments'][number] & NonNullable<Measurement['aim']>;

/** Časť store, ktorú kóta potrebuje: zoznam hotových meraní. */
export interface MeasureStore {
  measurements: Measurement[];
}

/** Merania vložené hostom; ďalší `MEASURE_SHOW` bez `keep` ich zmaže. */
let hostIds: string[] = [];
let counter = 0;

const at = (p: Vec3): MeasurePoint => ({ ...p, screenX: 0, screenY: 0 });

/**
 * Vloží úseky (IFC svet) ako hotové merania a vráti ich id. Upstream už nemá
 * dvojklikové `addMeasurePoint`, preto sa meranie zapíše priamo do zoznamu;
 * rozpracované meranie používateľa (`activeMeasurement`) sa nedotkne.
 */
export function addHostMeasurements(
  get: () => MeasureStore,
  setMeasurements: (measurements: Measurement[]) => void,
  msg: { segments: readonly HostSegment[]; keep?: boolean },
  offset: Vec3,
): string[] {
  const drop = msg.keep ? new Set<string>() : new Set(hostIds);
  if (!msg.keep) hostIds = [];
  const kept = get().measurements.filter((m) => !drop.has(m.id));
  const added: Measurement[] = msg.segments.map((seg) => {
    const start = at(ifcPointToRender(seg.a, offset));
    const end = at(ifcPointToRender(seg.b, offset));
    const distance = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);
    const { kind, value, unit, width } = seg;
    return { id: `aim-m-${Date.now()}-${++counter}`, start, end, distance, aim: { kind, value, unit, width } };
  });
  if (drop.size || added.length) setMeasurements([...kept, ...added]);
  const ids = added.map((m) => m.id);
  hostIds.push(...ids);
  return ids;
}
