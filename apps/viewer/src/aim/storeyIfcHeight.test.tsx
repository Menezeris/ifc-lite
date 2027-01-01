/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * `storeyOptions` is what the fork's storey pickers, calibrations and records work with: IFC heights (AIM D-477).
 * Upstream's storey list counts from the placed scene; a building with a real altitude was off by the whole of it.
 */
import '@/test/setup-dom.js';
import { afterEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { IfcParser } from '@ifc-lite/parser';
import { render, cleanup } from '@/test/render.js';
import { useViewerStore } from '@/store';
import { fixtureModel } from '@/test/store-fixture.js';
import { emptyPlacementState } from '@/lib/model-placement/state';
import { useFloorplanView, type StoreyOption } from '@/hooks/useFloorplanView.js';
import { cutAtStorey } from './storeyCut.js';
import { planCutY } from './plan2d.js';

const STEP = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('0Proj00000000000000001',$,'Project',$,$,$,$,$,#3);
#2=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);
#3=IFCUNITASSIGNMENT((#2));
#4=IFCBUILDING('0Bldg00000000000000001',$,'Building',$,$,#11,$,$,.ELEMENT.,$,$,$);
#5=IFCBUILDINGSTOREY('0Story0000000000000001',$,'2.NP',$,$,#14,$,$,.ELEMENT.,3.);
#6=IFCRELAGGREGATES('0Rels00000000000000001',$,$,$,#1,(#4));
#7=IFCRELAGGREGATES('0Rels00000000000000002',$,$,$,#4,(#5));
#11=IFCLOCALPLACEMENT($,#12);
#12=IFCAXIS2PLACEMENT3D(#13,$,$);
#13=IFCCARTESIANPOINT((0.,0.,200.));
#14=IFCLOCALPLACEMENT(#11,#15);
#15=IFCAXIS2PLACEMENT3D(#16,$,$);
#16=IFCCARTESIANPOINT((0.,0.,3.));
ENDSEC;
END-ISO-10303-21;`;

afterEach(() => cleanup());

it('a storey 203 m above sea level is listed at 203 m and cut at the asked height above its floor', async () => {
  const ifcDataStore = await new IfcParser().parseColumnar(new TextEncoder().encode(STEP).buffer as ArrayBuffer, { disableWorkerScan: true });
  const box = { min: { x: 0, y: 0, z: 0 }, max: { x: 10, y: 8, z: 8 } };
  const model = {
    ...fixtureModel('a'), ifcDataStore,
    geometryResult: {
      meshes: [], totalVertices: 0, totalTriangles: 0,
      coordinateInfo: { originShift: { x: 0, y: 200, z: 0 }, originalBounds: box, shiftedBounds: box, hasLargeCoordinates: false },
    },
  };
  let options: StoreyOption[] = [];
  const Probe = () => { options = useFloorplanView().storeyOptions; return null; };
  act(() => useViewerStore.setState({ models: new Map([['a', model]]), geometryResult: null, ifcDataStore: null, modelPlacement: emptyPlacementState() }));
  render(<Probe />);
  const [storey] = options;
  assert.ok(Math.abs(storey.elevation - 203) < 1e-6, `listed at ${storey.elevation}`);
  act(() => { assert.ok(cutAtStorey(storey, 1.2, false, () => {})); });
  const y = planCutY();
  assert.ok(y !== null && Math.abs(y - 4.2) < 1e-6, `cut at ${y} m of the scene`);
});
