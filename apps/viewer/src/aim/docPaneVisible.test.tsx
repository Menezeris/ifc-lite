/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Čo z výkresu vidno, vie host hneď po otvorení (AIM D-412): bez toho po kliku na popisok výkres odsunul vedľa 3D.
 * A výkres vedľa 3D má čitateľnú šírku, aj keď bolo 3D predtým zbalené.
 */

import '@/test/setup-dom.js';
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act, useMemo, useRef } from 'react';
import type { PanelImperativeHandle } from 'react-resizable-panels';
import { render, cleanup } from '@/test/render.js';
import { useViewerStore } from '@/store';
import { useAimDocRegion, useAimDocRegionStore } from './docRegion.js';
import { useAimCenterPanes } from './useAimCenterPanes.js';
import { useAimViewTabs } from './viewTabsStore.js';

const frame = () => new Promise((r) => setTimeout(r, 60));
const rect = (width: number, height: number) => ({ left: 0, top: 0, right: width, bottom: height, x: 0, y: 0, width, height, toJSON: () => ({}) });

function Card({ open }: { open: boolean }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageElsRef = useRef(new Map<number, HTMLDivElement>());
  const aspects = useMemo(() => new Map<number, number>(), []);
  useAimDocRegion({
    docId: 'doc', pdf: (open ? {} : null) as never, bodyWidth: 800, aspects, zoom: 1, currentPage: 1,
    scrollRef, pageElsRef, zoomTo: () => () => {},
  });
  return (
    <div ref={(el) => {
      scrollRef.current = el;
      if (el) {
        el.getBoundingClientRect = () => rect(800, 600);
        Object.defineProperties(el, { clientWidth: { value: 800, configurable: true }, clientHeight: { value: 600, configurable: true } });
      }
    }}>
      <div ref={(el) => {
        if (!el) return;
        el.getBoundingClientRect = () => rect(800, 1200);
        pageElsRef.current.set(1, el);
      }} />
    </div>
  );
}

describe('what the host knows of an open drawing (AIM D-412)', () => {
  afterEach(cleanup);

  it('reports the visible part of a drawing nobody has moved yet', async () => {
    useAimDocRegionStore.setState({ visible: null, request: null });
    render(<Card open />);
    await act(frame);
    const seen = useAimDocRegionStore.getState().visible;
    assert.equal(seen?.document_id, 'doc');
    assert.deepEqual(seen?.visible, { x: 0, y: 0, width: 100, height: 50 });
  });
});

/** A panel as react-resizable-panels keeps it: expanding returns it to the size from before the collapse. */
function panel(size: number): PanelImperativeHandle & { size: number } {
  const p = {
    size,
    collapse: () => { p.size = 0; },
    expand: () => { if (p.size === 0) p.size = 98; },
    getSize: () => ({ asPercentage: p.size, inPixels: p.size * 10 }),
    isCollapsed: () => p.size === 0,
    resize: (to: number | string) => { p.size = parseFloat(String(to)); },
  };
  return p;
}

describe('a drawing moved beside the 3D (AIM D-412)', () => {
  afterEach(cleanup);

  it('gets a readable width when the 3D comes back from under it', async () => {
    const scene = panel(98);
    const doc = panel(2);
    function Panes() {
      const { viewport3dPanelRef, docPanelRef } = useAimCenterPanes(false);
      viewport3dPanelRef.current = scene;
      docPanelRef.current = doc;
      return null;
    }
    const tabs = [{ id: '3d', kind: '3d' as const, label: '3D' }, { id: 'doc:d1', kind: 'doc' as const, label: '1NP', docId: 'd1' }];
    useViewerStore.setState({ docTabs: [{ docId: 'd1', view: {} }] as never, activeDocTabId: 'd1' });
    useAimViewTabs.setState({ tabs, activeId: 'doc:d1', besideId: null, layout: 'single' });
    render(<Panes />);
    assert.equal(scene.size, 0);
    act(() => useAimViewTabs.setState({ activeId: '3d', besideId: 'doc:d1' }));
    assert.equal(doc.size, 42);
    useViewerStore.setState({ docTabs: [], activeDocTabId: null });
  });
});
