/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM: the 2D drawing over the 3D cut (ifc-lite's `show3DOverlay`) is off in the AIM host (16 Dec). Upstream turns it
 * on by default, so every cut from the section toolbar drew the plan lines of the cut floor floating in the model,
 * which reads as an underlay nobody turned on. The 12 Dec fix (`applyDrawingOverlay` in `useAimViewCommands.ts`) only
 * covered cuts sent by the host; this covers the toolbar cut, a reset and a restored per-model entry (which saved the
 * upstream default). The user can still turn it on for the session with the 3D overlay button of the 2D drawing panel.
 */

import { isAimEmbedded } from './aimEmbedded.js';

/** Display options with the 3D drawing overlay off when the viewer runs inside the AIM host; otherwise unchanged. */
export function aimDrawingDisplay<T extends { show3DOverlay: boolean }>(options: T, embedded: boolean = isAimEmbedded()): T {
  return embedded && options.show3DOverlay ? { ...options, show3DOverlay: false } : options;
}
