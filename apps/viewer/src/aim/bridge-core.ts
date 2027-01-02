/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Časť mosta AIM, ktorú potrebujú moduly vo vstupnom balíku (aimPanelStore, strom,
 * derivations-protocol): bez ďalších importov, aby kvôli nim nebol v eager balíku
 * celý bridge-protocol.ts (ten ich znova exportuje).
 */

import type { EntityRef } from '../store/index.js';
import type { GuidResolvableModel } from './bridge-protocol.js';

export const SOURCE = 'aim-bridge' as const;

/**
 * Announced in READY (AIM D-236): a host that sees `models_set` sends MODELS_SET instead of remounting the
 * viewer; `host_actions` = the AIM ribbon group "Models" sends HOST_ACTION; `aim_properties` = AIM_PROPERTIES_LOAD
 * is read (D-249); `note_place` = SITE_NOTE_PICK begins the place mode of a record (D-404);
 * `visible_watch` = VISIBLE_WATCH is answered by VISIBLE_ELEMENTS (D-424); `model_drafts` = AIM_MODEL_DRAFTS is
 * drawn and answered by MODEL_DRAFT_DECIDE (D-480); `scene_return` = SCENE_KEEP, SCENE_RETURN, SCENE_FORGET and
 * SCENE_FRAME are read (D-520). Additive, older hosts ignore it.
 */
export const VIEWER_CAPABILITIES = ['models_set', 'host_actions', 'aim_properties', 'photo_camera', 'note_place', 'visible_watch', 'model_drafts', 'scene_return', 'context_box'] as const;

export type ViewerCapability = (typeof VIEWER_CAPABILITIES)[number];

/** GlobalId for a given EntityRef, or undefined if the model/entity is gone. */
export function guidForEntity(
  models: ReadonlyMap<string, GuidResolvableModel>,
  ref: EntityRef,
): string | undefined {
  const model = models.get(ref.modelId);
  return model?.ifcDataStore?.entities.getGlobalId(ref.expressId) || undefined;
}
