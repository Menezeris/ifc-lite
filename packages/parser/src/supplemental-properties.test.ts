/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import { afterEach, describe, expect, it } from 'vitest';
import { IfcParser, extractPropertiesOnDemand, setSupplementalPropertySource, supplementalTextProperty } from './index.js';

const WALL = '2O2Fr$t4X7Zf8NOew3FLOH';
const SLAB = '1kTvXnbbzCWw8lcMd1dR4o';

async function parse() {
  const rows = [
    "#1=IFCWALL('" + WALL + "',$,'Wall',$,$,$,$,$,$);",
    "#2=IFCSLAB('" + SLAB + "',$,'Slab',$,$,$,$,$,$);",
    "#3=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('EI60'),$);",
    "#4=IFCPROPERTYSET('0aLx7f$1b2Cv9MZt1hY2Qe',$,'Pset_WallCommon',$,(#3));",
    "#5=IFCRELDEFINESBYPROPERTIES('3bLx7f$1b2Cv9MZt1hY2Qe',$,$,$,(#1),#4);",
    "#6=IFCPROPERTYSINGLEVALUE('Room',$,IFCLABEL('file'),$);",
    "#7=IFCPROPERTYSET('1cLx7f$1b2Cv9MZt1hY2Qe',$,'AIM',$,(#6));",
    "#8=IFCRELDEFINESBYPROPERTIES('2dLx7f$1b2Cv9MZt1hY2Qe',$,$,$,(#2),#7);",
  ];
  const bytes = new TextEncoder().encode(`ISO-10303-21;HEADER;FILE_SCHEMA(('IFC4'));ENDSEC;DATA;${rows.join('')}ENDSEC;END-ISO-10303-21;`);
  return new IfcParser().parseColumnar(bytes.buffer as ArrayBuffer, { disableWorkerScan: true });
}

const aim = (room: string) => [{ name: 'AIM', properties: [supplementalTextProperty('Room', room)] }];

describe('AIM D-249 host-supplied property sets', () => {
  afterEach(() => setSupplementalPropertySource(null));

  it('reads only the file without a source', async () => {
    const store = await parse();
    expect(extractPropertiesOnDemand(store, 1).map((set) => set.name)).toEqual(['Pset_WallCommon']);
  });

  it('appends the supplied set of the element by GlobalId, after the file sets', async () => {
    const store = await parse();
    setSupplementalPropertySource((globalId) => (globalId === WALL ? aim('3.02') : null));
    const sets = extractPropertiesOnDemand(store, 1);
    expect(sets.map((set) => set.name)).toEqual(['Pset_WallCommon', 'AIM']);
    expect(sets[1].properties[0]).toMatchObject({ name: 'Room', value: '3.02' });
  });

  it('never replaces a set the file already has under the same name', async () => {
    const store = await parse();
    setSupplementalPropertySource(() => aim('host'));
    const sets = extractPropertiesOnDemand(store, 2);
    expect(sets).toHaveLength(1);
    expect(sets[0].properties[0]).toMatchObject({ name: 'Room', value: 'file' });
  });

  it('hands out copies, so a reader cannot change the source', async () => {
    const store = await parse();
    const supplied = aim('3.02');
    setSupplementalPropertySource(() => supplied);
    extractPropertiesOnDemand(store, 1)[1].properties[0].value = 'changed';
    expect(supplied[0].properties[0].value).toBe('3.02');
  });
});
