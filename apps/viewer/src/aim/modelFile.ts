/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-135: the host federates each model from its immutable revision archive
 * (`.../ifc/archive/<MODEL>/vNNN.ifc.gz`, gzip, cached for a year) instead of the
 * mutable `.../ifc/<MODEL>.ifc`, so the browser downloads a model once per
 * revision and about five times fewer bytes. The archive carries no
 * `Content-Encoding`, so the autoload gets gzip bytes and unpacks them here.
 *
 * The model keeps its plain name (`ASR.ifc`, not `v078.ifc`): the bridge, the
 * revision pairing (`derivations.ts` `modelKey`) and model filters
 * (`"VZT" ~ "VZT.ifc"`) all match a model by its file name.
 *
 * AIM #308: the `File` carries a STABLE `lastModified`, so the viewer's parsed
 * model cache (IndexedDB) can serve the next open of the same revision. A
 * `new File(...)` without it is stamped with the current time, and the cache's
 * mtime guard then sees a changed file on every open.
 */

import { rememberRemoteCache } from './remoteModelCache.js';

const ARCHIVE_RE = /\/archive\/([^/]+)\/v(\d+)\.ifc\.gz$/i;

/** True when the bytes start with the gzip magic number `1f 8b`. */
export function isGzip(head: Uint8Array): boolean {
  return head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b;
}

/**
 * File name of an autoloaded model: `<MODEL>.ifc` for a revision archive,
 * otherwise the last path segment (as upstream) without a trailing `.gz`.
 */
export function aimModelFileName(url: URL): string {
  const archive = ARCHIVE_RE.exec(url.pathname);
  if (archive) return `${decodeURIComponent(archive[1])}.ifc`;
  const last = url.pathname.split('/').pop() || 'model.ifc';
  return last.replace(/\.gz$/i, '') || 'model.ifc';
}

/**
 * `lastModified` of an autoloaded model: the response's `Last-Modified` (a
 * CORS-safelisted header; a revision archive is never rewritten), else the
 * revision number of an archive URL (`v078` -> 78, stable for that revision),
 * else 0 = unknown, which the cache treats as "cannot tell" and backs with its
 * full-content hash check.
 */
export function aimModelLastModified(url: URL, lastModifiedHeader: string | null): number {
  const parsed = lastModifiedHeader ? Date.parse(lastModifiedHeader) : NaN;
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  const archive = ARCHIVE_RE.exec(url.pathname);
  return archive ? Number(archive[2]) : 0;
}

/**
 * A stream collected into a Blob chunk by chunk. `new Response(stream).blob()` (and `Response.blob()` itself) fails
 * with "Failed to fetch" for big bodies in browsers that cap blobs built from a stream (seen in an embedded Chromium
 * with a 24 MB model, AIM D-251); a Blob made of the read chunks works there too.
 */
export async function streamToBlob(
  stream: ReadableStream<Uint8Array>,
  type: string,
  onChunk?: (bytes: number) => void,
): Promise<Blob> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    onChunk?.(value.byteLength);
  }
  return new Blob(parts as BlobPart[], { type });
}

/** The fetched model as a `File` for `addModel`: gzip unpacked, plain name kept. */
export async function aimModelFile(url: URL, blob: Blob, lastModified = 0): Promise<File> {
  const name = aimModelFileName(url);
  let file: File;
  if (!isGzip(new Uint8Array(await blob.slice(0, 2).arrayBuffer()))) {
    file = new File([blob], name, { type: blob.type || 'application/x-step', lastModified });
  } else {
    const unpacked = await streamToBlob(blob.stream().pipeThrough(new DecompressionStream('gzip')), 'application/x-step');
    file = new File([unpacked], name, { type: 'application/x-step', lastModified });
  }
  // D-290: an archive may have a parsed cache prepared at publish; the loader asks for it on a local miss.
  rememberRemoteCache(file, url);
  return file;
}
