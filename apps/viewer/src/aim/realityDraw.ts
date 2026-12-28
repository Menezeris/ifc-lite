/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The layer Reality on the pages of an open drawing (AIM D-413): draws the marks and takes the pointer while a tool is picked. It lies over the clickable
 * labels of the drawing (docLinks.ts, z-index 10) and stops a stroke before it moves the page; without a tool everything but the numbers lets clicks through.
 */

import { drawn, marksOf, mayStroke, pickTool, pointed, dropDraft, select, setVoice } from './realityLayer.js';
import { shapeFromPath, shapesFromPath, sizeOf, type Box, type Px } from './realityGeometry.js';
import { useAimDocLinksStore, pageKey } from './docLinks.js';
import { useReality, type RealityShape } from './realityLayerStore.js';
import { realitySvg, type DrawnMark } from './realitySvg.js';

const LAYER = 'data-aim-reality-layer';
/** Points of a stroke closer than this (px) say nothing new. */
const STEP = 3;
/** A bigger element (part of the page) under a tapped place is a room or a slab, which the words "it is not here" hardly mean. */
const ELEMENT = 0.02;

/** The smallest element the drawing knows at a place, in fractions of the page (AIM D-412). */
function elementAt(docId: string, page: number, box: Box, { x, y }: Px): Box | null {
  const [px, py] = [(x - box.left) / box.width, (y - box.top) / box.height];
  const under = (useAimDocLinksStore.getState().pages.get(pageKey(docId, page)) ?? [])
    .filter((l) => l.area && l.w * l.h <= ELEMENT && px >= l.x && px <= l.x + l.w && py >= l.y && py <= l.y + l.h)
    .sort((a, b) => a.w * a.h - b.w * b.h)[0];
  return under ? { left: under.x, top: under.y, width: under.w, height: under.h } : null;
}

const typing = (e: Event) => e.target instanceof HTMLElement && (e.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName));

/** The page an element is on: the outermost one, because a layer over the page (AimDigitizeLayer) carries its number too. */
const pageOf = (el: Element | null | undefined): HTMLElement | null => {
  const page = el?.closest<HTMLElement>('[data-page]') ?? null;
  return page && (pageOf(page.parentElement) ?? page);
};

/** The pointer draws: a tool is picked, or the voice alone, which asks only for the place. */
const drawing = () => useReality.getState().tool !== null || useReality.getState().voice;

export function attachReality(root: HTMLElement, docId: string, locale: string): () => void {
  let stroke: { pageEl: HTMLElement; pointer: number; path: Px[] } | null = null;
  const sizes = new Intl.NumberFormat(locale);
  const pages = () => [...root.querySelectorAll<HTMLElement>('[data-page]')].filter((p) => pageOf(p) === p);
  const pageNo = (pageEl: HTMLElement) => Number(pageEl.dataset.page) || 1;
  const labelOf = (kind: string, text: string, mm: number | null | undefined) =>
    [kind === 'cross' ? '' : text, mm ? sizes.format(mm) : ''].filter(Boolean).join(', ');

  const render = (pageEl: HTMLElement) => {
    const { layers, draft, next, selected } = useReality.getState();
    const picked = drawing();
    const layer = layers[docId];
    const page = pageNo(pageEl);
    const marks: DrawnMark[] = (layer ? marksOf(layer, docId) : []).filter((m) => m.page === page && m.id !== draft?.id)
      .map((m) => ({ id: m.id, n: m.n, kind: m.kind, points: m.points, label: labelOf(m.kind, m.text, m.size_mm), selected: m.id === selected }));
    if (draft && draft.document_id === docId && draft.page === page) {
      const n = layer?.marks.find((m) => m.id === draft.id)?.n ?? null;
      marks.push({ id: 'draft', n, kind: draft.kind, points: draft.points, label: labelOf(draft.kind, draft.text, sizeOf(draft.size)), selected: true });
    }
    const waits = next && next.document_id === docId && next.page === page ? next : null;
    const live = (stroke?.pageEl === pageEl ? shapeOf() : null) ?? waits;
    if (live) marks.push({ id: 'live', n: null, kind: live.kind, points: live.points, label: '' });
    let over = pageEl.querySelector<HTMLElement>(`:scope > [${LAYER}]`);
    if (!over) {
      over = document.createElement('div');
      over.setAttribute(LAYER, '');
      Object.assign(over.style, { position: 'absolute', inset: '0', zIndex: '20' });
      pageEl.appendChild(over);
    }
    Object.assign(over.style, { pointerEvents: picked ? 'auto' : 'none', touchAction: picked ? 'none' : '', cursor: picked ? 'crosshair' : '' });
    over.replaceChildren(realitySvg(marks, pageEl.getBoundingClientRect()));
  };
  const renderAll = () => pages().forEach(render);

  function shapeOf(): RealityShape | null {
    const { tool } = useReality.getState();
    if (!stroke || !drawing()) return null;
    const kind = tool ?? 'line';
    const points = shapeFromPath(kind, stroke.pageEl.getBoundingClientRect(), stroke.path);
    return points && { page: pageNo(stroke.pageEl), kind, points };
  }

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || !(e.target instanceof Element)) return;
    const id = e.target.closest('[data-aim-reality-number]')?.parentElement?.dataset.aimRealityMark;
    const pageEl = pageOf(e.target);
    const picked = drawing();
    if (!pageEl || !root.contains(pageEl) || (!picked && !id)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!picked) return id === 'draft' ? undefined : select(id ?? null);
    if (stroke || !mayStroke()) return; // a second finger draws nothing
    stroke = { pageEl, pointer: e.pointerId, path: [{ x: e.clientX, y: e.clientY }] };
  };
  const onMove = (e: PointerEvent) => {
    if (!stroke || e.pointerId !== stroke.pointer) return;
    const last = stroke.path.at(-1)!;
    if (Math.hypot(e.clientX - last.x, e.clientY - last.y) < STEP) return;
    stroke.path.push({ x: e.clientX, y: e.clientY });
    render(stroke.pageEl);
  };
  const end = (e: PointerEvent) => {
    if (!stroke || e.pointerId !== stroke.pointer) return;
    const { pageEl, path } = stroke;
    if (e.type === 'pointerup') path.push({ x: e.clientX, y: e.clientY });
    if (e.type === 'pointerup' && useReality.getState().tool === null) {
      const [box, page] = [pageEl.getBoundingClientRect(), pageNo(pageEl)];
      const shapes = shapesFromPath(box, path, elementAt(docId, page, box, path[0]!));
      stroke = null;
      return shapes ? pointed(docId, page, shapes) : render(pageEl);
    }
    const shape = e.type === 'pointerup' ? shapeOf() : null;
    stroke = null;
    if (shape) drawn(docId, shape);
    else render(pageEl);
  };
  const onKey = (e: KeyboardEvent) => {
    const { tool, draft, voice } = useReality.getState();
    if (e.key !== 'Escape' || typing(e) || (!tool && !draft && !voice)) return;
    e.preventDefault();
    e.stopPropagation();
    if (stroke) {
      const { pageEl } = stroke;
      stroke = null;
      render(pageEl);
    } else if (draft) dropDraft();
    else if (tool) pickTool(null);
    else setVoice(false);
  };

  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((all) => all.forEach(({ target }) => target.isConnected && render(target as HTMLElement)));
  const watch = () => pages().forEach((p) => resize?.observe(p));
  // pages mount as the PDF loads
  const added = new MutationObserver((all) => {
    if (!all.some((r) => [...r.addedNodes].some((n) => n instanceof HTMLElement && (n.dataset.page || n.querySelector('[data-page]'))))) return;
    renderAll();
    watch();
  });
  added.observe(root, { childList: true, subtree: true });
  watch();
  renderAll();
  const unsubscribe = useReality.subscribe(renderAll);
  root.addEventListener('pointerdown', onDown, true);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  window.addEventListener('keydown', onKey, true);
  return () => {
    unsubscribe();
    added.disconnect();
    resize?.disconnect();
    root.querySelectorAll(`[${LAYER}]`).forEach((n) => n.remove());
    root.removeEventListener('pointerdown', onDown, true);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    window.removeEventListener('keydown', onKey, true);
  };
}
