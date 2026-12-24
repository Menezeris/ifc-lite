/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Vrstva Digitalizácie na strane výkresu (AIM D-292 F1, F2), kreslená z AimPlanMarker (jeden blok AIM-FORK v
 * `PdfPage`): návrhy z OCR a AI prerušovane (farba podľa istoty), potvrdené miestnosti a prvky modro, vybraný
 * návrh žlto. Obrys vybranej miestnosti s úchytmi kreslí AimRoomOutline.tsx (D-321). Pri nástroji Miestnosť alebo Prvok vrstva
 * berie kliky na stranu. Body sú v bodoch PDF; veľkosť strany dá pdf.js (`view`), takže vrstva sedí pri každom zoome.
 */

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { setPage, useAimDigitize } from './aimDigitize.js';
import { AimRoomOutline } from './AimRoomOutline.js';
import { chosenRoom, showOutline, useRoomOutline } from './roomOutlineEdit.js';
import { useRoomsEdit } from './roomsEdit.js';
import { moveNode, pagePoint, selectCandidate, selectNode } from './aimDigitizeEdit.js';
import { candidatePin, confidenceBand, fromPercent, pageBoxOf, isProposedNode, placedCandidate, ringPoints, toPercent, type DigitizeNode, type PageBox, type Pt } from './digitizePlan.js';

const BAND_COLOR = { low: 'rgb(220 38 38)', medium: 'rgb(217 119 6)', high: 'rgb(22 163 74)' } as const;
const NODE_COLOR = 'rgb(37 99 235)';
const DRAFT_COLOR = 'rgb(147 51 234)';

export function usePageBox(pdf: PDFDocumentProxy | null | undefined, page: number, active: boolean): PageBox | null {
  const [box, setBox] = useState<PageBox | null>(null);
  useEffect(() => {
    if (!active || !pdf) return;
    let stale = false;
    void pdf.getPage(page).then((p) => {
      if (!stale) setBox(pageBoxOf(p.view));
    }).catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [pdf, page, active]);
  return active ? box : null;
}

/** Bod PDF pod ukazovateľom (percentá vrstvy späť na body). */
export function eventPt(e: { clientX: number; clientY: number }, el: HTMLElement | null, box: PageBox): Pt | null {
  const r = el?.getBoundingClientRect();
  if (!r || r.width <= 0 || r.height <= 0) return null;
  return fromPercent(box, ((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
}

export function AimDigitizeLayer({ docId, page, pdf }: { docId: string; page: number; pdf?: PDFDocumentProxy | null }) {
  const active = useAimDigitize((s) => s.activeDoc === docId);
  const layers = useAimDigitize((s) => s.layers);
  const selected = useAimDigitize((s) => s.selected);
  const selectedNode = useAimDigitize((s) => s.selectedNode);
  const tool = useAimDigitize((s) => s.tool);
  const draft = useAimDigitize((s) => (s.draft?.page === page ? s.draft.points : null));
  const box = usePageBox(pdf, page, active);
  const rootRef = useRef<HTMLDivElement>(null);
  /** Ťahaný prvok: jeho dočasný bod, kým sa nepustí myš. */
  const [drag, setDrag] = useState<{ id: string; at?: Pt } | null>(null);
  /** The chosen room has its handles in a layer of its own (D-321), not while the walls are corrected. */
  const outlined = useRoomOutline((s) => (s.room?.documentId === docId && s.room.page === page ? s.room : null));
  const wallsOpen = useRoomsEdit((s) => s.edit?.view === 'sheet');
  useEffect(() => {
    if (active) showOutline(chosenRoom(docId, layers, selected, selectedNode));
  }, [active, docId, layers, selected, selectedNode]);

  // Veľkosť strany pre AIM (kalibrácia výkresu, ktorý AIM ešte neindexoval).
  useEffect(() => {
    if (!box) return;
    const size: Pt = [box[2] - box[0], box[3] - box[1]];
    const known = useAimDigitize.getState().pageSizes[page];
    if (!known || known[0] !== size[0] || known[1] !== size[1]) {
      useAimDigitize.setState((s) => ({ pageSizes: { ...s.pageSizes, [page]: size } }));
    }
  }, [box, page]);

  const shapes = useMemo(() => {
    if (!active || !box || !layers) return null;
    return {
      proposed: layers.candidates.filter((c) => c.page === page && c.state === 'proposed').map((c) => placedCandidate(c, layers.nodes)),
      // a proposal in the model is drawn once, as its candidate (Samuel 20 Dec, feedback 23)
      nodes: layers.nodes.filter((n) => n.plan.page === page && !isProposedNode(n)),
    };
  }, [active, box, layers, page]);

  if (!shapes || !box) return null;
  const drawing = tool !== 'select';
  const pick = (id: string) => {
    if (drawing) return;
    setPage(page);
    selectCandidate(id);
  };
  const pickNode = (id: string) => {
    if (drawing) return;
    setPage(page);
    selectNode(id);
  };
  const isRing = (v: Pt[] | Pt): v is Pt[] => Array.isArray(v[0]);
  const shaping = !!outlined && !drawing && !wallsOpen;
  /** Its own layer draws the room that is being shaped. */
  const ringOf = (n: DigitizeNode) => (shaping && outlined.nodeId === n.id ? undefined : n.plan.outline_pt);
  const atOf = (n: DigitizeNode) => (drag?.id === n.id && drag.at ? drag.at : n.plan.at_pt);

  const onMove = (e: ReactPointerEvent) => {
    if (!drag) return;
    const pt = eventPt(e, rootRef.current, box);
    if (!pt) return;
    setDrag({ ...drag, at: pt });
  };
  const onUp = () => {
    if (!drag) return;
    if (drag.at) void moveNode(drag.id, { at_pt: drag.at });
    setDrag(null);
  };
  const startDrag = (e: ReactPointerEvent, id: string) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDrag({ id });
  };

  return (
    <div
      ref={rootRef}
      className={drawing ? 'pointer-events-auto absolute inset-0 z-10 cursor-crosshair' : 'pointer-events-none absolute inset-0 z-10'}
      onClick={(e) => {
        if (!drawing) return;
        const pt = eventPt(e, rootRef.current, box);
        if (pt) pagePoint(page, pt);
      }}
      onPointerMove={onMove}
      onPointerUp={onUp}
      data-aim-digitize-layer
      data-page={page}
      data-tool={tool}
    >
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {shapes.nodes.map((n) => {
          const ring = ringOf(n);
          return ring && ring.length >= 3 && (
            <polygon
              key={n.id}
              points={ringPoints(box, ring)}
              className={drawing ? undefined : 'pointer-events-auto cursor-pointer'}
              fill={n.id === selectedNode ? 'rgb(37 99 235 / 0.25)' : 'rgb(37 99 235 / 0.10)'}
              stroke={NODE_COLOR}
              strokeWidth={n.id === selectedNode ? 3 : 1.5}
              vectorEffect="non-scaling-stroke"
              onClick={() => pickNode(n.id)}
              data-aim-digitize-node={n.id}
            />
          );
        })}
        {shapes.proposed.map((c) => isRing(c.outline_pt) && c.outline_pt.length >= 3 && !(shaping && outlined.candidateId === c.id) && (
          <polygon
            key={c.id}
            points={ringPoints(box, c.outline_pt)}
            className={drawing ? undefined : 'pointer-events-auto cursor-pointer'}
            fill={c.id === selected ? 'rgb(250 204 21 / 0.30)' : 'rgb(0 0 0 / 0.02)'}
            stroke={BAND_COLOR[confidenceBand(c.confidence)]}
            strokeWidth={c.id === selected ? 3 : 1.5}
            strokeDasharray={c.id === selected ? undefined : '6 4'}
            vectorEffect="non-scaling-stroke"
            onClick={() => pick(c.id)}
            data-aim-digitize-candidate={c.id}
          />
        ))}
        {draft && draft.length > 0 && (
          <polyline points={ringPoints(box, draft)} fill="none" stroke={DRAFT_COLOR} strokeWidth={2} vectorEffect="non-scaling-stroke" data-aim-digitize-draft />
        )}
      </svg>
      {shapes.nodes.map((n) => {
        const at = atOf(n);
        return at && (
          <Dot
            key={n.id}
            at={toPercent(box, at)}
            color={NODE_COLOR}
            solid
            selected={n.id === selectedNode}
            onClick={drawing ? undefined : () => pickNode(n.id)}
            onPointerDown={!drawing && n.id === selectedNode ? (e) => startDrag(e, n.id) : undefined}
            id={n.id}
            node
          />
        );
      })}
      {shapes.proposed.map((c) => !isRing(c.outline_pt) && (
        <Dot
          key={c.id}
          at={toPercent(box, candidatePin(c))}
          color={BAND_COLOR[confidenceBand(c.confidence)]}
          selected={c.id === selected}
          onClick={drawing ? undefined : () => pick(c.id)}
          id={c.id}
        />
      ))}
      {pdf && !drawing && !wallsOpen ? <AimRoomOutline pdf={pdf} box={box} eventPt={(e) => eventPt(e, rootRef.current, box)} /> : null}
      {draft?.map((p, i) => (
        <span key={i} className="pointer-events-none absolute size-2 rounded-full" style={{ ...pos(toPercent(box, p)), background: DRAFT_COLOR }} />
      ))}
    </div>
  );
}

const pos = (at: { x: number; y: number }) => ({ left: `${at.x}%`, top: `${at.y}%`, transform: 'translate(-50%, -50%)' });

function Dot({ at, color, solid, selected, onClick, onPointerDown, id, node }: {
  at: { x: number; y: number }; color: string; solid?: boolean; selected?: boolean; onClick?: () => void;
  onPointerDown?: (e: ReactPointerEvent) => void; id?: string; node?: boolean;
}) {
  const size = selected ? 16 : 11;
  return (
    <span
      role={onClick ? 'button' : undefined}
      onClick={(e) => {
        if (!onClick) return;
        e.stopPropagation();
        onClick();
      }}
      onPointerDown={onPointerDown}
      {...(onPointerDown ? { 'data-aim-drag': '' } : {})}
      className={onClick || onPointerDown ? 'pointer-events-auto absolute cursor-pointer rounded-full' : 'absolute rounded-full'}
      style={{
        ...pos(at), width: size, height: size,
        background: solid ? color : selected ? 'rgb(250 204 21)' : 'white',
        border: `2px ${solid ? 'solid' : 'dashed'} ${selected && solid ? 'rgb(250 204 21)' : color}`,
      }}
      {...(node ? { 'data-aim-digitize-node': id } : { 'data-aim-digitize-candidate': id })}
    />
  );
}
