/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The UI of moving and turning a photo pin (capturePinEdit.ts, Samuel 15 Dec): click its new place or drag the pin
 * over the room at its height, drag the round handle at the end of its view cone to turn it, and fine-tune height, direction and tilt in
 * the bar at the bottom. The point stays inside the room's box. Esc cancels, Enter saves.
 */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Check, Move, X } from 'lucide-react';

import { useTranslation } from '@/i18n';
import { useViewerStore } from '../store/index.js';
import { anchorBoundsLookup, usePlacedPins, type ModelsLike } from './capturePinPlace.js';
import {
  fromDegrees,
  pitchDegrees,
  saveCaptureEdit,
  useCapturePinEdit,
  yawDegrees,
  yawToward,
  type PinDraft,
} from './capturePinEdit.js';
import { isClickGesture, isSceneTarget, type PointerPoint } from './focus-dismiss.js';
import { cameraYaw } from './siteNotePlace.js';
import { CONE_LENGTH, viewerDirection } from './siteNoteGeometry.js';

type Screen = { x: number; y: number } | null;

/** Where the cone's middle edge ends: the handle that turns the pin. */
function tipOf(draft: PinDraft) {
  const d = viewerDirection(draft.yaw);
  const flat = Math.cos(draft.pitch) * CONE_LENGTH;
  return { x: draft.world.x + d.x * flat, y: draft.world.y + Math.sin(draft.pitch) * CONE_LENGTH, z: draft.world.z + d.z * flat };
}

export function AimCapturePinEdit() {
  const { t } = useTranslation();
  const id = useCapturePinEdit((s) => s.id);
  const draft = useCapturePinEdit((s) => s.draft);
  const box = useCapturePinEdit((s) => s.box);
  const placed = usePlacedPins();
  const cameraCallbacks = useViewerStore((s) => s.cameraCallbacks);
  const [screen, setScreen] = useState<{ pin: Screen; tip: Screen }>({ pin: null, tip: null });
  const drag = useRef<'pin' | 'tip' | null>(null);

  // The first frame of an edit: the pin's place and direction, its room's box. A photo with no direction yet looks
  // where the camera looks, so the cone shows at once and the user only corrects it.
  useEffect(() => {
    if (!id || draft) return;
    const pin = placed.find((p) => p.id === id);
    if (!pin) return;
    const models = useViewerStore.getState().models as unknown as ModelsLike;
    const bounds = pin.anchorGuid ? anchorBoundsLookup(models)(pin.anchorGuid) : null;
    const yaw = typeof pin.yaw === 'number' ? pin.yaw : cameraYaw(cameraCallbacks.getViewpoint?.() ?? null) ?? 0;
    useCapturePinEdit.getState().begin(
      { world: pin.world, yaw, pitch: typeof pin.pitch === 'number' ? pin.pitch : 0 },
      bounds ? { min: bounds.min, max: bounds.max } : null,
    );
  }, [id, draft, placed, cameraCallbacks]);

  // Handles follow the camera every frame.
  useEffect(() => {
    const project = cameraCallbacks.projectToScreen;
    if (!project || !id) return;
    let raf = 0;
    let last = '';
    const tick = () => {
      const current = useCapturePinEdit.getState().draft;
      const next = current ? { pin: project(current.world), tip: project(tipOf(current)) } : { pin: null, tip: null };
      const key = `${next.pin?.x},${next.pin?.y},${next.tip?.x},${next.tip?.y}`;
      if (key !== last) {
        last = key;
        setScreen(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cameraCallbacks, id]);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useCapturePinEdit.getState().stop();
      else if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement)) saveCaptureEdit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id]);

  // A click into the scene puts the pin there (D-362). It is taken before the viewer selects the element under it; a
  // drag still turns the camera.
  const editing = id !== null && draft !== null;
  useEffect(() => {
    if (!editing) return;
    let down: PointerPoint | null = null;
    const onPointerDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onClick = (e: MouseEvent) => {
      if (!isSceneTarget((e.target as Element | null)?.tagName) || !down || !isClickGesture(down, { x: e.clientX, y: e.clientY })) return;
      const current = useCapturePinEdit.getState().draft;
      const hit = current && cameraCallbacks.unprojectToFloor?.(e.clientX, e.clientY, current.world.y);
      e.stopPropagation();
      if (hit) useCapturePinEdit.getState().update({ world: { x: hit.x, y: current.world.y, z: hit.z } });
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', onClick, true);
    };
  }, [editing, cameraCallbacks]);

  if (!id || !draft) return null;
  // A text note looks nowhere, so there is nothing to turn.
  const turns = placed.find((p) => p.id === id)?.note !== true;

  const onDown = (what: 'pin' | 'tip') => (e: ReactPointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    drag.current = what;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    const current = useCapturePinEdit.getState().draft;
    const unproject = cameraCallbacks.unprojectToFloor;
    if (!drag.current || !current || !unproject) return;
    e.stopPropagation();
    const hit = unproject(e.clientX, e.clientY, current.world.y);
    if (!hit) return;
    if (drag.current === 'pin') {
      useCapturePinEdit.getState().update({ world: { x: hit.x, y: current.world.y, z: hit.z } });
    } else {
      const yaw = yawToward(current.world, hit);
      if (yaw !== null) useCapturePinEdit.getState().update({ yaw });
    }
  };
  const onUp = (e: ReactPointerEvent<HTMLElement>) => {
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const handle = { onPointerDown: undefined, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp };

  const floor = box ? box.min.y : null;
  const height = floor !== null ? draft.world.y - floor : null;
  const maxHeight = box ? Math.max(0.1, box.max.y - box.min.y) : null;
  const update = useCapturePinEdit.getState().update;

  return (
    <>
      {screen.pin && (
        <span
          {...handle}
          onPointerDown={onDown('pin')}
          data-capture-pin-edit="pin"
          title="Ťahaj pin po miestnosti"
          className="pointer-events-auto absolute h-12 w-10 -translate-x-1/2 -translate-y-full cursor-move touch-none rounded-xl ring-2 ring-orange-500 ring-offset-2"
          style={{ left: screen.pin.x, top: screen.pin.y }}
        />
      )}
      {turns && screen.tip && (
        <span
          {...handle}
          onPointerDown={onDown('tip')}
          data-capture-pin-edit="direction"
          title="Ťahaj na otočenie smeru"
          className="pointer-events-auto absolute size-4 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-2 border-white bg-orange-500 shadow"
          style={{ left: screen.tip.x, top: screen.tip.y }}
        />
      )}
      <div
        role="toolbar"
        aria-label={turns ? 'Poloha a smer fotky' : 'Poloha poznámky'}
        className="pointer-events-auto absolute bottom-10 left-1/2 flex -translate-x-1/2 flex-wrap items-center gap-3 rounded-lg border bg-background/95 px-3 py-2 text-xs shadow-lg"
      >
        <span className="flex items-center gap-1 font-medium">
          <Move className="size-3.5" /> {turns ? 'Poloha fotky' : 'Poloha poznámky'}
        </span>
        <span className="basis-full text-muted-foreground">{box ? t('aimFork.records.moveHintInside') : t('aimFork.records.moveHint')}</span>
        {height !== null && maxHeight !== null && floor !== null && (
          <label className="flex items-center gap-1">
            Výška
            <input
              type="range"
              min={0}
              max={maxHeight}
              step={0.05}
              value={height}
              onChange={(e) => update({ world: { ...draft.world, y: floor + Number(e.target.value) } })}
              className="w-24"
            />
            <span className="w-12 tabular-nums">{height.toFixed(2)} m</span>
          </label>
        )}
        {turns && (
          <>
            <label className="flex items-center gap-1">
              Smer
              <input
                type="range"
                min={0}
                max={359}
                step={1}
                value={yawDegrees(draft.yaw)}
                onChange={(e) => update({ yaw: fromDegrees(Number(e.target.value)) })}
                className="w-24"
              />
              <span className="w-9 tabular-nums">{yawDegrees(draft.yaw)}°</span>
            </label>
            <label className="flex items-center gap-1">
              Sklon
              <input
                type="range"
                min={-80}
                max={80}
                step={1}
                value={pitchDegrees(draft.pitch)}
                onChange={(e) => update({ pitch: fromDegrees(Number(e.target.value)) })}
                className="w-20"
              />
              <span className="w-9 tabular-nums">{pitchDegrees(draft.pitch)}°</span>
            </label>
          </>
        )}
        <button
          type="button"
          onClick={() => useCapturePinEdit.getState().stop()}
          className="flex items-center gap-1 rounded border px-2 py-1 hover:bg-muted"
        >
          <X className="size-3.5" /> Zrušiť
        </button>
        <button
          type="button"
          onClick={() => saveCaptureEdit()}
          className="flex items-center gap-1 rounded bg-primary px-2 py-1 text-primary-foreground hover:bg-primary/90"
        >
          <Check className="size-3.5" /> Uložiť
        </button>
      </div>
    </>
  );
}
