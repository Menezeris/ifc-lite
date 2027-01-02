/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Reality Capture pin billboard (D-073) — DOM markers over the WebGPU canvas,
 * re-projected each frame via the camera callbacks. Same mechanism as
 * AnnotationLayer, but AIM-owned (lives under src/aim, D-071) and driven by the
 * standalone capturePinsStore (pins pushed by the host over CAPTURES_LOAD).
 *
 * A click bounces CAPTURE_PIN_CLICK back to the host (via the store's emitter),
 * which opens the capture's gallery / 360° panorama — the 3D→2D→space direction
 * of the bidirectional link. The layer is pointer-events:none; each pin opts in.
 */

import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useViewerStore } from '../store/index.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { AimRoomFillLayer } from './AimRoomFillLayer.js';
import { AimRoomsLayer } from './AimRoomsLayer.js';
import { AimRouteLayer } from './AimRouteLayer.js';
import { AimProposalGhostLayer } from './AimProposalGhostLayer.js';
import { useAimLegendStore } from './aimLegendStore.js';
import { AimLostPinsNotice } from './AimSiteNotePins.js';
import { usePinPlacement, viewOutline } from './capturePinPlace.js';
import { pinAge } from './siteNoteGeometry.js';
import { useAimScans } from './aimScans.js';
import { PIN_TONES, pinIcon, pinTone } from './capturePinLook.js';
import { useCapturePinEdit } from './capturePinEdit.js';
import { usePhotoCamera } from './photoCamera.js';
import { usePlan2d } from './plan2dStore.js';
import { useModelDrafts } from './modelDraftsStore.js';
import { AimPhotoLookOverView } from './AimPhotoLookSlot.js';

/** Malá legenda AIM chat lens (D-125) - modul až keď ju chat zapne. */
const AimLensLegendCard = lazy(() => import('./AimLensLegendCard.js').then((m) => ({ default: m.AimLensLegendCard })));
/** Moving and turning a photo pin (Samuel 15 Dec) - module only while an edit runs. */
const AimCapturePinEdit = lazy(() => import('./AimCapturePinEdit.js').then((m) => ({ default: m.AimCapturePinEdit })));
function AimCapturePinEditSlot() {
  const editing = useCapturePinEdit((s) => s.id !== null);
  return editing ? <Suspense fallback={null}><AimCapturePinEdit /></Suspense> : null;
}
/** Two-point alignment of a LiDAR scan (AIM D-345) and the card of a clicked one (D-479) - modules only while shown. */
const AimScanCard = lazy(() => import('./AimScanCard.js').then((m) => ({ default: m.AimScanCard })));
const AimScanAlign = lazy(() => import('./AimScanAlign.js').then((m) => ({ default: m.AimScanAlign })));
function AimScanAlignSlot() {
  const running = useAimScans((s) => s.align !== null);
  const selected = useAimScans((s) => s.selected !== null);
  return running || selected ? <Suspense fallback={null}>{running ? <AimScanAlign /> : <AimScanCard />}</Suspense> : null;
}
/** The camera of a linked 360 photo (D-371) - module only while a photo is linked. */
const AimPhotoCamera = lazy(() => import('./AimPhotoCamera.js').then((m) => ({ default: m.AimPhotoCamera })));
function AimPhotoCameraSlot() {
  const linked = usePhotoCamera((s) => s.camera !== null);
  return linked ? <Suspense fallback={null}><AimPhotoCamera /></Suspense> : null;
}
/** Drafts of shapes the AI proposes (AIM D-480) - module only while there is one. */
const AimModelDrafts = lazy(() => import('./AimModelDrafts.js').then((m) => ({ default: m.AimModelDrafts })));
function AimModelDraftsSlot() {
  const any = useModelDrafts((s) => s.drafts.length > 0);
  return any ? <Suspense fallback={null}><AimModelDrafts /></Suspense> : null;
}
/** Touch has no Tab: a button for the whole assembly or system of the picked part (AIM D-525) - module only with a finger. */
const AimWholeChip = lazy(() => import('./AimWholeChip.js').then((m) => ({ default: m.AimWholeChip })));
function AimWholeSlot() {
  const on = useViewerStore((s) => s.selectedEntity !== null);
  return on && window.matchMedia?.('(pointer: coarse)').matches ? <Suspense fallback={null}><AimWholeChip /></Suspense> : null;
}
/** The floor plan of the 3D | 2D switch (D-477): the clean drawing and the clicks on cut walls - module only in 2D. */
const AimPlan2dLayer = lazy(() => import('./AimPlan2dLayer.js').then((m) => ({ default: m.AimPlan2dLayer })));
function AimPlan2dSlot() {
  const on = usePlan2d((s) => s.storey !== null);
  return on ? <Suspense fallback={null}><AimPlan2dLayer /></Suspense> : null;
}
function AimLegendSlot() {
  const visible = useAimLegendStore((s) => s.visible);
  return visible ? <Suspense fallback={null}><AimLensLegendCard /></Suspense> : null;
}

interface ProjectedPin {
  id: string;
  kind: 'photo' | 'pano360';
  name?: string;
  thumbUrl?: string;
  count?: number;
  takenAt?: string;
  note?: true;
  personal?: true;
  screen: { x: number; y: number } | null;
  /** The view cone (photo with a heading) or ring (360) on screen, D-272. */
  outline: string | null;
}

const AGE_DOT = { fresh: 'bg-emerald-500', older: 'bg-amber-500', old: 'bg-slate-400' } as const;

export function CapturePinLayer() {
  const linkedPhoto = usePhotoCamera((s) => s.camera !== null && !s.away);
  const { pins: placed, lost } = usePinPlacement();
  const placedRef = useRef(placed);
  placedRef.current = placed;
  const selectedId = useCapturePinsStore((s) => s.selectedId);
  // A thumbnail that does not load (file gone, a signed URL refused) falls back to the icon, never a broken image.
  const [brokenThumbs, setBrokenThumbs] = useState<ReadonlySet<string>>(() => new Set());
  // AIM D-284: the age colour is in days, so the time the layer opened is enough.
  const [now] = useState(() => Date.now());
  const clickPin = useCapturePinsStore((s) => s.clickPin);
  const cameraCallbacks = useViewerStore((s) => s.cameraCallbacks);

  const containerRef = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState<{ width: number; height: number } | null>(null);

  // Mirror the canvas geometry so the overlay sits exactly on top (same
  // ResizeObserver + late-mount MutationObserver dance as AnnotationLayer).
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const parent = container.parentElement;
    if (!parent) return;

    let observer: ResizeObserver | null = null;
    const measure = (canvas: HTMLCanvasElement) => {
      const rect = canvas.getBoundingClientRect();
      setBounds({ width: rect.width, height: rect.height });
    };
    const bind = (canvas: HTMLCanvasElement) => {
      measure(canvas);
      observer = new ResizeObserver(() => measure(canvas));
      observer.observe(canvas);
    };

    const initial = parent.querySelector('canvas') as HTMLCanvasElement | null;
    if (initial) {
      bind(initial);
      return () => observer?.disconnect();
    }
    const mutation = new MutationObserver(() => {
      const canvas = parent.querySelector('canvas') as HTMLCanvasElement | null;
      if (canvas) {
        bind(canvas);
        mutation.disconnect();
      }
    });
    mutation.observe(parent, { childList: true, subtree: true });
    return () => {
      mutation.disconnect();
      observer?.disconnect();
    };
  }, []);

  // Per-frame projection tick (world → screen). Idle-cheap: skips setState when
  // nothing moved. Reads the latest pins via the store getState so the loop need
  // not restart on every pins change.
  const [projected, setProjected] = useState<ProjectedPin[]>([]);
  useEffect(() => {
    const project = cameraCallbacks.projectToScreen;
    if (!project) {
      setProjected([]);
      return;
    }
    let raf: number | null = null;
    // Null, not '': with no pin left the first pass must still clear those drawn before (AIM D-448).
    let lastSerialized: string | null = null;
    const tick = () => {
      const next: ProjectedPin[] = placedRef.current.map((p) => {
        const points = viewOutline(p).map((w) => project(w));
        const outline = points.length > 2 && points.every(Boolean)
          ? points.map((q) => `${Math.round(q!.x)},${Math.round(q!.y)}`).join(' ')
          : null;
        return { id: p.id, kind: p.kind, name: p.name, thumbUrl: p.thumbUrl, count: p.count, takenAt: p.takenAt, note: p.note, personal: p.personal, screen: project(p.world), outline };
      });
      const serialized = next
        .map((p) => `${p.id}:${p.screen?.x ?? 'x'}:${p.screen?.y ?? 'y'}:${p.outline ?? ''}:${p.count ?? 1}:${p.takenAt ?? ''}`)
        .join(',');
      if (serialized !== lastSerialized) {
        lastSerialized = serialized;
        setProjected(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
    };
    // Restart the loop when the camera projector changes or pins length changes
    // (new/removed pins need an immediate re-projection).
  }, [cameraCallbacks, placed]);

  // Výplň miestností (D-119, D-125), čiara trasy (D-137) a malá legenda idú v tom istom lenivom module: ViewportContainer je na strope veľkosti.
  if (!bounds) {
    return <><AimPlan2dSlot /><AimRoomFillLayer /><AimRouteLayer /><AimProposalGhostLayer /><AimRoomsLayer /><AimLegendSlot /><AimLostPinsNotice lost={lost} /><AimPhotoLookOverView /><AimScanAlignSlot /><AimModelDraftsSlot /><AimWholeSlot /><div ref={containerRef} className="absolute inset-0 pointer-events-none" /></>;
  }

  return (
    <>
    <AimPlan2dSlot />
    <AimRoomFillLayer />
    <AimRouteLayer />
    <AimProposalGhostLayer />
    <AimRoomsLayer />
    <AimLegendSlot />
    <AimLostPinsNotice lost={lost} />
    <AimPhotoCameraSlot />
    <AimPhotoLookOverView />
    <AimScanAlignSlot />
    <AimModelDraftsSlot />
    <AimWholeSlot />
    <div
      ref={containerRef}
      className="absolute inset-0 pointer-events-none overflow-hidden"
      // No aria-label here: a name on a role-less div is prohibited (axe
      // aria-prohibited-attr), and every pin is a button with its own title.
    >
      <svg className="absolute inset-0 size-full" aria-hidden>
        {projected.map((pin) =>
          pin.outline && !linkedPhoto ? (
            <polygon
              key={pin.id}
              points={pin.outline}
              className={PIN_TONES[pinTone(pin, selectedId === pin.id)].cone}
              strokeWidth={1.5}
            />
          ) : null,
        )}
      </svg>
      {projected.map((pin) => {
        if (!pin.screen || linkedPhoto) return null; // seen from inside a photo, pins would only cover the view
        const isPano = pin.kind === 'pano360';
        const Icon = pinIcon(pin);
        // AIM D-284: a pin is a place; the badge counts its shots, the dot tells the age of the newest one.
        const count = typeof pin.count === 'number' && pin.count > 1 ? Math.floor(pin.count) : null;
        const age = pinAge(pin.takenAt, now);
        const label = [pin.name ?? (isPano ? '360° panoráma' : pin.note ? 'Poznámka' : 'Fotka'), pin.personal ? 'len ja' : null, count ? `${count} ×` : null, pin.takenAt ? pin.takenAt.slice(0, 10) : null]
          .filter(Boolean)
          .join(' · ');
        const thumb = pin.thumbUrl && !brokenThumbs.has(pin.thumbUrl) ? pin.thumbUrl : null;
        // A map marker (15 Dec): a rounded head with the photo or a pictogram, a tip on the exact place, a badge
        // with the kind (colours: capturePinLook); the name shows on hover.
        const { head, tip, badge } = PIN_TONES[pinTone(pin, selectedId === pin.id)];
        return (
          <div
            key={pin.id}
            data-capture-pin-id={pin.id}
            data-capture-pin-kind={pin.kind}
            className="group/pin absolute pointer-events-auto"
            style={{ left: pin.screen.x, top: pin.screen.y, transform: 'translate(-50%, -100%)' }}
          >
            <button
              type="button"
              title={label}
              aria-label={label}
              onClick={() => clickPin(pin.id)}
              className="relative flex flex-col items-center drop-shadow-md transition-transform duration-150 hover:-translate-y-0.5 hover:scale-110 focus-visible:outline-none focus-visible:scale-110"
            >
              <span
                className={`relative flex size-9 items-center justify-center overflow-visible rounded-xl border-2 text-white ${head}`}
              >
                <span className="flex size-full items-center justify-center overflow-hidden rounded-[10px] border-2 border-white">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt=""
                      className="size-full object-cover"
                      onError={() => setBrokenThumbs((prev) => new Set(prev).add(thumb))}
                    />
                  ) : (
                    <Icon className="size-4" strokeWidth={2.25} />
                  )}
                </span>
                {thumb && (
                  <span
                    className={`absolute -right-1.5 -bottom-1.5 flex size-4 items-center justify-center rounded-full border border-white text-white ${badge}`}
                  >
                    <Icon className="size-2.5" strokeWidth={2.5} />
                  </span>
                )}
              </span>
              {count && (
                <span className="absolute -top-2 -right-2 min-w-4 rounded-full border border-white bg-foreground px-1 text-center text-[10px] leading-4 font-semibold text-background">
                  {count > 99 ? '99+' : count}
                </span>
              )}
              {age && (
                <span
                  data-capture-pin-age={age}
                  className={`absolute -top-1 -left-1 size-2.5 rounded-full border border-white ${AGE_DOT[age]}`}
                />
              )}
              <span className={`-mt-px size-0 border-x-[6px] border-t-[7px] border-x-transparent ${tip}`} />
            </button>
            <span className="pointer-events-none absolute bottom-full left-1/2 mb-1 hidden max-w-48 -translate-x-1/2 truncate whitespace-nowrap rounded bg-foreground/85 px-1.5 py-0.5 text-[11px] text-background group-hover/pin:block">
              {label}
            </span>
          </div>
        );
      })}
      <AimCapturePinEditSlot />
    </div>
    </>
  );
}
