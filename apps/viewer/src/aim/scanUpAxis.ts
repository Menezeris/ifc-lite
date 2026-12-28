/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Which axis of a scan is the vertical one (AIM D-345). Phone apps write Y up even into LAZ, where every reader expects
 * Z, and the file does not say so. Pure; only for a scan nobody aligned yet.
 */

import type { ScanUpAxis } from './scanPlacement.js';

/** Decoded points: file X, file Z, minus file Y (the point clouds of the viewer are Y up). */
interface Sample { positions: Float32Array; count: number }

const BIN = 0.05;
/** Heights of one scanned storey, in metres. */
const STOREY = { min: 2.1, max: 6 };
const READ = 200_000;

/** The spread without the strays, and the share of points in the densest layer near each end: a floor and a ceiling. */
function axis(sample: Sample, column: number): { size: number; layers: number } {
  const step = Math.max(1, Math.floor(sample.count / READ));
  const values: number[] = [];
  for (let i = 0; i < sample.count; i += step) values.push(sample.positions[i * 3 + column]);
  values.sort((a, b) => a - b);
  const low = values[Math.floor(values.length * 0.01)], size = values[Math.floor(values.length * 0.99)] - low;
  if (!(size > BIN) || size > 1000) return { size, layers: 0 };
  const bins = new Array<number>(Math.floor(size / BIN) + 1).fill(0);
  for (const v of values) {
    const bin = Math.floor((v - low) / BIN);
    if (bin >= 0 && bin < bins.length) bins[bin] += 1;
  }
  const end = Math.max(1, Math.round(bins.length / 4));
  return { size, layers: (Math.max(...bins.slice(0, end)) + Math.max(...bins.slice(-end))) / values.length };
}

/**
 * `y` only when all of it speaks for it: along Y the scan is as high as a storey and lower than it is wide and long, and
 * the floor and the ceiling stand out along Y more than along Z. A wrong guess costs one click in the alignment.
 */
export function guessUpAxis(sample: Sample | null | undefined): ScanUpAxis {
  if (!sample || sample.count < 1000) return 'z';
  const x = axis(sample, 0), z = axis(sample, 1), y = axis(sample, 2);
  const storey = y.size >= STOREY.min && y.size <= STOREY.max && y.size < z.size && y.size < x.size;
  return storey && y.layers > z.layers ? 'y' : 'z';
}
