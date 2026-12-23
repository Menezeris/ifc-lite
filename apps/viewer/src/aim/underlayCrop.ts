/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * A drawing that takes a part of its page (AIM D-180 `region`, D-303 `crop`) keeps only that part on the GPU: a sheet
 * with four elevations is four placements, and four whole A0 rasters would take four times the memory.
 */

import { placementWorldCorners, type DrawingPlacement, type PageRegion, type PlacementCorners, type Vec3 } from '@ifc-lite/drawing-underlay';

/** The region in whole pixels of the raster, at least one pixel each way. */
export function regionPixels(region: PageRegion, width: number, height: number): [x: number, y: number, w: number, h: number] {
  const x = Math.min(Math.round(region.x * width), width - 1);
  const y = Math.min(Math.round(region.y * height), height - 1);
  return [x, y, Math.max(1, Math.min(Math.round(region.w * width), width - x)), Math.max(1, Math.min(Math.round(region.h * height), height - y))];
}

/** The page raster cut to its region; the whole page's bitmap is closed. */
export async function cropToRegion(image: ImageBitmap, region: PageRegion): Promise<ImageBitmap> {
  const [x, y, w, h] = regionPixels(region, image.width, image.height);
  try {
    return await createImageBitmap(image, x, y, w, h);
  } finally {
    image.close();
  }
}

/** World corners of the placement for its cut texture: the quad is the region's, the texture is used whole. */
export function croppedCorners(placement: DrawingPlacement, offset: Vec3): PlacementCorners {
  const { uv: _window, ...corners } = placementWorldCorners(placement, offset);
  return corners;
}

/**
 * Samuel 23 Dec: the drawings in 3D are not cut, the whole sheet with its legend and title block is shown, also for a
 * drawing calibrated with a stored region and for a sheet of several views (each calibrated by its own view, so the
 * others lie beside it). The region stays in the calibration for reading and the parts of the sheet; only the display
 * drops it here, and with it all placements of one page share the same texture key.
 * Only the sheet's main floor plan is shown whole: a section stands upright and another floor plan of the same sheet
 * lies at its own height, so the whole sheet there would show the main plan a second time, standing near the ground
 * or one storey higher (Samuel's 4NP sheet, 23 Dec). Those keep their region (`besidePlan`: a further calibration
 * of a document that already has its main plan).
 */
export function wholeSheet<T extends { region?: PageRegion | null; plane?: unknown }>(placement: T, besidePlan = false): T {
  if (besidePlan || placement.plane) return placement;
  return placement.region ? { ...placement, region: null } : placement;
}
