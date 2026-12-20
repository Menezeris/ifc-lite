/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Náš kalibrovaný PDF podklad aj v upstream 2D výkrese rezu (AIM; doc "Podklady výkresov: ifc-lite vs AIM",
 * bod 4a a otázka 3, predvolene áno; Samuel 18 Dec "rozbehni to, všetky"). Upstream kreslí do plátna 2D
 * výkresu referenčné obrázky (`drawReferenceImages`, štyri rohy v súradniciach výkresu); tento modul mu podá
 * aj naše podklady v tom istom tvare, len na čítanie, bez upstream úložiska referencií (to je v AIM vypnuté).
 *
 * Ktorý podklad: pôdorys (nie rez D-179) podlažia, ktoré je pod rovinou vodorovného 2D výkresu (to isté
 * pravidlo ako v 3D, `storeyZToDraw`), a len zapnutý okom (stav relácie: oko v Podkladoch na karte AIM,
 * na záložke výkresu, z chatu alebo z uloženého pohľadu). Priehľadnosť ako v 3D. Zvislé výkresy a výkres
 * s vlastnou rovinou podklady nemajú.
 *
 * Raster strany je ten istý ako pre 3D (pdf.js vo workeri, `rasterizeUnderlayForCanvas`), drží sa v malej
 * vyrovnávacej pamäti, kým ho niektorý výkres potrebuje. Export výkresu do SVG/PDF ich zatiaľ nemá (ďalší krok).
 */

import { useEffect, useMemo, useState } from 'react';
import { projectTo2D, type SectionPlaneConfig } from '@ifc-lite/drawing-2d';
import { placementWorldCorners, type DrawingPlacement, type Vec3 } from '@ifc-lite/drawing-underlay';
import type { DrawingReferenceImage } from '@/lib/appearance/references/drawing';
import { useViewerStore, type UnderlayDrawing } from '@/store';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { rasterizeUnderlayForCanvas } from '@/hooks/useDrawingUnderlay';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { underlayOn, type UnderlayOverrides } from './underlaysPlan.js';
import { storeyZToDraw, underlayAtLevel } from './underlayAtCut.js';

/** Podklad na kreslenie v 2D: výkres, jeho placement a štyri rohy v súradniciach 2D výkresu. */
export interface Underlay2d {
  id: string;
  pdfUrl: string;
  page: number;
  opacity: number;
  corners: DrawingReferenceImage['corners'];
}

/** Rohy strany (ľavý horný, pravý horný, pravý dolný, ľavý dolný = poradie `referenceAffineTriangles`). */
export function underlayCorners2d(placement: DrawingPlacement, offset: Vec3, plane: SectionPlaneConfig): DrawingReferenceImage['corners'] | null {
  const c = placementWorldCorners(placement, offset);
  const p = (v: Vec3) => projectTo2D(v, plane.axis, plane.flipped);
  const corners = [p(c.tl), p(c.tr), p(c.br), p(c.bl)] as const;
  const [a, b, , d] = corners;
  const area = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
  return Number.isFinite(area) && Math.abs(area) > 1e-12 ? corners : null;
}

/** Podklady pre jeden 2D výkres (pozri hlavičku); prázdne pre zvislý výkres alebo výkres s vlastnou rovinou. */
export function underlaysFor2d(
  drawings: Iterable<UnderlayDrawing>,
  overrides: UnderlayOverrides,
  plane: SectionPlaneConfig,
  offset: Vec3,
): Underlay2d[] {
  if (plane.axis !== 'y' || plane.customPlane) return [];
  const plans = [...drawings].filter(
    (d): d is UnderlayDrawing & { placement: DrawingPlacement } => !!d.placement && !d.placement.plane,
  );
  // Rovina výkresu je vo svete viewera (Y hore, posunutom o `offset`); podlažia sú v IFC Z. Úroveň sa určí zo
  // všetkých pôdorysov (nie len zapnutých), aby rez pod najnižším podlažím nedostal podklad vyššieho podlažia.
  const draw = storeyZToDraw(plans.map((d) => d.placement.storeyZ), plane.position + offset.y, plane.flipped);
  if (draw === null) return [];
  const out: Underlay2d[] = [];
  for (const d of plans.filter((e) => underlayOn(overrides[e.id]) && underlayAtLevel(e.placement.storeyZ, draw))) {
    const opacity = overrides[d.id]?.opacity ?? d.placement.opacity;
    const corners = opacity > 0 ? underlayCorners2d(d.placement, offset, plane) : null;
    if (corners) out.push({ id: d.id, pdfUrl: d.pdfUrl, page: d.placement.page, opacity, corners });
  }
  return out;
}

/** Najdlhšia hrana rastra pre plátno 2D (menej ako pre 3D textúru; bitmapa ostáva v pamäti). */
const CANVAS_RASTER_PX = 3072;
/** Koľko rastrov držať, keď ich už žiaden výkres nepotrebuje. */
const KEEP_UNUSED = 2;

const rasters = new Map<string, Promise<ImageBitmap | null>>();
const users = new Map<string, number>();
const rasterKey = (u: Pick<Underlay2d, 'pdfUrl' | 'page'>) => `${u.pdfUrl}#${u.page}`;

function retain(key: string, u: Underlay2d): Promise<ImageBitmap | null> {
  users.set(key, (users.get(key) ?? 0) + 1);
  let raster = rasters.get(key);
  if (!raster) {
    raster = rasterizeUnderlayForCanvas(u.pdfUrl, u.page, CANVAS_RASTER_PX).catch((err: unknown) => {
      console.warn('[AIM underlay 2D] page raster failed', err);
      rasters.delete(key);
      return null;
    });
    rasters.set(key, raster);
  }
  return raster;
}

function release(key: string): void {
  const n = (users.get(key) ?? 1) - 1;
  if (n > 0) { users.set(key, n); return; }
  users.delete(key);
  const unused = [...rasters.keys()].filter((k) => !users.has(k));
  for (const k of unused.slice(0, Math.max(0, unused.length - KEEP_UNUSED))) {
    const raster = rasters.get(k);
    rasters.delete(k);
    void raster?.then((image) => image?.close());
  }
}

/**
 * Referenčné obrázky upstream plátna doplnené o naše podklady (AIM-FORK riadok v `Drawing2DCanvas`).
 * Naše idú pod upstream referencie (prvé v poli = kreslené prvé).
 */
export function useAimUnderlayImages(upstream: readonly DrawingReferenceImage[], plane: SectionPlaneConfig): readonly DrawingReferenceImage[] {
  const drawings = useViewerStore((s) => s.underlayDrawings);
  const models = useViewerStore((s) => s.models);
  const overrides = useAimUnderlays3d((s) => s.overrides);
  const wanted = useMemo(() => {
    const first = [...models.values()].find((m) => m.geometryResult?.coordinateInfo);
    return underlaysFor2d(drawings.values(), overrides, plane, totalYupOffset(first?.geometryResult?.coordinateInfo));
  }, [drawings, models, overrides, plane]);
  const keys = useMemo(() => [...new Set(wanted.map(rasterKey))].sort().join('|'), [wanted]);
  const [images, setImages] = useState<ReadonlyMap<string, ImageBitmap>>(new Map());

  useEffect(() => {
    if (!keys) return;
    let live = true;
    const held = new Map<string, Underlay2d>();
    for (const u of wanted) held.set(rasterKey(u), u);
    for (const [key, u] of held) {
      void retain(key, u).then((image) => {
        if (live && image) setImages((prev) => (prev.get(key) === image ? prev : new Map(prev).set(key, image)));
      });
    }
    return () => {
      live = false;
      for (const key of held.keys()) release(key);
    };
    // `wanted` sa mení aj pri posune rohov; raster závisí len od strán (`keys`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);

  return useMemo(() => {
    if (wanted.length === 0) return upstream;
    const ours = wanted.flatMap((u): DrawingReferenceImage[] => {
      const image = images.get(rasterKey(u));
      return image ? [{ id: `aim-underlay:${u.id}`, image, corners: u.corners, opacity: u.opacity }] : [];
    });
    return ours.length > 0 ? [...ours, ...upstream] : upstream;
  }, [upstream, wanted, images]);
}
