/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Files of the scans (AIM D-345, D-479): the download, and one load at a time for points and surfaces together. */

import type { BridgeModelsDeps } from './AimBridgeMount.js';
import { downloadAimModel } from './autoloadModels.js';
import { fetchModelFile } from './hostFileCache.js';

/** The file name decides the decoder, so it always ends with the format. */
export function scanFileName(name: string, format: string): string {
  return name.toLowerCase().endsWith(`.${format}`) ? name : `${name}.${format}`;
}

export async function downloadScan(
  file: { name: string; url: string; format: string }, models: BridgeModelsDeps, onPercent: (percent: number) => void,
): Promise<File> {
  const [address] = models.allowUrls([file.url]);
  if (!address) throw new Error('address not allowed');
  const got = await downloadAimModel((url) => fetchModelFile(url), new URL(address), (_phase, percent) => onPercent(percent));
  return new File([got], scanFileName(file.name, file.format), { lastModified: got.lastModified });
}

let queue: Promise<unknown> = Promise.resolve();

/** One download and parse at a time: the parser is not reentrant and a scan can be large. */
export function inScanQueue(work: () => Promise<unknown>): Promise<unknown> {
  queue = queue.then(work);
  return queue;
}

export const scanQueue = (): Promise<unknown> => queue;
