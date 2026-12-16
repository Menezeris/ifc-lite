/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Records tab of the properties panel (AIM D-278): pure helpers. What is pinned to the selected element or room and
 * lives beside the model rather than in it: photos, 360 and site notes (D-131, D-272) and every document (IFC
 * IfcDocumentReference of the file plus AIM documents, also inherited through type, zone or storey). The tab only
 * renders; grouping, the kind filter and the pin visibility rule live here so they can be tested without React.
 */

import type { CaptureMediaWire } from './documentsQuery.js';

/** Pins to draw in 3D and on plans: all when the AIM ribbon toggle is on, else only the selected one (default off). */
export function shownPins<P extends { id: string }>(pins: readonly P[], visible: boolean, selectedId: string | null): P[] {
  if (visible) return [...pins];
  return selectedId ? pins.filter((p) => p.id === selectedId) : [];
}

/** Kind filter of the photo grid: all, or one media kind code (FOTO, PANO360). */
export type RecordsKind = 'all' | string;

export interface RecordsPhotos {
  /** Attached to the selected element itself. */
  own: CaptureMediaWire[];
  /** At other elements of the room: for a selected room, the photos of its elements (Samuel 16 Dec). */
  elements: CaptureMediaWire[];
  /** In the element's room (or the selected room's own media). */
  room: CaptureMediaWire[];
  /** Media kinds present, with counts, in first-seen order (for the filter buttons). */
  kinds: { code: string; label: string; count: number }[];
  total: number;
}

/** The kind filter buttons show only past this many photos: a short list needs no filter. */
export const RECORDS_FILTER_FROM = 6;

/**
 * The selection's media split into "at this element", "at other elements of the room" and "in the room", filtered by
 * kind. Order stays the host's
 * (newest first, own notes first). Thumbnails go through `thumbSrc`.
 */
export function recordsPhotos(
  media: readonly CaptureMediaWire[] | undefined,
  kind: RecordsKind = 'all',
  hostOrigin: string | null = null,
): RecordsPhotos {
  const own: CaptureMediaWire[] = [];
  const elements: CaptureMediaWire[] = [];
  const room: CaptureMediaWire[] = [];
  const kinds = new Map<string, { code: string; label: string; count: number }>();
  for (const item of media ?? []) {
    const entry = kinds.get(item.kind) ?? { code: item.kind, label: item.kindLabel || item.kind, count: 0 };
    entry.count += 1;
    kinds.set(item.kind, entry);
    if (kind !== 'all' && item.kind !== kind) continue;
    const { thumbUrl, ...rest } = item;
    const src = thumbSrc(thumbUrl, hostOrigin);
    const safe = src ? { ...rest, thumbUrl: src } : rest;
    (item.direct ? own : item.element ? elements : room).push(safe);
  }
  return { own, elements, room, kinds: [...kinds.values()], total: media?.length ?? 0 };
}

/**
 * Thumbnail address: an absolute http(s) URL as is; a site note's thumb is a path on the host's origin (D-272, a
 * redirect to a signed URL), so it is resolved against the parent frame's origin. Anything else is dropped and the
 * grid shows the camera icon.
 */
export function thumbSrc(thumbUrl: string | undefined, hostOrigin: string | null): string | undefined {
  if (!thumbUrl) return undefined;
  if (/^https?:\/\//i.test(thumbUrl)) return thumbUrl;
  if (hostOrigin && /^https?:\/\/[^/]+$/i.test(hostOrigin) && /^\/(?!\/)/.test(thumbUrl)) return hostOrigin + thumbUrl;
  return undefined;
}

/** Count on the tab trigger: photos plus documents (IFC of the file and AIM, which may overlap; the larger wins). */
export function recordsCount(mediaCount: number, ifcDocuments: number, aimDocuments: number): number {
  return mediaCount + Math.max(ifcDocuments, aimDocuments);
}
