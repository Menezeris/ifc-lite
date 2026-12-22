/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Setup of the digitization in the viewer (AIM D-303): project values through the host, impact before saving. */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { render, cleanup } from '@/test/render.js';
import { handlePassportResult, stopDigitize } from './aimDigitize.js';
import { SOURCE } from './bridge-core.js';
import { setIdsHostPost } from './idsHost.js';
import { isPassportLabel } from './AimStoreyElevation';
import AimStoreyElevationEditor from './AimStoreyElevationEditor';
import AimProjectGeoref from './AimProjectGeoref';
import { cancelRebuildAsks, georefBody, georefProblem, parseGeoref, parseStoreys, usePassportSetup } from './passportSetup.js';
import { useAimUnderlays3d } from './aimUnderlays3d.js';

const STOREY = { id: 's2', ifc_guid: 'guid-2np', name: '2NP', elevation: 5, height: 4.2, editable: true, drawings: 2, rooms: 0, elements: 0 };
type Sent = { action: string; payload: Record<string, unknown> };
let sent: Sent[] = [];
let answers: Record<string, unknown> = {};

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const type = (input: HTMLInputElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const click = (el: Element | null | undefined) => act(async () => {
  (el as HTMLElement).click();
  await new Promise((r) => setTimeout(r, 5));
});
const buttonOf = (root: ParentNode, text: RegExp) => [...root.querySelectorAll('button')].find((b) => text.test(b.textContent ?? ''));

beforeEach(() => {
  sent = [];
  usePassportSetup.setState({ storeys: new Map(), loaded: 'no' });
  setIdsHostPost(((m: { id: string; action: string; payload: Record<string, unknown> }) => {
    sent.push({ action: m.action, payload: m.payload });
    const known = m.action in answers;
    queueMicrotask(() => handlePassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: m.id, ok: known, ...(known ? { data: answers[m.action] } : { error: 'refused' }) }));
  }) as never);
});
afterEach(() => {
  cleanup();
  cancelRebuildAsks();
  stopDigitize();
  setIdsHostPost(null);
  answers = {};
});

describe('values of the project', () => {
  it('knows a light IFC by the label AIM gives it', () => {
    assert.deepEqual(['PASSPORT', 'PASSPORT 02', 'PASSPORT_03', 'PASSPORTY', 'ASR'].map(isPassportLabel), [true, true, true, false, false]);
  });

  it('reads the stored system first, else what the drawings print', () => {
    const drawn = parseGeoref({ stored: null, supported: ['EPSG:5514'], proposal: { crs: 'EPSG:5514', vertical_datum: 'Bpv', orthogonal_height: 199.1 } });
    assert.equal(drawn.origin, 'drawing');
    assert.deepEqual(georefBody(drawn), { crs: 'EPSG:5514', vertical_datum: 'Bpv', orthogonal_height: 199.1, source: 'manual' });
    const stored = parseGeoref({ stored: { crs: 'EPSG:5514', orthogonal_height: 1, eastings: -5, northings: -6, x_axis_abscissa: 0, x_axis_ordinate: 1 } });
    assert.equal(stored.rotation_deg, 90);
    const both = parseGeoref({ stored: { crs: 'EPSG:5514', orthogonal_height: 1 }, proposal: { crs: 'EPSG:5514', orthogonal_height: 199.1 } });
    assert.deepEqual([both.origin, both.orthogonal_height], ['stored', 1]);
    assert.equal(georefBody(stored).rotation_deg, 90);
    assert.equal(parseGeoref({ stored: null, proposal: null }).origin, 'none');
  });

  it('a position is both coordinates or none', () => {
    const v = { crs: 'EPSG:5514', vertical_datum: null, orthogonal_height: 199.1, eastings: null, northings: null, rotation_deg: 0 };
    assert.equal(georefProblem(v), null);
    assert.equal(georefProblem({ ...v, eastings: 1 }), 'position');
    assert.equal(georefProblem({ ...v, orthogonal_height: null }), 'height');
    assert.equal(georefProblem({ ...v, crs: '' }), 'crs');
  });

  it('all drawings turn on and off at once and show 3D', () => {
    useAimUnderlays3d.setState({ hidden: true, overrides: { a: { opacity: 0.4 } } });
    useAimUnderlays3d.getState().setUnderlaysOn(['a', 'b'], true);
    assert.deepEqual(useAimUnderlays3d.getState().overrides, { a: { opacity: 0.4, visible: true }, b: { visible: true } });
    assert.equal(useAimUnderlays3d.getState().hidden, false);
  });
});

describe('height of a storey in the tree', () => {
  const editor = () => render(<AimStoreyElevationEditor guid="guid-2np" name="2NP" label="+5.00 m" fallback={<span>plain</span>} />);

  it('stays a plain label when AIM does not let the storey change', async () => {
    answers = { storeys: { storeys: [{ ...STOREY, editable: false }] } };
    const ui = editor();
    await settle();
    assert.equal(ui.textContent, 'plain');
    assert.equal(parseStoreys({ storeys: [{ ...STOREY, ifc_guid: null }] }).size, 0);
  });

  it('shows the impact before it saves', async () => {
    answers = {
      storeys: { storeys: [STOREY] },
      storey_update: { changed: true, drawings: 2, rooms: 0, elements: 0, heights: [{ id: 's1', name: '1NP', before: 5, after: 5.05 }] },
      wip: { state: {} },
    };
    const ui = editor();
    await settle();
    await click(ui.querySelector('[data-aim-storey-elevation]'));
    const form = document.querySelector('form')!;
    type(form.querySelector('input')!, '5.05');
    await click(buttonOf(form, /Show the impact/));
    assert.deepEqual(sent.at(-1), { action: 'storey_update', payload: { storey_guid: 'guid-2np', change: { elevation: 5.05 }, dry_run: true } });
    assert.match(form.textContent ?? '', /1NP: 5\.000 m to 5\.050 m/);
    await click(buttonOf(form, /^Save$/));
    assert.deepEqual(sent.filter((s) => s.action === 'storey_update').at(-1)?.payload.dry_run, false);
    assert.equal(document.querySelector('form'), null);
  });
});

describe('coordinate system of a light IFC', () => {
  it('is prefilled from the drawings and saved to the project without a position', async () => {
    answers = {
      georeference: { stored: null, supported: ['EPSG:5514'], proposal: { crs: 'EPSG:5514', vertical_datum: 'Bpv', orthogonal_height: 199.1 } },
      georeference_save: { stored: { crs: 'EPSG:5514', vertical_datum: 'Bpv', orthogonal_height: 199.2, x_axis_abscissa: 1, x_axis_ordinate: 0 }, supported: ['EPSG:5514'] },
      wip: { state: {} },
    };
    const ui = render(<AimProjectGeoref fallback={<span>file</span>} />);
    await settle();
    assert.match(ui.textContent ?? '', /Read from the title block/);
    const height = [...ui.querySelectorAll('input')].find((i) => i.value === '199.1')!;
    type(height, '199.2');
    await click(buttonOf(ui, /Save to the project/));
    assert.deepEqual(sent.find((s) => s.action === 'georeference_save')?.payload.georeference, {
      crs: 'EPSG:5514', vertical_datum: 'Bpv', orthogonal_height: 199.2, source: 'manual',
    });
    assert.match(ui.textContent ?? '', /Stored in the project/);
  });

  it('a text that is not a number cannot be saved; a reader sees the values of the file', async () => {
    answers = { georeference: { stored: { crs: 'EPSG:5514', orthogonal_height: 1, x_axis_abscissa: 1, x_axis_ordinate: 0 }, supported: [] } };
    const ui = render(<AimProjectGeoref fallback={<span>file</span>} />);
    await settle();
    type([...ui.querySelectorAll('input')].find((i) => i.value === '1')!, 'x');
    assert.equal(buttonOf(ui, /Save to the project/)?.disabled, true);
    cleanup();
    answers = {};
    const reader = render(<AimProjectGeoref fallback={<span>file</span>} />);
    await settle();
    assert.equal(reader.textContent, 'file');
  });
});
