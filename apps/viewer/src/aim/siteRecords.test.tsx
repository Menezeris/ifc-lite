/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** One place for photos, 360 photos and notes (AIM D-448): the ribbon's menu and its twin in the panels of a phone. */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act, type ReactNode } from 'react';
import { render, cleanup } from '@/test/render.js';
import { AimSiteRecordsMenu } from './AimSiteRecordsMenu';
import { AimSiteRecordsMobileEntry } from './AimSiteRecordsMobileEntry';
import type { UnderlaysMenuUi } from './AimUnderlaysMenu';
import { useCapturePinsStore } from './capturePinsStore.js';
import { usePhotoCamera } from './photoCamera.js';

const Plain = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
const UI = {
  Button: ({ active }: { active?: boolean }) => <button type="button" data-testid="trigger" aria-pressed={!!active} />,
  menu: {
    Menu: Plain, Trigger: Plain, Content: Plain, Label: Plain, Separator: () => <hr />,
    CheckboxItem: ({ checked, onCheckedChange, children }: { checked?: boolean; onCheckedChange?: (v: boolean) => void; children: ReactNode }) => (
      <button type="button" data-checked={String(!!checked)} onClick={() => onCheckedChange?.(!checked)}>{children}</button>
    ),
    Item: ({ onSelect, children }: { onSelect?: (e: Event) => void; children: ReactNode }) => (
      <button type="button" onClick={() => onSelect?.(new Event('select'))}>{children}</button>
    ),
  },
} as unknown as UnderlaysMenuUi;

const RECORDS = [
  { id: 'photo', kind: 'photo', room: '1.01', takenAt: '2026-12-27T16:36:00Z' },
  { id: 'pano', kind: 'pano360', room: '1.02', aligned: true },
  { id: 'note', kind: 'note', name: 'Door', personal: true },
];

const ids = (ui: Element) => [...ui.querySelectorAll('[data-aim-site-record]')].map((n) => n.getAttribute('data-aim-site-record'));
const press = (node: Element | null | undefined) => { assert.ok(node); act(() => (node.closest('button') as HTMLButtonElement).click()); };
const trigger = (ui: Element) => ui.querySelector('[data-testid="trigger"]')?.getAttribute('aria-pressed');

describe('photos and notes in one place (AIM D-448)', () => {
  let opened: string[] = [];
  beforeEach(() => {
    opened = [];
    useCapturePinsStore.getState().load({ captures: [], records: RECORDS });
    useCapturePinsStore.setState({ visible: false, filtered: false, selectedId: null, emitClick: (id) => { opened.push(id); } });
  });
  afterEach(() => {
    cleanup();
    useCapturePinsStore.setState({ records: [], visible: false, filtered: false, selectedId: null, emitClick: null });
    usePhotoCamera.setState({ camera: null });
  });

  it('lists all kinds with the pins off, and its switch turns the pins on', () => {
    const ui = render(<AimSiteRecordsMenu ui={UI} />);
    assert.deepEqual(ids(ui).sort(), ['note', 'pano', 'photo']);
    assert.equal(trigger(ui), 'false');
    press(ui.querySelector('[data-aim-site-records-pins]'));
    assert.equal(useCapturePinsStore.getState().visible, true);
    assert.equal(trigger(ui), 'true');
  });

  it('keeps one kind by the filter and opens a record as its pin does', () => {
    const ui = render(<AimSiteRecordsMenu ui={UI} />);
    const chips = ui.querySelectorAll('[data-testid="aim-site-records-kind"]');
    assert.equal(chips.length, 4);
    press(chips[2]);
    assert.deepEqual(ids(ui), ['pano']);
    press(ui.querySelector('[data-aim-site-record="pano"]'));
    assert.deepEqual(opened, ['pano']);
    assert.equal(useCapturePinsStore.getState().selectedId, 'pano');
  });

  it('offers the end of a linked 360 photo and still the others', () => {
    usePhotoCamera.setState({ camera: {} as never });
    const ui = render(<AimSiteRecordsMenu ui={UI} />);
    assert.equal(trigger(ui), 'true');
    assert.equal(ids(ui).length, 3);
    press(ui.querySelector('[data-aim-site-records-end]'));
    assert.equal(usePhotoCamera.getState().camera, null);
  });

  it('is in the panels of a phone: unfolds, switches the pins and closes the panels when a record opens', async () => {
    let closed = 0;
    const ui = render(<AimSiteRecordsMobileEntry onOpen={() => { closed += 1; }} />);
    assert.deepEqual(ids(ui), []);
    press(ui.querySelector('[data-aim-site-records-mobile]'));
    await act(() => new Promise<void>((done) => { setTimeout(done, 300); }));
    assert.equal(ids(ui).length, 3);
    act(() => ui.querySelector<HTMLInputElement>('input[type="checkbox"]')?.click());
    assert.equal(useCapturePinsStore.getState().visible, true);
    press(ui.querySelector('[data-aim-site-record="photo"]'));
    assert.deepEqual([opened, closed], [['photo'], 1]);
  });

  it('is not there without records', () => {
    useCapturePinsStore.getState().load({ captures: [] });
    assert.equal(render(<ul><AimSiteRecordsMobileEntry onOpen={() => {}} /></ul>).querySelector('li'), null);
  });
});
