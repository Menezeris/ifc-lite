/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Where a panel opened from a button in a toolbar goes on the screen (Samuel 24 Dec: "Návrhy (91)" opened inside its
 * bar, cut off, only a green sliver showed). The panel is drawn over the window (position fixed, in a portal), under
 * the button when there is room, else above it, never past the window's edges, and scrolls on its own.
 */

export interface PopoverBox {
  top?: number;
  bottom?: number;
  left: number;
  maxHeight: number;
}

const GAP = 4;
const EDGE = 8;
/** Below this room under the button the panel opens above it, if there is more room there. */
const MIN_BELOW = 240;

export function popoverBox(
  anchor: { top: number; bottom: number; left: number },
  width: number,
  view: { width: number; height: number },
): PopoverBox {
  const left = Math.max(EDGE, Math.min(anchor.left, view.width - width - EDGE));
  const below = view.height - anchor.bottom - GAP - EDGE;
  const above = anchor.top - GAP - EDGE;
  if (below >= MIN_BELOW || below >= above) return { top: anchor.bottom + GAP, left, maxHeight: Math.max(below, 120) };
  return { bottom: view.height - anchor.top + GAP, left, maxHeight: above };
}
