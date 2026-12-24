/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** One opening in a wall being corrected (AIM D-321): the middle moves it, both its ends change the width. */

import type { PointerEvent as ReactPointerEvent } from 'react';
import type { ScreenPoint } from './AimWallCanvas.js';
import { fillingOf, openingEnds, type OpeningKind, type ShownOpening } from './wallOpenings.js';
import type { P2 } from './wallPlan.js';

export type OpeningGrip = 'a' | 'b' | 'body';

const COLOR: Record<OpeningKind, string> = { door: '#d97706', window: '#0284c7', opening: '#7c3aed' };
const SELECTED = '#2563eb';
const GRIP_PX = 8;
const MIN_BODY_PX = 6;
/** Narrower on the screen than this, an opening has its end grips only while it is chosen. */
const GRIPS_FROM_PX = 26;

/** The leaf of a door as a drawing has it: its line and the way it goes; a sliding one lies along the wall with an arrow. */
function LeafMark({ opening, ends, color, toScreen }: { opening: ShownOpening; ends: { a: P2; b: P2 }; color: string; toScreen: (p: P2) => ScreenPoint | null }) {
  const leaf = opening.kind === 'door' ? fillingOf(opening).leaf : undefined;
  if (!leaf || !opening.host) return null;
  const u: P2 = [(ends.b[0] - ends.a[0]) / opening.w, (ends.b[1] - ends.a[1]) / opening.w];
  const n: P2 = leaf.side === 'left' ? [-u[1], u[0]] : [u[1], -u[0]];
  const by = (p: P2, along: P2, much: number): P2 => [p[0] + along[0] * much, p[1] + along[1] * much];
  const [hinge, far] = leaf.hinge === 'a' ? [ends.a, ends.b] : [ends.b, ends.a];
  const path = (points: P2[]): string | null => {
    const seen = points.map(toScreen);
    return seen.some((p) => !p) ? null : seen.map((p, i) => `${i ? 'L' : 'M'}${p!.x} ${p!.y}`).join('');
  };
  const swing = (from: P2, to: P2): (string | null)[] => {
    const r = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const v: P2 = [(to[0] - from[0]) / r, (to[1] - from[1]) / r];
    const arc = Array.from({ length: 13 }, (_, i): P2 => {
      const t = (i / 12) * (Math.PI / 2);
      return [from[0] + r * (v[0] * Math.cos(t) + n[0] * Math.sin(t)), from[1] + r * (v[1] * Math.cos(t) + n[1] * Math.sin(t))];
    });
    return [path([from, by(from, n, r)]), path(arc)];
  };
  let lines: (string | null)[];
  if (leaf.way === 'swing') lines = swing(hinge, far);
  else if (leaf.way === 'double') lines = [...swing(ends.a, opening.at), ...swing(ends.b, opening.at)];
  else {
    const off = opening.host.t / 2 + 0.06;
    const [p, q] = [by(far, n, off), by(hinge, n, off)];
    const back: P2 = [(p[0] - q[0]) / opening.w, (p[1] - q[1]) / opening.w];
    lines = [path([p, q]), path([by(by(q, back, 0.12), n, 0.08), q, by(by(q, back, 0.12), n, -0.08)])];
  }
  return (
    <g pointerEvents="none" fill="none" stroke={color} strokeWidth={1.5} data-aim-opening-leaf={`${leaf.way}:${leaf.hinge}:${leaf.side}`}>
      {lines.map((d, i) => (d ? <path key={i} d={d} strokeDasharray={leaf.way !== 'sliding' && i % 2 ? '4 3' : undefined} /> : null))}
    </g>
  );
}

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
      <LeafMark opening={opening} ends={ends} color={color} toScreen={toScreen} />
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
