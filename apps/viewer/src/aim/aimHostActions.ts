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
  action: HostAction | typeof RECORDS_GALLERY_ACTION;
}

/**
 * AIM D-278: the host opens the shell register's photo gallery bound to the selected element (announced only inside
 * the shell). Not a Models button, so it stays out of HOST_ACTIONS; the Records tab shows its link when announced.
 */
export const RECORDS_GALLERY_ACTION = 'records_gallery';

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
}

export const useAimHostActions = create<HostActionsState>(() => ({ actions: [], recordsGallery: false }));

type Post = (msg: HostActionMessage) => void;

let post: Post | null = null;

/** Set by AimBridge on connect, cleared on disconnect (the announced actions go with it). */
export function setHostActionPost(next: Post | null): void {
  post = next;
  if (!next) useAimHostActions.setState({ actions: [], recordsGallery: false });
}

export function setHostActions(actions: HostAction[], recordsGallery = false): void {
  useAimHostActions.setState({ actions, recordsGallery });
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
