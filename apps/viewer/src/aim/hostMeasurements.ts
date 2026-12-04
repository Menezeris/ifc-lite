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

export type MeasureMessage = Extract<ViewInboundMessage, { type: 'MEASURE_SHOW' }>;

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
  msg: Pick<MeasureMessage, 'segments' | 'keep'>,
  offset: Vec3,
): string[] {
  const drop = msg.keep ? new Set<string>() : new Set(hostIds);
  if (!msg.keep) hostIds = [];
  const kept = get().measurements.filter((m) => !drop.has(m.id));
  const added: Measurement[] = msg.segments.map((seg) => {
    const start = at(ifcPointToRender(seg.a, offset));
    const end = at(ifcPointToRender(seg.b, offset));
    const distance = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);
    return { id: `aim-m-${Date.now()}-${++counter}`, start, end, distance };
  });
  if (drop.size || added.length) setMeasurements([...kept, ...added]);
  const ids = added.map((m) => m.id);
  hostIds.push(...ids);
  return ids;
}
