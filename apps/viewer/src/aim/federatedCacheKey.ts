/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM #308, kept on top of upstream's federated cache (#8438).
 *
 * The meshes of a federated add are tessellated relative to the federation's
 * shared RTC origin, so the origin is part of the cache key. Without it a model
 * cached beside one anchor could be served beside another, offset by the
 * difference. No shared origin (the first model) keeps the plain key, so a
 * primary entry serves a first federated add and back. The suffix only ever
 * turns a hit into a miss, never the other way round.
 */
export function federatedCacheKey(baseKey: string, sharedRtcOffset?: { x: number; y: number; z: number }): string {
  if (!sharedRtcOffset) return baseKey;
  const mm = (v: number) => String(Math.round(v * 1000));
  return `${baseKey}-r${mm(sharedRtcOffset.x)}_${mm(sharedRtcOffset.y)}_${mm(sharedRtcOffset.z)}`;
}
