/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-387: the grid and annotation overlay of a large model is parsed from the few records it needs.
 *
 * The overlay worker (`lib/overlay-parse`) copies the whole IFC into its WebAssembly memory and indexes it. For a file
 * of 1 GB that is 2 GB at the end of every open, to draw three grids, and it is what a laptop with 8 GB does not have.
 * This builds a small STEP file from the same source: the grids and annotations, everything they refer to, the units of
 * the project and the styles of their items, each record as it stands in the source and in the same order. The walk in
 * Rust then gives the same primitives. It needs the frame of the meshes: without one Rust derives it from the elements
 * of the whole file, so the caller must then hand over the whole source.
 */

import { contiguousSourceBytes, type IfcDataStore, type IfcSourceBytes } from '@ifc-lite/parser';

/** A smaller source is copied whole, as upstream does: its copy costs less than this walk is worth. */
export const OVERLAY_SUBSET_MIN_BYTES = 64 * 1024 * 1024;
/** A subset this close to the file saves nothing. */
const MAX_SHARE = 0.25;
/** Work between two pauses, so the page stays alive. */
const SLICE_MS = 12;

const OWNERS = ['IFCGRID', 'IFCANNOTATION'];
const HASH = 0x23, QUOTE = 0x27, ZERO = 0x30, NINE = 0x39;

type SubsetStore = Pick<IfcDataStore, 'entityIndex' | 'deferredEntityIndex' | 'relationships'>;

/** The ids a record refers to, without the ones inside its texts; `limit` stops after so many. */
export function forwardRefs(record: Uint8Array, limit = Infinity): number[] {
  const found: number[] = [];
  let quoted = false;
  // the id of the record itself stands before the first `=`
  for (let i = Math.max(0, record.indexOf(0x3d)); i < record.length && found.length < limit; i++) {
    const c = record[i];
    if (c === QUOTE) quoted = !quoted; // a doubled quote inside a text switches twice
    if (quoted || c !== HASH) continue;
    let id = 0;
    while (i + 1 < record.length && record[i + 1] >= ZERO && record[i + 1] <= NINE) id = id * 10 + record[++i] - ZERO;
    if (id > 0) found.push(id);
  }
  return found;
}

const pause = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

/** Bytes up to and with the first `DATA;`: the header names the schema. */
function headerOf(source: IfcSourceBytes): Uint8Array | null {
  const head = source.slice(0, 1024 * 1024);
  const text = new TextDecoder('latin1').decode(head.slice());
  const at = /\bDATA\s*;/.exec(text);
  return at ? head.slice(0, at.index + at[0].length) : null;
}

/**
 * The records the overlay of `store` needs as a STEP file of its own; null when the whole source must be handed over
 * (a record is not in the index, the header is unusual, or the subset is a large part of the file).
 */
export async function overlaySubset(store: SubsetStore, source: IfcSourceBytes): Promise<Uint8Array | null> {
  const refOf = (id: number) => store.entityIndex.byId.get(id) ?? store.deferredEntityIndex?.get(id);
  const byType = (type: string) => store.entityIndex.byType.get(type) ?? [];
  const header = headerOf(source);
  if (!header) return null;

  const kept = new Map<number, { byteOffset: number; byteLength: number }>();
  let bytes = 0;
  let until = performance.now() + SLICE_MS;
  const breathe = async () => {
    if (performance.now() < until) return;
    await pause();
    until = performance.now() + SLICE_MS;
  };
  const keep = async (roots: Iterable<number>): Promise<boolean> => {
    const open = [...roots];
    while (open.length > 0) {
      const id = open.pop()!;
      if (kept.has(id)) continue;
      const ref = refOf(id);
      if (!ref) return false;
      kept.set(id, ref);
      bytes += ref.byteLength;
      if (bytes > source.byteLength * MAX_SHARE) return false;
      for (const next of forwardRefs(source.slice(ref.byteOffset, ref.byteOffset + ref.byteLength))) {
        if (!kept.has(next)) open.push(next);
      }
      await breathe();
    }
    return true;
  };

  const annotations = byType('IFCANNOTATION');
  // an index with other keys than these must not read as a model without grids
  if (byType('IFCPROJECT').length === 0 || OWNERS.every((type) => byType(type).length === 0)) return null;
  if (!(await keep([...byType('IFCPROJECT'), ...OWNERS.flatMap(byType)]))) return null;
  // a symbol may be held by the type of an annotation only; its relation can name thousands of others, so that rare
  // case takes the whole source
  if (annotations.length > 0 && byType('IFCRELDEFINESBYTYPE').length > 0) {
    const typed = new Set(annotations);
    for (const id of byType('IFCRELDEFINESBYTYPE')) {
      const ref = refOf(id);
      if (!ref) return null;
      if (forwardRefs(source.slice(ref.byteOffset, ref.byteOffset + ref.byteLength)).some((r) => typed.has(r))) return null;
      await breathe();
    }
  }
  // a style refers to its item, not the other way round
  if (annotations.length > 0) {
    const styles: number[] = [];
    for (const type of ['IFCSTYLEDITEM', 'IFCANNOTATIONFILLAREAOCCURRENCE', 'IFCANNOTATIONTEXTOCCURRENCE', 'IFCANNOTATIONCURVEOCCURRENCE']) {
      for (const id of byType(type)) {
        const ref = refOf(id);
        if (!ref) return null;
        // the item is the first attribute; without one (`$`) this is a style of a material, not of an item kept here
        const [item] = forwardRefs(source.slice(ref.byteOffset, ref.byteOffset + ref.byteLength), 1);
        if (item !== undefined && kept.has(item)) styles.push(id);
        await breathe();
      }
    }
    if (!(await keep(styles))) return null;
  }

  // Each record with whatever stands between its end and the `;` is written again as `<record>;`.
  const records = [...kept.values()].sort((a, b) => a.byteOffset - b.byteOffset);
  const end = new TextEncoder().encode('\nENDSEC;\nEND-ISO-10303-21;\n');
  const out = new Uint8Array(header.length + end.length + records.reduce((sum, r) => sum + r.byteLength + 2, 0));
  out.set(header);
  let at = header.length;
  for (const record of records) {
    const body = source.slice(record.byteOffset, record.byteOffset + record.byteLength);
    out[at++] = 0x0a;
    out.set(body, at);
    at += body.length;
    if (out[at - 1] !== 0x3b) out[at++] = 0x3b;
  }
  out.set(end, at);
  return out.subarray(0, at + end.length);
}

/** What the overlay worker gets for `store`: the subset of a large source, else the source as it is. */
export async function overlaySource(store: IfcDataStore, source: IfcSourceBytes, hasFrame: boolean): Promise<IfcSourceBytes> {
  if (!hasFrame || source !== store.source || source.byteLength < OVERLAY_SUBSET_MIN_BYTES) return source;
  const subset = await overlaySubset(store, source).catch((error: unknown) => {
    console.warn('[aim] overlay subset failed; the whole source is parsed:', error);
    return null;
  });
  if (!subset) return source;
  console.log(`[aim] overlay parsed from ${(subset.byteLength / 1048576).toFixed(1)} MB of ${(source.byteLength / 1048576).toFixed(0)} MB`);
  return contiguousSourceBytes(subset);
}
