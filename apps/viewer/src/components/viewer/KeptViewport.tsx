/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * One 3D viewport for every layout (AIM-FORK, AIM D-515).
 *
 * The phone layout, the desktop layout and the side-by-side drawing each place the viewport in another branch of the tree.
 * A switch between them used to mount a new viewport with a new renderer. The flat meshes came back from the store, the
 * GPU-instanced elements (window frames, mullions) did not: their shards are handed over once and then freed. Inside the
 * AIM app the switch happens often, because hiding the page beside the model changes the width of the frame.
 *
 * So the viewport is mounted once, into an element of its own, and the layouts only say where that element stands.
 */

import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ViewportContainer } from './ViewportContainer';

const KeptElement = createContext<HTMLElement | null>(null);

function createKeptElement(): HTMLElement {
  const element = document.createElement('div');
  element.className = 'h-full w-full';
  element.dataset.keptViewport = '';
  return element;
}

/** Holds the viewport over the layouts. The portal comes last, so a slot has taken the element before the viewport measures it. */
export function KeptViewportHost({ children }: { children: ReactNode }) {
  const [element] = useState(createKeptElement);
  return (
    <KeptElement.Provider value={element}>
      {children}
      {createPortal(<ViewportContainer />, element)}
    </KeptElement.Provider>
  );
}

/** The place of the viewport in one layout. Without a host (a layout rendered alone) it mounts its own. */
export function ViewportSlot() {
  const element = useContext(KeptElement);
  const slot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (element) slot.current?.appendChild(element);
  }, [element]);
  return element ? <div ref={slot} className="h-full w-full" /> : <ViewportContainer />;
}
