/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Vlastnosti miestnosti alebo prvku pri Digitalizácii vo vieweri (AIM D-292 F3): formulár z IDS projektu, ako ho
 * vráti AIM (`values`, GET passport/nodes/{id}/values). Čistá logika: rozbor odpovede, prevod písaného textu na
 * hodnotu podľa dátového typu a zoznam zmenených hodnôt na uloženie. Hodnotu ešte raz kontroluje AIM.
 */

export interface ValueRow {
  key: string;
  pset: string;
  name: string;
  required: boolean;
  allowed: string[] | null;
  dataType: string | null;
  /** Aktuálna hodnota ako text ('' = nevyplnená). */
  value: string;
  state: string | null;
  source: string | null;
  /** Prečo AIM hodnotu neprijal (ostala len ako návrh). */
  reason: string | null;
  instructions: string | null;
}

export interface ValueForm {
  name: string;
  ifcType: string | null;
  rows: ValueRow[];
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');

/** Odpoveď `values` (alebo `values_save` / `extract`, ktoré vrátia nový `form`); povinné najprv. */
export function parseValueForm(raw: unknown, prev?: ValueForm | null): ValueForm | null {
  const r = obj(raw);
  if (!Array.isArray(r.form)) return null;
  const node = obj(r.node);
  const rows = r.form
    .map(obj)
    .filter((f) => str(f.pset) && str(f.name) && f.cardinality !== 'prohibited')
    .map((f): ValueRow => {
      const trace = f.trace ? obj(f.trace) : null;
      return {
        key: `${f.pset}.${f.name}`,
        pset: f.pset as string,
        name: f.name as string,
        required: f.cardinality === 'required',
        allowed: Array.isArray(f.allowed) ? f.allowed.filter((a): a is string => typeof a === 'string') : null,
        dataType: str(f.data_type),
        value: text(f.value ?? trace?.value ?? ''),
        state: str(trace?.state),
        source: str(trace?.source),
        reason: str(trace?.reason),
        instructions: str(f.instructions),
      };
    })
    .sort((a, b) => Number(b.required) - Number(a.required));
  return {
    name: str(node.name) ?? str(node.object_ref) ?? prev?.name ?? '',
    ifcType: str(node.ifc_type) ?? prev?.ifcType ?? null,
    rows,
  };
}

const BOOL = /BOOLEAN|LOGICAL/u;
const NUM = /REAL|INTEGER|NUMBER|MEASURE|LENGTH|AREA|VOLUME|POWER|TEMPERATURE|COUNT|RATIO|MASS|FLOW|PRESSURE|FREQUENCY|CURRENT|VOLTAGE/u;

/** Text z poľa ako hodnota pre AIM: áno/nie, číslo (aj s desatinnou čiarkou), inak text; prázdne = nič. */
export function coerceValue(row: Pick<ValueRow, 'dataType'>, input: string): string | number | boolean | null {
  const v = input.trim();
  if (!v) return null;
  const dt = (row.dataType ?? '').toUpperCase();
  if (BOOL.test(dt)) {
    if (/^(true|áno|ano|yes|1)$/iu.test(v)) return true;
    if (/^(false|nie|ne|no|0)$/iu.test(v)) return false;
    return v;
  }
  if (NUM.test(dt)) {
    const n = Number(v.replace(/\s/gu, '').replace(',', '.'));
    return Number.isFinite(n) ? n : v;
  }
  return v;
}

/** Hodnoty, ktoré človek zmenil (iné ako uložené a neprázdne), na `values_save`. */
export function changedValues(rows: ValueRow[], edits: Record<string, string>): Array<{ pset: string; name: string; value: string | number | boolean }> {
  const out: Array<{ pset: string; name: string; value: string | number | boolean }> = [];
  for (const row of rows) {
    const edit = edits[row.key];
    if (edit === undefined || edit.trim() === row.value.trim()) continue;
    const value = coerceValue(row, edit);
    if (value !== null) out.push({ pset: row.pset, name: row.name, value });
  }
  return out;
}

/** Koľko povinných hodnôt chýba (v hlavičke panelu). */
export function missingRequired(rows: ValueRow[]): number {
  return rows.filter((r) => r.required && !r.value).length;
}
