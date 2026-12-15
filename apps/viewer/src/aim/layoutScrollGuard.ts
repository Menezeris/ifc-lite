/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM 15 Dec (Samuel: the viewer pane slid up, its toolbar out of view): a box with `overflow: hidden` cannot be
 * scrolled by the user, but `scrollIntoView` and focus still scroll it. When a row of a panel that could not scroll
 * itself was brought into view, the layout boxes above it (the viewer root, the panel columns) moved instead, and
 * the whole viewer stayed shifted. A layout box never means to scroll, so any scroll of a `hidden` box is undone.
 * Real scroll surfaces (`auto`, `scroll`) are left alone.
 */
export function shouldUndoScroll(overflowX: string, overflowY: string): boolean {
  return overflowX === 'hidden' && overflowY === 'hidden';
}

export function installLayoutScrollGuard(doc: Document = document): () => void {
  const onScroll = (event: Event) => {
    const el = event.target;
    if (!(el instanceof HTMLElement)) return;
    if (el.scrollTop === 0 && el.scrollLeft === 0) return;
    const style = getComputedStyle(el);
    if (!shouldUndoScroll(style.overflowX, style.overflowY)) return;
    // Text inputs and editors scroll their own content: never touch a box that holds the focus for typing.
    if (el.isContentEditable || el instanceof HTMLTextAreaElement) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
  };
  doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => doc.removeEventListener('scroll', onScroll, { capture: true });
}
