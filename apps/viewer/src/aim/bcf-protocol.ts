/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM_BCF_LOAD (AIM D-099): the host points the viewer at its BCF API 2.1
 * (`<host>/api/bcf`) and project; the viewer pulls the topics with the
 * upstream client (`@ifc-lite/bcf-api` fetchProjectAsBCF) without a token,
 * so BCF topics written from the AIM chat show up in the BCF panel on their
 * own. The host sends it after MODELS_LOADED and again after every change.
 */

import type { BCFProject } from '@ifc-lite/bcf';
import { SOURCE } from './bridge-protocol.js';

export interface BcfLoadMessage {
  source: typeof SOURCE;
  type: 'AIM_BCF_LOAD';
  /** BCF API base URL (without the version segment), on the host's origin; may carry whom it was issued to (AIM D-319). */
  baseUrl: string;
  projectId: string;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * A valid AIM_BCF_LOAD whose API lives on the parent's own origin. The origin
 * check keeps a compromised or misconfigured host message from pointing the
 * viewer's fetches at a third-party server.
 */
export function isBcfLoadMessage(data: unknown, parentOrigin: string | null): data is BcfLoadMessage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as { source?: unknown; type?: unknown; baseUrl?: unknown; projectId?: unknown };
  if (msg.source !== SOURCE || msg.type !== 'AIM_BCF_LOAD') return false;
  if (typeof msg.projectId !== 'string' || msg.projectId.length === 0 || msg.projectId.length > 100) return false;
  if (typeof msg.baseUrl !== 'string') return false;
  let url: URL;
  try {
    url = new URL(msg.baseUrl);
  } catch {
    return false;
  }
  const secure = url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));
  if (!secure || url.username || url.password) return false;
  return parentOrigin === null || url.origin === parentOrigin;
}

/** Project and origin of the last AIM_BCF_LOAD: local topics and PDF issue links (AIM D-158). */
let aimBcf: { projectId: string; origin: string; baseUrl: string } | null = null;

export function aimBcfContext(): { projectId: string; origin: string; baseUrl: string } | null {
  return aimBcf;
}

/**
 * Start the pull (lazy `aimBcf.ts`). The bridge passes the store getter, so
 * neither this entry module nor the lazy one imports the store itself.
 */
export function loadBcfTopics(
  msg: BcfLoadMessage,
  getState: () => { bcfProject: BCFProject | null; setBcfProject: (project: BCFProject) => void },
): void {
  aimBcf = { projectId: msg.projectId, origin: new URL(msg.baseUrl).origin, baseUrl: msg.baseUrl };
  void import('./aimBcf.js')
    .then(({ loadAimBcfTopics }) => loadAimBcfTopics(msg, {
      getProject: () => getState().bcfProject,
      setProject: (project) => getState().setBcfProject(project),
      loadApi: () => import('@ifc-lite/bcf-api'),
    }))
    .catch((err) => console.warn('[aim-bridge] AIM_BCF_LOAD failed', err));
}
