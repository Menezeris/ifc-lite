/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The 3D | 2D switch of the viewer (AIM D-477): what the rest of the viewer has to know about it. Tiny on purpose,
 * the drag controls and the animation loop import it at start; the work is in `plan2d.ts` and the drawing layer (lazy).
 * 2D is the same live canvas seen from above with a cut through the storey, never a second surface and never a
 * locked camera (the mode D-161 removed).
 */

import { create } from 'zustand';
import type { RenderOptions } from '@ifc-lite/renderer';
import type { StoreyOption } from '@/hooks/useFloorplanView';

/** `clean` = dark cut walls on white paper, `model` = the model in its colours from above. */
export type PlanLook = 'clean' | 'model';
export const PLAN_LOOKS: readonly PlanLook[] = ['clean', 'model'];

/** The clean drawing: being made, on screen, or not possible (the model stays visible then). */
export type PlanDrawingState = 'idle' | 'working' | 'ready' | 'too-big' | 'failed';

interface Plan2dStore {
  /** The storey on screen in 2D; null = 3D. */
  storey: StoreyOption | null;
  /** Storey shown last, the next click on 2D returns to it. */
  lastGuid: string | null;
  look: PlanLook;
  drawing: PlanDrawingState;
  /** The storey's calibrated drawing lies under the cut. */
  pdfUnder: boolean;
}

export const usePlan2d = create<Plan2dStore>(() => ({
  storey: null, lastGuid: null, look: 'clean', drawing: 'idle', pdfUnder: false,
}));

/** In 2D a drag moves the plan instead of turning it. */
export const planPans = (): boolean => usePlan2d.getState().storey !== null;

type PlanFrame = (options: RenderOptions) => RenderOptions;
let frame: PlanFrame | null = null;
/** The clean drawing takes part in every ordinary frame: it draws itself and leaves the model's surfaces out. */
export function setPlanFrame(next: PlanFrame | null): void {
  frame = next;
}
export const planFrame: PlanFrame = (options) => (frame ? frame(options) : options);
