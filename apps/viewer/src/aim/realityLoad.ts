/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The logic of the layer Reality on its first use (AIM D-413). Apart from the store, which the start of the viewer has: a dynamic import there costs a list of files. */
let logic: Promise<typeof import('./realityLayer.js')> | null = null;
export const withReality = <T>(run: (m: typeof import('./realityLayer.js')) => T | Promise<T>): Promise<T> =>
  (logic ??= import('./realityLayer.js')).then(run);

let change: Promise<typeof import('./realityChange.js')> | null = null;
/** Making a change from the marks (AIM D-462). */
export const withChange = <T>(run: (m: typeof import('./realityChange.js')) => T | Promise<T>): Promise<T> =>
  (change ??= import('./realityChange.js')).then(run);
