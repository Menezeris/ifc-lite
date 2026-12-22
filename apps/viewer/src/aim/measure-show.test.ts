/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import type { Measurement } from '../store/types.js';
import { addHostMeasurements, type MeasureStore } from './hostMeasurements.js';
import { isViewMessage } from './view-protocol.js';

const S = 'aim-bridge';
const seg = (ax: number, bx: number) => ({ a: { x: ax, y: 2, z: 3 }, b: { x: bx, y: 2, z: 3 } });

describe('kóta od hosta, MEASURE_SHOW (AIM D-124)', () => {
  let state: MeasureStore;
  const get = () => state;
  const setMeasurements = (measurements: Measurement[]) => { state.measurements = measurements; };
  const userMeasurement = (): Measurement => ({
    id: 'user-1',
    start: { x: 0, y: 0, z: 0, screenX: 0, screenY: 0 },
    end: { x: 0, y: 1, z: 0, screenX: 0, screenY: 0 },
    distance: 1,
  });

  beforeEach(() => {
    state = { measurements: [] };
    // Vyprázdni pamäť kót od hosta z predošlého testu (správa bez keep ich nahrádza).
    addHostMeasurements(get, setMeasurements, { segments: [] }, { x: 0, y: 0, z: 0 });
  });

  it('úsek z IFC sveta (Z hore) do render rámca (Y hore, posunutý) so vzdialenosťou', () => {
    const ids = addHostMeasurements(get, setMeasurements, { segments: [seg(101, 104)] }, { x: 100, y: 0, z: 0 });
    assert.equal(ids.length, 1);
    const [m] = state.measurements;
    assert.deepEqual([m.start.x, m.start.y, m.start.z], [1, 3, -2]);
    assert.deepEqual([m.end.x, m.end.y, m.end.z], [4, 3, -2]);
    assert.equal(m.distance, 3);
  });

  it('nová správa nahradí kóty od hosta, s keep pridá; meranie používateľa ostane', () => {
    state.measurements = [userMeasurement()];
    const userId = state.measurements[0].id;

    addHostMeasurements(get, setMeasurements, { segments: [seg(0, 1), seg(0, 2)] }, { x: 0, y: 0, z: 0 });
    assert.equal(state.measurements.length, 3);
    addHostMeasurements(get, setMeasurements, { segments: [seg(0, 5)] }, { x: 0, y: 0, z: 0 });
    assert.deepEqual(state.measurements.map((m) => m.distance), [1, 5]);
    assert.equal(state.measurements[0].id, userId);
    addHostMeasurements(get, setMeasurements, { segments: [seg(0, 7)], keep: true }, { x: 0, y: 0, z: 0 });
    assert.deepEqual(state.measurements.map((m) => m.distance), [1, 5, 7]);
  });

  it('prázdna správa zmaže kóty od hosta, meranie používateľa ostane (AIM D-152)', () => {
    const origin = { x: 0, y: 0, z: 0 };
    state.measurements = [userMeasurement()];
    const userId = state.measurements[0].id;
    addHostMeasurements(get, setMeasurements, { segments: [seg(0, 1), seg(0, 2)] }, origin);
    assert.equal(state.measurements.length, 3);
    assert.deepEqual(addHostMeasurements(get, setMeasurements, { segments: [] }, origin), []);
    assert.deepEqual(state.measurements.map((m) => m.id), [userId]);
    // Druhé zmazanie už nemá čo mazať.
    addHostMeasurements(get, setMeasurements, { segments: [] }, origin);
    assert.deepEqual(state.measurements.map((m) => m.id), [userId]);
  });

  it('kóta od hosta nesie druh a odpočet (kreslí sa bez rozpisu osí), meranie používateľa nie (D-185)', () => {
    state.measurements = [userMeasurement()];
    addHostMeasurements(get, setMeasurements, { segments: [seg(0, 1), { ...seg(0, 2), kind: 'minus', value: 0.16, unit: 'm2' }] }, { x: 0, y: 0, z: 0 });
    assert.equal(state.measurements[0].aim, undefined);
    assert.ok(state.measurements[1].aim);
    assert.deepEqual(state.measurements[2].aim, { kind: 'minus', value: 0.16, unit: 'm2', width: undefined });
  });

  it('správa: 0 až 64 úsekov s konečnými súradnicami, keep len boolean', () => {
    assert.equal(isViewMessage({ source: S, type: 'MEASURE_SHOW', segments: [seg(0, 1)] }), true);
    assert.equal(isViewMessage({ source: S, type: 'MEASURE_SHOW', segments: [seg(0, 1)], keep: true }), true);
    assert.equal(isViewMessage({ source: S, type: 'MEASURE_SHOW', segments: [] }), true);
    for (const bad of [
      { source: S, type: 'MEASURE_SHOW', segments: Array(65).fill(seg(0, 1)) },
      { source: S, type: 'MEASURE_SHOW', segments: [{ a: { x: 0, y: 0, z: 0 } }] },
      { source: S, type: 'MEASURE_SHOW', segments: [{ a: { x: 0, y: 0, z: Number.NaN }, b: { x: 1, y: 0, z: 0 } }] },
      { source: S, type: 'MEASURE_SHOW', segments: [seg(0, 1)], keep: 'yes' },
    ]) {
      assert.equal(isViewMessage(bad), false, JSON.stringify(bad));
    }
  });
});
