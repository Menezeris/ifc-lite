/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Vlastnosti vybraného uzla pri Digitalizácii vo vieweri (AIM D-292 F3): formulár z IDS projektu, uloženie
 * zmenených hodnôt (ručné zadanie) a prečítanie hodnôt z vloženého textu štítka alebo tabuľky (AI v AIM, stav
 * návrh). Po uložení sa rozpracovaný model postaví znova podľa pravidla na serveri.
 */

import { create } from 'zustand';
import { reload, request, tickWip, useAimDigitize } from './aimDigitize.js';
import { changedValues, parseValueForm, type ValueForm } from './valueForm.js';

export interface ValuesState {
  nodeId: string | null;
  form: ValueForm | null;
  busy: boolean;
  error: string | null;
  /** Poznámka AIM (napr. text neobsahoval žiadnu vlastnosť). */
  note: string | null;
}

export const useAimValues = create<ValuesState>()(() => ({ nodeId: null, form: null, busy: false, error: null, note: null }));

const msg = (err: unknown) => (err instanceof Error ? err.message : String(err));

export async function loadValues(nodeId: string | null): Promise<void> {
  useAimValues.setState({ nodeId, form: null, error: null, note: null, busy: false });
  if (!nodeId) return;
  try {
    const form = parseValueForm(await request('values', { node_id: nodeId }));
    if (useAimValues.getState().nodeId === nodeId) useAimValues.setState({ form });
  } catch (err) {
    if (useAimValues.getState().nodeId === nodeId) useAimValues.setState({ error: msg(err) });
  }
}

async function write(action: 'values_save' | 'extract' | 'nameplate_photo', payload: Record<string, unknown>): Promise<boolean> {
  const { nodeId, form, busy } = useAimValues.getState();
  if (!nodeId || busy) return false;
  useAimValues.setState({ busy: true, error: null, note: null });
  try {
    const out = await request(action, { node_id: nodeId, ...payload });
    if (useAimValues.getState().nodeId !== nodeId) return false;
    const note = out && typeof out === 'object' && typeof (out as { note?: unknown }).note === 'string' ? (out as { note: string }).note : null;
    useAimValues.setState({ form: parseValueForm(out, form) ?? form, note });
    void tickWip();
    return true;
  } catch (err) {
    useAimValues.setState({ error: msg(err) });
    return false;
  } finally {
    useAimValues.setState({ busy: false });
  }
}

/** Uloží zmenené hodnoty; `true`, keď AIM odpovedal (aj keď niektorú hodnotu nechal len ako návrh). */
export function saveValues(edits: Record<string, string>): Promise<boolean> {
  const form = useAimValues.getState().form;
  const values = form ? changedValues(form.rows, edits) : [];
  return values.length ? write('values_save', { values }) : Promise.resolve(true);
}

export function extractValues(text: string, source: 'nameplate' | 'schedule'): Promise<boolean> {
  return text.trim() ? write('extract', { text: text.trim(), source }) : Promise.resolve(false);
}

/** Kontrola na mieste (R15): fotka štítka ide do AIM, Claude z nej navrhne hodnoty (stav návrh). */
export function photoValues(file: File): Promise<boolean> {
  return write('nameplate_photo', { file, file_name: file.name || 'nameplate.jpg' });
}

/** Kontrola na mieste (R15): prvok je overený na mieste (stav uzla `verified`). */
export async function markVerified(): Promise<void> {
  const { nodeId, busy } = useAimValues.getState();
  const doc = useAimDigitize.getState().activeDoc;
  if (!nodeId || !doc || busy) return;
  useAimValues.setState({ busy: true, error: null });
  try {
    await request('update_node', { document_id: doc, node_id: nodeId, change: { state: 'verified' } });
    await reload();
    void tickWip();
  } catch (err) {
    useAimValues.setState({ error: msg(err) });
  } finally {
    useAimValues.setState({ busy: false });
  }
}
