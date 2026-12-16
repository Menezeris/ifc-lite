/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Podlažie a mierka výkresu na lište Digitalizácie (AIM D-292 F2). AIM vráti uložené `_sheet` alebo návrh z názvu
 * súboru a rohovej pečiatky; lišta ukáže uložené, inak návrh, a výkres bez uloženého podlažia ešte nepustí kresliť
 * (nakreslený uzol musí vedieť, na ktorom podlaží je). Čistá logika bez store.
 */

export interface StoreyOption {
  id: string;
  name: string;
  elevation: number | null;
}

export interface SheetMeta {
  /** AIM má výkres uložený (`_sheet`); inak sú hodnoty len návrh. */
  confirmed: boolean;
  storeyId: string | null;
  discipline: string;
  sheetType: string;
  scale: number | null;
  storeys: StoreyOption[];
}

/** Bežné mierky ponúknuté v zozname (iná uložená sa pridá). */
export const COMMON_SCALES = [50, 100, 200, 500] as const;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);
const proposed = (v: unknown): unknown => obj(v).value;

/** Odpoveď `sheet_meta` (GET passport/sheets/{doc}); podlažia zoradené podľa výšky. */
export function parseSheetMeta(raw: unknown): SheetMeta | null {
  const r = obj(raw);
  if (!Array.isArray(r.storeys)) return null;
  const storeys = r.storeys
    .map(obj)
    .filter((s) => str(s.id))
    .map((s) => ({ id: s.id as string, name: str(s.name) ?? '', elevation: typeof s.elevation === 'number' ? s.elevation : null }))
    .sort((a, b) => (a.elevation ?? Infinity) - (b.elevation ?? Infinity));
  const sheet = r.sheet && typeof r.sheet === 'object' ? obj(r.sheet) : null;
  const p = obj(r.proposal);
  const floor = obj(p.floor);
  const known = (id: string | null) => (id && storeys.some((s) => s.id === id) ? id : null);
  if (sheet) {
    return {
      confirmed: true,
      storeyId: known(str(sheet.storey_id)),
      discipline: str(sheet.discipline) ?? 'architecture',
      sheetType: str(sheet.sheet_type) ?? 'plan',
      scale: int(sheet.scale),
      storeys,
    };
  }
  return {
    confirmed: false,
    storeyId: known(str(floor.storey_id)) ?? (storeys.length === 1 ? storeys[0].id : null),
    discipline: str(proposed(p.discipline)) ?? 'architecture',
    sheetType: str(proposed(p.sheet_type)) ?? 'plan',
    scale: int(proposed(p.scale)),
    storeys,
  };
}

/** Telo `sheet_save` (PUT): celé `_sheet` so zmenou; bez podlažia nič (AIM ho vyžaduje). */
export function sheetSaveBody(
  meta: SheetMeta,
  change: { storeyId?: string; scale?: number | null; sheetType?: SheetType },
): Record<string, unknown> | null {
  const storeyId = change.storeyId ?? meta.storeyId;
  if (!storeyId) return null;
  const scale = change.scale === undefined ? meta.scale : change.scale;
  return { storey_id: storeyId, discipline: meta.discipline, sheet_type: change.sheetType ?? meta.sheetType, scale };
}

/** Druhy výkresu, ktoré AIM pozná (D-283 R2); navrhne ho z názvu a rohovej pečiatky, človek potvrdí. */
export const SHEET_TYPES = ['plan', 'section', 'elevation', 'schematic', 'detail', 'schedule', 'site'] as const;
export type SheetType = (typeof SHEET_TYPES)[number];

/** Miestnosti a prvky sa kreslia len na pôdoryse (rez, pohľad či detail neurčujú polohu v pôdoryse podlažia). */
export const drawsOn = (sheetType: string): boolean => sheetType === 'plan';

/** Mierky do zoznamu: bežné a uložená, zoradené. */
export function scaleOptions(current: number | null): number[] {
  const all = new Set<number>(COMMON_SCALES);
  if (current) all.add(current);
  return [...all].sort((a, b) => a - b);
}

/** Nové podlažie: o výšku nad najvyšším (3 m), prvé na 0. */
export function nextStoreyElevation(storeys: StoreyOption[]): number {
  const top = storeys.reduce<number | null>((m, s) => (s.elevation === null ? m : m === null ? s.elevation : Math.max(m, s.elevation)), null);
  return top === null ? 0 : Math.round((top + 3) * 100) / 100;
}

/** Dĺžka napísaná pri kalibrácii: "33,5", "33.5 m", "3350 mm", "335cm"; v metroch, inak `null`. */
export function parseLength(text: string): number | null {
  const m = /^\s*([0-9]+(?:[.,][0-9]+)?)\s*(mm|cm|m)?\s*$/iu.exec(text);
  if (!m) return null;
  const value = Number(m[1].replace(',', '.'));
  const unit = (m[2] ?? 'm').toLowerCase();
  const metres = unit === 'mm' ? value / 1000 : unit === 'cm' ? value / 100 : value;
  return metres > 0 && metres <= 5000 ? metres : null;
}
