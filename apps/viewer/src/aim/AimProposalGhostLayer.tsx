/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Náhľad návrhov Digitalizácie v 3D (AIM D-292, Samuel 17 Dec): kým je lišta Digitalizácie zapnutá a strana
 * výkresu je nakalibrovaná, navrhnuté miestnosti sa nad scénou ukážu čiarkovaným hranolom a prvky zvislou
 * úsečkou s popisom; vybraný návrh je zvýraznený. Kreslí sa ako trasa (AimRouteLayer): SVG nad scénou, body
 * premietnuté pri každom pohybe kamery, kliky prechádzajú do scény. Do modelu sa nič nezapisuje.
 */

import { useMemo } from 'react';
import { useViewerStore } from '../store/index.js';
import { useProjectorTick } from '@/components/viewport-ui/scene';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { useAimDigitize } from './aimDigitize.js';
import { useTranslation } from '@/i18n';
import { candidateText } from './digitizeReview.js';
import { proposalGhosts } from './digitizeGhost.js';

const ROOM = '#f59e0b';
const ELEMENT = '#8b5cf6';
const SELECTED = '#2563eb';

export function AimProposalGhostLayer() {
  const { t } = useTranslation();
  const doc = useAimDigitize((s) => s.activeDoc);
  const layers = useAimDigitize((s) => s.layers);
  const page = useAimDigitize((s) => s.page);
  const selected = useAimDigitize((s) => s.selected);
  const placement = useViewerStore((s) => (doc ? s.underlayDrawings.get(doc)?.placement ?? null : null));
  const models = useViewerStore((s) => s.models);
  const project = useViewerStore((s) => s.cameraCallbacks.projectToScreen);

  const ghosts = useMemo(() => {
    if (!layers || !placement || placement.plane || placement.page !== page) return [];
    const first = [...models.values()].find((m) => m.geometryResult?.coordinateInfo);
    const offset = totalYupOffset(first?.geometryResult?.coordinateInfo);
    return proposalGhosts(layers.candidates, page, { affine: placement.affine, storeyZ: placement.storeyZ }, offset);
  }, [layers, placement, page, models]);
  const byId = useMemo(() => new Map((layers?.candidates ?? []).map((c) => [c.id, c])), [layers]);

  const active = ghosts.length > 0 && !!project;
  const tick = useProjectorTick(active);
  if (!active || !project) return null;
  void tick; // nový tick = tie isté body na nových súradniciach obrazovky

  // Laptop 24 Dec (K): names of small rooms side by side overlapped; a name that would cover one already placed is left
  // out (the selected one is placed first), its room still has its outline.
  const placed: Array<[number, number, number, number]> = [];
  const fits = (x: number, y: number, text: string) => {
    const w = text.length * 6.2 + 4;
    const box: [number, number, number, number] = [x - w / 2, y - 15, x + w / 2, y - 1];
    if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return false;
    placed.push(box);
    return true;
  };
  const order = [...ghosts].sort((a, b) => Number(b.id === selected) - Number(a.id === selected));
  const labels = new Set<string>();
  for (const g of order) {
    const c = byId.get(g.id);
    if (!c || (g.kind !== 'room' && g.id !== selected)) continue;
    const at = project(g.labelAt);
    if (at && fits(at.x, at.y, candidateText(c, t))) labels.add(g.id);
  }

  return (
    <svg className="absolute inset-0 pointer-events-none z-20" style={{ overflow: 'visible' }} data-aim-proposal-ghosts={ghosts.length}>
      {ghosts.map((g) => {
        const color = g.id === selected ? SELECTED : g.kind === 'room' ? ROOM : ELEMENT;
        const d = g.segments
          .map(([a, b]) => {
            const sa = project(a);
            const sb = project(b);
            return sa && sb ? `M${sa.x.toFixed(1)} ${sa.y.toFixed(1)}L${sb.x.toFixed(1)} ${sb.y.toFixed(1)}` : '';
          })
          .join('');
        const at = project(g.labelAt);
        const c = byId.get(g.id);
        return (
          <g key={g.id}>
            {d && <path d={d} fill="none" stroke={color} strokeWidth={g.id === selected ? 2.5 : 1.5} strokeDasharray="5 4" strokeLinecap="round" />}
            {/* Laptop 24 Dec: dozens of element labels covered the model; an element shows its name only when selected. */}
            {at && c && labels.has(g.id) && (
              <text x={at.x} y={at.y - 4} fill={color} fontSize={11} textAnchor="middle" stroke="#ffffff" strokeWidth={3} paintOrder="stroke">
                {candidateText(c, t)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
