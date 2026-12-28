/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * How a capture pin looks (AIM D-272, D-362), one rule for the 3D view and the plan. Photo = sky, 360 = violet, a note
 * without a photo = teal, a private record of the person (nobody else gets its pin) = amber, the selected pin = orange.
 */

import { Camera, Orbit, StickyNote } from 'lucide-react';

import type { CapturePinWire } from './bridge-protocol.js';

type PinKind = Pick<CapturePinWire, 'kind' | 'note' | 'personal'>;

export type PinTone = 'photo' | 'pano' | 'note' | 'personal' | 'selected';

export function pinTone(pin: PinKind, selected: boolean): PinTone {
  if (selected) return 'selected';
  if (pin.personal) return 'personal';
  if (pin.note) return 'note';
  return pin.kind === 'pano360' ? 'pano' : 'photo';
}

export function pinIcon(pin: PinKind) {
  if (pin.note) return StickyNote;
  return pin.kind === 'pano360' ? Orbit : Camera;
}

export const PIN_TONES: Record<PinTone, { head: string; tip: string; badge: string; cone: string }> = {
  photo: { head: 'border-sky-600 bg-sky-500', tip: 'border-t-sky-600', badge: 'bg-sky-600', cone: 'fill-sky-500/20 stroke-sky-500' },
  pano: { head: 'border-violet-600 bg-violet-500', tip: 'border-t-violet-600', badge: 'bg-violet-600', cone: 'fill-violet-500/15 stroke-violet-500' },
  note: { head: 'border-teal-700 bg-teal-600', tip: 'border-t-teal-700', badge: 'bg-teal-700', cone: 'fill-teal-600/20 stroke-teal-600' },
  personal: { head: 'border-amber-700 bg-amber-600', tip: 'border-t-amber-700', badge: 'bg-amber-700', cone: 'fill-amber-600/20 stroke-amber-600' },
  selected: {
    head: 'border-orange-600 bg-orange-500 ring-4 ring-orange-300/60',
    tip: 'border-t-orange-600',
    badge: 'bg-orange-600',
    cone: 'fill-orange-500/25 stroke-orange-500',
  },
};
