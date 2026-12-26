/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** AIM D-387: the subset must give the overlay of the whole file, primitive by primitive, or say that it cannot. */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { GeometryProcessor } from '@ifc-lite/geometry';
import { IfcParser, contiguousSourceBytes, type IfcDataStore } from '@ifc-lite/parser';

import { collectFlatSymbolic } from '../lib/overlay-parse/symbolic-flat.js';
import { forwardRefs, OVERLAY_SUBSET_MIN_BYTES, overlaySource, overlaySubset } from './overlaySubset.js';

const bytes = (text: string) => new TextEncoder().encode(text);

/** A grid, an annotation with a line, a text and a coloured fill, and many walls the overlay does not need. */
function model(extra = ''): Uint8Array {
  const walls = Array.from({ length: 400 }, (_, i) =>
    `#${1000 + i}=IFCWALL('2O2Fr$t4X7Zf8NOew3${String(i).padStart(4, '0')}',$,'Wall #30',$,$,#20,$,$,$);`).join('\n');
  return bytes(`ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('a','',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('0O2Fr$t4X7Zf8NOew3FNr2',$,'P',$,$,$,$,(#5),#2);
#2=IFCUNITASSIGNMENT((#3));
#3=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#5=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5,#7,$);
#6=IFCCARTESIANPOINT((0.,0.,0.));
#7=IFCAXIS2PLACEMENT3D(#6,$,$);
#8=IFCCARTESIANPOINT((1000.,2000.,3000.));
#9=IFCAXIS2PLACEMENT3D(#8,$,$);
#20=IFCLOCALPLACEMENT($,#9);
${walls}
#30=IFCCARTESIANPOINT((0.,0.));
#31=IFCCARTESIANPOINT((5000.,0.));
#32=IFCCARTESIANPOINT((0.,5000.));
#33=IFCPOLYLINE((#30,#31));
#34=IFCPOLYLINE((#30,#32));
#35=IFCGRIDAXIS('A',#33,.T.);
#36=IFCGRIDAXIS('1',#34,.T.);
#37=IFCGRID('1O2Fr$t4X7Zf8NOew3FNr2',$,'Grid',$,$,#20,$,(#35),(#36),$,$);
#40=IFCCARTESIANPOINT((5000.,5000.));
#41=IFCPOLYLINE((#30,#31,#40,#30));
#42=IFCANNOTATIONFILLAREA(#41,$);
#43=IFCCOLOURRGB($,0.25,0.5,0.75);
#44=IFCFILLAREASTYLE('f',(#43),$);
#45=IFCSTYLEDITEM(#42,(#44),$);
#46=IFCAXIS2PLACEMENT2D(#40,$);
#47=IFCPLANAREXTENT(1000.,250.);
#48=IFCTEXTLITERALWITHEXTENT('see #1000 (it''s a text)',#46,.RIGHT.,#47,'center');
#49=IFCSHAPEREPRESENTATION(#5,'Annotation','Annotation2D',(#33,#42,#48));
#50=IFCPRODUCTDEFINITIONSHAPE($,$,(#49));
#51=IFCANNOTATION('3O2Fr$t4X7Zf8NOew3FNr2',$,'Note',$,$,#20,#50);
${extra}
ENDSEC;
END-ISO-10303-21;
`);
}

const parse = (source: Uint8Array): Promise<IfcDataStore> => new IfcParser().parseColumnar(source.slice().buffer);

async function overlay(source: Uint8Array) {
  const processor = new GeometryProcessor();
  await processor.init();
  const collection = processor.parseSymbolicRepresentations(source, { x: 0, y: 0, z: 0, needsShift: false });
  assert.ok(collection);
  return collectFlatSymbolic(collection, 'overlay');
}

describe('overlaySubset', () => {
  it('gives the same grids, lines, texts and fills as the whole file', async () => {
    const whole = model();
    const store = await parse(whole);
    const subset = await overlaySubset(store, store.source);
    assert.ok(subset);
    assert.ok(subset.byteLength < whole.byteLength / 4);
    const text = new TextDecoder().decode(subset);
    assert.ok(text.includes("FILE_SCHEMA(('IFC4'))"));
    assert.ok(!text.includes('IFCWALL'));

    const expected = await overlay(whole);
    assert.ok(expected.polyOwner.length > 0 && expected.textOwner.length > 0 && expected.fillOwner.length === 1);
    assert.deepStrictEqual(await overlay(subset), expected);
  });

  it('hands over the whole source when a symbol may be held by the type of an annotation', async () => {
    const store = await parse(model(`#60=IFCTYPEPRODUCT('4O2Fr$t4X7Zf8NOew3FNr2',$,'T',$,$,$,$,$);
#61=IFCRELDEFINESBYTYPE('5O2Fr$t4X7Zf8NOew3FNr2',$,$,$,(#51),#60);`));
    assert.strictEqual(await overlaySubset(store, store.source), null);
  });

  it('hands over the whole source when a record is missing or the index knows no grids', async () => {
    const dangling = await parse(model("#62=IFCGRID('6O2Fr$t4X7Zf8NOew3FNr2',$,'G',$,$,#999,$,(#35),(#36),$,$);"));
    assert.strictEqual(await overlaySubset(dangling, dangling.source), null);
    const empty = { entityIndex: { byId: new Map(), byType: new Map() } } as unknown as IfcDataStore;
    assert.strictEqual(await overlaySubset(empty, contiguousSourceBytes(model())), null);
  });

  it('leaves a small source as it is', async () => {
    const store = await parse(model());
    assert.strictEqual(await overlaySource(store, store.source, true), store.source);
  });

  it('cuts a large source only when the frame of the meshes is known', async () => {
    const small = model();
    const large = new Uint8Array(OVERLAY_SUBSET_MIN_BYTES);
    large.set(small); // the index of the small file fits: its records lie at the same places
    const source = contiguousSourceBytes(large);
    const parsed = await parse(small);
    const store = { source, entityIndex: parsed.entityIndex, deferredEntityIndex: parsed.deferredEntityIndex } as IfcDataStore;
    assert.ok((await overlaySource(store, source, true)).byteLength < small.byteLength);
    assert.strictEqual(await overlaySource(store, source, false), source);
  });
});

describe('forwardRefs', () => {
  it('reads the ids outside of texts, without the one of the record', () => {
    assert.deepStrictEqual(forwardRefs(bytes("#7=IFCX(#12,'#13 it''s #14',(#15,#16),$)")), [12, 15, 16]);
    assert.deepStrictEqual(forwardRefs(bytes('#7=IFCX(#12,#13)'), 1), [12]);
  });
});
