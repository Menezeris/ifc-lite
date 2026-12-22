/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Files the AIM host serves (AIM D-304). No storage bucket is public any more: the host sends addresses of its own
 * origin, `<host>/api/files/<token>/<bucket>/<key>`, which open one file (or one model with its revisions) for a few
 * hours. The token is renewed while the page is open, so it never belongs to a file's identity. Pure.
 */

const TOKEN_SEGMENT_RE = /\/api\/files\/[^/]+\//;

/** The address without its token: the same file keeps its identity when the host renews the address. */
export function hostFileIdentity(url: string): string {
  return url.replace(TOKEN_SEGMENT_RE, '/api/files/-/');
}

/**
 * The origin of the page that embeds the viewer, as an addition to the model allowlist; none outside an iframe. The
 * bridge already takes its commands (and lists of models) only from this origin.
 */
export function embeddingHostOrigins(
  embedded: boolean = typeof window !== 'undefined' && window.parent !== window,
  referrer: string = typeof document === 'undefined' ? '' : document.referrer,
): string[] {
  if (!embedded || !referrer) return [];
  try {
    const { origin, protocol } = new URL(referrer);
    return protocol === 'http:' || protocol === 'https:' ? [origin] : [];
  } catch {
    return [];
  }
}
