/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Kóta od hosta AIM (D-124, D-185): plná čiara s koncovými bodmi a krátky popis. Rozpis dX/dY/dZ upstreamu tu nie
 * je: je v osiach renderera (hore je Y), pri zvislej výške by miatol. Odčítaná časť má farbu výstrahy.
 */

import type { Measurement } from '@/store/types';
import { useTranslation } from '@/i18n/useTranslation';
import { overlayColor } from '@/lib/viewport-ui/overlay-theme';
import { OVERLAY_GLOW_FILTER, WorldLabel } from '@/components/viewport-ui/scene';
import { dimensionLabel, visiblePart, type Project } from './dimensionLabel.js';

const LABEL_OFFSET = { dx: 0, dy: -4 };

export function AimDimension({ m, aim, unitDisplayOverrides, projectToScreen }: { m: Measurement; aim: NonNullable<Measurement['aim']>; unitDisplayOverrides: Record<string, string>; projectToScreen?: Project }) {
  const { locale } = useTranslation();
  const color = overlayColor(aim.kind === 'minus' ? 'status-danger' : 'overlay-ink');
  const line = visiblePart(m.start, m.end, projectToScreen);
  if (!line) return null;
  const [a, b] = line;
  const label = dimensionLabel(m.distance, Math.hypot(b.x - a.x, b.y - a.y), aim, unitDisplayOverrides, locale);
  // Popis odpočtu bližšie k začiatku: v strede by ho prekryla strana miestnosti alebo susedný odpočet.
  const t = aim.unit === 'm2' ? 0.25 : 0.5;
  const at = { x: m.start.x + (m.end.x - m.start.x) * t, y: m.start.y + (m.end.y - m.start.y) * t, z: m.start.z + (m.end.z - m.start.z) * t };
  return (
    <div className="pointer-events-none" data-aim-dimension={aim.kind ?? 'length'}>
      <svg className="absolute inset-0 pointer-events-none" style={{ overflow: 'visible' }}>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth="2" filter={OVERLAY_GLOW_FILTER} />
        {line.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="3" fill={overlayColor('overlay-halo')} stroke={color} strokeWidth="1.5" />
        ))}
      </svg>
      {label && (
        <WorldLabel worldPoint={at} offset={LABEL_OFFSET} className="-translate-x-1/2 -translate-y-full leading-tight">
          <span className="font-medium" style={aim.kind === 'minus' ? { color } : undefined}>{label}</span>
        </WorldLabel>
      )}
    </div>
  );
}
