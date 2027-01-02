/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Marks of a drawing that have no element (AIM D-536). The host compares every text of the drawing with the model and,
 * while its window "Značky" is open, sends the places without an element (`DOCUMENT_LABELS_SHOW`); they are drawn orange
 * over the page and a click tells the host which one it was (`DOCUMENT_LABEL_PICK`), so it can be joined by hand.
 * The button of the document bar asks the host for that window (`DOCUMENT_LABELS_OPEN`). The fork computes nothing.
 */

import { create } from 'zustand';
import { useAimPanelStore } from './aimPanelStore.js';
import { SOURCE } from './bridge-protocol.js';
import type { DocRegion } from './docRegion.js';

export interface DocLabel extends DocRegion {
  page: number;
  text: string;
  /** Position in the list of the host. */
  index: number;
  picked: boolean;
}

export interface DocLabels {
  docId: string;
  linked: number;
  labels: DocLabel[];
  nonce: number;
}

/** A page is not covered by more boxes than this. */
export const MAX_LABELS = 600;

export const useAimDocLabelsStore = create<{ shown: DocLabels | null }>(() => ({ shown: null }));

let nonce = 0;

/** A box in fractions of the page, cut at its edges; null when it is broken or off the page. */
function boxOf(raw: unknown): DocRegion | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const nums = [r.x, r.y, r.w, r.h];
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [x0, y0, w0, h0] = nums as number[];
  const x = Math.max(0, x0);
  const y = Math.max(0, y0);
  const w = Math.min(1, x0 + w0) - x;
  const h = Math.min(1, y0 + h0) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/** Takes `DOCUMENT_LABELS_SHOW` (untrusted postMessage, origin checked by the caller); false = another message. */
export function handleDocLabelsMessage(data: unknown): boolean {
  const msg = data as { source?: unknown; type?: unknown; documentId?: unknown; linked?: unknown; labels?: unknown } | null;
  if (!msg || msg.source !== SOURCE || msg.type !== 'DOCUMENT_LABELS_SHOW') return false;
  if (typeof msg.documentId !== 'string' || !Array.isArray(msg.labels)) {
    useAimDocLabelsStore.setState({ shown: null });
    return true;
  }
  const labels = msg.labels.slice(0, MAX_LABELS).flatMap((raw: unknown, index): DocLabel[] => {
    const box = boxOf(raw);
    const l = raw as { page?: unknown; text?: unknown; picked?: unknown };
    if (!box || typeof l.page !== 'number' || !Number.isInteger(l.page) || l.page < 1) return [];
    return [{ ...box, page: l.page, text: typeof l.text === 'string' ? l.text.slice(0, 80) : '', index, picked: l.picked === true }];
  });
  useAimDocLabelsStore.setState({ shown: { docId: msg.documentId, linked: typeof msg.linked === 'number' ? msg.linked : 0, labels, nonce: ++nonce } });
  return true;
}

function post(message: { type: 'DOCUMENT_LABELS_OPEN' | 'DOCUMENT_LABEL_PICK'; documentId: string; index?: number }): void {
  const { parentOrigin } = useAimPanelStore.getState();
  window.parent.postMessage({ source: SOURCE, ...message }, parentOrigin ?? '*');
}

/** The button "Značky": the host opens its window for this drawing, or closes it when it is open for it. */
export const postDocLabelsOpen = (documentId: string): void => post({ type: 'DOCUMENT_LABELS_OPEN', documentId });

const LAYER_ATTR = 'data-aim-labels';
const pct = (v: number) => `${+(v * 100).toFixed(3)}%`;

function labelBox(label: DocLabel, docId: string): HTMLElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.setAttribute('aria-label', label.text);
  el.title = label.text;
  Object.assign(el.style, {
    position: 'absolute', left: pct(label.x), top: pct(label.y), width: pct(label.w), height: pct(label.h),
    padding: '0', border: '0', cursor: 'pointer', pointerEvents: 'auto', borderRadius: '2px',
    background: 'rgba(245, 158, 11, 0.25)',
    outline: `${label.picked ? 3 : 1.5}px solid #f59e0b`, outlineOffset: label.picked ? '2px' : '0',
  });
  // The drawing moves by dragging; a press on a mark is a click.
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.addEventListener('pointerup', (e) => e.stopPropagation());
  el.addEventListener('click', () => post({ type: 'DOCUMENT_LABEL_PICK', documentId: docId, index: label.index }));
  return el;
}

/** Draws the marks over the rendered pages of a document; called after every render of its card. */
export function syncLabelLayers(pageEls: Map<number, HTMLDivElement> | null, docId: string, shown: DocLabels | null): void {
  for (const [page, el] of pageEls ?? []) {
    const layer = el.querySelector<HTMLDivElement>(`:scope > [${LAYER_ATTR}]`);
    const labels = shown?.docId === docId ? shown.labels.filter((l) => l.page === page) : [];
    if (labels.length > 0 && layer?.getAttribute(LAYER_ATTR) === String(shown?.nonce)) continue;
    layer?.remove();
    if (labels.length === 0) continue;
    const next = document.createElement('div');
    next.setAttribute(LAYER_ATTR, String(shown?.nonce));
    Object.assign(next.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '11' });
    next.append(...labels.map((l) => labelBox(l, docId)));
    el.appendChild(next);
  }
}
