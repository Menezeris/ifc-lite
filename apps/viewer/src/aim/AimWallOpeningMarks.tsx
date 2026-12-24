/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** One opening in a wall being corrected (AIM D-320): the middle moves it, both its ends change the width. */

import type { PointerEvent as ReactPointerEvent } from 'react';
import type { ScreenPoint } from './AimWallCanvas.js';
import { openingEnds, type OpeningKind, type ShownOpening } from './wallOpenings.js';
import type { P2 } from './wallPlan.js';

export type OpeningGrip = 'a' | 'b' | 'body';

const COLOR: Record<OpeningKind, string> = { door: '#d97706', window: '#0284c7', opening: '#7c3aed' };
const SELECTED = '#2563eb';
const GRIP_PX = 8;
const MIN_BODY_PX = 6;
/** Narrower on the screen than this, an opening has its end grips only while it is chosen. */
const GRIPS_FROM_PX = 26;

export function OpeningMarks({ opening, chosen, toScreen, pxPerM, onGrab }: {
  opening: ShownOpening;
  chosen: boolean;
  toScreen: (p: P2) => ScreenPoint | null;
  pxPerM?: number;
  onGrab: (e: ReactPointerEvent<SVGElement>, opening: ShownOpening, end: OpeningGrip) => void;
}) {
  const ends = openingEnds(opening);
  const a = toScreen(ends ? ends.a : opening.at);
  const b = toScreen(ends ? ends.b : opening.at);
  if (!a || !b) return null;
  const color = chosen ? SELECTED : COLOR[opening.kind];
  // AIM found no wall there: a mark that can only be dragged into one or removed
  if (!ends) {
    return <circle cx={a.x} cy={a.y} r={6} fill="#ffffff" stroke={color} strokeWidth={2} strokeDasharray="3 2" style={{ cursor: 'move' }} onPointerDown={(e) => onGrab(e, opening, 'body')} data-aim-opening={opening.id} />;
  }
  const line = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  const body = Math.max(MIN_BODY_PX, (opening.host?.t ?? 0) * (pxPerM ?? 0));
  const grips = chosen || Math.hypot(b.x - a.x, b.y - a.y) >= GRIPS_FROM_PX;
  return (
    <g>
      <line {...line} stroke="#ffffff" strokeOpacity={0.75} strokeWidth={body} pointerEvents="none" />
      <line {...line} stroke={color} strokeOpacity={chosen ? 0.6 : 0.4} strokeWidth={body} style={{ cursor: 'move' }} onPointerDown={(e) => onGrab(e, opening, 'body')} data-aim-opening={opening.id} data-kind={opening.kind} />
      {grips ? (['a', 'b'] as const).map((end) => {
        const p = end === 'a' ? a : b;
        return (
          <rect
            key={end}
            x={p.x - GRIP_PX / 2}
            y={p.y - GRIP_PX / 2}
            width={GRIP_PX}
            height={GRIP_PX}
            fill="#ffffff"
            stroke={color}
            strokeWidth={2}
            style={{ cursor: 'ew-resize' }}
            onPointerDown={(e) => onGrab(e, opening, end)}
            data-aim-opening-end={`${opening.id}:${end}`}
          />
        );
      }) : null}
    </g>
  );
}
