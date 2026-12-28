/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Reality Capture pins state (D-073) — capture points pushed by the AIM host
 * over the aim-bridge (CAPTURES_LOAD) and billboarded over the WebGPU canvas by
 * CapturePinLayer. A standalone zustand store (like aimPanelStore): everything
 * AIM lives under src/aim so upstream rebases touch zero shared files (D-071).
 *
 * The layer reads `pins` + the (big store's) camera projection to place DOM
 * markers; a click bounces `CAPTURE_PIN_CLICK` back to the host via `emitClick`,
 * which AimBridge wires to the postMessage channel.
 */

import { create } from 'zustand';

import type { CapturePinWire } from './bridge-protocol.js';
import { usePhotoCamera } from './photoCamera.js';
import { readSiteRecords, type SiteRecord } from './siteRecordList.js';

interface CapturePinsState {
  /** Capture points to billboard (world coords in the viewer Y-up frame). */
  pins: CapturePinWire[];
  /** Every record the host can open (AIM D-448); a pin is a place, so a newer photo there would hide an older one. */
  records: SiteRecord[];
  /** The pins are only those of the host's filter (AIM D-284), while `records` are all. */
  filtered: boolean;
  /** The record open beside the viewer or over it, or null: its pin shows also with the others off. The host says when it closes. */
  selectedId: string | null;
  /** All pins shown in 3D and on plans (AIM D-278): off by default, the list of records toggles it; the pin of an open record always shows. */
  visible: boolean;
  /** Emitter installed by AimBridge — posts CAPTURE_PIN_CLICK to the host. */
  emitClick: ((captureId: string) => void) | null;
  setPins: (pins: CapturePinWire[]) => void;
  /** CAPTURES_LOAD of the host. */
  load: (data: { captures: CapturePinWire[]; records?: unknown; filtered?: boolean; show?: boolean }) => void;
  setVisible: (visible: boolean) => void;
  selectPin: (id: string | null) => void;
  setEmitClick: (fn: ((captureId: string) => void) | null) => void;
  /** User clicked a pin in 3D: select it and notify the host. */
  clickPin: (id: string) => void;
}

export const useCapturePinsStore = create<CapturePinsState>((set, get) => ({
  pins: [],
  records: [],
  filtered: false,
  selectedId: null,
  visible: false,
  emitClick: null,
  setPins: (pins) => set({ pins }),
  load: ({ captures, records, filtered, show }) => {
    set({ pins: captures, records: readSiteRecords(records), filtered: filtered === true });
    if (show) get().setVisible(true); // AIM D-284: a time filter came on in the host
  },
  setVisible: (visible) => set((s) => ({
    visible,
    // Off means off (AIM D-448): the pin of a photo opened earlier stayed. Only the photo the 3D looks from keeps its own.
    selectedId: visible || usePhotoCamera.getState().camera ? s.selectedId : null,
  })),
  selectPin: (selectedId) => set({ selectedId }),
  setEmitClick: (emitClick) => set({ emitClick }),
  clickPin: (id) => {
    set({ selectedId: id });
    get().emitClick?.(id);
  },
}));
