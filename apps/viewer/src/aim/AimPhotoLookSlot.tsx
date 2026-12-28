/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Where the quick look at a photo stands (AIM D-452): over the 3D view, or over the whole viewer while no model is open, since the
 * list of records opens photos then too. Its module loads only while a photo is looked at.
 */

import { lazy, Suspense, useEffect } from 'react';
import { useCapturePinsStore } from './capturePinsStore.js';

const AimPhotoLook = lazy(() => import('./AimPhotoLook.js').then((m) => ({ default: m.AimPhotoLook })));

function Look() {
  const id = useCapturePinsStore((s) => s.lookId);
  return id ? <Suspense fallback={null}><AimPhotoLook id={id} /></Suspense> : null;
}

/** Drawn in the layer over the 3D view. */
export function AimPhotoLookOverView() {
  useEffect(() => {
    useCapturePinsStore.setState({ hasView: true });
    return () => useCapturePinsStore.setState({ hasView: false });
  }, []);
  return <Look />;
}

/** Drawn beside the bridge, which is always there. */
export function AimPhotoLookWithoutView() {
  const hasView = useCapturePinsStore((s) => s.hasView);
  return hasView ? null : <Look />;
}
