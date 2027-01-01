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
import type { RegisterLists } from './aimRegisterList.js';

export const HOST_ACTIONS = ['models', 'import', 'versions', 'load_last'] as const;

export type HostAction = (typeof HOST_ACTIONS)[number];

export interface HostActionMessage {
  source: typeof SOURCE;
  type: 'HOST_ACTION';
  action: HostAction | typeof RECORDS_GALLERY_ACTION | typeof DIGITIZATION_ACTION | typeof QR_LABEL_ACTION | typeof ELEMENT_HISTORY_ACTION | typeof QUICK_RECORD_ACTION | typeof PROPERTIES_ACTION | TreeAction | RegisterAction;
  /** Only with `register_list` and `register_lists`: the lists for the register's Database part. */
  lists?: RegisterLists;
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
 * AIM D-497: the host shows its own Properties beside the model, so the viewer opens none of its own: a click on the
 * icon asks the host. Announced only on a page of the shell that has the panel.
 */
export const PROPERTIES_ACTION = 'properties';

/**
 * AIM D-497: the host shows the tree of the building beside the model, so the viewer shows no Hierarchy of its own. The host
 * announces `tree`; the others ask for an order of it. `tree` from the icon of the rail folds an open tree again.
 */
export const TREE_ACTION = 'tree';
export const TREE_ORDERS = ['class', 'type', 'material', 'group', 'layer'] as const;
export type TreeOrder = (typeof TREE_ORDERS)[number];
export type TreeAction = typeof TREE_ACTION | 'tree_space' | `tree_${TreeOrder}`;

/**
 * AIM D-291 point 15 (viewer plan, 16 Dec): the shell's information register beside the model. `register_database`
 * opens its Database part for the selection (all of it without one), `register_files` its Files part bound to the
 * selected element, `register_list` the shown list in the Database part, `register_lists` all the saved ones to choose
 * from (AIM D-424). The host reads the selection itself; announced only inside the shell.
 */
export const REGISTER_ACTIONS = ['register_database', 'register_files', 'register_list', 'register_lists'] as const;
export type RegisterAction = (typeof REGISTER_ACTIONS)[number];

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
  /** The host announced `properties` (AIM D-497). */
  hostProperties: boolean;
  /** The host announced `tree` (AIM D-497). */
  hostTree: boolean;
}

export const useAimHostActions = create<HostActionsState>(() => ({ actions: [], recordsGallery: false, register: [], digitization: false, qrLabel: false, elementHistory: false, quickRecord: false, hostProperties: false, hostTree: false }));

type Post = (msg: object) => void;

let post: Post | null = null;

/** Set by AimBridge on connect, cleared on disconnect (the announced actions go with it). */
export function setHostActionPost(next: Post | null): void {
  post = next;
  if (!next) useAimHostActions.setState({ actions: [], recordsGallery: false, register: [], digitization: false, qrLabel: false, elementHistory: false, quickRecord: false, hostProperties: false, hostTree: false });
}

/** Any message to the connected host (AIM D-394: the changed file of a model); nothing happens without one. */
export function postToHost(msg: object): void {
  post?.(msg);
}

export function setHostActions(actions: HostAction[], recordsGallery = false, register: RegisterAction[] = [], digitization = false, qrLabel = false, elementHistory = false, quickRecord = false, hostProperties = false, hostTree = false): void {
  useAimHostActions.setState({ actions, recordsGallery, register, digitization, qrLabel, elementHistory, quickRecord, hostProperties, hostTree });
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

/** True when a HOST_ACTIONS announcement lists `properties`. */
export function announcesProperties(data: unknown): boolean {
  const raw = (data as { actions?: unknown } | null)?.actions;
  return Array.isArray(raw) && raw.includes(PROPERTIES_ACTION);
}

/** Whether the host shows Properties in place of the viewer (AIM D-497). */
export function hostShowsProperties(): boolean {
  return post !== null && useAimHostActions.getState().hostProperties;
}

/** Opens the host's Properties; false when the host has none, the viewer's own open then. */
export function sendProperties(): boolean {
  if (!post || !hostShowsProperties()) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action: PROPERTIES_ACTION });
  return true;
}

/** True when a HOST_ACTIONS announcement lists `tree`. */
export function announcesTree(data: unknown): boolean {
  const raw = (data as { actions?: unknown } | null)?.actions;
  return Array.isArray(raw) && raw.includes(TREE_ACTION);
}

/** Whether the host shows the tree of the building in place of the viewer's Hierarchy (AIM D-497). */
export function hostShowsTree(): boolean {
  return post !== null && useAimHostActions.getState().hostTree;
}

/** Opens the host's tree, by place or in another order; false when the host has none. Without an order it toggles. */
export function sendTree(order?: 'spatial' | TreeOrder): boolean {
  if (!post || !hostShowsTree()) return false;
  const action: TreeAction = order === undefined ? TREE_ACTION : order === 'spatial' ? 'tree_space' : `tree_${order}`;
  post({ source: SOURCE, type: 'HOST_ACTION', action });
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
export function sendRegisterAction(action: Exclude<RegisterAction, 'register_list' | 'register_lists'>): boolean {
  if (!post || !useAimHostActions.getState().register.includes(action)) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action });
  return true;
}

/** Sends lists to the register's Database part, one to open or all to choose from; false when the host did not announce it. */
export function sendRegisterLists(action: 'register_list' | 'register_lists', lists: RegisterLists): boolean {
  if (!post || !useAimHostActions.getState().register.includes(action)) return false;
  post({ source: SOURCE, type: 'HOST_ACTION', action, lists });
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
