/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-291 point 16: the host's `EDIT_ALLOWED {allowed}` (a model in the scene is open for edits in the AIM register
 * and the person may edit it). The gate itself lives in `aimUiProfile.ts`, which the command and panel gates read;
 * this module parses the message and gives React a re-render when it changes (the ribbon builds its tabs at render).
 */

import { useSyncExternalStore } from 'react';
import { SOURCE } from './bridge-core.js';
import { setSavableVersions } from './aimVersionSave.js';
import { isAimEditAllowed, setAimEditAllowed, subscribeAimEditAllowed } from './aimUiProfile';

/** The `allowed` of an EDIT_ALLOWED message from the host; null for any other message. */
export function parseEditAllowed(data: unknown): boolean | null {
  if (!data || typeof data !== 'object') return null;
  const msg = data as { source?: unknown; type?: unknown; allowed?: unknown };
  if (msg.source !== SOURCE || msg.type !== 'EDIT_ALLOWED' || typeof msg.allowed !== 'boolean') return null;
  return msg.allowed;
}

/** Applies an EDIT_ALLOWED message; true when it was one. */
export function handleEditAllowed(data: unknown): boolean {
  const allowed = parseEditAllowed(data);
  if (allowed === null) return false;
  setAimEditAllowed(allowed);
  setSavableVersions(allowed ? (data as { versions?: unknown }).versions : []); // AIM D-394
  return true;
}

/** Re-renders the caller when the host allows or stops edits. */
export function useAimEditAllowed(): boolean {
  return useSyncExternalStore(subscribeAimEditAllowed, isAimEditAllowed, isAimEditAllowed);
}
