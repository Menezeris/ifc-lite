/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-247: the official IFC psets that AIM carries outside the IFC file (Pset_Warranty, Pset_MaintenanceStrategy...)
 * and the live sets AIM computes (Assetin_WarrantyStatus, Assetin_MaintenanceStatus), in the Properties tab below the
 * file's own sets. Each AIM pset is its own card like the file's pset cards, tinted as AIM (the colour of "Odvodené
 * záznamy", D-106) with the AIM badge before its name (Samuel, 9 Dec), so every set says on its own that it is on top
 * of the IFC file. Live values carry a small teal dot; who entered a value and from when, or the function and its
 * inputs, is in the tooltip. Read-only. Standalone (non-embedded) mode renders nothing.
 */

import { useAimPanelStore } from './aimPanelStore';
import { aimValueGroups, type AimValueGroup } from './aimValueRows';

function LiveDot({ title }: { title?: string }) {
  return <span aria-label="živá hodnota" title={title} className="size-1.5 shrink-0 animate-pulse rounded-full bg-teal-500" />;
}

/** One AIM pset as a pset card like the file's (PropertySetCard), tinted as AIM with the AIM badge before its name. */
function AimPset({ group }: { group: AimValueGroup }) {
  const live = group.rows.every((r) => r.origin === 'live');
  return (
    <details open className="group/pset w-full max-w-full overflow-hidden border-2 border-primary/30 bg-primary/5" data-aim-pset={group.pset}>
      <summary
        className="flex w-full cursor-pointer select-none list-none items-center gap-2 overflow-hidden p-2.5 text-left transition-colors hover:bg-primary/10 [&::-webkit-details-marker]:hidden"
        title={live ? 'AIM, živé: vypočítané dnes, neukladá sa' : 'AIM: zadané v AIM s dátumom platnosti, nie je v súbore IFC'}
      >
        <span className="shrink-0 border border-primary/50 bg-primary/10 px-1 py-0.5 font-mono text-2xs font-bold leading-none text-primary">AIM</span>
        <span className="min-w-0 flex-1 truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">{group.pset}</span>
        {live && <LiveDot />}
        <span className="shrink-0 border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-2xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">{group.rows.length}</span>
        <span aria-hidden className="shrink-0 text-2xs text-zinc-400 transition-transform group-open/pset:rotate-180">▾</span>
      </summary>
      <div className="divide-y divide-primary/10 border-t-2 border-primary/20">
        {group.rows.map((r) => (
          <div key={`${r.origin}:${r.label}`} title={r.title} className="flex flex-col gap-0.5 px-3 py-2 text-xs" data-aim-value={r.origin}>
            <span className="flex items-center gap-1.5 break-words font-medium text-zinc-500 dark:text-zinc-400">
              {r.label}
              {r.origin === 'live' && !live && <LiveDot />}
            </span>
            <span className="select-all break-words font-mono text-zinc-900 dark:text-zinc-100">{r.value}</span>
          </div>
        ))}
      </div>
    </details>
  );
}

/** AIM D-247: the AIM psets of the selected element, one card each; nothing when there are none. */
export function AimPsetCards() {
  const embedded = useAimPanelStore((s) => s.embedded);
  const panel = useAimPanelStore((s) => s.panel);
  if (!embedded || panel.status !== 'ready') return null;
  const groups = aimValueGroups(panel.data.aimValues);
  if (groups.length === 0) return null;
  return (
    <>
      {groups.map((g) => (
        <AimPset key={g.pset} group={g} />
      ))}
    </>
  );
}
