/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-247: the official IFC psets that AIM carries outside the IFC file (Pset_Warranty, Pset_MaintenanceStrategy...)
 * and the live sets AIM computes (Assetin_WarrantyStatus, Assetin_MaintenanceStatus), in the Properties tab below the
 * file's own sets. Same pattern as "Odvodené záznamy" in Relationships (AimDerivedRelationsBody.tsx, D-106): one tinted
 * frame with one AIM badge says the whole block is on top of the IFC file, each pset is a collapsible row with a count,
 * values are compact name / value rows. Live values carry a small teal dot; who entered a value and from when, or the
 * function and its inputs, is in the tooltip. Read-only. Standalone (non-embedded) mode renders nothing.
 */

import { useAimPanelStore } from './aimPanelStore';
import { aimValueGroups, type AimValueGroup } from './aimValueRows';

const SUMMARY_CLASS = 'flex items-center gap-1.5 cursor-pointer select-none list-none py-0.5 hover:text-primary [&::-webkit-details-marker]:hidden';
const CHEVRON_CLASS = 'text-2xs text-zinc-400 transition-transform shrink-0 group-open/pset:rotate-90';

function LiveDot({ title }: { title?: string }) {
  return <span aria-label="živá hodnota" title={title} className="size-1.5 shrink-0 animate-pulse rounded-full bg-teal-500" />;
}

function AimPset({ group }: { group: AimValueGroup }) {
  const live = group.rows.every((r) => r.origin === 'live');
  return (
    <details open className="group/pset text-xs" data-aim-pset={group.pset}>
      <summary
        className={`${SUMMARY_CLASS} font-medium text-zinc-700 dark:text-zinc-300`}
        title={live ? 'živé: vypočítané AIM dnes, neukladá sa' : 'zadané v AIM, s dátumom platnosti'}
      >
        <span className={CHEVRON_CLASS}>▶</span>
        <span className="truncate">{group.pset}</span>
        {live && <LiveDot />}
        <span className="ml-auto shrink-0 pl-2 text-2xs tabular-nums text-zinc-500">{group.rows.length}</span>
      </summary>
      {group.rows.map((r) => (
        <div key={`${r.origin}:${r.label}`} title={r.title} className="flex items-center gap-2 py-0.5 pl-4" data-aim-value={r.origin}>
          <span className="shrink-0 text-zinc-500">{r.label}</span>
          <span className="ml-auto flex min-w-0 items-center gap-1.5 font-mono text-2xs text-zinc-800 dark:text-zinc-200">
            {r.origin === 'live' && !live && <LiveDot />}
            <span className="truncate">{r.value}</span>
          </span>
        </div>
      ))}
    </details>
  );
}

/** AIM D-247: the AIM psets of the selected element; nothing when there are none. */
export function AimPsetCards() {
  const embedded = useAimPanelStore((s) => s.embedded);
  const panel = useAimPanelStore((s) => s.panel);
  if (!embedded || panel.status !== 'ready') return null;
  const groups = aimValueGroups(panel.data.aimValues);
  if (groups.length === 0) return null;
  return (
    <div className="border border-primary/30 bg-primary/5 px-2 py-1.5" data-aim-values>
      <div className="mb-1 flex items-center gap-1.5 text-2xs font-bold uppercase tracking-wider text-zinc-500" title="Hodnoty, ktoré nie sú v súbore IFC: zadané v AIM alebo vypočítané AIM (bodka = živá hodnota)">
        <span className="shrink-0 border border-primary/50 bg-primary/10 px-1 py-0.5 font-mono text-2xs font-bold leading-none text-primary">AIM</span>
        <span>Psety v AIM ({groups.length})</span>
      </div>
      {groups.map((g) => (
        <AimPset key={g.pset} group={g} />
      ))}
    </div>
  );
}
