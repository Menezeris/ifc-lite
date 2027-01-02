/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The AIM feature-visibility profile (AIM, Samuel 16 Dec 2026, doc "Ktoré funkcie
 * ifc-lite schovať v AIM"): which upstream features the viewer hides when the AIM
 * platform embeds it. The host asks for it with `?ui=aim` in the iframe URL; without
 * the parameter (standalone viewer, tests, older host) nothing changes.
 *
 * One table, three kinds of rows:
 *   - catalogue features (`lib/features/catalogue.ts`) go to upstream's own runtime
 *     config, so a feature that is off is gone from the ribbon, palette, context menu,
 *     shortcuts, panels and store exactly as for any other host;
 *   - single commands the catalogue has no switch for (`AIM_HIDDEN_COMMANDS`), asked by
 *     `isSurfaceCommandAvailable` through one AIM-FORK line;
 *   - fork panels that stay usable from the AIM ribbon tab but are not listed in the
 *     right rail (`AIM_RAIL_HIDDEN_PANELS`): our features live only on the AIM tab.
 *
 * `aimUiProfile.test.ts` checks that every id here still exists upstream, so an
 * upstream sync that renames one fails a test instead of showing the feature again.
 *
 * This module is read by the command and panel gates, so it imports nothing but types.
 */

import type { FeatureId } from '@/lib/features';
import type { FeatureSelection } from '@/lib/features';

/** Catalogue features off in AIM (Samuel's choices in the doc table, 16 Dec 13:58). */
export const AIM_FEATURES_OFF = [
  // Models come from the AIM register, not from this browser or another cloud.
  'files.local',
  'files.federation-setup',
  'files.sources',
  'files.oci-registry',
  'files.samples',
  // Collaboration and review run in AIM (BCF stays in the viewer).
  'collab.sessions',
  'check.review',
  'check.load-report',
  // Upstream document reports, linked records and IFCX layers; our Documents panel
  // (`documents`, same switch) is replaced by the Register informácií.
  'data.documents',
  'data.linked-records',
  'data.layers',
  'data.time-series',
  // Zones drawn in the viewer are not used in AIM (D-523); IfcZone and IfcSpatialZone of the model stay.
  'data.zones',
  // Scripting, flows and the built-in AI: the AIM connector is the AI of the platform.
  'automate.scripting',
  'automate.flows',
  'ai.assistant',
  // Upstream help, promotion and telemetry.
  'help.tours',
  'help.product-links',
  'privacy.analytics',
  'privacy.vercel-analytics',
  'privacy.notice',
  // Site notes cover Annotate.
  'tools.annotate',
  // Upstream drawing underlays (Apply to IFC, Place as reference, Save into model): our
  // Podklady (drawing-underlay, register PDFs with `_georef` in AIM) are the one underlay
  // system in AIM (doc "Podklady výkresov v ifc-lite", 16 Dec).
  'view.appearance',
] as const satisfies readonly FeatureId[];

/**
 * Commands without a catalogue switch that AIM hides. `privacy.third-party` stays on
 * (it also carries the georef map and bSDD), so site context and the flood check
 * (Swiss geo.admin.ch data) are hidden one by one; the 3D world (Cesium) stays.
 */
export const AIM_HIDDEN_COMMANDS: ReadonlySet<string> = new Set([
  'vis:toggle-iso', // collection show/hide toggle
  'vis:reset-colors',
  'view:save-host-view',
  'view:centreline',
  'view:site-context',
  'view:flood-check',
  // Structural analysis (statics) is not an AIM use.
  'vis:structural-view',
  'vis:structural-both',
  'vis:structural-analytical',
  'vis:structural-physical',
  'vis:structuralGlyphs',
  'model:derive-structural',
  'learn:whatsnew',
]);

/** Fork panels that open from the AIM ribbon tab but are not listed in the right rail. */
export const AIM_RAIL_HIDDEN_PANELS: ReadonlySet<string> = new Set(['documents', 'aim-layers', 'drawing-underlay']);

/**
 * Panels the right rail and "Panels" in the ribbon show at once in AIM; every other one waits under "More" (UI audit 24 Dec:
 * the list of all of them, Schedule and Cost included, covered more than half of the viewer). An open panel is always shown.
 */
export const AIM_MAIN_PANELS: ReadonlySet<string> = new Set(['hierarchy', 'properties', 'bcf', 'validation', 'compare', 'lists']);

/**
 * Drawing panel drawers AIM leaves out: Underlays is upstream's DXF and Appearance
 * reference list (both session-only, in the browser); AIM underlays live on the AIM tab.
 */
export const AIM_HIDDEN_DRAWING_DRAWERS: ReadonlySet<string> = new Set(['underlays']);

/** The page is the AIM profile: `?ui=aim`, fixed for the lifetime of the page. */
let profile: boolean | null = null;
export function isAimUiProfile(): boolean {
  if (profile === null) {
    profile = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('ui') === 'aim';
  }
  return profile;
}

/** Test seam: force the profile on or off, or back to reading the URL (null). */
export function setAimUiProfileForTest(value: boolean | null): void {
  profile = value;
}

/**
 * AIM D-291 point 16 (Samuel 16 Dec 23:12): the Author tab and the edit tools show only when a model in the scene is
 * open for edits in the AIM register and the person may edit it. The host says so with `EDIT_ALLOWED` (see
 * `aimEditGate.ts`); until it does, they stay hidden. Edit commands are those of the edit features (`edit.model`,
 * `edit.placement`) plus the Author tab's other buttons, so the tab goes as a whole.
 */
const AIM_EDIT_FEATURES: ReadonlySet<string> = new Set(['edit.model', 'edit.placement']);
export const AIM_EDIT_EXTRA_COMMANDS: ReadonlySet<string> = new Set([
  'panel:appearance',
  'panel:extensions',
  // The edit panels' own commands take their feature from the panel, not from the command table.
  'panel:changeSets',
  'panel:changes',
  'panel:model',
]);
/** Rail panels of the edit features (`PANEL_FEATURE` edit.model / edit.placement). */
export const AIM_EDIT_PANELS: ReadonlySet<string> = new Set(['changes', 'model', 'changeSets', 'placement']);

let editAllowed = false;
const editListeners = new Set<() => void>();

/** Set by the bridge from the host's `EDIT_ALLOWED`; false again when the host goes. */
export function setAimEditAllowed(value: boolean): void {
  if (editAllowed === value) return;
  editAllowed = value;
  for (const listener of editListeners) listener();
}

export function isAimEditAllowed(): boolean {
  return editAllowed;
}

/** For `useSyncExternalStore` (aimEditGate.ts); returns the unsubscribe. */
export function subscribeAimEditAllowed(listener: () => void): () => void {
  editListeners.add(listener);
  return () => editListeners.delete(listener);
}

function isEditCommand(id: string, features: readonly string[]): boolean {
  return AIM_EDIT_EXTRA_COMMANDS.has(id) || features.some((feature) => AIM_EDIT_FEATURES.has(feature));
}

/** Whether AIM hides this command (only in the AIM profile); `features` = the command's catalogue features. */
export function isAimHiddenCommand(id: string, features: readonly string[] = []): boolean {
  return isAimUiProfile() && (AIM_HIDDEN_COMMANDS.has(id) || (!editAllowed && isEditCommand(id, features)));
}

/** Whether the right rail leaves out this panel (only in the AIM profile). */
export function isAimRailHidden(id: string): boolean {
  return isAimUiProfile() && (AIM_RAIL_HIDDEN_PANELS.has(id) || (!editAllowed && AIM_EDIT_PANELS.has(id)));
}

/** Whether this panel waits under "More" (only in the AIM profile). */
export function isAimMorePanel(id: string): boolean {
  return isAimUiProfile() && !AIM_MAIN_PANELS.has(id);
}

/** Whether the Drawing panel shows this drawer (all of them outside the profile). */
export function isAimShownDrawingDrawer(drawer: { id: string }): boolean {
  return !(isAimUiProfile() && AIM_HIDDEN_DRAWING_DRAWERS.has(drawer.id));
}

/** The feature selection for upstream's runtime config: undefined (all on) outside the profile. */
export function aimFeatureSelection(): FeatureSelection | undefined {
  return isAimUiProfile() ? { default: 'all', disable: AIM_FEATURES_OFF } : undefined;
}
