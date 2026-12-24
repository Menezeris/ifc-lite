/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The two-point alignment of a scan over the 3D view (AIM D-339): what to click next, the picked points, the result
 * with its error, and Save. Left clicks go to the alignment while it waits for a point; the other buttons and the wheel
 * keep moving the camera. A drag with the left button is no pick. Mounted by CapturePinLayer only while it runs.
 */

import { useEffect, useState } from 'react';
import { getGlobalRenderer } from '@/hooks/useBCF';
import { useTranslation, type TranslationKey } from '@/i18n';
import { useViewerStore } from '@/store';
import { useAimScans } from './aimScans.js';
import { SCAN_ERROR_WARN_M } from './scanSolve.js';
import { alignmentMarkers, cancelAlignment, flipUpAxis, pickAlignmentPoint, restartAlignment, saveAlignment } from './scansRunner.js';

const STEPS: TranslationKey[] = ['aimFork.scans.step1', 'aimFork.scans.step2', 'aimFork.scans.step3', 'aimFork.scans.step4'];
/** Pointer travel (px) up to which a press and release is a click. */
const CLICK_PX = 5;

function usePicking(waiting: boolean): void {
  useEffect(() => {
    const canvas = getGlobalRenderer()?.getCanvas();
    if (!waiting || !canvas) return;
    let from: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { if (e.button === 0) from = { x: e.clientX, y: e.clientY }; };
    // The click must not also select an element; a drag passes through and turns the camera.
    const click = (e: MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > CLICK_PX) return;
      const rect = canvas.getBoundingClientRect();
      pickAlignmentPoint(e.clientX - rect.left, e.clientY - rect.top);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') cancelAlignment(); };
    const cursor = canvas.style.cursor;
    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', down, true);
    canvas.addEventListener('click', click, true);
    window.addEventListener('keydown', key);
    return () => {
      canvas.removeEventListener('pointerdown', down, true);
      canvas.removeEventListener('click', click, true);
      window.removeEventListener('keydown', key);
      canvas.style.cursor = cursor;
    };
  }, [waiting]);
}

interface Marker { key: string; side: 'scan' | 'model'; label: number; x: number; y: number }

function useMarkers(): Marker[] {
  const project = useViewerStore((s) => s.cameraCallbacks.projectToScreen);
  const [markers, setMarkers] = useState<Marker[]>([]);
  useEffect(() => {
    if (!project) return;
    let last = '';
    let raf = requestAnimationFrame(function tick() {
      const next = alignmentMarkers().flatMap(({ side, index, at }) => {
        const p = project(at);
        return p ? [{ key: `${side}${index}`, side, label: index + 1, x: Math.round(p.x), y: Math.round(p.y) }] : [];
      });
      const now = JSON.stringify(next);
      if (now !== last) { last = now; setMarkers(next); }
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [project]);
  return markers;
}

const cm = (metres: number) => (metres * 100).toFixed(metres < 0.1 ? 1 : 0);
const BUTTON = 'rounded border border-border px-2 py-1 hover:bg-muted disabled:opacity-50';

export function AimScanAlign() {
  const { t } = useTranslation();
  const align = useAimScans((s) => s.align);
  const name = useAimScans((s) => s.scans.find((x) => x.documentId === s.align?.documentId)?.name ?? '');
  usePicking(align !== null && align.result === null);
  const markers = useMarkers();
  if (!align) return null;
  const { result, lengths, problem, saving } = align;
  const step = align.scan.length + align.model.length;
  const poor = (result?.error ?? 0) > SCAN_ERROR_WARN_M;

  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>
        {markers.map((m) => (
          <span
            key={m.key}
            data-aim-scan-marker={m.key}
            className={`absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-2xs font-semibold text-white shadow ${m.side === 'scan' ? 'bg-orange-600' : 'bg-sky-600'}`}
            style={{ left: m.x, top: m.y }}
          >
            {m.label}
          </span>
        ))}
      </div>
      <div
        role="dialog"
        aria-label={t('aimFork.scans.alignTitle')}
        data-aim-scan-align-card
        className="pointer-events-auto absolute left-1/2 top-3 z-30 w-[26rem] max-w-[92%] -translate-x-1/2 space-y-2 rounded-lg border border-border bg-background p-3 text-xs text-foreground shadow-lg"
      >
        <p className="truncate font-semibold" title={name}>{t('aimFork.scans.alignTitle')}: {name}</p>
        <div role="status" className="space-y-1">
          {result && lengths ? (
            <>
              <p data-aim-scan-error={result.error}>{t('aimFork.scans.result', { error: cm(result.error ?? 0) })}</p>
              <p className="text-muted-foreground">
                {t('aimFork.scans.lengths', { scan: lengths.scan.toFixed(2), model: lengths.model.toFixed(2) })}
              </p>
              {poor && <p className="text-destructive">{t('aimFork.scans.poor')}</p>}
            </>
          ) : (
            <>
              <p>{step + 1}/4 · {t(STEPS[step])}</p>
              {step >= 2 && <p className="text-muted-foreground">{t('aimFork.scans.hintModel')}</p>}
            </>
          )}
          {problem === 'missed' && <p className="text-destructive">{t(step < 2 ? 'aimFork.scans.missedScan' : 'aimFork.scans.missedModel')}</p>}
          {problem === 'same-point' && <p className="text-destructive">{t('aimFork.scans.samePoint')}</p>}
          {problem === 'save' && <p className="text-destructive">{t('aimFork.scans.saveFailed', { reason: align.problemText ?? '' })}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {result && (
            <button type="button" className={`${BUTTON} border-primary bg-primary text-primary-foreground hover:bg-primary/90`} disabled={saving} onClick={saveAlignment}>
              {t('aimFork.scans.save')}
            </button>
          )}
          {step > 0 && <button type="button" className={BUTTON} disabled={saving} onClick={restartAlignment}>{t('aimFork.scans.restart')}</button>}
          {step === 0 && <button type="button" className={BUTTON} onClick={flipUpAxis}>{t('aimFork.scans.flip')}</button>}
          <button type="button" className={BUTTON} disabled={saving} onClick={cancelAlignment}>{t('aimFork.scans.cancel')}</button>
        </div>
      </div>
    </>
  );
}
