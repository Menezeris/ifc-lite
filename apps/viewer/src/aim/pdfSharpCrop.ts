/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The visible crop of a zoomed PDF page (AIM D-305): what `PdfDocumentView` draws from the vectors over the base raster,
 * when it has to draw it again, and how large the base raster may be. Pure geometry, no DOM.
 */

export interface Box { left: number; top: number; right: number; bottom: number }

/** A crop in CSS px of the page box, `width` = the page width it was computed for. */
export interface PageCrop { x0: number; y0: number; x1: number; y1: number; width: number }

/** Margin around the view, as a part of the view, that a crop adds so that small pans need no new one. */
export const CROP_MARGIN = 0.5;
/** A crop is drawn again once less than this part of the view is left of its margin. */
export const CROP_REDRAW_MARGIN = 0.15;
/** Longest edge of one crop, device px. */
export const CROP_MAX_PX = 4096;

/** Base raster ceiling (longest edge, device px) while most of the page is in view. */
export const BASE_MAX_PX = 4096;
/** Base raster ceiling once the page is much larger than the view: the crop is what people read, the base only backs it. */
export const BASE_BEHIND_CROP_PX = 2048;
/** How many times larger than the view (area) a page is before the smaller ceiling applies. */
const BASE_BEHIND_CROP_AREA = 4;

export function baseRasterCeiling(page: { width: number; height: number }, view: { width: number; height: number }): number {
  const viewArea = view.width * view.height;
  if (viewArea <= 0) return BASE_MAX_PX;
  return page.width * page.height > BASE_BEHIND_CROP_AREA * viewArea ? BASE_BEHIND_CROP_PX : BASE_MAX_PX;
}

/** One axis: the view with its margin, inside the page and at most `cap` long (centred on the visible part). */
function cropAxis(viewStart: number, viewEnd: number, pageSize: number, margin: number, cap: number): [number, number] | null {
  let start = Math.max(0, viewStart - margin);
  let end = Math.min(pageSize, viewEnd + margin);
  if (end <= start) return null;
  if (end - start > cap) {
    const centre = (Math.max(start, viewStart) + Math.min(end, viewEnd)) / 2;
    start = Math.min(Math.max(0, centre - cap / 2), Math.max(0, pageSize - cap));
    end = Math.min(pageSize, start + cap);
  }
  return [start, end];
}

/** The crop to draw for this view, or null when the page is out of it. */
export function visibleCrop(page: Box, view: Box, dpr: number, margin = CROP_MARGIN, maxPx = CROP_MAX_PX): PageCrop | null {
  const width = page.right - page.left;
  const x = cropAxis(view.left - page.left, view.right - page.left, width, (view.right - view.left) * margin, maxPx / dpr);
  const y = cropAxis(view.top - page.top, view.bottom - page.top, page.bottom - page.top, (view.bottom - view.top) * margin, maxPx / dpr);
  return x && y ? { x0: x[0], y0: y[0], x1: x[1], y1: y[1], width } : null;
}

/** Whether a drawn crop still serves the view: the same zoom and enough of its margin left. */
export function cropServes(drawn: PageCrop | null, page: Box, view: Box, dpr: number): boolean {
  if (!drawn || Math.abs(drawn.width - (page.right - page.left)) > 0.5) return false;
  const need = visibleCrop(page, view, dpr, CROP_REDRAW_MARGIN);
  return !!need && drawn.x0 <= need.x0 + 0.5 && drawn.y0 <= need.y0 + 0.5 && drawn.x1 >= need.x1 - 0.5 && drawn.y1 >= need.y1 - 0.5;
}
