/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM layer rows in the PropertiesPanel (D-077; AIM D-127 and D-129, #169).
 * The panel is IFC only: no AIM | IFC tab bar and no AIM card. What exists only
 * in AIM shows as rows inside one tinted frame with an AIM badge, the pattern of
 * the derived relations in Relationship records (D-089): the element's last
 * change by a recipe (model revision and BCF topic) and its GUID history.
 * Documents inherited through zone, storey or group are in the Documents panel
 * ("Len pre výber", AimDocumentsControls). `useAimNativeHidden` stays for the
 * existing AIM-FORK wiring in PropertiesPanel and is always false. AIM D-247: pset values that are not in the
 * IFC file get a second frame below, owner values in amber ("AIM vrstva") and live values in teal ("živé", a dot). Standalone
 * (non-embedded) mode renders nothing: zero upstream impact.
 */

import { useAimPanelStore } from './aimPanelStore';
import { aimValueGroups, type AimValueGroup } from './aimValueRows';

/** Lišta overenia výmer (D-185 UI) pre kartu Quantities; tu, aby `PropertiesPanel.tsx` mal jeden import AIM. */
export { AimVerifyBar } from './AimVerifyBar';
export { useAimPanelPinned } from './aimVerifyStore';
// PropertiesPanel ho berie cez existujúci import tohto modulu (súbor je na strope veľkosti).
export { isReadOnlyFocus } from './aimInspectorStore';

/** Native IFC content is never hidden since AIM D-127 (one panel, IFC). */
export function useAimNativeHidden(): boolean {
  return false;
}

function Row({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="flex items-baseline gap-2 py-0.5 text-xs" title={title}>
      <span className="w-28 shrink-0 text-zinc-500">{label}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-2xs">{value}</span>
    </div>
  );
}

function OriginTag({ origin }: { origin: 'owner' | 'live' }) {
  return origin === 'live' ? (
    <span className="inline-flex shrink-0 items-center gap-1 border border-teal-500/60 bg-teal-500/10 px-1 font-mono text-2xs leading-tight text-teal-700 dark:text-teal-300">
      <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-teal-500" />
      živé
    </span>
  ) : (
    <span className="shrink-0 border border-amber-500/60 bg-amber-500/10 px-1 font-mono text-2xs leading-tight text-amber-700 dark:text-amber-300">
      AIM vrstva
    </span>
  );
}

/** AIM D-247: owner and live pset values, apart from the IFC file values above them. */
function AimValuesFrame({ groups }: { groups: AimValueGroup[] }) {
  return (
    <div data-aim-values className="mx-3 my-2 shrink-0 border border-teal-500/40 bg-teal-500/5 px-2 py-1.5">
      <div className="mb-1 flex items-center gap-1.5 text-2xs font-bold uppercase tracking-wider text-zinc-500">
        <span className="shrink-0 border border-primary/50 bg-primary/10 px-1 py-0.5 font-mono text-2xs font-bold leading-none text-primary">AIM</span>
        <span>Hodnoty mimo súboru IFC</span>
      </div>
      {groups.map((g) => (
        <div key={g.pset} className="mb-1 last:mb-0">
          <div className="font-mono text-2xs font-semibold text-zinc-600 dark:text-zinc-300">{g.pset}</div>
          {g.rows.map((r) => (
            <div
              key={`${r.origin}:${r.label}`}
              className={`flex items-baseline gap-2 py-0.5 pl-1 text-xs ${r.origin === 'live' ? 'border-l-2 border-teal-500' : 'border-l-2 border-amber-500'}`}
              title={r.title}
            >
              <span className="w-28 shrink-0 truncate text-zinc-500">{r.label}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-2xs">{r.value}</span>
              <OriginTag origin={r.origin} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function AimInspectorTabs() {
  const embedded = useAimPanelStore((s) => s.embedded);
  const panel = useAimPanelStore((s) => s.panel);
  if (!embedded || panel.status === 'idle') return null;
  const data = panel.status === 'ready' ? panel.data : null;
  const change = data?.lastChange;
  const history = data?.history ?? [];
  const values = aimValueGroups(data?.aimValues);
  const valuesFrame = values.length > 0 ? <AimValuesFrame groups={values} /> : null;
  // `data-aim-inspector` marks the panel body for the chat property focus (aimPanelView.ts).
  if (!change && history.length === 0) {
    return valuesFrame ? <><div data-aim-inspector hidden />{valuesFrame}</> : <div data-aim-inspector hidden />;
  }
  return (
    <>
    <div data-aim-inspector className="mx-3 my-2 shrink-0 border border-primary/30 bg-primary/5 px-2 py-1.5">
      <div className="mb-1 flex items-center gap-1.5 text-2xs font-bold uppercase tracking-wider text-zinc-500">
        <span className="shrink-0 border border-primary/50 bg-primary/10 px-1 py-0.5 font-mono text-2xs font-bold leading-none text-primary">AIM</span>
        <span>Revízia a identita</span>
      </div>
      {change && (
        <Row
          label="Posledná zmena"
          value={`${change.revision} ${change.model}, ${change.date}`}
          title={`Recept podľa BCF témy: ${change.title}`}
        />
      )}
      {history.map((h) => (
        <Row
          key={`${h.guid}:${h.validFrom}`}
          label={h.active ? 'GUID od' : 'Predtým GUID'}
          value={h.active ? `${h.validFrom} ${h.guid}` : `${h.validFrom} - ${h.validUntil ?? ''} ${h.guid}`}
          title={h.guid}
        />
      ))}
    </div>
    {valuesFrame}
    </>
  );
}
