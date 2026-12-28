/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The exact place of a record (AIM D-272, D-404), the store glue: the channel to the host and the click in 3D. While
 * the place mode is on, a click into the scene is taken before the viewer selects anything: the point is where the
 * surface was clicked, not the middle of the element. A drag still turns the camera, and a click beside the model
 * waits for the next one. Wired once per bridge connection from `wireDocumentEvents` (docBridge.ts), so AimBridge
 * stays at its size budget.
 */

import { getAgentViewportHost, type AgentViewportHost } from '@/lib/agent-bridge/viewport-host';
import { useViewerStore } from '@/store';
import { guidForEntity } from './bridge-core.js';
import { isClickGesture, type PointerPoint } from './focus-dismiss.js';
import {
  cancelSiteNote,
  placeSiteNote,
  setSiteNotePost,
  useSiteNotePlace,
  type SiteNoteCancelMessage,
  type SiteNotePlaceMessage,
} from './siteNotePlace.js';

let stopWatching: (() => void) | null = null;

export function wireSiteNotes(post: (msg: SiteNotePlaceMessage | SiteNoteCancelMessage) => void): void {
  setSiteNotePost(post);
  stopWatching?.();
  let stopPick: (() => void) | null = null;
  const unsubscribe = useSiteNotePlace.subscribe(({ placing }, before) => {
    if (placing === before.placing) return;
    stopPick?.();
    stopPick = placing ? watchPick() : null;
  });
  stopWatching = () => {
    unsubscribe();
    stopPick?.();
  };
}

/** The place under the pointer, with the visibility a click of the viewer has: no hidden room is hit. */
function placeAt(host: AgentViewportHost, at: PointerPoint): boolean {
  const rect = host.canvas.getBoundingClientRect();
  const hit = host.renderer.raycastScene(at.x - rect.left, at.y - rect.top, host.getPickOptions())?.intersection;
  if (!hit) return false;
  const { models, resolveGlobalIdFromModels } = useViewerStore.getState();
  const ref = resolveGlobalIdFromModels(hit.expressId);
  const guid = (ref && guidForEntity(models, ref)) ?? null;
  const { x, y, z } = hit.point;
  // No heading: the point is the thing itself, not where somebody stood and looked.
  return placeSiteNote({ guid, storeyGuid: null, world: { x, y, z }, yaw: null, plan: null });
}

/** Listens for the click and for Escape until the returned function ends it. */
function watchPick(): () => void {
  const pointers = new Set<number>();
  let down: PointerPoint | null = null;
  const canvas = getAgentViewportHost()?.canvas ?? null;
  const cursor = canvas?.style.cursor ?? '';
  if (canvas) canvas.style.cursor = 'crosshair';

  const onDown = (e: PointerEvent) => {
    pointers.add(e.pointerId);
    const isScene = e.target === getAgentViewportHost()?.canvas && e.button === 0;
    down = isScene && pointers.size === 1 ? { x: e.clientX, y: e.clientY } : null;
  };
  const onUp = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    const host = getAgentViewportHost();
    const at = { x: e.clientX, y: e.clientY };
    if (e.type === 'pointerup' && host && down && isClickGesture(down, at) && placeAt(host, at)) {
      swallowSelection(host.canvas);
    }
    down = null;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cancelSiteNote();
  };
  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onUp, true);
  window.addEventListener('keydown', onKey);
  return () => {
    if (canvas) canvas.style.cursor = cursor;
    window.removeEventListener('pointerdown', onDown, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onUp, true);
    window.removeEventListener('keydown', onKey);
  };
}

/** How long after the pointer went up its click or touchend may still come. */
const SAME_GESTURE_MS = 400;

/** The rest of the gesture that gave the place selects nothing: the click of a mouse, the touchend of a finger. */
function swallowSelection(canvas: HTMLCanvasElement): void {
  const onRest = (e: Event) => {
    if (e.target !== canvas) return;
    e.stopPropagation();
    if (e.type === 'touchend') {
      e.preventDefault();
      // The touch controls saw the finger come down; without its end they would wait for it.
      canvas.dispatchEvent(new Event('touchcancel'));
    }
    stop();
  };
  const stop = () => {
    clearTimeout(timer);
    window.removeEventListener('click', onRest, true);
    window.removeEventListener('touchend', onRest, { capture: true });
  };
  const timer = setTimeout(stop, SAME_GESTURE_MS);
  window.addEventListener('click', onRest, true);
  window.addEventListener('touchend', onRest, { capture: true, passive: false });
}
