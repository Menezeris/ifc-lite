/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-247: the official IFC psets that AIM carries outside the IFC file (Pset_Warranty, Pset_MaintenanceStrategy...)
 * and the live sets computed by AIM (Assetin_WarrantyStatus, Assetin_MaintenanceStatus), rendered in the Properties
 * tab as pset cards next to the file's own sets. Owner values (a person entered them in AIM, dated) are marked amber
 * "AIM vrstva", live values (computed now, never stored) teal "živé" with a dot; the tooltip names who and from when,
 * or the function and its inputs. Read-only. Standalone (non-embedded) mode renders nothing: zero upstream impact.
 */

import { useAimPanelStore } from './aimPanelStore';
import { aimValueGroups, type AimValueGroup } from './aimValueRows';

export function AimOriginTag({ origin }: { origin: 'owner' | 'live' }) {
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

function AimPsetCard({ group }: { group: AimValueGroup }) {
  const live = group.rows.every((r) => r.origin === 'live');
  const frame = live
    ? 'border-2 border-teal-400/60 bg-teal-50/30 dark:border-teal-500/40 dark:bg-teal-950/20'
    : 'border-2 border-amber-400/60 bg-amber-50/30 dark:border-amber-500/40 dark:bg-amber-950/20';
  return (
    <div data-aim-pset={group.pset} className={`${frame} w-full max-w-full overflow-hidden`}>
      <div className="flex items-center gap-2 p-2.5">
        <span className="min-w-0 flex-1 truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">{group.pset}</span>
        <AimOriginTag origin={live ? 'live' : 'owner'} />
        <span className="shrink-0 border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-2xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          {group.rows.length}
        </span>
      </div>
      <div className="divide-y divide-zinc-100 border-t-2 border-zinc-200 dark:divide-zinc-900 dark:border-zinc-800">
        {group.rows.map((r) => (
          <div
            key={`${r.origin}:${r.label}`}
            title={r.title}
            className={`flex items-start justify-between gap-2 border-l-2 px-3 py-2 text-xs ${r.origin === 'live' ? 'border-l-teal-500' : 'border-l-amber-500'}`}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="break-words font-medium text-zinc-500 dark:text-zinc-400">{r.label}</span>
              <span className="select-all break-words font-mono text-zinc-900 dark:text-zinc-100">{r.value}</span>
              <span className="break-words text-2xs text-zinc-400 dark:text-zinc-500">{r.title}</span>
            </div>
            {group.rows.some((x) => x.origin !== r.origin) && <AimOriginTag origin={r.origin} />}
          </div>
        ))}
      </div>
    </div>
  );
}

/** AIM D-247: the AIM psets of the selected element at the top of the Properties tab; nothing when there are none. */
export function AimPsetCards() {
  const embedded = useAimPanelStore((s) => s.embedded);
  const panel = useAimPanelStore((s) => s.panel);
  if (!embedded || panel.status !== 'ready') return null;
  const groups = aimValueGroups(panel.data.aimValues);
  if (groups.length === 0) return null;
  return (
    <div data-aim-values className="w-full space-y-3 overflow-hidden">
      <div className="flex items-center gap-2 px-1 pb-0.5 text-2xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
        <span className="shrink-0 border border-primary/50 bg-primary/10 px-1 py-0.5 font-mono text-2xs font-bold leading-none text-primary">AIM</span>
        <span>Psety v AIM (mimo súboru IFC)</span>
      </div>
      {groups.map((g) => (
        <AimPsetCard key={g.pset} group={g} />
      ))}
    </div>
  );
}
