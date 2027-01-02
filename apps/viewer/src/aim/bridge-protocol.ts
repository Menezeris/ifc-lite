/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Pure, framework-free core of the AIM postMessage bridge — the wire
 * contract plus the GUID <-> EntityRef resolution logic. Split out of
 * AimBridge.tsx so it can be unit-tested without React or a live viewer
 * store: every function here takes its inputs explicitly instead of
 * reaching into useViewerStore. The component (AimBridge.tsx) is the thin
 * shell that wires these to the store, the window, and the viewer API.
 */

import type { EntityRef } from '../store/index.js';
import type { DerivedRelationWire } from './derivations-protocol.js';
import { SOURCE, type ViewerCapability } from './bridge-core.js';

export { SOURCE, VIEWER_CAPABILITIES, guidForEntity } from './bridge-core.js';

/** Blue-400 — matches the old FILTER_COLOR in the AIM three.js viewer. */
export const FILTER_COLOR = '#60a5fa';

/** Orange-500 — matches the old HIGHLIGHT_COLOR (focus/pick) in the AIM viewer. */
export const FOCUS_COLOR = '#f97316';

/**
 * AIM panel data of the selected element, host-driven; since AIM D-129 no card: AIM layer rows, derived
 * relations and the Documents panel read its fields. All `href`s are host-relative paths
 * (e.g. /node/{id}) bounced back via AIM_NAVIGATE — never navigated here.
 */
export interface AimPanelData {
  /** v2 (D-077) is additive — every v2 field is optional, v1 payloads render unchanged. */
  version: 1 | 2;
  /** Echo of the requested element's GlobalId — used to drop stale responses. */
  guid: string;
  title: string;
  subtitle?: string;
  badges?: { label: string; tone?: 'default' | 'accent' }[];
  sections?: {
    label: string;
    rows: { label: string; value: string; href?: string; mono?: boolean }[];
  }[];
  documents?: import('./documentsQuery.js').AimCardDocumentWire[]; // documentId/page/via: D-104
  actions?: { label: string; href: string; primary?: boolean }[];
  // --- v2 typed sections (D-077: AIM inspector) ---
  /** Responsible persons/organizations for the element (host DB roles). */
  responsibilities?: { name: string; role: string; org?: string; href?: string }[];
  captures?: { count: number; href: string }; // reality-capture summary: count + host link opening the gallery
  captureMedia?: import('./documentsQuery.js').CaptureMediaWire[]; // AIM D-131: media of the space, by kind in Documents
  /** GUID history entries (bitemporal validity; `active` = current GUID). */
  history?: { guid: string; validFrom: string; validUntil?: string; active: boolean }[];
  lastChange?: { model: string; revision: string; title: string; date: string }; // AIM D-129: last recipe change (vNNN, BCF topic)
  derivedRelations?: DerivedRelationWire[]; // D-089: derived relations (Relationship records), derivations-protocol.ts
  derivedTotal?: number;
  aimValues?: import('./aimValueRows.js').AimValueWire[]; // AIM D-247: pset values not from the IFC file (aimValueRows.ts)
}

/**
 * Per-element AIM badge counts for the hierarchy tree (D-077), keyed by IFC
 * GlobalId. Compact single-letter fields keep the payload small across the
 * whole model: d = linked documents, r = responsibilities, c = captures.
 * A missing field means zero.
 */
export interface AimTreeDecoration {
  d?: number;
  r?: number;
  c?: number;
}

/**
 * Množinový výber pre viewer ops (D-066 rozšírenie): namiesto vymenovania
 * GUIDov popíše CELÚ triedu prvkov a viewer ju rozloží sám z entity tables —
 * „celý VZT.ifc", „všetko HVAC", „steny + stropy naraz". Obrovské množiny tak
 * necestujú ako GUID zoznamy v URL/postMessage.
 */
export interface OpsSelector {
  /**
   * IFC triedy (case-insensitive, napr. "IfcDuctSegment"); StandardCase /
   * ElementedCase varianty sa priraďujú k základnej triede automaticky.
   */
  types?: string[];
  /** Model federácie — case-insensitive zhoda s názvom súboru ("VZT" ~ "VZT.ifc"). */
  model?: string;
}

/**
 * One drawing pushed by the host (D-072): the document identity, a fetchable
 * PDF URL, and optionally the persisted `_georef` placement JSON. The georef
 * payload is treated as untrusted — the handler validates it with
 * `parsePlacement` before it reaches the store.
 */
export interface UnderlayDrawingWire {
  documentId: string;
  name: string;
  pdfUrl: string;
  georef?: unknown; georefV2?: unknown; // georefV2: page calibrations v2 (D-179), an entry with `plane` is a section underlay (sectionUnderlays.ts)
  packageId?: string; packageName?: string; status?: string; // drawing package + its state (underlayMeta.ts, Samuel 20. 12.)
}

/**
 * One project document pushed by the host (D-075): identity, a fetchable URL
 * and library metadata for the in-viewer Documents panel. A sibling of
 * `UnderlayDrawingWire`, NOT a replacement — calibrated drawings arrive in
 * both messages (same documentId) and cross-link via `storeyGuid`.
 */
export interface DocumentDescriptorWire {
  documentId: string;
  name: string;
  /** 'drawing' = calibratable plan; 'document' = paged PDF; 'image' = bitmap. */
  kind: 'drawing' | 'document' | 'image';
  url: string;
  mime?: string;
  /** Storey GlobalId a `drawing` belongs to (D-072 binding), if known. */
  storeyGuid?: string;
  /** Host-defined tree path for the panel's grouping, e.g. ['Building A', '2.NP']. */
  folder?: string[];
  /** Free-form metadata shown in the list (revision, status, discipline…). */
  meta?: Record<string, string>; georefV2?: unknown; // georefV2 as in UnderlayDrawingWire: a section shows without UNDERLAYS_LOAD (D-179)
}

/**
 * One reality-capture pin pushed by the host (D-073): a capture point with its
 * world-space position (viewer Y-up frame), kind (photo vs 360° panorama) and an
 * optional thumbnail. Clicking it in 3D bounces `CAPTURE_PIN_CLICK` back so the
 * host opens the gallery / panorama.
 */
export interface CapturePinWire {
  id: string;
  kind: 'photo' | 'pano360';
  world?: { x: number; y: number; z: number }; // D-272: without it the pin sits in the middle of `anchorGuid`
  anchorGuid?: string; ifc?: { x: number; y: number; z: number; box?: number[] }; // ifc (D-362): the anchor's middle on its floor, IFC metres, for a room no loaded model draws; box = all rooms of its sheet [minX, minY, maxX, maxY]
  yaw?: number; // radians, 0 = IFC +Y, counter-clockwise (D-073): the photo's view cone
  pitch?: number; // radians, up positive (Samuel 15 Dec): tilts the view cone
  name?: string; note?: true; personal?: true; // AIM D-362: a note without a photo; a private record, sent to its author only
  thumbUrl?: string;
  count?: number; // AIM D-284: the pin is a place; shots of the host's filter it holds (absent = 1)
  takenAt?: string; // AIM D-284: ISO time of the newest shot at the place (age colour)
}

export type InboundMessage =
  | { source: typeof SOURCE; type: 'FOCUS'; guids: string[]; /** a whole class or model instead of a list of GUIDs (`guids` is empty then) */ selector?: OpsSelector; /** false = bez rámovania kamery (detail overenia výmer má vlastný pohľad, D-185 UI) */ frame?: boolean }
  // Výber ako klik myšou (D-082 v AIM repe): selekcia, panel a kamera; ENTITY_SELECTED sa echuje hostovi.
  // `panel` (D-113): sekcia a zvýraznená vlastnosť (validuje lenivý SELECT); `guids` = viac prvkov (#217);
  // `visible: true` bez `guid` = všetky práve viditeľné prvky (#315); `at` = podľa miesta na obrazovke (D-422, selectAtPlan.ts); `still` = výber iného okna platformy (D-434), kamera a panely ostanú.
  | { source: typeof SOURCE; type: 'SELECT'; guid?: string; guids?: string[]; visible?: boolean; at?: unknown; selector?: OpsSelector; panel?: unknown; still?: true; /** AIM D-525: the assembly or system above the element; without `guid` above the current selection */ whole?: true }
  | { source: typeof SOURCE; type: 'HIGHLIGHT_FILTER'; guids: string[] }
  | { source: typeof SOURCE; type: 'CLEAR_FILTER' }
  // AI dock viewer ops (D-066 in the AIM repo) — colorize/visibility over
  // explicit GUIDs, or over an OpsSelector resolved viewer-side.
  | { source: typeof SOURCE; type: 'COLORIZE'; guids?: string[]; selector?: OpsSelector; color: string }
  | { source: typeof SOURCE; type: 'HIDE'; guids?: string[]; selector?: OpsSelector }
  | { source: typeof SOURCE; type: 'SHOW'; guids?: string[]; selector?: OpsSelector }
  | { source: typeof SOURCE; type: 'ISOLATE'; guids?: string[]; selector?: OpsSelector; /** true = the camera frames what stays (the rows of the AIM Database alone, check 31 Dec) */ frame?: boolean }
  | { source: typeof SOURCE; type: 'SHOW_ALL' }
  | { source: typeof SOURCE; type: 'RESET_COLORS' }
  // AIM panel data for the selected element (host DB → AIM layer rows,
  // Relationship records and Documents). Guid-stamped so stale answers are dropped store-side.
  | { source: typeof SOURCE; type: 'AIM_PANEL_DATA'; guid: string; data: AimPanelData }
  | { source: typeof SOURCE; type: 'AIM_PANEL_EMPTY'; guid: string; reason: string }
  // Georeferenced PDF underlays (D-072): the host pushes its drawing list
  // (documents linked to storeys + persisted _georef) after MODELS_LOADED.
  | { source: typeof SOURCE; type: 'UNDERLAYS_LOAD'; drawings: UnderlayDrawingWire[] }
  // Project documents (D-075): the host pushes the document library after
  // MODELS_LOADED (same timing slot as UNDERLAYS_LOAD).
  | { source: typeof SOURCE; type: 'DOCUMENTS_LOAD'; documents: DocumentDescriptorWire[] }
  // Deep link (D-075): open one document as a tab (postMessage-only — the
  // host owns the iframe src, and changing it reloads the whole viewer).
  | { source: typeof SOURCE; type: 'DOCUMENT_OPEN'; documentId: string; page?: number; region?: unknown; highlights?: unknown; digitize?: unknown } // region: D-117, highlights: D-123, docRegion.ts; digitize: D-321, sheetPlace.ts
  // Capture pins (D-073) after MODELS_LOADED; D-284 `show: true` = the host filters photos by time, pins turn on.
  | { source: typeof SOURCE; type: 'CAPTURES_LOAD'; captures: CapturePinWire[]; show?: boolean; filtered?: boolean; records?: unknown /* readSiteRecords, AIM D-448 */; look?: unknown /* true = answers CAPTURE_LOOK, AIM D-453 */ }
  | { source: typeof SOURCE; type: 'CAPTURE_OPEN'; id: string | null } // AIM D-448: the record open in the host; its pin stays with the pins off, null = closed
  // AIM tree decorations (D-077): per-GUID badge counts for HierarchyPanel, pushed after MODELS_LOADED like the loads above.
  | { source: typeof SOURCE; type: 'AIM_TREE_DECORATIONS'; decorations: Record<string, AimTreeDecoration> };

export type OutboundMessage =
  | { source: typeof SOURCE; type: 'READY'; capabilities?: readonly ViewerCapability[] } // AIM D-236, bridge-core.ts
  | { source: typeof SOURCE; type: 'MODELS_LOADED'; count: number }
  | { source: typeof SOURCE; type: 'ENTITY_SELECTED'; guid: string }
  | { source: typeof SOURCE; type: 'ENTITY_DESELECTED' }
  // Click on an AIM link (a document outside the library) — the parent app performs the
  // navigation (href is a host-relative path, e.g. /node/{id}).
  | { source: typeof SOURCE; type: 'AIM_NAVIGATE'; href: string }
  // A drawing was (re)calibrated in the viewer — the host persists the
  // serialized _georef v1 JSON on the document (D-072); a section (D-179): the georefV2 entry with page and calibrationIndex.
  | { source: typeof SOURCE; type: 'UNDERLAY_SAVE'; documentId: string; georef: unknown; page?: number; calibrationIndex?: number }
  // A reality-capture pin was clicked in 3D (D-073) — the host opens the
  // capture's gallery / 360° panorama for the given capture point id.
  | { source: typeof SOURCE; type: 'CAPTURE_PIN_CLICK'; captureId: string; view?: 'record' | 'compare' | 'step' /* AIM D-453 */ }
  // A document tab was opened/closed in the viewer (D-075) — host-side
  // recents / analytics; the viewer expects no reply.
  | { source: typeof SOURCE; type: 'DOCUMENT_EVENT'; documentId: string; event: 'opened' | 'closed' };

/**
 * Narrow untrusted `MessageEvent.data` to a bridge message we handle.
 * Checks the envelope (source + type) AND the per-type payload: FOCUS and
 * HIGHLIGHT_FILTER must carry `guids: string[]`, otherwise the handler would
 * throw iterating `undefined` on every malformed message. Also guards against
 * the noise every window sees — React DevTools, Vite HMR, wallet extensions.
 */
function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((s) => typeof s === 'string');
}

function isOpsSelector(v: unknown): v is OpsSelector {
  if (!v || typeof v !== 'object') return false;
  const sel = v as { types?: unknown; model?: unknown };
  if (sel.types !== undefined && !isStringArray(sel.types)) return false;
  if (sel.model !== undefined && typeof sel.model !== 'string') return false;
  return true;
}

/**
 * A viewer op (COLORIZE/HIDE/SHOW/ISOLATE) targets explicit `guids` or a
 * `selector`; both are optional (refsForOp resolves the empty case to []),
 * but when present they must be well-formed.
 */
function hasValidOpTarget(msg: { guids?: unknown; selector?: unknown }): boolean {
  if (msg.guids !== undefined && !isStringArray(msg.guids)) return false;
  if (msg.selector !== undefined && !isOpsSelector(msg.selector)) return false;
  return true;
}

/**
 * One wire drawing entry must carry a non-empty documentId/name/pdfUrl;
 * `georef` stays `unknown` here — placement validation is the store
 * handler's job (parsePlacement), not the envelope check's.
 */
function isUnderlayDrawingWire(v: unknown): v is UnderlayDrawingWire {
  if (!v || typeof v !== 'object') return false;
  const d = v as { documentId?: unknown; name?: unknown; pdfUrl?: unknown };
  return (
    typeof d.documentId === 'string' && d.documentId.length > 0 &&
    typeof d.name === 'string' &&
    typeof d.pdfUrl === 'string' && d.pdfUrl.length > 0
  );
}

/**
 * One wire document must carry a non-empty documentId/name/url and a known
 * kind; the optional fields are shape-checked so a malformed host payload
 * can't leak junk into the documents store.
 */
function isDocumentDescriptorWire(v: unknown): v is DocumentDescriptorWire {
  if (!v || typeof v !== 'object') return false;
  const d = v as {
    documentId?: unknown;
    name?: unknown;
    kind?: unknown;
    url?: unknown;
    mime?: unknown;
    storeyGuid?: unknown;
    folder?: unknown;
    meta?: unknown;
  };
  if (typeof d.documentId !== 'string' || d.documentId.length === 0) return false;
  if (typeof d.name !== 'string') return false;
  if (d.kind !== 'drawing' && d.kind !== 'document' && d.kind !== 'image') return false;
  if (typeof d.url !== 'string' || d.url.length === 0) return false;
  if (d.mime !== undefined && typeof d.mime !== 'string') return false;
  if (d.storeyGuid !== undefined && typeof d.storeyGuid !== 'string') return false;
  if (d.folder !== undefined && !isStringArray(d.folder)) return false;
  if (d.meta !== undefined) {
    if (!d.meta || typeof d.meta !== 'object') return false;
    if (!Object.values(d.meta).every((s) => typeof s === 'string')) return false;
  }
  return true;
}

/**
 * One decoration value must be an object whose present count fields are
 * finite non-negative numbers. Malformed entries reject the whole message —
 * decorations are an all-or-nothing host push, partial junk helps nobody.
 */
function isAimTreeDecoration(v: unknown): v is AimTreeDecoration {
  if (!v || typeof v !== 'object') return false;
  const d = v as { d?: unknown; r?: unknown; c?: unknown };
  for (const n of [d.d, d.r, d.c]) {
    if (n !== undefined && (typeof n !== 'number' || !Number.isFinite(n) || n < 0)) return false;
  }
  return true;
}

/** A capture pin needs an id, a known kind and finite world coordinates or an anchor GlobalId (D-272). */
function isCapturePinWire(v: unknown): v is CapturePinWire {
  if (!v || typeof v !== 'object') return false;
  const c = v as { id?: unknown; kind?: unknown; world?: { x?: unknown; y?: unknown; z?: unknown }; anchorGuid?: unknown };
  if (typeof c.id !== 'string' || c.id.length === 0 || (c.kind !== 'photo' && c.kind !== 'pano360')) return false;
  if (c.world === undefined) return typeof c.anchorGuid === 'string' && c.anchorGuid.length > 0;
  return !!c.world && typeof c.world === 'object' && [c.world.x, c.world.y, c.world.z].every((n) => Number.isFinite(n));
}

export function isInboundMessage(data: unknown): data is InboundMessage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as {
    source?: unknown;
    type?: unknown;
    guids?: unknown;
    selector?: unknown;
    color?: unknown;
    guid?: unknown; visible?: unknown; at?: unknown; whole?: unknown;
    data?: unknown;
    reason?: unknown;
    drawings?: unknown;
    documents?: unknown;
    documentId?: unknown;
    page?: unknown;
    captures?: unknown;
    decorations?: unknown;
  };
  if (msg.source !== SOURCE || typeof msg.type !== 'string') return false;
  switch (msg.type) {
    case 'FOCUS':
      return isStringArray(msg.guids) && (msg.selector === undefined || (msg.guids.length === 0 && isOpsSelector(msg.selector)));
    case 'HIGHLIGHT_FILTER': return isStringArray(msg.guids);
    case 'SELECT': if (msg.whole !== undefined && (msg.whole !== true || [msg.guids, msg.visible, msg.at, msg.selector].some((v) => v !== undefined))) return false; else if (msg.whole === true && msg.guid === undefined) return true;
      if (msg.selector !== undefined) return isOpsSelector(msg.selector) && [msg.guid, msg.guids, msg.visible, msg.at].every((v) => v === undefined);
      if (msg.at !== undefined) return !!msg.at && typeof msg.at === 'object' && [msg.guid, msg.guids, msg.visible].every((v) => v === undefined);
      return msg.visible !== undefined ? msg.visible === true && msg.guid === undefined && msg.guids === undefined : typeof msg.guid === 'string' && msg.guid.length > 0 && (msg.guids === undefined || isStringArray(msg.guids));
    case 'CLEAR_FILTER': case 'SHOW_ALL': case 'RESET_COLORS':
      return true;
    case 'COLORIZE':
      // COLORIZE navyše potrebuje farbu; guids/selector kontrola je spoločná.
      return typeof msg.color === 'string' && hasValidOpTarget(msg);
    case 'HIDE':
    case 'SHOW':
    case 'ISOLATE':
      return hasValidOpTarget(msg);
    case 'AIM_PANEL_DATA':
      return typeof msg.guid === 'string' && !!msg.data && typeof msg.data === 'object';
    case 'AIM_PANEL_EMPTY':
      return typeof msg.guid === 'string' && typeof msg.reason === 'string';
    case 'UNDERLAYS_LOAD':
      return Array.isArray(msg.drawings) && msg.drawings.every(isUnderlayDrawingWire);
    case 'DOCUMENTS_LOAD':
      return Array.isArray(msg.documents) && msg.documents.every(isDocumentDescriptorWire);
    case 'DOCUMENT_OPEN':
      return (
        typeof msg.documentId === 'string' &&
        msg.documentId.length > 0 &&
        (msg.page === undefined || (typeof msg.page === 'number' && Number.isFinite(msg.page)))
      );
    case 'CAPTURES_LOAD':
      return Array.isArray(msg.captures) && msg.captures.every(isCapturePinWire) &&
        ['undefined', 'boolean'].includes(typeof (msg as { show?: unknown }).show);
    case 'AIM_TREE_DECORATIONS':
      return (
        !!msg.decorations &&
        typeof msg.decorations === 'object' &&
        !Array.isArray(msg.decorations) &&
        Object.values(msg.decorations).every(isAimTreeDecoration)
      );
    default:
      // Unknown type — not a message this bridge version handles.
      return false;
  }
}

/** Minimal structural view of a model's GlobalId index. */
export interface GuidIndex {
  getExpressIdByGlobalId(globalId: string): number;
  getGlobalId(expressId: number): string;
}

/** Minimal structural view of a federated model — satisfied by FederatedModel. */
export interface GuidResolvableModel {
  ifcDataStore?: { entities: GuidIndex } | null;
}

/**
 * GUID -> EntityRef across every federated model. Uses the pre-built
 * GlobalId index on each model's entity table (O(1) per model, no scan) —
 * see `getExpressIdByGlobalId` in packages/data/src/entity-table.ts. A GUID
 * resolves to at most one ref (first model that owns it wins); unknown GUIDs
 * are silently dropped, so the result can be shorter than `guids`.
 */
export function resolveGuids(
  models: ReadonlyMap<string, GuidResolvableModel>,
  guids: readonly string[],
): EntityRef[] {
  const refs: EntityRef[] = [];
  for (const guid of guids) {
    for (const [modelId, model] of models) {
      const expressId = model.ifcDataStore?.entities.getExpressIdByGlobalId(guid) ?? -1;
      if (expressId !== -1) {
        refs.push({ modelId, expressId });
        break;
      }
    }
  }
  return refs;
}

/** Minimal structural view of an entity table for selector resolution. */
export interface SelectorEntityTable {
  count: number;
  expressId: Uint32Array;
  getTypeName(expressId: number): string;
  hasGeometry(expressId: number): boolean;
}

/** Minimal structural view of a federated model — satisfied by FederatedModel. */
export interface SelectorResolvableModel {
  name?: string;
  ifcDataStore?: { entities: SelectorEntityTable } | null;
}

/** StandardCase/ElementedCase varianty patria k základnej triede (IfcWallStandardCase → IfcWall). */
const SUBTYPE_SUFFIX_RE = /(STANDARDCASE|ELEMENTEDCASE)$/;

/**
 * OpsSelector -> EntityRef[] pre viewer ops. Model sa vyberá case-insensitive
 * zhodou s názvom súboru (presná, bez prípony, alebo substring — "vzt" nájde
 * "VZT.ifc"); triedy sa porovnávajú cez getTypeName (rawTypeName fallback,
 * takže funguje aj pre triedy mimo IfcTypeEnum) so zložením StandardCase
 * variantov. Len prvky s geometriou — ops (farba/viditeľnosť) inde nemajú
 * účinok a type-objekty by len nafukovali payload. Prázdny selektor = [].
 */
export function resolveSelector(
  models: ReadonlyMap<string, SelectorResolvableModel>,
  selector: OpsSelector,
): EntityRef[] {
  const wantedModel = selector.model?.trim().toLowerCase();
  const wantedTypes = selector.types?.length
    ? new Set(selector.types.map((t) => t.trim().toUpperCase()).filter(Boolean))
    : null;
  if (!wantedModel && (!wantedTypes || wantedTypes.size === 0)) return [];

  const refs: EntityRef[] = [];
  for (const [modelId, model] of models) {
    if (wantedModel) {
      const name = (model.name ?? '').toLowerCase();
      const base = name.replace(/\.[^.]+$/, '');
      if (name !== wantedModel && base !== wantedModel && !name.includes(wantedModel)) continue;
    }
    const table = model.ifcDataStore?.entities;
    if (!table) continue;
    for (let i = 0; i < table.count; i++) {
      const expressId = table.expressId[i];
      if (!table.hasGeometry(expressId)) continue;
      if (wantedTypes) {
        const type = table.getTypeName(expressId).toUpperCase();
        if (!wantedTypes.has(type) && !wantedTypes.has(type.replace(SUBTYPE_SUFFIX_RE, ''))) {
          continue;
        }
      }
      refs.push({ modelId, expressId });
    }
  }
  return refs;
}
