/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Rozbaľovací zoznam Podklady na karte AIM (AimUnderlaysMenu.tsx, AIM profil): skupiny výkresov, oko = podklad
 * v 3D v relácii, "Umiestniť do modelu" otvorí panel podkladov s vyžiadanou kalibráciou. Primitíva menu sú tu
 * obyčajné prvky (skutočné menu Radixu sa v happy-dom neotvára), správanie je to isté.
 */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act, type ReactNode } from 'react';
import { render, cleanup } from '@/test/render.js';
import { useViewerStore } from '@/store';
import { aimForkEn } from '@/i18n/catalogues/aim-fork.en';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { useAimCalibrateRequest } from './aimUnderlayPanel';
import { AimUnderlaysMenu, type UnderlaysMenuUi } from './AimUnderlaysMenu';

const Plain = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
const UI = {
  Group: Plain,
  Button: ({ contentLabel }: { contentLabel: string }) => <button type="button" data-testid="trigger">{contentLabel}</button>,
  menu: {
    Menu: Plain,
    Trigger: Plain,
    Content: Plain,
    CheckboxItem: ({ checked, onCheckedChange, children }: { checked?: boolean; onCheckedChange?: (v: boolean) => void; children: ReactNode }) => (
      <label data-kind="check" data-checked={String(!!checked)}>
        <input type="checkbox" checked={!!checked} onChange={() => onCheckedChange?.(!checked)} />
        {children}
      </label>
    ),
    Item: ({ onSelect, children }: { onSelect?: (e: Event) => void; children: ReactNode }) => (
      <button type="button" data-kind="item" onClick={() => onSelect?.(new Event('select'))}>{children}</button>
    ),
    Label: ({ children }: { children: ReactNode }) => <div data-kind="label">{children}</div>,
    Separator: () => <hr />,
  },
  icon: () => null,
} as unknown as UnderlaysMenuUi;

const placement = { storeyGuid: 'S1' } as never;

describe('Podklady na karte AIM', () => {
  beforeEach(() => {
    useAimUnderlays3d.setState({ hidden: true, overrides: {} });
    useAimCalibrateRequest.setState({ pending: null });
    useViewerStore.getState().setUnderlayDrawings([
      { id: 'a', name: 'Pôdorys 1NP', pdfUrl: 'a.pdf', placement },
      { id: 'b', name: 'Nový výkres', pdfUrl: 'b.pdf', placement: null },
    ]);
  });
  afterEach(() => {
    cleanup();
    useViewerStore.getState().setUnderlayDrawings([]);
    useViewerStore.setState({ underlayPanelVisible: false });
  });

  it('lists the drawings by group (no model loaded: storey outside the scene, then not placed)', () => {
    const ui = render(<AimUnderlaysMenu ui={UI} />);
    const labels = [...ui.querySelectorAll('[data-kind="label"]')].map((n) => n.textContent);
    assert.deepEqual(labels, [aimForkEn['aimFork.underlays.groupOther'], aimForkEn['aimFork.underlays.groupUnplaced']]);
    assert.equal(ui.querySelector('[data-testid="trigger"]')?.textContent, aimForkEn['aimFork.underlays.menuLabel']);
  });

  it('the eye of a placed drawing turns it on in 3D for the session', () => {
    const ui = render(<AimUnderlaysMenu ui={UI} />);
    const row = ui.querySelector('[data-aim-underlay="a"]')!.closest('label')!;
    act(() => row.querySelector('input')!.click());
    assert.equal(useAimUnderlays3d.getState().overrides.a?.visible, true);
    assert.equal(useAimUnderlays3d.getState().hidden, false);
  });

  it('"Place into model" opens the underlays panel and asks for the calibration', () => {
    const ui = render(<AimUnderlaysMenu ui={UI} />);
    const item = ui.querySelector('[data-aim-underlay="b"]')!.closest('button')!;
    assert.match(item.textContent ?? '', new RegExp(aimForkEn['aimFork.underlays.place']));
    act(() => item.click());
    assert.equal(useAimCalibrateRequest.getState().pending, 'b');
    assert.equal(useViewerStore.getState().underlayPanelVisible, true);
  });

  it('shows the hint where the drawings come from when there are none', () => {
    act(() => useViewerStore.getState().setUnderlayDrawings([]));
    const ui = render(<AimUnderlaysMenu ui={UI} />);
    assert.equal(ui.querySelector('[data-testid="aim-underlays-menu-empty"]')?.textContent, aimForkEn['aimFork.underlays.empty']);
  });
});
