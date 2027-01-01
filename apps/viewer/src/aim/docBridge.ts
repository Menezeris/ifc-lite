/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Dokumenty a podklady v moste hosta (D-072, D-075, D-117, D-123, AIM D-127):
 * knižnica dokumentov, podklady výkresov, otvorenie karty s výrezom a rámikmi a
 * udalosti z viewera späť hostovi. Vyčlenené z `AimBridge.tsx` (strop veľkosti
 * modulu); AimBridge sem len odovzdá správu a pri štarte relácie zavolá
 * `wireDocumentEvents`.
 */

import { serializePlacement } from '@ifc-lite/drawing-underlay';
import { docFirst } from './docFirst.js';
import { ensureUnderlayDocument, showUnderlayOf, withOpenUnderlayDocs } from './underlayDocument.js';
import { metaFromWire, useUnderlayMeta } from './underlayMeta.js';
import { openSheetPlace, parseSheetPlace } from './sheetPlace.js';
import { openSheetFromHost, setActive as setDigitizeDoc, useAimDigitize } from './aimDigitize.js';
import { useViewerStore } from '../store/index.js';
import { toGlobalIdFromModels } from '../store/globalId.js';
import { SOURCE, resolveGuids, type InboundMessage, type OutboundMessage } from './bridge-protocol.js';
import { hostShowsProperties } from './aimHostActions.js';
import { noteIssue, track } from './command-gate.js';
import { documentLayout } from './tabs-protocol.js';
import { useAimViewTabs, withTabs } from './viewTabsStore.js';
import { normalizeDocHighlights, normalizeDocRegion, regionApplied, useAimDocRegionStore } from './docRegion.js';
import { listenDocLinks } from './docLinks.js';
import {
  combineSections, floorPlacement, mergeSectionUnderlays, rememberSectionSave, sectionEntries, sectionEntry, sectionSave, setSectionRegistry,
  type SectionEntry, type UnderlayLike,
} from './sectionUnderlays.js';
import { wireSiteNotes } from './siteNoteBridge.js';

/** Výrez strany z chatu čaká na otvorenie PDF; dlhšie ako ACK by APPLIED len oneskorilo. */
const REGION_WAIT_MS = 2200;

/** Posledné UNDERLAYS_LOAD a rezy z oboch správ; každá z nich store poskladá nanovo (AIM #284). */
let lastUnderlays: UnderlayLike[] = [];
let underlaySections: SectionEntry[] = [];
let documentSections: SectionEntry[] = [];
/** A drawing opened before the models: its underlay comes with the first UNDERLAYS_LOAD and turns on then. */
let underlayWanted: string | null = null;

function publishUnderlays(): void {
  const sections = combineSections(underlaySections, documentSections);
  useViewerStore.getState().setUnderlayDrawings(mergeSectionUnderlays(lastUnderlays, setSectionRegistry(sections)));
}

/** A PDF about to be drawn; one already in front, an image or an unknown id holds nothing. */
function requestDrawn(documentId: string): void {
  const { viewerDocuments, docTabs, activeDocTabId } = useViewerStore.getState();
  const doc = viewerDocuments.get(documentId);
  const inFront = activeDocTabId === documentId && docTabs.some((tab) => tab.docId === documentId);
  if (doc && doc.kind !== 'image' && !inFront) docFirst.request(documentId);
}

/** Vybaví správu o dokumentoch; false = správa sem nepatrí. */
export function handleDocumentMessage(msg: InboundMessage): boolean {
  switch (msg.type) {
    case 'UNDERLAYS_LOAD': {
      // Georeferencované PDF podklady (D-072): host posiela zoznam
      // dokumentov naviazaných na podlažia + perzistované _georef.
      // Placement JSON je untrusted — validuje ho parsePlacement (floorPlacement);
      // nevalidný georef = výkres bez umiestnenia (kalibruje sa znova).
      lastUnderlays = msg.drawings.map((d) => ({
        id: d.documentId,
        name: d.name,
        pdfUrl: d.pdfUrl,
        placement: floorPlacement(d),
      }));
      // Zvislé podklady rezov z georefV2 (AIM #284, D-179).
      underlaySections = sectionEntries(msg.drawings);
      useUnderlayMeta.getState().setMeta(new Map(msg.drawings.map((d) => [d.documentId, metaFromWire(d)])));
      publishUnderlays();
      if (underlayWanted) {
        if (useViewerStore.getState().docTabs.some((tab) => tab.docId === underlayWanted)) showUnderlayOf(underlayWanted);
        underlayWanted = null;
      }
      return true;
    }
    case 'DOCUMENTS_LOAD': {
      // Projektové dokumenty (D-075): host posiela knižnicu dokumentov
      // (výkresy/dokumenty/obrázky) pre in-viewer Documents panel.
      // Súrodenec UNDERLAYS_LOAD — kalibrované výkresy chodia v oboch.
      const docs = msg.documents.map((d) => ({
        id: d.documentId,
        name: d.name,
        kind: d.kind,
        url: d.url,
        mime: d.mime,
        storeyGuid: d.storeyGuid ?? null,
        folder: d.folder,
        meta: d.meta,
      }));
      // Podklad otvorený ako karta PDF, ktorý knižnica hosta nemá, ostáva (inak by nový DOCUMENTS_LOAD kartu zavrel).
      useViewerStore.getState().setViewerDocuments(withOpenUnderlayDocs(docs));
      // Rez s georefV2 len v knižnici (AIM #284): podklad aj bez UNDERLAYS_LOAD; PDF z url dokumentu.
      const before = documentSections.length;
      documentSections = sectionEntries(msg.documents.map((d) => ({ documentId: d.documentId, name: d.name, pdfUrl: d.url, georefV2: d.georefV2 })));
      if (documentSections.length > 0 || before > 0) publishUnderlays();
      return true;
    }
    case 'DOCUMENT_OPEN': {
      // Deep link (D-075): otvor dokument ako kartu. Neznáme id je no-op
      // (openDocument si to ustráži) — host mohol poslať staršiu linku.
      // AIM D-132: záložka na celú plochu, alebo (`layout: 'split'`) vedľa 3D.
      useAimViewTabs.setState({ bridgeDocId: msg.documentId });
      // Podklad, ktorý knižnica ešte nemá, sa doplní; jeho podklad sa zapne v 3D (Samuel 20. 12.).
      ensureUnderlayDocument(msg.documentId);
      showUnderlayOf(msg.documentId);
      underlayWanted = lastUnderlays.length === 0 ? msg.documentId : null;
      requestDrawn(msg.documentId); // models wait for its first page (AIM D-305)
      useViewerStore.getState().openDocument(msg.documentId, msg.page !== undefined ? { page: msg.page } : undefined);
      // Výkres Digitalizácie sa otvorí rovno v režime kontroly návrhov (Samuel 20. 12.: návrhy neboli vidieť).
      const place = parseSheetPlace(msg.digitize);
      void openSheetFromHost(msg.documentId).then(() => (place ? openSheetPlace(msg.documentId, place, msg.page) : undefined));
      const layout = documentLayout(msg);
      const p = withTabs((m) => m.showDoc(msg.documentId, layout, noteIssue));
      if (p) track(p);
      // Výrez strany z chatu (D-117): karta sa priblíži, keď je PDF otvorené.
      const region = normalizeDocRegion(msg.region);
      if (region) {
        const nonce = useAimDocRegionStore.getState().requestRegion(msg.documentId, region, msg.page);
        // APPLIED (D-101) počká, kým karta výrez naozaj ukáže, a nesie viditeľný rozsah (AIM D-127).
        track(regionApplied(nonce, REGION_WAIT_MS).then((ok) => ok || noteIssue('DOCUMENT_OPEN: výrez strany sa ešte nepoužil (dokument sa načítava)')));
      }
      // Rámiky okolo nájdeného textu (D-123); DOCUMENT_OPEN bez nich staré zruší.
      useAimDocRegionStore.getState().setHighlights(msg.documentId, normalizeDocHighlights(msg.highlights), msg.page);
      return true;
    }
    default:
      return false;
  }
}

/**
 * Výber prvku z odkazu vo výkrese ako klik do modelu (AIM D-082, D-130): selekcia
 * (ENTITY_SELECTED ide hostovi ako pri kliku) a panel vlastností, kamera ostáva.
 */
function selectAsClick(guid: string, selectPickedGlobalId: (globalId: number) => void): boolean {
  const state = useViewerStore.getState();
  const [ref] = resolveGuids(state.models, [guid]);
  if (!ref) return false;
  selectPickedGlobalId(toGlobalIdFromModels(state.models, ref.modelId, ref.expressId));
  if (!hostShowsProperties()) useViewerStore.getState().openPanelInHome('properties', 'programmatic');
  return true;
}

/**
 * Udalosti viewera o dokumentoch späť hostovi; volá sa pri štarte relácie mosta. Výber ako klik
 * dodá most zo vstupného balíka (lenivý modul neimportuje viewport-selection.ts).
 */
export function wireDocumentEvents(post: (msg: OutboundMessage) => void, selectPickedGlobalId: (globalId: number) => void): void {
  // Viditeľný rozsah karty z predošlej relácie nepatrí novej (AIM D-127).
  useAimDocRegionStore.setState({ visible: null });
  // DOCUMENT_LINKS: popisky výkresu -> prvky (AIM D-130, docLinks.ts); prvok mimo scény si vypýta od hosta (D-261 otvára výkres bez modelu)
  listenDocLinks(
    (guid) => selectAsClick(guid, selectPickedGlobalId),
    (guids) => post({ source: SOURCE, type: 'DOCUMENT_LINK_OPEN', guids } as unknown as OutboundMessage),
  );
  wireSiteNotes((msg) => post(msg as unknown as OutboundMessage)); // site note place -> host dialog (AIM D-272, siteNoteBridge.ts)

  // Kalibrácia uložená vo viewri → host ju perzistuje do
  // documents.properties._georef (D-072). Session-only bez hosta.
  useViewerStore.getState().setUnderlaySaveHandler((documentId, placement) => {
    // Rez (AIM #284, D-179): položka georefV2 so stranou a indexom; zmena polohy = source manual.
    const entry = sectionEntry(documentId);
    const save = entry ? sectionSave(entry, placement) : null;
    if (entry && save) {
      rememberSectionSave(entry.id, placement, save.georef);
      post({ source: SOURCE, type: 'UNDERLAY_SAVE', documentId: save.documentId, page: save.page, calibrationIndex: save.calibrationIndex, georef: save.georef });
      return;
    }
    post({ source: SOURCE, type: 'UNDERLAY_SAVE', documentId, georef: serializePlacement(placement) });
  });

  // Tab dokumentu otvorený/zavretý vo viewri → host recents/analytics (D-075).
  useViewerStore.getState().setDocumentEventHandler(({ docId, event }) => {
    // Session-local files never leave the viewer — the host has no use for
    // (and no way to resolve) `local:` ids.
    if (docId.startsWith('local:')) return;
    if (event === 'closed') docFirst.drop(docId);
    // A closed drawing tab ends its digitization mode (it stays on while only the 3D tab is in front).
    if (event === 'closed' && useAimDigitize.getState().activeDoc === docId) setDigitizeDoc(null);
    post({ source: SOURCE, type: 'DOCUMENT_EVENT', documentId: docId, event });
  });
}
