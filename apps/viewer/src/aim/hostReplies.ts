/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Odpovede hosta na žiadosti vieweru, ktoré prichádzajú mimo brány príkazov (hneď): knižnica požiadaviek
 * (`REQLIB_RESULT`, D-182), overenie výmer (`VERIFY_RESULT`, D-185 UI) a Digitalizácia výkresov (`PASSPORT_RESULT`,
 * D-292). Tvar overujú lenivé moduly. Tu aj
 * napojenie overenia výmer na výber prvku, aby `AimBridge.tsx` ostal pod limitom veľkosti modulu.
 */

import { SOURCE } from './bridge-core.js';
import { withModelCheck } from './aimModelCheckStore.js';
import { setVerifyFocus, useAimVerify } from './aimVerifyStore.js';

let reqlib: Promise<typeof import('./aimReqlib.js')> | null = null;
const loadReqlib = () => (reqlib ??= import('./aimReqlib.js'));
let verify: Promise<typeof import('./aimVerify.js')> | null = null;
let digitize: Promise<typeof import('./aimDigitize.js')> | null = null;
const loadDigitize = () => (digitize ??= import('./aimDigitize.js'));
const loadVerify = () => (verify ??= import('./aimVerify.js'));

const typed = (d: unknown, type: string) => !!d && typeof d === 'object' && (d as { source?: unknown }).source === SOURCE && (d as { type?: unknown }).type === type;

/** Odpoveď hosta na žiadosť karty, lišty IDS, panela výmer alebo ribbonu; `true` = správa patrila sem. */
export function hostReply(raw: unknown): boolean {
  if (typed(raw, 'REQLIB_RESULT')) {
    void loadReqlib().then((m) => m.handleReqlibResult(raw)).catch((err) => console.warn('[aim-bridge] REQLIB_RESULT failed', err));
    return true;
  }
  if (typed(raw, 'PASSPORT_RESULT')) {
    void loadDigitize().then((m) => m.handlePassportResult(raw)).catch((err) => console.warn('[aim-bridge] PASSPORT_RESULT failed', err));
    return true;
  }
  if (typed(raw, 'DICTATION_TEXT')) {
    // The words of a person dictating into the layer Reality (AIM D-413); the host listens.
    void import('./realityDictation.js').then((m) => m.handleDictationText(raw)).catch((err) => console.warn('[aim-bridge] DICTATION_TEXT failed', err));
    return true;
  }
  if (typed(raw, 'REALITY_VOICE_SET')) {
    // The microphone in the top bar of the platform is the switch of the voice in that layer (AIM D-456, D-457).
    void import('./realityLayer.js').then((m) => m.setVoice((raw as { on?: unknown }).on === true)).catch((err) => console.warn('[aim-bridge] REALITY_VOICE_SET failed', err));
    return true;
  }
  if (typed(raw, 'REALITY_DRAW')) {
    // The platform opened a drawing to draw a change on it (AIM D-462).
    const { documentId } = raw as { documentId?: unknown };
    if (typeof documentId === 'string') void import('./realityLayer.js').then((m) => m.drawOn(documentId)).catch((err) => console.warn('[aim-bridge] REALITY_DRAW failed', err));
    return true;
  }
  if (typed(raw, 'MODEL_CHECK_CHANGED')) {
    // Somebody answered on the page of the package (AIM D-405).
    void withModelCheck((m) => m.checkChanged()).catch((err) => console.warn('[aim-bridge] MODEL_CHECK_CHANGED failed', err));
    return true;
  }
  if (typed(raw, 'VERIFY_RESULT')) {
    void loadVerify().then((m) => m.handleVerifyResult(raw)).catch((err) => console.warn('[aim-bridge] VERIFY_RESULT failed', err));
    return true;
  }
  if (typed(raw, 'ROOMS_VIEW')) {
    // The rooms are found by GlobalId whenever a model has them, so the message does not wait for the models (AIM D-303).
    void import('./roomsView.js').then((m) => m.handleRoomsView(raw)).catch((err) => console.warn('[aim-bridge] ROOMS_VIEW failed', err));
    return true;
  }
  return false;
}

/** Pripojenie mosta: zvýraznenie z detailu overenia ide tou istou cestou ako `FOCUS` od hosta. */
export function startHostReplies(focus: (guids: string[], frame?: boolean) => void): void {
  setVerifyFocus(focus);
}

/** Odpojenie mosta: čakajúce žiadosti zlyhajú, stav zo starého spojenia sa zahodí. */
export function stopHostReplies(): void {
  setVerifyFocus(null);
  void reqlib?.then((m) => m.stopReqlib());
  void verify?.then((m) => m.stopVerify());
  void digitize?.then((m) => m.stopDigitize());
}

/**
 * Výber sa zmenil (`null` = zrušený): fajočky výmer len pre tento prvok; detail iného prvku sa zavrie aj s kótami,
 * pri zrušenom výbere sa výsledok zabudne.
 */
export function verifySelected(guid: string | null): void {
  const st = useAimVerify.getState();
  useAimVerify.setState({ panelGuid: guid, ...(st.pinned !== null && st.pinned !== guid ? { pinned: null } : {}) });
  if (guid === null && st.guid) void loadVerify().then((m) => m.forgetVerification());
  else if (st.open) void loadVerify().then((m) => m.closeDetailUnless(guid));
}
