/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM ribbon group "Models" (AIM D-236): buttons whose work the host does (D-091). A click sends
 * `HOST_ACTION {action}`; the host opens its Models panel, its import or versions tool, or applies the
 * last model set. The host lists the actions it handles in `HOST_ACTIONS` after READY, so an older host
 * never gets buttons that do nothing. The channel is set by AimBridge (like `aimIcddStore.ts`).
 */

import { create } from 'zustand';
import { SOURCE } from './bridge-core.js';

export const HOST_ACTIONS = ['models', 'import', 'versions', 'load_last'] as const;

export type HostAction = (typeof HOST_ACTIONS)[number];

export interface HostActionMessage {
  source: typeof SOURCE;
  type: 'HOST_ACTION';
  action: HostAction | typeof RECORDS_GALLERY_ACTION | typeof DIGITIZATION_ACTION | typeof QR_LABEL_ACTION | typeof ELEMENT_HISTORY_ACTION | typeof QUICK_RECORD_ACTION | RegisterAction;
  /** Only with `register_list`: the shown list for the register's Database part. */
  list?: RegisterList;
}

/**
 * AIM D-278: the host opens the shell register's photo gallery bound to the selected element (announced only inside
 * the shell). Not a Models button, so it stays out of HOST_ACTIONS; the Records tab shows its link when announced.
 */
export const RECORDS_GALLERY_ACTION = 'records_gallery';

/**
 * Samuel 23 Dec: "Digitalizácia výkresov" on the AIM ribbon while the host's own passport model is in the scene; the
 * host opens the model's package of drawings beside it, at the step that waits. The host announces it only then.
 */
export const DIGITIZATION_ACTION = 'digitization';

/**
 * AIM D-323: the QR label of the selected room or element. The host opens its page beside the model, where a printed
 * code is scanned and assigned; without a selection it opens the scanner. Announced only inside the shell.
 */
export const QR_LABEL_ACTION = 'qr_label';

/**
 * AIM D-381 (Samuel 26 Dec): what happened to the selected element, who wrote it and in which module. The viewer has only the
 * link; the host opens the history beside the model. Announced only inside the shell.
 */
export const ELEMENT_HISTORY_ACTION = 'element_history';

/** AIM D-405: the host has the check of the drawing agent's model (`aimModelCheck.ts`); it is asked through PASSPORT_REQUEST, no HOST_ACTION is sent. */
export const MODEL_CHECK_ACTION = 'model_check';

/**
 * AIM D-404: the platform's Quick record with the selected element or room filled in, in place of the
 * viewer's own note window. The host reads the selection itself; announced only inside the shell and only to a person who
 * may keep records.
 */
export const QUICK_RECORD_ACTION = 'quick_record';

/**
 * AIM D-291 point 15 (viewer plan, 16 Dec): the shell's information register beside the model. `register_database`
 * opens its Database part for the selection (all of it without one), `register_files` its Files part bound to the
 * selected element, `register_list` the shown list's conditions in the Database part, where it can be saved for the
 * project. The host reads the selection itself; announced only inside the shell.
 */
export const REGISTER_ACTIONS = ['register_database', 'register_files', 'register_list'] as const;
export type RegisterAction = (typeof REGISTER_ACTIONS)[number];

/** A list for the register: its name, the classes of its scope, its rule groups and its property columns. */
export interface RegisterList {
  name: string;
  classes: string[];
  groups: unknown[];
  columns: Array<{ pset: string; name: string }>;
}

/** Host -> viewer: the actions this host handles. */
export interface HostActionsMessage {
  source: typeof SOURCE;
  type: 'HOST_ACTIONS';
  actions: HostAction[];
}

export function isHostAction(value: unknown): value is HostAction {
  return typeof value === 'string' && (HOST_ACTIONS as readonly string[]).includes(value);
}

export function hostActionMessage(action: HostAction): HostActionMessage {
  return { source: SOURCE, type: 'HOST_ACTION', action };
}

/** Unknown actions are dropped, so a newer host cannot add buttons this viewer has no label for. */
export function parseHostActions(data: unknown): HostAction[] | null {
  if (!data || typeof data !== 'object') return null;
  const msg = data as { source?: unknown; type?: unknown; actions?: unknown };
  if (msg.source !== SOURCE || msg.type !== 'HOST_ACTIONS' || !Array.isArray(msg.actions)) return null;
  return HOST_ACTIONS.filter((a) => (msg.actions as unknown[]).includes(a));
}

interface HostActionsState {
  /** Actions announced by the host; empty = no Models group. */
  actions: HostAction[];
  /** The host announced `records_gallery` (AIM D-278). */
  recordsGallery: boolean;
  /** The register actions the host announced (D-291 point 15). */
  register: RegisterAction[];
  /** The host announced `digitization`: a passport model of its own is in the scene. */
  digitization: boolean;
  /** The host announced `qr_label` (AIM D-323). */
  qrLabel: boolean;
  /** The host announced `element_history` (AIM D-381). */
  elementHistory: boolean;
  /** The host announced `quick_record` (AIM D-404). */
  quickRecord: boolean;
}

export const useAimHostActions = create<HostActionsState>(() => ({ actions: [], recordsGallery: false, register: [], digitization: false, qrLabel: false, elementHistory: false, quickRecord: false }));

type Post = (msg: object) => void;

let post: Post | null = null;

/** Set by AimBridge on connect, cleared on disconnect (the announced actions go with it). */
export function setHostActionPost(next: Post | null): void {
  post = next;
  if (!next) useAimHostActions.setState({ actions: [], recordsGallery: false, register: [], digitization: false, qrLabel: false, elementHistory: false, quickRecord: false });
}

/** Any message to the connected host (AIM D-394: the changed file of a model); nothing happens without one. */
export function postToHost(msg: object): void {
  post?.(msg);
}

export function setHostActions(actions: HostAction[], recordsGallery = false, register: RegisterAction[] = [], digitization = false, qrLabel = false, elementHistory = false, quickRecord = false): void {
  useAimHostActions.setState({ actions, recordsGallery, register, digitization, qrLabel, elementHistory, quickRecord });
}

/** True when a HOST_ACTIONS announcement lists `qr_label`. */
export function announcesQrLabel(data: unknown): boolean {
  const raw = (data as { actions?: unknown } | null)?.actions;
  return Array.isArray(raw) && raw.includes(QR_LABEL_ACTION);
}

/** Opens the QR label page of the selection in the host; false when the host did not announce it. */
export function sendQrLabel(): boolean {
  if (!post || !useAimHostActions.getState().qrLabel) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action: QR_LABEL_ACTION });
  return true;
}

/** True when a HOST_ACTIONS announcement lists `element_history`. */
export function announcesElementHistory(data: unknown): boolean {
  const raw = (data as { actions?: unknown } | null)?.actions;
  return Array.isArray(raw) && raw.includes(ELEMENT_HISTORY_ACTION);
}

/** True when a HOST_ACTIONS announcement lists `model_check`. */
export function announcesModelCheck(data: unknown): boolean {
  const raw = (data as { actions?: unknown } | null)?.actions;
  return Array.isArray(raw) && raw.includes(MODEL_CHECK_ACTION);
}

/** Opens the history of the selection in the host; false when the host did not announce it. */
export function sendElementHistory(): boolean {
  if (!post || !useAimHostActions.getState().elementHistory) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action: ELEMENT_HISTORY_ACTION });
  return true;
}

/** True when a HOST_ACTIONS announcement lists `quick_record`. */
export function announcesQuickRecord(data: unknown): boolean {
  const raw = (data as { actions?: unknown } | null)?.actions;
  return Array.isArray(raw) && raw.includes(QUICK_RECORD_ACTION);
}

/** Opens the Quick record for the selection in the host; false when the host did not announce it. */
export function sendQuickRecord(): boolean {
  if (!post || !useAimHostActions.getState().quickRecord) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action: QUICK_RECORD_ACTION });
  return true;
}

/** True when a HOST_ACTIONS announcement lists `digitization`. */
export function announcesDigitization(data: unknown): boolean {
  const raw = (data as { actions?: unknown } | null)?.actions;
  return Array.isArray(raw) && raw.includes(DIGITIZATION_ACTION);
}

/** Opens the passport model's package of drawings in the host; false when the host did not announce it. */
export function sendDigitization(): boolean {
  if (!post || !useAimHostActions.getState().digitization) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action: DIGITIZATION_ACTION });
  return true;
}

/** The register actions a HOST_ACTIONS announcement lists, in the fork's order. */
export function announcedRegister(data: unknown): RegisterAction[] {
  const raw = (data as { actions?: unknown } | null)?.actions;
  return Array.isArray(raw) ? REGISTER_ACTIONS.filter((a) => raw.includes(a)) : [];
}

/** Opens the register's Database or Files part beside the model; false when the host did not announce it. */
export function sendRegisterAction(action: Exclude<RegisterAction, 'register_list'>): boolean {
  if (!post || !useAimHostActions.getState().register.includes(action)) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action });
  return true;
}

/** Opens a list's conditions in the register's Database part; false when the host did not announce it. */
export function sendRegisterList(list: RegisterList): boolean {
  if (!post || !useAimHostActions.getState().register.includes('register_list')) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action: 'register_list', list });
  return true;
}

/** True when a HOST_ACTIONS announcement lists `records_gallery`. */
export function announcesRecordsGallery(data: unknown): boolean {
  const raw = (data as { actions?: unknown } | null)?.actions;
  return Array.isArray(raw) && raw.includes(RECORDS_GALLERY_ACTION);
}

/** The Records tab's gallery link (AIM D-278): only when the host announced it. */
export function sendRecordsGallery(): boolean {
  if (!post || !useAimHostActions.getState().recordsGallery) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action: RECORDS_GALLERY_ACTION });
  return true;
}

export function sendHostAction(action: HostAction): void {
  if (!post || !useAimHostActions.getState().actions.includes(action)) return;
  post(hostActionMessage(action));
}
