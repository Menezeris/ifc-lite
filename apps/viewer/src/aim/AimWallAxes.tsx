/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The walls over the lowered storey in 3D (AIM D-303 step 3); D-320 moves the editing over the PDF and this goes away. */

import { useMemo, type WheelEvent as ReactWheelEvent } from 'react';
import { ifcToWorld, worldToIfcMetres } from '@ifc-lite/drawing-underlay';
import { useViewerStore } from '@/store';
import { useProjectorTick } from '@/components/viewport-ui/scene';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import type { Vec3 } from './aimRoomFill.js';
import { SNAP_PX, WallCanvas, type WallProjection } from './AimWallCanvas.js';
import { isSceneTarget } from './focus-dismiss.js';

/** The host cuts the walls this high above the floor (AIM lib/viewer-rooms.ts); the axes lie on the cut. */
const CUT_M = 1.1;

function useModelOffset(): Vec3 {
  const models = useViewerStore((s) => s.models);
  return useMemo(() => {
    const first = [...models.values()].find((m) => m.geometryResult?.coordinateInfo);
    return totalYupOffset(first?.geometryResult?.coordinateInfo);
  }, [models]);
}

/** The axes lie over the scene: the wheel over one still zooms it. */
function zoom(e: ReactWheelEvent<SVGSVGElement>): void {
  const canvas = e.currentTarget.parentElement?.querySelector('canvas');
  canvas?.dispatchEvent(new WheelEvent('wheel', e.nativeEvent));
}

export function WallAxes({ elevation }: { elevation: number }) {
  const offset = useModelOffset();
  const project = useViewerStore((s) => s.cameraCallbacks.projectToScreen);
  const unproject = useViewerStore((s) => s.cameraCallbacks.unprojectToFloor);
  const z = elevation + CUT_M;
  void useProjectorTick(!!project);
  if (!project) return null;
  const projection: WallProjection = {
    toScreen: (p) => project(ifcToWorld({ x: p[0], y: p[1] }, z, offset)),
    pointAt: (x, y) => {
      const level = ifcToWorld({ x: 0, y: 0 }, z, offset).y;
      const at = unproject?.(x, y, level);
      const beside = unproject?.(x + SNAP_PX, y, level);
      if (!at || !beside) return null;
      const p = worldToIfcMetres(at, offset);
      return { p: [p.x, p.y], reach: Math.hypot(beside.x - at.x, beside.z - at.z) };
    },
    accepts: (e) => isSceneTarget((e.target as Element | null)?.tagName),
    onWheel: zoom,
  };
  return <WallCanvas projection={projection} />;
}
