/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Vrstva Digitalizácie na strane výkresu (AIM D-292 F1), kreslená z AimPlanMarker (jeden blok AIM-FORK v `PdfPage`):
 * návrhy z OCR a AI prerušovane (farba podľa istoty), potvrdené miestnosti a prvky plnou čiarou, vybraný návrh
 * zvýraznený. Klik na návrh ho vyberie (Enter potvrdí, Delete zamietne). Body sú v bodoch PDF; veľkosť strany dá
 * pdf.js (`view`), takže vrstva sedí pri každom zoome.
 */

import { useEffect, useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { select, setPage, useAimDigitize } from './aimDigitize.js';
import { candidatePin, confidenceBand, ringPoints, toPercent, type PageBox, type Pt } from './digitizePlan.js';

const BAND_COLOR = { low: 'rgb(220 38 38)', medium: 'rgb(217 119 6)', high: 'rgb(22 163 74)' } as const;
const NODE_COLOR = 'rgb(37 99 235)';

function usePageBox(pdf: PDFDocumentProxy | null | undefined, page: number, active: boolean): PageBox | null {
  const [box, setBox] = useState<PageBox | null>(null);
  useEffect(() => {
    if (!active || !pdf) return;
    let stale = false;
    void pdf.getPage(page).then((p) => {
      if (!stale) setBox(p.view as PageBox);
    }).catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [pdf, page, active]);
  return active ? box : null;
}

export function AimDigitizeLayer({ docId, page, pdf }: { docId: string; page: number; pdf?: PDFDocumentProxy | null }) {
  const active = useAimDigitize((s) => s.activeDoc === docId);
  const layers = useAimDigitize((s) => s.layers);
  const selected = useAimDigitize((s) => s.selected);
  const box = usePageBox(pdf, page, active);

  const shapes = useMemo(() => {
    if (!active || !box || !layers) return null;
    const proposed = layers.candidates.filter((c) => c.page === page && c.state === 'proposed');
    const nodes = layers.nodes.filter((n) => n.plan.page === page);
    return { proposed, nodes };
  }, [active, box, layers, page]);

  if (!shapes || !box) return null;
  const pick = (id: string) => {
    setPage(page);
    select(id);
  };
  const isRing = (v: Pt[] | Pt): v is Pt[] => Array.isArray(v[0]);

  return (
    <div className="pointer-events-none absolute inset-0 z-10" data-aim-digitize-layer data-page={page}>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {shapes.nodes.map((n) => n.plan.outline_pt && n.plan.outline_pt.length >= 3 && (
          <polygon
            key={n.id}
            points={ringPoints(box, n.plan.outline_pt)}
            fill="rgb(37 99 235 / 0.10)"
            stroke={NODE_COLOR}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {shapes.proposed.map((c) => isRing(c.outline_pt) && c.outline_pt.length >= 3 && (
          <polygon
            key={c.id}
            points={ringPoints(box, c.outline_pt)}
            className="pointer-events-auto cursor-pointer"
            fill={c.id === selected ? 'rgb(250 204 21 / 0.30)' : 'rgb(0 0 0 / 0.02)'}
            stroke={BAND_COLOR[confidenceBand(c.confidence)]}
            strokeWidth={c.id === selected ? 3 : 1.5}
            strokeDasharray={c.id === selected ? undefined : '6 4'}
            vectorEffect="non-scaling-stroke"
            onClick={() => pick(c.id)}
            data-aim-digitize-candidate={c.id}
          />
        ))}
      </svg>
      {shapes.nodes.map((n) => n.plan.at_pt && (
        <Dot key={n.id} at={toPercent(box, n.plan.at_pt)} color={NODE_COLOR} solid />
      ))}
      {shapes.proposed.map((c) => !isRing(c.outline_pt) && (
        <Dot
          key={c.id}
          at={toPercent(box, candidatePin(c))}
          color={BAND_COLOR[confidenceBand(c.confidence)]}
          selected={c.id === selected}
          onClick={() => pick(c.id)}
          id={c.id}
        />
      ))}
    </div>
  );
}

function Dot({ at, color, solid, selected, onClick, id }: {
  at: { x: number; y: number }; color: string; solid?: boolean; selected?: boolean; onClick?: () => void; id?: string;
}) {
  const size = selected ? 16 : 11;
  return (
    <span
      role={onClick ? 'button' : undefined}
      onClick={onClick}
      className={onClick ? 'pointer-events-auto absolute cursor-pointer rounded-full' : 'absolute rounded-full'}
      style={{
        left: `${at.x}%`, top: `${at.y}%`, width: size, height: size, transform: 'translate(-50%, -50%)',
        background: solid ? color : selected ? 'rgb(250 204 21)' : 'white', border: `2px ${solid ? 'solid' : 'dashed'} ${color}`,
      }}
      data-aim-digitize-candidate={id}
    />
  );
}
