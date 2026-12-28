/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Digitalizácia výkresov vo vieweri (AIM D-292 F1): lišta na záložke výkresu sa pýta hosta jedným párom správ.
 * Host volá passport API AIM s cookie prihláseného človeka (`lib/viewer-passport.ts` v AIMforked); viewer nič
 * nezapisuje sám.
 *
 * Viewer -> host: `PASSPORT_REQUEST {id, action, payload}`
 *  - `sheet` {document_id}: je dokument digitalizovaný výkres? (null = nie, lišta sa neukáže) a jeho vrstvy;
 *  - `layers` {document_id}: vrstvy znova (návrhy, potvrdené miestnosti a prvky, nálezy);
 *  - `confirm` {document_id, candidate_id, fields?}, `reject` {document_id, candidate_id, reason?};
 *  - `add` {document_id, item}: ručne nakreslená miestnosť alebo prvok ako návrh (F2), viewer ho hneď potvrdí;
 *  - `update_node` {document_id, node_id, change}: posunuté rohy alebo bod potvrdeného uzla (F2);
 *  - `georeference` {}, `georeference_save` {georeference}: súradnicový systém projektu (AIM D-303, `passportSetup.ts`);
 *  - `storeys` {}, `storey_update` {storey_guid, change, dry_run?}: podlažia projektu a zmena výšky s dopadom;
 *  - `proposals` {}: ktoré prvky modelu sú ešte návrhy, podľa GlobalId (AIM D-303, `proposalReview.ts`);
 *  - `walls` {document_id}, `walls_change` {document_id, rev, changes}: steny pôdorysu v metroch plánu a ich oprava
 *    (AIM D-303 krok 3, `roomsEdit.ts`); `walls_change` {document_id, undo: id z `last_save`} vráti posledné uloženie (D-321);
 *  - `reality` {document_id}: vrstva Skutočnosť balíka výkresu (AIM D-413, `realityLayer.ts`; `package_id: null` = výkres mimo balíka, značky čakajú na zmenu; null = niet čo ukázať), `reality_save`
 *    {document_id, mark}, `reality_remove` {document_id, id}, `reality_text` {package_id, text}: jej značky a text pre celú stavbu, `reality_use`
 *    {package_id}: otvorí balík v Digitalizácii výkresov;
 *  - `change_create` {document_id, marks, elements, text, reason, valid_from} (AIM D-462): zo značiek vznikne téma BCF, `change_open` {id} ju otvorí v Úlohách; čo
 *    človek smie, hovorí `change` {can_make, day, into} v odpovedi na `reality`. Host správou `REALITY_DRAW {documentId}` zapne vrstvu nad výkresom;
 *  - `dictation_start` {language?}, `dictation_stop` {discard?}: diktovanie do tejto vrstvy (`realityDictation.ts`); počúva host, lebo viewer je rám z inej
 *    adresy. Slová idú po častiach v `DICTATION_TEXT {text, error?}`; či host vie počúvať, hovorí `dictation` v odpovedi na `reality`;
 *    `REALITY_VOICE {state: 'on' | 'off' | null}` = prepínač hlasu tejto vrstvy pri každej zmene (null = niet kam diktovať), host ho prepne správou
 *    `REALITY_VOICE_SET {on}` (AIM D-456, D-457);
 *  - `wip` {}: AIM postaví rozpracovaný model, ak je čas (pravidlo drží AIM), a povie, kde stojí.
 * Host -> viewer: `PASSPORT_RESULT {id, ok, data?, error?, code?}`.
 */

import { SOURCE } from './bridge-core.js';

export const PASSPORT_ACTIONS = [
  'sheet', 'layers', 'confirm', 'reject', 'rework', 'add', 'update_node', 'wip', 'sheet_meta', 'sheet_save', 'storey_add',
  'values', 'values_save', 'extract', 'nameplate_photo', 'calibrate',
  'georeference', 'georeference_save', 'storeys', 'storey_update', 'proposals', 'walls', 'walls_change',
  // the check of a model of the drawing agent (AIM D-405, aimModelCheck.ts)
  'check_list', 'check_state', 'check_act', 'check_start', 'check_show', 'check_page',
  // how the building really is, drawn over the drawing (AIM D-413, realityLayer.ts)
  'reality', 'reality_save', 'reality_remove', 'reality_text', 'reality_use', 'dictation_start', 'dictation_stop',
  // the marks as a change, which is a BCF topic (AIM D-462, realityChange.ts)
  'change_create', 'change_open',
] as const;
export type PassportAction = (typeof PASSPORT_ACTIONS)[number];

export interface PassportRequestMessage {
  source: typeof SOURCE;
  type: 'PASSPORT_REQUEST';
  id: string;
  action: PassportAction;
  payload: Record<string, unknown>;
}

export interface PassportResultMessage {
  source: typeof SOURCE;
  type: 'PASSPORT_RESULT';
  id: string;
  ok: boolean;
  data?: unknown;
  error?: string;
  code?: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function buildPassportRequest(id: string, action: PassportAction, payload: Record<string, unknown>): PassportRequestMessage {
  return { source: SOURCE, type: 'PASSPORT_REQUEST', id, action, payload };
}

/** Odpoveď hosta (overí tvar). */
export function isPassportResult(data: unknown): data is PassportResultMessage {
  if (!isObj(data) || data.source !== SOURCE || data.type !== 'PASSPORT_RESULT') return false;
  if (typeof data.id !== 'string' || !data.id || data.id.length > 100 || typeof data.ok !== 'boolean') return false;
  if (data.code !== undefined && (typeof data.code !== 'string' || data.code.length > 100)) return false;
  return data.error === undefined || (typeof data.error === 'string' && data.error.length <= 4000);
}
