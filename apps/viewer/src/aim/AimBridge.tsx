/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM platform bridge: postMessage contract between the AIM Next.js app (iframe host) and this viewer. Mirrors
 * the old three.js ViewerApi / onSelect contract 1:1 so the host side (components/ifc-viewer.tsx in the AIM repo)
 * is a thin iframe wrapper instead of a rewrite. Kept in its own directory, mounted from a single line in App.tsx,
 * so upstream rebases touch this file's neighbourhood as little as possible.
 *
 * Wire format is intentionally NOT @ifc-lite/embed-protocol: that protocol is scoped to the thin `viewer-embed`
 * app (numeric expressId selection, generic host). This bridge talks to one specific, trusted parent (the AIM app)
 * and only needs GUID-centric focus/filter/pick, so a small self-contained protocol keeps the Fáza 2 host wrapper
 * close to the original ViewerApi shape.
 */

import { useEffect, useRef } from 'react';
import { useViewerStore } from '../store/index.js';
import {
  SOURCE, VIEWER_CAPABILITIES, FILTER_COLOR, FOCUS_COLOR, isInboundMessage, guidForEntity, resolveGuids, resolveSelector,
  type InboundMessage, type OutboundMessage,
} from './bridge-protocol.js';
import { createModelsSetHandler } from './modelsSetBridge.js';
import { applyStartLocale, handleSetLocale } from './aimLocale.js';
import { isCommandMessage, type AppliedMessage, type CommandInboundMessage } from './command-protocol.js';
import { ACK_TOTAL_MS, createAckBudget, withinBudget } from './ackBudget.js';
import { createCommandGate, noteIssue, resetCommandState, settled, takeIssues, track } from './command-gate.js';
import { hostShowsProperties, sendProperties } from './aimHostActions.js';
import { isShownByHost } from './host-select-scene.js';
import { useAimPanelStore } from './aimPanelStore.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { handleCaptureEdit, setCaptureEditPost } from './capturePinEdit.js';
import { handlePhotoCamera, setPhotoCameraPost } from './photoCamera.js';
import { handlePhotoLook, setPhotoLookPost } from './photoLook.js';
import { handleModelDrafts, setModelDraftsPost } from './modelDraftsStore.js';
import { useAimDocRegionStore } from './docRegion.js';
import { handleDocumentMessage, wireDocumentEvents } from './docBridge.js';
import { useAimDecorationsStore } from './aimDecorationsStore.js';
import { useAimDerivationsStore } from './aimDerivationsStore.js';
import { isViewMessage } from './view-protocol.js';
import { withTabs } from './viewTabsStore.js';
import { applySectionCap, followCapChanges, isSectionCapMessage } from './sectionCap.js';
import { isDerivationsMessage } from './derivations-protocol.js';
import { handleAimProperties } from './aimProperties.js';
import { isBcfLoadMessage, loadBcfTopics } from './bcf-protocol.js';
import { dispatchLensMessage, isLensEnvelope, lensSettled, listSettled, resetLensFromChat } from './lens-protocol.js';
import { appliedViewState, runSectionBox, runViewsMessage, setChangesProvider, setFocusProvider, useAimViewCommands } from './useAimViewCommands.js';
import { createViewChangeTracker } from './viewChanges.js';
import { setIdsHostPost } from './idsHost.js';
import { hostReply, startHostReplies, stopHostReplies, verifySelected } from './hostReplies.js';
import { handleIcddStatus, setIcddHostPost } from './aimIcddStore.js';
import { isIcddStatusMessage } from './icdd-protocol.js';
import { AimIcddDialog } from './AimIcddDialog.js';
import type { AutoloadLatch } from './autoloadLatch.js';
import type { BridgeEntryDeps } from './AimBridgeMount.js';

/** Správy AIM D-132 sa overia až v lenivom module; tu len typ (vstupný balík). */
const aimTyped = (d: unknown, type: string) => !!d && typeof d === 'object' && (d as { source?: unknown }).source === SOURCE && (d as { type?: unknown }).type === type;

/** Správy hosta o uložených pohľadoch (AIM D-161); tvar overuje `views-protocol.ts` až v lenivom module. */
const VIEWS_TYPES = ['VIEWS_LOAD', 'VIEW_ACTIVATE', 'VIEW_CAPTURE'];

/** IDS z AIM (D-162): lenivý modul, overí tvar správ `IDS_LOAD` a `IDS_SAVED` až po načítaní. */
let ids: Promise<typeof import('./aimIds.js')> | null = null;
const loadIds = () => (ids ??= import('./aimIds.js'));
/** Clash z AIM (D-164): lenivý modul, overí tvar správ `CLASH_LOAD` a `CLASH_SAVED` až po načítaní. */
let clash: Promise<typeof import('./aimClash.js')> | null = null;
const loadClash = () => (clash ??= import('./aimClash.js'));
/** Odpoveď hosta na import .bcfzip z BCF panela: lenivý modul, overí tvar `BCF_IMPORTED` až po načítaní. */
let bcfImport: Promise<typeof import('./aimBcfImport.js')> | null = null;
const loadBcfImport = () => (bcfImport ??= import('./aimBcfImport.js'));

/** Príkazy viditeľnosti idú bránou; dáta panelov a dokumentov nie (D-101). */
const VISIBILITY = new Set(['FOCUS', 'SELECT', 'HIGHLIGHT_FILTER', 'CLEAR_FILTER', 'RESET_COLORS', 'COLORIZE', 'HIDE', 'SHOW', 'ISOLATE', 'SHOW_ALL']);
let visibility: Promise<typeof import('./visibility-commands.js')> | null = null;
const loadVisibility = () => (visibility ??= import('./visibility-commands.js'));

/** Ak geometria po ohlásení modelov neprestane prúdiť, príkazy sa pustia aj tak. */
const STREAM_GRACE_MS = 30_000;

/** Lenivo z AimBridgeMount, len v embede; príznak embedu a závoj autoloadu drží on. */
export function AimBridge({ autoload, entry }: { autoload: AutoloadLatch; entry: BridgeEntryDeps }) {
  const { bim, selectPickedGlobalId } = entry;
  /** Helpery pre lenivý modul príkazov viditeľnosti. */
  const visDeps = { resolveGuids, resolveSelector, selectPickedGlobalId, noteIssue, track, FOCUS_COLOR, FILTER_COLOR };
  const parentOriginRef = useRef<string | null>(null);
  const embeddedRef = useRef(false);
  // Brána príkazov (AIM D-101): do načítania modelov a dotečenia geometrie sa príkazy radia a vykonajú potom v poradí.
  const modelsAnnouncedRef = useRef(false);
  // Odklad sa ráta od ohlásenia modelov alebo od začiatku ďalšieho prúdu geometrie (neskorší model), čo je neskôr.
  const graceFromRef = useRef(0);
  const gateRef = useRef(createCommandGate(() => modelsAnnouncedRef.current
    && (!useViewerStore.getState().geometryStreamingActive || Date.now() - graceFromRef.current > STREAM_GRACE_MS)));
  const startGrace = () => {
    graceFromRef.current = Date.now();
    setTimeout(() => gateRef.current.flush(), STREAM_GRACE_MS + 50);
  };
  // Pohľad (AIM D-083): rez, kamera, režim 3D|2D|Split - vlastný protokol.
  const viewCommands = useAimViewCommands(bim);

  useEffect(() => followCapChanges(useViewerStore as never), []); // a changed look of the cut surface shows (D-083)
  useEffect(() => {
    // No parent frame (e.g. a standalone viewer tab) — nothing to bridge.
    embeddedRef.current = window.parent !== window;
    if (!embeddedRef.current) return;

    // This app is only ever embedded by the AIM host, so the referrer at
    // mount time IS the trusted origin — no build-time config needed.
    parentOriginRef.current = document.referrer ? new URL(document.referrer).origin : null;

    function post(msg: OutboundMessage) {
      window.parent.postMessage(msg, parentOriginRef.current ?? '*');
    }

    const origin = () => parentOriginRef.current ?? '*';
    const gate = gateRef.current;
    const changes = createViewChangeTracker(setChangesProvider); // zmeny pohľadu mimo príkazov (D-125)
    const command = (fn: () => void) => gate.run(() => { changes.beforeCommand(); fn(); });
    // Modul príkazov viditeľnosti sa načíta hneď (mimo vstupného balíka); brána drží príkazy
    // až do načítania modelov, takže je vtedy pripravený a príkazy idú synchrónne v poradí.
    let vis: Awaited<ReturnType<typeof loadVisibility>> | null = null;
    let removeFocusDismiss: (() => void) | null = null;
    void loadVisibility().then((m) => {
      vis = m;
      setFocusProvider(m.focusSummary);
      removeFocusDismiss = m.installFocusDismiss(bim); // klik a Esc zrušia oranžovú z FOCUS (#94)
    });
    const runVisibility = (msg: InboundMessage | CommandInboundMessage) => {
      if (vis) vis.runVisibilityCommand(msg, bim, visDeps);
      else track(loadVisibility().then((m) => m.runVisibilityCommand(msg, bim, visDeps)));
    };

    // `ACK_REQUEST` ide bránou za príkazmi, preto ich vidí vykonané; počká ešte na ich asynchrónne kroky.
    async function answerAck(cmdId: string) {
      const budget = createAckBudget(ACK_TOTAL_MS); // host čaká 3 s na celé APPLIED, kroky delia jeden rozpočet (#273)
      const listP = listSettled(budget.stepLeft()); // beh zoznamu z chatu (D-148) čaká súbežne s ostatnými krokmi
      const done = await settled(budget.stepLeft());
      // null = lens z chatu sa nepoužila; chyba výpočtu súhrnu je problém, nie úspech.
      const lens = await lensSettled(budget.stepLeft()).catch((err: unknown) => {
        noteIssue(`Lens: ${err instanceof Error ? err.message : String(err)}`);
        return null;
      });
      const list = await listP.catch((err: unknown) => {
        noteIssue(`Zoznam: ${err instanceof Error ? err.message : String(err)}`);
        return null;
      });
      const state = await withinBudget(
        appliedViewState(budget.left()).catch((err: unknown) => {
          noteIssue(`stav viewera: ${err instanceof Error ? err.message : String(err)}`);
          return undefined;
        }),
        budget.left(),
        () => {
          noteIssue('stav viewera sa nestihol zostaviť v limite potvrdenia');
          return undefined;
        },
      );
      // Problémy až po stave a Lens, aby ich chyby patrili do tohto potvrdenia.
      const issues = takeIssues();
      if (!done) issues.push('niektoré kroky vo vieweri ešte bežia');
      const extra = { ...(lens ? { lens } : {}), ...(list ? { list } : {}), ...changes.ackedState() };
      const applied: AppliedMessage = { source: SOURCE, type: 'APPLIED', cmdId, ok: issues.length === 0, issues, state: state && { ...state, ...extra } };
      window.parent.postMessage(applied, origin());
    }

    function onMessage(e: MessageEvent) {
      // Len priamy rodič — iné okná (popupy, vnorené iframy) nemajú čo
      // posielať bridge príkazy, ani keby trafili origin.
      if (e.source !== window.parent) return;
      if (parentOriginRef.current && e.origin !== parentOriginRef.current) return;
      if (isViewMessage(e.data)) {
        const msg = e.data;
        // Otázky odpovedajú hneď (aj počas načítania), príkazy idú bránou.
        if (msg.type === 'QUERY') viewCommands.current(msg, origin());
        else command(() => viewCommands.current(msg, origin()));
        return;
      }
      if (aimTyped(e.data, 'VIEW_TABS')) {
        const raw: unknown = e.data; // Záložky z chatu (D-132), overenie aj vykonanie v lenivom module, v poradí
        command(() => { const p = withTabs((m) => m.runTabsMessage(raw, noteIssue)); if (p) track(p); });
        return;
      }
      if (VIEWS_TYPES.some((t) => aimTyped(e.data, t))) {
        const raw: unknown = e.data; // Uložené pohľady z Presentation (D-161), overenie aj vykonanie v lenivom module
        command(() => runViewsMessage(raw, (m) => window.parent.postMessage(m, origin())));
        return;
      }
      if (aimTyped(e.data, 'IDS_LOAD') || aimTyped(e.data, 'IDS_SAVED')) {
        const raw: unknown = e.data; // IDS z AIM do panelov Studio a validácie (D-162); potvrdenie uloženia ide hneď
        const run = () => track(loadIds().then((m) => m.runIdsMessage(raw, { noteIssue })));
        if (aimTyped(raw, 'IDS_LOAD')) command(run); else run();
        return;
      }
      if (hostReply(e.data) || modelsSet.handle(e.data)) return; // knižnica požiadaviek (D-182) a overenie výmer (D-185 UI): odpoveď hneď; MODELS_SET and HOST_ACTIONS ungated (AIM D-236)
      if (aimTyped(e.data, 'CLASH_LOAD') || aimTyped(e.data, 'CLASH_SAVED')) {
        const raw: unknown = e.data; // Test clash a stavy z AIM do panela clash (D-164); potvrdenie uloženia ide hneď
        const run = () => track(loadClash().then((m) => m.runClashMessage(raw, { noteIssue })));
        if (aimTyped(raw, 'CLASH_LOAD')) command(run); else run();
        return;
      }
      if (!!e.data && typeof e.data === 'object' && (e.data as { type?: unknown }).type === 'BCF_IMPORTED') { // host môže `source` vynechať; rodič a origin sú overené vyššie
        const raw: unknown = e.data; // Výsledok importu .bcfzip do DB AIM; odpoveď ide hneď, bez brány
        void loadBcfImport().then((m) => m.handleBcfImported(raw)).catch((err) => console.warn('[aim-bridge] BCF_IMPORTED failed', err));
        return;
      }
      if (aimTyped(e.data, 'SET_SECTION_BOX')) {
        const raw: unknown = e.data; // Rezný box (D-132)
        command(() => runSectionBox(raw));
        return;
      }
      if (isSectionCapMessage(e.data)) {
        const msg = e.data; // Vzhľad reznej plochy (D-120)
        command(() => applySectionCap(msg, useViewerStore.getState));
        return;
      }
      if (isLensEnvelope(e.data)) {
        const msg = e.data; // Lens z chatu (D-096)
        if (msg.type === 'LENS_QUERY') void dispatchLensMessage(msg, origin());
        else command(() => track(dispatchLensMessage(msg, origin())));
        return;
      }
      if (isCommandMessage(e.data)) {
        const msg = e.data;
        if (msg.type === 'ACK_REQUEST') gate.run(() => void answerAck(msg.cmdId)); else command(() => runVisibility(msg));
        return;
      }
      if (isIcddStatusMessage(e.data)) {
        handleIcddStatus(e.data); // Stav exportu a kontroly ICDD z hosta (D-181)
        return;
      }
      if ((e.data as { type?: unknown } | null)?.type === 'AIM_MODEL_OPS') { // Live operations on AIM's own models (AIM D-296): run with the SDK in place, after the models loaded.
        const msg: unknown = e.data;
        gate.run(() => track(import('./aimModelOps.js').then((m) => {
          m.handleModelOps(msg, bim, {
            source: SOURCE,
            resolve: (guid) => resolveGuids(useViewerStore.getState().models, [guid])[0] ?? null,
            store: useViewerStore as never,
          });
        })));
        return;
      }
      if (handleAimProperties(e.data)) return; // AIM values as a read-only property set (D-249)
      if (isDerivationsMessage(e.data)) {
        // AIM layer over the models (D-089): rules + model revisions for the
        // AIM ribbon tab and the AIM layers panel (D-104).
        useAimDerivationsStore.getState().setLayer(e.data.layer);
        return;
      }
      if (isBcfLoadMessage(e.data, parentOriginRef.current)) {
        loadBcfTopics(e.data, useViewerStore.getState); // AIM host's BCF topics, read-only (D-099)
        return;
      }
      if (handleSetLocale(e.data) || handleCaptureEdit(e.data) || handlePhotoCamera(e.data) || handlePhotoLook(e.data) || handleModelDrafts(e.data)) return; // one platform language switch (AIM D-269)
      if (!isInboundMessage(e.data)) return;
      if (VISIBILITY.has(e.data.type)) {
        const msg = e.data;
        command(() => runVisibility(msg));
        return;
      }

      switch (e.data.type) {
        case 'AIM_PANEL_DATA':
          useAimPanelStore.getState().resolve(e.data.guid, { data: e.data.data });
          break;
        case 'AIM_PANEL_EMPTY':
          useAimPanelStore.getState().resolve(e.data.guid, { reason: e.data.reason });
          break;
        case 'CAPTURES_LOAD':
          useCapturePinsStore.getState().load(e.data); // pins (D-073, drawn by CapturePinLayer) and the list of records (D-448)
          break;
        case 'CAPTURE_OPEN': // the record open in the host, null = closed (AIM D-448)
          useCapturePinsStore.getState().selectPin(typeof e.data.id === 'string' ? e.data.id : null);
          break;
        case 'AIM_TREE_DECORATIONS':
          // Per-GUID badge counts (D-077) — HierarchyPanel rows render pills.
          useAimDecorationsStore.getState().setDecorations(e.data.decorations);
          break;
        default:
          handleDocumentMessage(e.data); // podklady, knižnica a karta dokumentu (docBridge.ts)
      }
    }

    const modelsSet = createModelsSetHandler({ autoload, models: entry.models, post: (m) => window.parent.postMessage(m, origin()), // AIM D-236: MODELS_LOADED at the end of a change, like the autoload
      onStart: () => { modelsAnnouncedRef.current = false; autoloadingRef.current = true; }, onSettled: () => { autoloadingRef.current = false; announceModels(true); } });
    setIdsHostPost((msg) => window.parent.postMessage(msg, origin())); // tlačidlo "Uložiť do AIM" v paneloch IDS (D-162)
    startHostReplies((guids, frame) => runVisibility({ source: SOURCE, type: 'FOCUS', guids, ...(frame === false ? { frame } : {}) })); // detail overenia výmer (D-185 UI)
    setIcddHostPost((msg, transfer) => window.parent.postMessage(msg, origin(), transfer ?? [])); // ribbon AIM, tlačidlo ICDD (D-181)
    wireDocumentEvents(post, selectPickedGlobalId); // kalibrácia podkladu a taby dokumentov -> host (docBridge.ts)

    useCapturePinsStore.getState().setEmitClick((captureId, view) => post({ source: SOURCE, type: 'CAPTURE_PIN_CLICK', captureId, ...(view ? { view } : {}) }));
    for (const wire of [setPhotoCameraPost, setPhotoLookPost, setCaptureEditPost, setModelDraftsPost]) wire((m) => window.parent.postMessage(m, origin())); // a 360 photo beside the model (AIM D-371), moving and turning a photo pin (Samuel 15 Dec)

    window.addEventListener('message', onMessage);
    applyStartLocale(window.location.search); // the platform language at the start (AIM D-269)
    post({ source: SOURCE, type: 'READY', capabilities: VIEWER_CAPABILITIES });
    return () => {
      window.removeEventListener('message', onMessage);
      modelsSet.dispose(); setIdsHostPost(null);
      setIcddHostPost(null);
      void ids?.then((m) => m.stopIds());
      void clash?.then((m) => m.stopClash());
      stopHostReplies();
      void bcfImport?.then((m) => m.stopBcfImport());
      useViewerStore.getState().setUnderlaySaveHandler(null);
      useViewerStore.getState().setDocumentEventHandler(null);
      useCapturePinsStore.getState().setEmitClick(null); setCaptureEditPost(null); setPhotoCameraPost(null); setPhotoLookPost(null); setModelDraftsPost(null);
      useCapturePinsStore.getState().setPins([]);
      for (const store of [useAimDecorationsStore, useAimDerivationsStore]) store.getState().clear();
      useAimDocRegionStore.setState({ request: null, highlights: null }); // D-117/D-123: výrez ani rámiky nepatria ďalšej relácii
      resetLensFromChat(); // D-096: izolácia a AIM chat lens neprežijú odpojenie mostu
      removeFocusDismiss?.();
      setFocusProvider(undefined);
      setChangesProvider(undefined);
      resetCommandState(); // problémy a kroky z predošlej relácie nepatria do ďalšieho APPLIED
      void visibility?.then((m) => m.forgetFocus());
    };
  }, [bim]);

  // Signal the host once models finish loading (the `?models=` autoload is
  // async, so READY fires well before geometry/data exist). The host defers
  // the initial deep-link focus (?focus=<guid>) until this event so
  // resolveGuids can actually find the entity.
  //
  // Autoload je SEKVENČNÝ — latch na prvom náraste models.size by ohlásil
  // MODELS_LOADED po PRVOM modeli a deep-link focus na prvok z neskoršieho
  // modelu (VZT vo federácii ASR+VZT) by sa vyhodnotil do prázdna. Pri
  // autoloade preto čakáme na AUTOLOAD_COMPLETE_EVENT z ViewerLayout (fire-uje
  // vždy, aj pri zlyhaní URL — host nesmie čakať navždy); bez autoload
  // parametrov ostáva pôvodný 0 → N latch (manuálny load v embede).
  const modelCount = useViewerStore((s) => s.models.size);
  const announceModels = (always = false) => {
    const count = useViewerStore.getState().models.size;
    if (!always && (count === 0 || modelsAnnouncedRef.current)) return;
    modelsAnnouncedRef.current = count > 0;
    if (count > 0) startGrace();
    gateRef.current.flush();
    window.parent.postMessage(
      { source: SOURCE, type: 'MODELS_LOADED', count } satisfies OutboundMessage,
      parentOriginRef.current ?? '*',
    );
  };
  const autoloadingRef = useRef(false);
  useEffect(() => {
    if (!embeddedRef.current) return;
    autoloadingRef.current = autoload.active;
    if (!autoloadingRef.current) return;
    // Autoload skončil (aj pred pripojením mosta) — od tejto chvíle prípadné ďalšie
    // (manuálne) loady ohlasuje štandardný 0 → N latch nižšie.
    return autoload.onComplete(() => {
      autoloadingRef.current = false;
      announceModels();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!embeddedRef.current) return;
    if (modelCount === 0) {
      // Všetky modely odstránené — odlatchni, nech ďalší load ohlási znova.
      modelsAnnouncedRef.current = false;
      return;
    }
    // Počas autoloadu ohlasuje completion event vyššie, nie prvý nárast size.
    if (autoloadingRef.current) return;
    announceModels();
  }, [modelCount]);

  // Geometria dotiekla -> zaradené príkazy hosta sa vykonajú (D-101); nový prúd znova spustí odklad.
  useEffect(() => useViewerStore.subscribe((s, prev) => {
    if (!prev.geometryStreamingActive && s.geometryStreamingActive) startGrace();
    if (prev.geometryStreamingActive && !s.geometryStreamingActive) gateRef.current.flush();
  }), []);

  // 3D -> DB: forward native selection changes to the host. The host
  // resolves guid -> objects.id via its own guidMap (see lib/data/ifc.ts
  // in the AIM repo) and drives ElementInfoPanel / space-siblings from there.
  const selectedEntity = useViewerStore((s) => s.selectedEntity);
  const hadSelectionRef = useRef(false);
  useEffect(() => {
    if (!embeddedRef.current) return;
    const targetOrigin = parentOriginRef.current ?? '*';
    const shownByHost = isShownByHost(selectedEntity);
    if (!selectedEntity) {
      // Úvodný render má selectedEntity === null — DESELECTED posielaj až
      // po skutočnej selekcii, inak host dostane šum hneď po READY.
      if (!hadSelectionRef.current) return;
      hadSelectionRef.current = false;
      useAimPanelStore.getState().clear();
      verifySelected(null);
      window.parent.postMessage({ source: SOURCE, type: 'ENTITY_DESELECTED' } satisfies OutboundMessage, targetOrigin);
      return;
    }
    hadSelectionRef.current = true;
    // FOCUS výber nemení (#97 V1), každá selekcia je teda používateľova alebo zo SELECT.
    // Mobil v embede (D-077 dodatok): tap síce prvok vyberie, ale Properties
    // bottom sheet sa sám neotvorí a plávajúce tlačidlo je ľahké prehliadnuť —
    // po selekcii sheet otvoríme; default tab je AIM inspector. Standalone sa nemení (guard
    // embeddedRef na začiatku effectu). SELECT hosta ukazuje prvok v 3D, panel ho nezakryje (D-323).
    const store = useViewerStore.getState();
    const tapped = !shownByHost && store.isMobile && store.rightPanelCollapsed;
    if (tapped && !hostShowsProperties()) store.setRightPanelCollapsed(false);
    const guid = guidForEntity(useViewerStore.getState().models, selectedEntity);
    verifySelected(guid ?? null); // fajočky výmer len pre tento prvok (D-185 UI)
    if (guid) {
      // AIM layer rows wait for the host's answer:
      // AIM_PANEL_DATA / AIM_PANEL_EMPTY (or the store times out quietly).
      useAimPanelStore.getState().beginLoading(guid);
      window.parent.postMessage({ source: SOURCE, type: 'ENTITY_SELECTED', guid } satisfies OutboundMessage, targetOrigin);
      if (tapped) sendProperties(); // AIM D-497: the host's panel in place of the sheet
    } else {
      useAimPanelStore.getState().clear();
    }
  }, [selectedEntity]);

  return <AimIcddDialog />;
}
