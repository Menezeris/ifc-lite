/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Georeferencing of the light IFC built from drawings (AIM D-303, step 1). Its coordinate system belongs to the AIM
 * project, not to the file, so in place of the read-only upstream panel this shows the project's values (prefilled from
 * the drawings' title block), lets a person correct them and saves them to the project; AIM then builds the model
 * again. Any other model keeps the upstream panel.
 */

import { lazy, Suspense } from 'react';
import { GeoreferencingPanel, type GeoreferencingPanelProps } from '@/components/viewer/properties/GeoreferencingPanel';
import { useViewerStore } from '@/store';
import { isAimEmbedded } from './aimEmbedded.js';
import { isPassportLabel } from './AimStoreyElevation';
import { modelLabel } from './storeyTreeFlat.js';

const AimProjectGeoref = lazy(() => import('./AimProjectGeoref'));

export function AimGeoreferencingPanel(props: GeoreferencingPanelProps) {
  const passport = useViewerStore((s) => {
    const model = props.modelId ? s.models.get(props.modelId) : undefined;
    return !!model && isAimEmbedded() && isPassportLabel(modelLabel(model.name));
  });
  const panel = <GeoreferencingPanel {...props} />;
  if (!passport) return panel;
  return (
    <Suspense fallback={null}>
      <AimProjectGeoref modelId={props.modelId} coordinateInfo={props.coordinateInfo} lengthUnitScale={props.lengthUnitScale} fallback={panel} />
    </Suspense>
  );
}
