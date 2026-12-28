/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Other places with a 360 photo as rings on the floor (AIM D-453), as Street View has them: one walks from photo to photo by a
 * click in the model. Only the nearest ones of the same storey, so the view stays clear.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { anchorBoundsLookup, type ModelsLike } from './capturePinPlace.js';
import type { Vec3 } from './photoCamera.js';
import type { PhotoSteps } from './photoSteps.js';
import type { SiteRecord } from './siteRecordList.js';
import { PIN_EYE_HEIGHT, pinPointInBounds } from './siteNotePlace.js';

const RING_M = 0.35;
const RING_POINTS = 24;
/** Nearer than this one stands on it, further it is a dot nobody hits (m). */
const NEAR_M = 0.5;
const FAR_M = 25;
const STOREY_M = 2;
const MOST = 6;

type Bounds = { min: Vec3; max: Vec3 };
export interface PhotoRing {
  record: SiteRecord;
  floor: Vec3;
  distance: number;
}

/** The rings to draw from `eye`, the nearest first. */
export function ringsAround(eye: Vec3, steps: Pick<PhotoSteps, 'places' | 'place'>, boundsOf: (guid: string) => Bounds | null): PhotoRing[] {
  return steps.places
    .flatMap(({ record }, index) => {
      if (index === steps.place) return [];
      const bounds = record.anchorGuid ? boundsOf(record.anchorGuid) : null;
      const at = record.world ?? (bounds && pinPointInBounds(bounds));
      if (!at || Math.abs(at.y - eye.y) > STOREY_M) return [];
      const distance = Math.hypot(at.x - eye.x, at.z - eye.z);
      if (distance < NEAR_M || distance > FAR_M) return [];
      // The anchor may be a lamp or a door: only a room has its floor under the camera.
      const room = bounds && at.y - bounds.min.y > NEAR_M && at.y - bounds.min.y < 2 * STOREY_M;
      return [{ record, distance, floor: { x: at.x, y: room ? bounds.min.y : at.y - PIN_EYE_HEIGHT, z: at.z } }];
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MOST);
}

const circle = (c: Vec3): Vec3[] => Array.from({ length: RING_POINTS }, (_, i) => {
  const angle = (i / RING_POINTS) * 2 * Math.PI;
  return { x: c.x + RING_M * Math.cos(angle), y: c.y, z: c.z + RING_M * Math.sin(angle) };
});

interface Drawn { id: string; points: string; x: number; bottom: number }

export function AimPhotoRings({ eye, steps, onGo }: { eye: Vec3; steps: PhotoSteps; onGo: (record: SiteRecord) => void }) {
  const { t, locale } = useTranslation();
  const models = useViewerStore((s) => s.models);
  const project = useViewerStore((s) => s.cameraCallbacks.projectToScreen);
  const boundsOf = useMemo(() => anchorBoundsLookup(models as unknown as ModelsLike, steps.places.length), [models, steps.places.length]);
  const rings = ringsAround(eye, steps, boundsOf);
  // A place behind a wall is lighter, so it does not look like one in this room.
  const room = steps.places[steps.place]?.record.anchorGuid;
  const key = JSON.stringify(rings.map((r) => [r.record.id, r.floor]));
  const [drawn, setDrawn] = useState<Drawn[]>([]);
  const area = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outlines = (JSON.parse(key) as [string, Vec3][]).map(([id, floor]) => ({ id, outline: circle(floor) }));
    let last = '';
    let frame = requestAnimationFrame(function draw() {
      frame = requestAnimationFrame(draw);
      const next = outlines.flatMap(({ id, outline }): Drawn[] => {
        const points = outline.map((p) => project?.(p) ?? null);
        // Behind the camera or cut by its edge: half a ring would be drawn across the view.
        if (points.some((p) => !p)) return [];
        const on = points as { x: number; y: number }[];
        const xs = on.map((p) => p.x);
        const x = Math.round((Math.min(...xs) + Math.max(...xs)) / 2);
        const bottom = Math.round(Math.max(...on.map((p) => p.y)));
        // Beside the view nobody sees it, but the keyboard would still come to its button.
        if (x < 0 || bottom < 0 || x > (area.current?.clientWidth ?? 0) || bottom > (area.current?.clientHeight ?? 0)) return [];
        return [{ id, points: on.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' '), x, bottom }];
      });
      const text = JSON.stringify(next);
      if (text === last) return;
      last = text;
      setDrawn(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [key, project]);

  const metres = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  return (
    <div ref={area} className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg className="absolute inset-0 size-full" aria-hidden="true">
        {drawn.map(({ id, points }) => {
          const ring = rings.find((r) => r.record.id === id);
          return ring && (
            <polygon key={id} points={points} onClick={() => onGo(ring.record)}
              className={`pointer-events-auto cursor-pointer stroke-white hover:fill-violet-500 ${ring.record.anchorGuid === room ? 'fill-violet-600/80' : 'fill-violet-600/40'}`} strokeWidth={3} strokeLinejoin="round" />
          );
        })}
      </svg>
      {drawn.map(({ id, x, bottom }) => {
        const ring = rings.find((r) => r.record.id === id);
        if (!ring) return null;
        const where = ring.record.room ?? ring.record.name;
        const text = [where, `${metres.format(Math.max(1, ring.distance))} m`].filter(Boolean).join(', ');
        return (
          <button key={id} type="button" data-aim-photo-ring={id} onClick={() => onGo(ring.record)} title={t('aimFork.photoLook.goThere')}
            style={{ left: x, top: bottom }}
            className="pointer-events-auto absolute min-h-6 -translate-x-1/2 whitespace-nowrap rounded bg-foreground/70 px-1.5 py-0.5 text-xs font-medium text-background pointer-coarse:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {text}
          </button>
        );
      })}
    </div>
  );
}
