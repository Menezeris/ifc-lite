/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The 3D | 2D switch on the store (AIM D-477): into 2D, back to exactly the view from before, and what ends 2D. */
import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { useViewerStore, type FederatedModel } from '@/store';
import type { CameraViewpoint } from '@/store/types';
import type { StoreyOption } from '@/hooks/useFloorplanView';
import { fixtureModel } from '@/test/store-fixture.js';
import { emptyPlacementState } from '@/lib/model-placement/state';
import { enterPlan, givePlan, leavePlan, planCutY, planLevels, setPlanStoreys, takePlan } from './plan2d.js';
import { planPans, usePlan2d } from './plan2dStore.js';
import { showSectionCut } from '@/store/section-active';

const s = () => useViewerStore.getState();
/** The model's scene lies 200 m under its IFC heights, as a building with a real altitude does. */
const FRAME = 200;
function model(): FederatedModel {
  const box = { min: { x: 0, y: 0, z: 0 }, max: { x: 10, y: 10, z: 8 } };
  return {
    ...fixtureModel('a'),
    geometryResult: {
      meshes: [], totalVertices: 0, totalTriangles: 0,
      coordinateInfo: { originShift: { x: 0, y: FRAME, z: 0 }, originalBounds: box, shiftedBounds: box, hasLargeCoordinates: false },
    },
  };
}
const storey = (guid: string, elevation: number): StoreyOption =>
  ({ key: `a:${guid}`, guid, name: guid, elevation, info: { modelId: 'a', expressId: Number(guid), name: guid, elevation } });
const FIRST = storey('1', FRAME);
const SECOND = storey('2', FRAME + 3);

const HOME: CameraViewpoint = { position: { x: 30, y: 20, z: 30 }, target: { x: 5, y: 5, z: 4 }, up: { x: 0, y: 1, z: 0 }, fov: 0.8, projectionMode: 'perspective' };
let camera: CameraViewpoint = HOME;
let frames: FrameRequestCallback[] = [];
const real = { raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame };
const tick = (n = 1) => { for (; n > 0; n--) for (const f of frames.splice(0)) f(0); };

beforeEach(() => {
  camera = HOME;
  frames = [];
  globalThis.requestAnimationFrame = (f) => frames.push(f);
  globalThis.cancelAnimationFrame = () => { frames = []; };
  useViewerStore.setState({
    models: new Map([['a', model()]]), geometryResult: null, ifcDataStore: null, modelPlacement: emptyPlacementState(),
    activeTool: 'select', projectionMode: 'perspective', inactiveSectionPlanes: [], selectedStoreys: new Set(),
    sectionPlane: { ...s().sectionPlane, axis: 'front', position: 30, enabled: false, parked: false, custom: undefined },
    cameraCallbacks: { getViewpoint: () => camera, applyViewpoint: (v) => { camera = v; }, frameBounds: async () => true },
  });
  setPlanStoreys([SECOND, FIRST]);
});
afterEach(() => {
  leavePlan();
  usePlan2d.setState({ lastGuid: null, look: 'clean', cutM: 1 });
  Object.assign(globalThis, { requestAnimationFrame: real.raf, cancelAnimationFrame: real.caf });
});

describe('into 2D', () => {
  it('cuts one metre over the floor, looks straight down without perspective, and a drag pans', () => {
    assert.ok(enterPlan(FIRST));
    assert.ok(Math.abs(planCutY()! - 1) < 1e-6);
    assert.equal(s().projectionMode, 'orthographic');
    assert.equal(camera.position.x, camera.target.x);
    assert.ok(camera.position.y > camera.target.y);
    assert.equal(s().sectionPlane.showGizmo, false);
    assert.equal(s().activeTool, 'select');
    assert.ok(planPans());
  });
  it('another storey moves only the cut, the camera stays where the person left it', () => {
    enterPlan(FIRST);
    tick();
    camera = { ...camera, position: { ...camera.position, x: 7 }, target: { ...camera.target, x: 7 } };
    enterPlan(SECOND);
    assert.equal(camera.target.x, 7);
    assert.ok(Math.abs(planCutY()! - 4) < 1e-6);
    assert.equal(usePlan2d.getState().storey?.guid, '2');
  });
  it('a height the person sets holds for the next storey too, and the drawing knows its floor and the next one', () => {
    enterPlan(FIRST, { cutM: 1.5 });
    assert.ok(Math.abs(planCutY()! - 1.5) < 1e-6);
    assert.deepEqual(planLevels() && Object.values(planLevels()!).map((v) => Math.round(v * 100) / 100), [1.5, 0, 3]);
    enterPlan(SECOND);
    assert.ok(Math.abs(planCutY()! - 4.5) < 1e-6);
    assert.equal(planLevels()?.topY, 6);
  });
  it('waits while the model has no height range', () => {
    useViewerStore.setState({ models: new Map() });
    assert.equal(enterPlan(FIRST), false);
    assert.ok(!planPans());
  });
});

describe('out of 2D', () => {
  it('a click on 3D gives back the camera, the projection and the absence of a cut', () => {
    enterPlan(FIRST);
    enterPlan(SECOND);
    leavePlan();
    assert.deepEqual(camera, HOME);
    assert.equal(s().projectionMode, 'perspective');
    assert.equal(planCutY(), null);
    assert.ok(!planPans());
    assert.equal(usePlan2d.getState().lastGuid, '2');
  });
  it('gives back the cut that was on before', () => {
    showSectionCut(useViewerStore.getState, { axis: 'front', position: 30, flipped: false });
    enterPlan(FIRST);
    leavePlan();
    assert.deepEqual([s().sectionPlane.axis, s().sectionPlane.position, s().sectionPlane.enabled], ['front', 30, true]);
  });
  it('turning the model ends 2D and leaves the camera where it was turned', () => {
    enterPlan(FIRST);
    tick(2);
    const turned = { ...camera, position: { x: 30, y: 20, z: 30 } };
    camera = turned;
    tick();
    assert.ok(!planPans());
    assert.equal(camera, turned);
    assert.equal(planCutY(), null);
  });
  it('a vertical cut or a closed cut ends 2D, and the new cut stays', () => {
    enterPlan(FIRST);
    tick();
    showSectionCut(useViewerStore.getState, { axis: 'side', position: 55, flipped: false });
    tick();
    assert.ok(!planPans());
    assert.equal(s().sectionPlane.axis, 'side');
    assert.equal(s().sectionPlane.enabled, true);
  });
  it('the cut moved into another storey stays in 2D and names that storey', () => {
    enterPlan(FIRST);
    tick();
    showSectionCut(useViewerStore.getState, { axis: 'down', position: 45, flipped: false });
    tick();
    assert.equal(usePlan2d.getState().storey?.guid, '2');
    assert.equal(usePlan2d.getState().cutM, 1.5);
  });
});

it('a 3D tile that loses the canvas gets its 2D back, with the way to 3D', () => {
  enterPlan(SECOND);
  const session = takePlan();
  assert.ok(session && !planPans());
  givePlan(session);
  assert.equal(usePlan2d.getState().storey?.guid, '2');
  leavePlan();
  assert.deepEqual(camera, HOME);
});
