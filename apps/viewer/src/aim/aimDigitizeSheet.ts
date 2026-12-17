/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Podlažie a mierka výkresu priamo na lište Digitalizácie (AIM D-292 F2): načíta `_sheet` alebo návrh
 * (`sheet_meta`), zmena sa hneď uloží (`sheet_save`, ako potvrdenie výkresu v Digitalizácii výkresov), nové
 * podlažie pridá `storey_add`. Kresliť sa dá až na výkrese s uloženým podlažím.
 */

import { request, useAimDigitize } from './aimDigitize.js';
import { nextStoreyElevation, parseLength, parseSheetMeta, sheetSaveBody, type SheetType } from './sheetMeta.js';

const fail = (err: unknown) => useAimDigitize.setState({ error: err instanceof Error ? err.message : String(err) });

export async function loadMeta(): Promise<void> {
  const doc = useAimDigitize.getState().activeDoc;
  if (!doc) return;
  try {
    const meta = parseSheetMeta(await request('sheet_meta', { document_id: doc }));
    if (useAimDigitize.getState().activeDoc === doc) useAimDigitize.setState({ meta });
  } catch (err) {
    fail(err);
  }
}

/** Uloží výkres so zmeneným podlažím alebo mierkou (aj len potvrdenie návrhu pri `{}`). */
export async function saveMeta(change: { storeyId?: string; scale?: number | null; sheetType?: SheetType }): Promise<void> {
  const { activeDoc, meta, busy } = useAimDigitize.getState();
  if (!activeDoc || !meta || busy) return;
  const sheet = sheetSaveBody(meta, change);
  if (!sheet) return;
  useAimDigitize.setState({ busy: true, error: null });
  try {
    await request('sheet_save', { document_id: activeDoc, sheet });
    await loadMeta();
    // Mierka bez kalibrácie strany: kalibrácia mierkou s počiatkom v rohu strany, aby sa hneď dalo kresliť.
    const st = useAimDigitize.getState();
    if (typeof sheet.scale === 'number' && !st.calibrated.includes(st.page)) await calibrate({ method: 'scale', a: [0, 0], scale: sheet.scale });
  } catch (err) {
    fail(err);
  } finally {
    useAimDigitize.setState({ busy: false });
  }
}

/** Nové podlažie nad najvyšším a hneď ho priradí výkresu. */
export async function addStorey(name: string): Promise<void> {
  const { meta, busy } = useAimDigitize.getState();
  const trimmed = name.trim().slice(0, 60);
  if (!meta || busy || !trimmed) return;
  useAimDigitize.setState({ busy: true, error: null });
  let id: string | null = null;
  try {
    const out = (await request('storey_add', { storey: { name: trimmed, elevation: nextStoreyElevation(meta.storeys) } })) as { storey?: { id?: unknown } } | null;
    id = typeof out?.storey?.id === 'string' ? out.storey.id : null;
  } catch (err) {
    fail(err);
  } finally {
    useAimDigitize.setState({ busy: false });
  }
  if (id) {
    useAimDigitize.setState({ meta: { ...meta, storeys: [...meta.storeys, { id, name: trimmed, elevation: null }] } });
    await saveMeta({ storeyId: id });
  }
}

async function calibrate(body: Record<string, unknown>): Promise<void> {
  const { activeDoc, page, pageSizes } = useAimDigitize.getState();
  if (!activeDoc) return;
  const size = pageSizes[page];
  await request('calibrate', { document_id: activeDoc, calibration: { ...body, page, ...(size ? { page_size_pt: size } : {}) } });
  useAimDigitize.setState((s) => ({ calibrated: s.calibrated.includes(page) ? s.calibrated : [...s.calibrated, page] }));
}

/** Kalibrácia strany dvoma bodmi známeho rozmeru (nástroj Kalibrovať) a jeho dĺžkou; `false` pri zlej dĺžke. */
export async function calibrateByLength(text: string): Promise<boolean> {
  const { draft, busy } = useAimDigitize.getState();
  const length = parseLength(text);
  if (busy || !draft || draft.points.length !== 2 || length === null) return false;
  useAimDigitize.setState({ busy: true, error: null, page: draft.page });
  try {
    await calibrate({ method: 'length', a: draft.points[0], b: draft.points[1], length_m: length });
    useAimDigitize.setState({ draft: null, tool: 'select' });
    return true;
  } catch (err) {
    fail(err);
    return false;
  } finally {
    useAimDigitize.setState({ busy: false });
  }
}
