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
import { askPhotoFile, dropPhotoFile } from './photoLook.js';
import { readSiteRecords, type SiteRecord } from './siteRecordList.js';

/**
 * What the host should do with the record (AIM D-453): open it, open it beside the model and turn both together, or go there from
 * the photo already linked. None = as before the quick look.
 */
export type CaptureView = 'record' | 'compare' | 'step';

interface CapturePinsState {
  /** Capture points to billboard (world coords in the viewer Y-up frame). */
  pins: CapturePinWire[];
  /** Every record the host can open (AIM D-448); a pin is a place, so a newer photo there would hide an older one. */
  records: SiteRecord[];
  /** The pins are only those of the host's filter (AIM D-284), while `records` are all. */
  filtered: boolean;
  /** The record open beside the viewer or over it, or null: its pin shows also with the others off. The host says when it closes. */
  selectedId: string | null;
  /** The record open in the host, null when none is (AIM D-448). */
  openId: string | null;
  /** The photo of the quick look over the 3D view (AIM D-453). */
  lookId: string | null;
  /** The host can hand over the pictures; an older one opens every record itself. */
  canLook: boolean;
  /** A 3D view is there to look over; without an open model there is none and the photo takes the whole viewer. */
  hasView: boolean;
  /** All pins shown in 3D and on plans (AIM D-278): off by default, the list of records toggles it; the pin of an open record always shows. */
  visible: boolean;
  /** The person has just switched the pins on: say how many have no place. Pins the host switched on say nothing. */
  sayLost: boolean;
  /** Emitter installed by AimBridge — posts CAPTURE_PIN_CLICK to the host. */
  emitClick: ((captureId: string, view?: CaptureView) => void) | null;
  setPins: (pins: CapturePinWire[]) => void;
  /** CAPTURES_LOAD of the host. */
  load: (data: { captures: CapturePinWire[]; records?: unknown; filtered?: boolean; show?: boolean; look?: unknown }) => void;
  setVisible: (visible: boolean) => void;
  /** The line about pins without a place was closed. */
  closeLost: () => void;
  /** CAPTURE_OPEN of the host. */
  selectPin: (id: string | null) => void;
  setEmitClick: (fn: CapturePinsState['emitClick']) => void;
  /** A pin or a thumbnail was clicked: a photo shows here at once, any other record opens in the host. */
  clickPin: (id: string) => void;
  /** Opens the record in the host; the quick look ends. */
  openRecord: (id: string, view: CaptureView) => void;
  closeLook: () => void;
}

export const useCapturePinsStore = create<CapturePinsState>((set, get) => ({
  pins: [],
  records: [],
  filtered: false,
  selectedId: null,
  openId: null,
  lookId: null,
  canLook: false,
  hasView: false,
  visible: false,
  sayLost: false,
  emitClick: null,
  setPins: (pins) => set({ pins }),
  load: ({ captures, records, filtered, show, look }) => {
    set({ pins: captures, records: readSiteRecords(records), filtered: filtered === true, canLook: look === true });
    if (show && !get().visible) set({ visible: true }); // AIM D-284: a time filter came on in the host
  },
  setVisible: (visible) => set((s) => ({
    visible,
    sayLost: visible,
    // Off means off (AIM D-448): the pin of a photo opened earlier stayed. Only the photo the 3D looks from keeps its own.
    selectedId: visible || usePhotoCamera.getState().camera ? s.selectedId : null,
  })),
  closeLost: () => set({ sayLost: false }),
  selectPin: (openId) => set((s) => ({ openId, selectedId: s.lookId ?? openId })),
  setEmitClick: (emitClick) => {
    if (!emitClick) get().closeLook();
    set({ emitClick });
  },
  clickPin: (id) => {
    const record = get().records.find((r) => r.id === id);
    if (get().canLook && record && record.kind !== 'note') {
      set({ selectedId: id, lookId: id });
      askPhotoFile(id);
      return;
    }
    set({ selectedId: id });
    get().emitClick?.(id);
  },
  openRecord: (id, view) => {
    get().closeLook();
    set({ selectedId: id });
    get().emitClick?.(id, view);
  },
  closeLook: () => {
    if (!get().lookId) return;
    set((s) => ({ lookId: null, selectedId: s.openId }));
    dropPhotoFile();
  },
}));
