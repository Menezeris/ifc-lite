/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Vstupná časť mosta AIM (App.tsx): v embede lenivo načíta AimBridge, mimo embedu nič.
 * Host posiela príkazy až po READY, ktoré most pošle po pripojení, takže lenivé načítanie
 * žiadny príkaz nestratí. Tu ostáva len to, čo musí platiť od prvého renderu: príznak
 * embedu, závoj počas `?models=` autoloadu a záchyt konca autoloadu (most sa môže
 * pripojiť až po ňom). Štart v embede je vždy predvolený model (AIMviewer, 2. 11. 2026): viditeľnosť
 * tried uložená v localStorage sa neobnovuje.
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useViewerStore } from '../store/index.js';
import { useIfcLoader } from '../hooks/useIfcLoader.js';
import { useIfcFederation } from '../hooks/useIfcFederation.js';
import type { PrepareGlb } from '../hooks/modelLoadOptions.js';
import { showLoadError } from '../lib/analytics.js';
import { useTranslation } from '../i18n/index.js';
import { TYPE_VISIBILITY_SEMANTIC_DEFAULTS } from '../store/constants.js';
import { AUTOLOAD_COMPLETE_EVENT, parseAutoloadUrls } from '../lib/autoload.js';
import { useBim } from '../sdk/BimProvider.js';
import { selectPickedGlobalId } from '../components/viewer/viewport-selection.js';
import { useAimPanelStore } from './aimPanelStore.js';
import { setFlatStoreyContributions } from './storeyTreeFlat.js';
import { createAutoloadLatch } from './autoloadLatch.js';
import { AimPhotoLookWithoutView } from './AimPhotoLookSlot.js';

/**
 * Čo most potrebuje zo vstupného balíka: lenivý modul by import týchto modulov vytiahol
 * do zdieľaného chunku (FORK_MAINTENANCE, Pre-approved raises bod 1), preto ich dostane odtiaľto.
 */
export interface BridgeEntryDeps {
  bim: ReturnType<typeof useBim>;
  selectPickedGlobalId: typeof selectPickedGlobalId;
  /** Federation and allowlist for MODELS_SET (AIM D-236, `modelsSet.ts`). */
  models: BridgeModelsDeps;
}

export interface BridgeModelsDeps {
  addModel: (file: File, options: { federatedCache: { minSize: number; maxScanPoints?: number; prepareGlb?: PrepareGlb } }) => Promise<string | null>;
  removeModel: (modelId: string) => void;
  hasModel: (modelId: string) => boolean;
  allowUrls: (urls: string[]) => string[];
  fail: (err: unknown, retry: (() => void) | null) => void;
  watchProgress: (fn: (percent: number) => void) => () => void;
}

const AimBridge = lazy(() => import('./AimBridge.js').then((m) => ({ default: m.AimBridge })));

export function AimBridgeMount() {
  const [embedded] = useState(() => window.parent !== window);
  // Veil počas ?models= autoloadu v embede: sekvenčný download beží s
  // `loading === false` (fetch fáza), takže by v iframe hosta preblikla
  // IFClite welcome obrazovka, kým sa nenačíta prvý model. Kým autoload
  // beží a scéna je prázdna, prekryjeme viewer neutrálnym loadingom;
  // po prvom modeli sa odkryje progresívne (zvyšok federácie sa doťahuje
  // už nad viditeľnou scénou). AUTOLOAD_COMPLETE_EVENT fire-uje vždy, aj
  // keď všetky URL zlyhajú — veil teda nemôže visieť navždy.
  const [autoloadVeil, setAutoloadVeil] = useState(
    () => embedded && parseAutoloadUrls(window.location.search, window.location.href).length > 0,
  );
  const [latch] = useState(() => createAutoloadLatch(autoloadVeil));
  const modelCount = useViewerStore((s) => s.models.size);
  // A drawing opened before the first model (Samuel 22 Dec) must be readable: the veil shrinks to the 3D area.
  const documentOpen = useViewerStore((s) => s.docTabs.length > 0);
  const bim = useBim();
  const federation = useIfcFederation(useIfcLoader().loadFile);
  const { t } = useTranslation();
  // MODELS_SET (AIM D-236) keeps one runner per bridge mount: stable forwarders to the latest hooks.
  const latest = useRef({ federation, t });
  latest.current = { federation, t };
  const [models] = useState<BridgeModelsDeps>(() => ({
    addModel: (file, options) => latest.current.federation.addModel(file, options),
    removeModel: (id) => latest.current.federation.removeModel(id),
    hasModel: (id) => useViewerStore.getState().models.has(id),
    // The `?models=` rules (same origin or the model allowlist, count cap), resolved like the autoload.
    allowUrls: (urls) => {
      const base = window.location.href;
      const search = new URLSearchParams({ models: urls.join(',') }).toString();
      return parseAutoloadUrls(`?${search}`, base).map((u) => new URL(u, base).href);
    },
    fail: (err, retry) => {
      const { setError, setLastLoadRetry } = useViewerStore.getState();
      const reason = err instanceof Error ? err.message : String(err);
      const message = latest.current.t('viewportLighting.container.modelUrlAutoload.fetchFailed', { reason });
      showLoadError(setError, setLastLoadRetry, message, 'model_url_fetch_failed', retry);
    },
    watchProgress: (fn) => useViewerStore.subscribe((s, prev) => {
      if (s.progress !== prev.progress && s.progress) fn(s.progress.percent);
    }),
  }));
  const entry = useMemo<BridgeEntryDeps>(() => ({ bim, selectPickedGlobalId, models }), [bim]);

  useEffect(() => {
    if (!embedded) return;
    // This app is only ever embedded by the AIM host, so the referrer at
    // mount time IS the trusted origin — no build-time config needed.
    setFlatStoreyContributions(true); // storeys list elements, not model files (Samuel 20 Dec)
    useAimPanelStore.getState().setEmbedded(true, document.referrer ? new URL(document.referrer).origin : null);
    // Predvolené triedy (miestnosti, otvory, lokalita...) namiesto voľby z minulej relácie; nič sa nezapisuje.
    useViewerStore.setState({ typeVisibility: { ...TYPE_VISIBILITY_SEMANTIC_DEFAULTS } });
    if (!latch.active) return;
    const onAutoloadComplete = () => {
      setAutoloadVeil(false);
      latch.complete();
    };
    window.addEventListener(AUTOLOAD_COMPLETE_EVENT, onAutoloadComplete);
    return () => window.removeEventListener(AUTOLOAD_COMPLETE_EVENT, onAutoloadComplete);
  }, [embedded, latch]);

  if (!embedded) return null;
  return (
    <>
      {/* Veil (viď vyššie): nad celým viewerom, kým autoload nedodá prvý model. */}
      {autoloadVeil && modelCount === 0 && <AutoloadVeil sceneOnly={documentOpen} />}
      <Suspense fallback={null}>
        <AimBridge autoload={latch} entry={entry} />
      </Suspense>
      <AimPhotoLookWithoutView />
    </>
  );
}

/** Neutral loading cover; with an open document only over the 3D area (`data-aim-tiles`, none on mobile), so the drawing stays visible. */
function AutoloadVeil({ sceneOnly }: { sceneOnly: boolean }) {
  const content = (
    <div className={`${sceneOnly ? 'absolute z-30' : 'fixed z-[9999]'} inset-0 flex flex-col items-center justify-center gap-4 bg-white dark:bg-black`} data-aim-veil>
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      <p className="font-mono text-sm text-zinc-500 dark:text-[#565f89]">Loading model…</p>
    </div>
  );
  if (!sceneOnly) return content;
  const scene = document.querySelector('[data-aim-tiles]');
  return scene ? createPortal(content, scene) : null;
}
