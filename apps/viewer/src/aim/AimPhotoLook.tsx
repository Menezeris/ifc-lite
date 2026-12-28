/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The quick look at a photo over the 3D view (AIM D-452; Samuel 28 Dec: "rovno vo vieweri sa otvori iba fotka na rychle
 * prezretie"): a plain or a 360 photo, which can be turned while the model stays as it was. From here the record opens in the
 * host, or the photo beside the model. A phone has no room for both, so there one button changes between the photo and the
 * model seen from the same place.
 */

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Box, Columns2, FileText, Image as ImageIcon, Loader2, X } from 'lucide-react';

import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { AimPhotoSteps, usePhotoSteps } from './AimPhotoSteps.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import type { PointerPoint } from './focus-dismiss.js';
import { askPhotoFile, keptPose, startPose, usePhotoLook } from './photoLook.js';
import { dragPose, limitPose, targetOf, usePhotoCamera, type PhotoPose } from './photoCamera.js';
import { spherePainter, type SpherePainter } from './photoSphere.js';
import type { SiteRecord } from './siteRecordList.js';

const TYPING = 'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]';
const BUTTON = 'inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 touch-manipulation focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring';
const QUIET = `${BUTTON} bg-background/15 hover:bg-background/25`;
const GREEN = `${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`;
const WHEEL_STEP = 0.001;
const KEY_STEP_PIXELS = 40;
/** A 3D view smaller than this (a plan is open over it) is no place for a photo; it then takes the whole viewer. */
const SMALLEST_PX = 240;

/** Mounted while a photo is looked at. */
export function AimPhotoLook({ id }: { id: string }) {
  const { t } = useTranslation();
  const record = useCapturePinsStore((s) => s.records.find((r) => r.id === id));
  const openRecord = useCapturePinsStore((s) => s.openRecord);
  const closeLook = useCapturePinsStore((s) => s.closeLook);
  const steps = usePhotoSteps(id, false);
  const file = usePhotoLook((s) => (s.file?.id === id ? s.file : null));
  const linked = usePhotoCamera((s) => s.camera !== null && !s.camera.local);
  const phone = useViewerStore((s) => s.isMobile) && window.matchMedia('(pointer: coarse)').matches;
  const hasView = useCapturePinsStore((s) => s.hasView);
  const [model, setModel] = useState(false);
  const [pose, setPose] = useState<PhotoPose>(() => (record ? startPose(record, null) : { yaw: 0, pitch: 0, fov: 1 }));
  const [seen, setSeen] = useState(id);
  const probe = useRef<HTMLDivElement>(null);
  const [whole, setWhole] = useState(phone || !hasView);

  // Another photo: the same direction, where both know it.
  if (seen !== id && record) {
    const before = useCapturePinsStore.getState().records.find((r) => r.id === seen);
    setSeen(id);
    setPose(startPose(record, keptPose(before, pose)));
  }

  useLayoutEffect(() => {
    const box = probe.current?.getBoundingClientRect();
    if (box && (box.width < SMALLEST_PX || box.height < SMALLEST_PX)) setWhole(true);
  }, []);

  // The record was deleted, or the person may not see it any more.
  useEffect(() => {
    if (!record) closeLook();
  }, [record, closeLook]);

  const endModel = () => {
    setModel(false);
    if (usePhotoCamera.getState().camera?.local) usePhotoCamera.setState({ camera: null, away: false });
  };
  useEffect(() => endModel, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target instanceof Element && e.target.closest(TYPING))) return;
      e.stopImmediatePropagation();
      closeLook();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [closeLook]);

  if (!record) return null;
  const pano = record.kind === 'pano360';
  const go = (next: SiteRecord) => {
    endModel();
    useCapturePinsStore.getState().clickPin(next.id);
  };
  /** The model from the place of the photo, looking as the photo does, when the photo knows both. */
  const showModel = () => {
    setModel(true);
    const known = pano ? record.aligned : record.yaw !== undefined;
    if (linked || (!record.world && !record.anchorGuid)) return;
    const look = known ? pose : { ...pose, yaw: 0, pitch: 0 };
    usePhotoCamera.setState({ camera: { ...look, world: record.world ?? null, guid: record.anchorGuid ?? null, local: true }, away: false });
  };
  const showPhoto = () => {
    const { camera, away } = usePhotoCamera.getState();
    if (pano && record.aligned && camera?.local && !away) setPose({ yaw: camera.yaw, pitch: camera.pitch, fov: camera.fov });
    endModel();
  };
  const compare = () => {
    openRecord(id, 'compare');
    // A plain photo does not turn, so the model turns to it.
    const { getViewpoint, applyViewpoint } = useViewerStore.getState().cameraCallbacks;
    const now = getViewpoint?.();
    if (pano || !record.world || record.yaw === undefined || !now) return;
    applyViewpoint?.({ ...now, position: record.world, target: targetOf(record.world, pose), up: { x: 0, y: 1, z: 0 }, fov: pose.fov, projectionMode: 'perspective' }, true, 300);
  };

  const title = [record.name, record.room].filter(Boolean).join(', ') || t(pano ? 'aimFork.photoMode.label' : 'aimFork.photoLook.photo');
  const area = (
    <div className={`${whole ? 'fixed z-50' : 'absolute z-30'} inset-0 flex flex-col ${model ? 'pointer-events-none' : 'pointer-events-auto bg-neutral-900'}`}
      role="region" aria-label={title} data-aim-photo-look={id} data-shows={model ? 'model' : 'photo'}>
      <div className="@container pointer-events-auto relative z-10 shrink-0 bg-slate-900 text-sm font-medium text-white">
        <div className="flex min-h-11 flex-wrap items-center gap-px pl-4">
          <span className="min-w-24 flex-1 truncate" title={title}>{title}</span>
          {/* On a phone the steps have a row of their own. */}
          <div className="flex min-w-0 flex-wrap items-center gap-px @max-md:order-last @max-md:-ml-4 @max-md:w-[calc(100%+1rem)]">
            {steps && <AimPhotoSteps steps={steps} onGo={go} plainArrows={!pano && !model} />}
          </div>
          <div className="flex items-center gap-px">
            {phone && hasView ? (
              <button type="button" className={GREEN} onClick={model ? showPhoto : showModel} data-aim-photo-switch>
                {model ? <ImageIcon className="h-4 w-4" aria-hidden="true" /> : <Box className="h-4 w-4" aria-hidden="true" />}
                {t(model ? 'aimFork.photoLook.photo' : 'aimFork.photoLook.model')}
              </button>
            ) : record.beside && !phone && (
              <button type="button" className={GREEN} title={t('aimFork.photoLook.compare')} onClick={compare} data-aim-photo-compare>
                <Columns2 className="h-4 w-4" aria-hidden="true" />
                <span className="@max-xl:sr-only">{t('aimFork.photoLook.compare')}</span>
              </button>
            )}
            <button type="button" className={QUIET} title={t('aimFork.photoLook.record')} onClick={() => openRecord(id, 'record')} data-aim-photo-record>
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span className="@max-2xl:sr-only">{t('aimFork.photoLook.record')}</span>
            </button>
          </div>
          <button type="button" className={QUIET} title={t('aimFork.photoLook.close')} aria-label={t('aimFork.photoLook.close')} onClick={closeLook} data-aim-photo-close>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      {!model && (
        <div className="relative min-h-0 flex-1" data-aim-photo-picture={file ? (file.blob ? 'ready' : 'failed') : 'loading'}>
          {!file && <Loader2 className="absolute inset-0 m-auto h-6 w-6 animate-spin text-white" aria-hidden="true" />}
          {file && !file.blob && (
            <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-sm text-white">
              {t('aimFork.photoLook.failed')}
              <button type="button" className={QUIET} onClick={() => askPhotoFile(id)}>{t('aimFork.photoLook.again')}</button>
            </div>
          )}
          {file?.blob && (pano
            ? <Sphere key={id} blob={file.blob} heading={record.yaw ?? 0} pose={pose} onPose={setPose} label={title} />
            : <Flat key={id} blob={file.blob} label={title} />)}
        </div>
      )}
    </div>
  );
  return (
    <>
      <div ref={probe} className="pointer-events-none absolute inset-0" />
      {whole ? createPortal(area, document.body) : area}
    </>
  );
}

function Flat({ blob, label }: { blob: Blob; label: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return url ? <img src={url} alt={label} className="absolute inset-0 size-full object-contain" /> : null;
}

function Sphere({ blob, heading, pose, onPose, label }: { blob: Blob; heading: number; pose: PhotoPose; onPose: (pose: PhotoPose) => void; label: string }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [painter, setPainter] = useState<SpherePainter | null>(null);
  const [state, setState] = useState<'wait' | 'ready' | 'flat' | 'failed'>('wait');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const latest = useRef(pose);
  latest.current = pose;
  const pointers = useRef(new Map<number, PointerPoint>());

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let left = false;
    let made: SpherePainter | null = null;
    spherePainter(element, blob).then((next) => {
      made = next;
      if (left) return next?.dispose();
      setPainter(next);
      setState(next ? 'ready' : 'flat');
    }).catch((err: unknown) => {
      console.warn('[aim] the 360 photo could not be drawn', err);
      if (!left) setState('failed');
    });
    const observer = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    // React listens to the wheel passively, so the page would scroll too.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      onPose(limitPose({ ...latest.current, fov: latest.current.fov * (1 + e.deltaY * WHEEL_STEP) }));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    // The graphics card can take the picture away (a phone short of memory): the flat one is better than an empty box.
    const onLost = () => setState('flat');
    element.addEventListener('webglcontextlost', onLost);
    return () => {
      left = true;
      made?.dispose();
      observer.disconnect();
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('webglcontextlost', onLost);
    };
    // The canvas lives as long as its photo: the caller gives every photo a key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!painter || size.width === 0 || size.height === 0) return;
    const frame = requestAnimationFrame(() => painter.draw(pose, heading, size));
    return () => cancelAnimationFrame(frame);
  }, [painter, pose, heading, size]);

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    const next = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([key]) => key !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, next);
    if (other) {
      const spread = Math.hypot(next.x - other.x, next.y - other.y);
      if (spread > 0) onPose(limitPose({ ...pose, fov: (pose.fov * Math.hypot(last.x - other.x, last.y - other.y)) / spread }));
      return;
    }
    onPose(dragPose(pose, next.x - last.x, next.y - last.y, size.height));
  };
  const onUp = (e: ReactPointerEvent<HTMLCanvasElement>) => pointers.current.delete(e.pointerId);

  if (state === 'flat') return <Flat blob={blob} label={label} />;
  if (state === 'failed') return <p role="alert" className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-white">{t('aimFork.photoLook.failed')}</p>;
  return (
    <canvas
      ref={canvas}
      role="application"
      aria-label={label}
      tabIndex={0}
      data-aim-photo-sphere={state}
      data-yaw={pose.yaw.toFixed(3)}
      className="absolute inset-0 size-full cursor-grab touch-none outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={(e) => {
        const by = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (!by || e.shiftKey) return;
        e.preventDefault();
        e.stopPropagation();
        onPose(dragPose(pose, by[0] * KEY_STEP_PIXELS, by[1] * KEY_STEP_PIXELS, size.height));
      }}
    />
  );
}
