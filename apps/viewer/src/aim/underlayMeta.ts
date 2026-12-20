/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Odkiaľ podklad prišiel a v akom je stave (Samuel 20. 12.: "podklady treba vedieť filtrovať na základe balíka,
 * z ktorého došli, a že aký majú status, či boli spracované alebo niektoré sú iba referenčné"). Host to posiela
 * pri výkrese v UNDERLAYS_LOAD (`packageId`, `packageName`, `status`); store výkresov (upstream
 * `UnderlayDrawing`) to nenesie, preto je to tu, podľa id výkresu, spolu s filtrom menu Podklady.
 *
 *   - `digitized`: z výkresu už sú prvky pasportu (miestnosti, zariadenia);
 *   - `in_progress`: výkres je v balíku Digitalizácie výkresov, ale prvky z neho ešte nie sú;
 *   - `reference`: výkres len na pozadie (nie je v digitalizácii).
 */

import { create } from 'zustand';

export type UnderlayStatus = 'digitized' | 'in_progress' | 'reference';
export const UNDERLAY_STATUSES: readonly UnderlayStatus[] = ['digitized', 'in_progress', 'reference'];

export interface UnderlayMeta {
  packageId?: string;
  packageName?: string;
  status?: UnderlayStatus;
}

/** Hodnota filtra balíka: všetky, jeden balík podľa id, alebo výkresy mimo balíkov. */
export type PackageFilter = 'all' | 'none' | { id: string };
export type StatusFilter = 'all' | UnderlayStatus;

export interface PackageOption {
  id: string;
  name: string;
  count: number;
}

/** Metadáta z jedného výkresu správy; neplatné polia vypadnú (payload hosta je untrusted). */
export function metaFromWire(d: { packageId?: unknown; packageName?: unknown; status?: unknown }): UnderlayMeta {
  const out: UnderlayMeta = {};
  if (typeof d.packageId === 'string' && d.packageId.length > 0) {
    out.packageId = d.packageId;
    out.packageName = typeof d.packageName === 'string' && d.packageName.length > 0 ? d.packageName : d.packageId;
  }
  if (typeof d.status === 'string' && (UNDERLAY_STATUSES as readonly string[]).includes(d.status)) {
    out.status = d.status as UnderlayStatus;
  }
  return out;
}

/** Balíky, z ktorých podklady sú (v poradí, ako prišli), s počtom výkresov. */
export function packageOptions(meta: ReadonlyMap<string, UnderlayMeta>, ids: readonly string[]): PackageOption[] {
  const byId = new Map<string, PackageOption>();
  for (const id of ids) {
    const m = meta.get(id);
    if (!m?.packageId) continue;
    const o = byId.get(m.packageId);
    if (o) o.count += 1;
    else byId.set(m.packageId, { id: m.packageId, name: m.packageName ?? m.packageId, count: 1 });
  }
  return [...byId.values()];
}

/** Či výkres prejde filtrom; výkres bez stavu sa ráta ako referenčný. */
export function passesUnderlayFilter(
  m: UnderlayMeta | undefined,
  pkg: PackageFilter,
  status: StatusFilter,
): boolean {
  if (pkg === 'none' && m?.packageId) return false;
  if (typeof pkg === 'object' && m?.packageId !== pkg.id) return false;
  if (status !== 'all' && (m?.status ?? 'reference') !== status) return false;
  return true;
}

interface UnderlayMetaStore {
  meta: ReadonlyMap<string, UnderlayMeta>;
  pkg: PackageFilter;
  status: StatusFilter;
  setMeta: (meta: ReadonlyMap<string, UnderlayMeta>) => void;
  setPackageFilter: (pkg: PackageFilter) => void;
  setStatusFilter: (status: StatusFilter) => void;
}

export const useUnderlayMeta = create<UnderlayMetaStore>((set, get) => ({
  meta: new Map(),
  pkg: 'all',
  status: 'all',
  setMeta: (meta) => {
    // A package that is gone (deleted, moved to the trash) must not leave an empty list behind.
    const pkg = get().pkg;
    const keep = typeof pkg !== 'object' || [...meta.values()].some((m) => m.packageId === pkg.id);
    set(keep ? { meta } : { meta, pkg: 'all' });
  },
  setPackageFilter: (pkg) => set({ pkg }),
  setStatusFilter: (status) => set({ status }),
}));
