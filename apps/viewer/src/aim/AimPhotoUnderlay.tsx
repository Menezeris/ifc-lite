/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The floor plan under a linked 360 photo in one tap (AIM D-371 addendum; Samuel 27 Dec: "by sme chceli vidiet podorys
 * nakalibrovany pod tym ako underlay aby sa dal zapnut a vypnut"). Beside a photo the viewer is narrow and has no ribbon,
 * so its Underlays menu cannot be reached. The button turns on the plan of the storey the photo was taken on; the arrow
 * offers every placed plan. The state is the same as in the menu (aimUnderlays3d.ts), nothing is saved.
 */

import { useMemo, useState } from 'react';
import { ChevronDown, Map as MapIcon } from 'lucide-react';

import { useFloorplanView } from '@/hooks/useFloorplanView';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { toggleAimUnderlay } from './AimUnderlayRowNoteLive.js';
import { useModelOffset } from './capturePinPlace.js';
import { plansForPhoto } from './photoUnderlay.js';
import { underlayOn } from './underlaysPlan.js';

const BUTTON = 'inline-flex h-11 items-center gap-2 border border-border text-sm font-medium shadow-sm backdrop-blur-sm touch-manipulation focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring';
const look = (on: boolean) => (on ? 'bg-primary text-primary-foreground' : 'bg-background/90 text-foreground active:bg-muted');

/** `eyeY` = the height of the photo in the scene, null while it has no place. */
export function AimPhotoUnderlay({ eyeY }: { eyeY: number | null }) {
  const { t } = useTranslation();
  const drawings = useViewerStore((s) => s.underlayDrawings);
  const { storeyOptions } = useFloorplanView();
  const offset = useModelOffset();
  const hidden = useAimUnderlays3d((s) => s.hidden);
  const overrides = useAimUnderlays3d((s) => s.overrides);
  const setUnderlaysOn = useAimUnderlays3d((s) => s.setUnderlaysOn);
  const [open, setOpen] = useState(false);
  const { here, groups } = useMemo(
    () => plansForPhoto([...drawings.values()], storeyOptions, eyeY === null ? null : eyeY + offset.y),
    [drawings, storeyOptions, eyeY, offset],
  );
  const plans = groups.flatMap((g) => g.items);
  if (plans.length === 0) return null;

  const isOn = (id: string) => !hidden && underlayOn(overrides[id]);
  const shown = plans.filter((d) => isOn(d.id)).map((d) => d.id);
  const anyOn = shown.length > 0;
  // Several plans of one storey: the first one, the others are under the arrow.
  const onMain = () => {
    if (anyOn) setUnderlaysOn(shown, false);
    else if (here[0]) setUnderlaysOn([here[0].id], true);
    else setOpen((v) => !v);
  };
  const onRow = (id: string) => {
    // With everything switched off in 3D an eye left on shows nothing: the tap asks to see it.
    if (hidden) setUnderlaysOn([id], true);
    else toggleAimUnderlay(id);
  };

  return (
    <div className="pointer-events-auto absolute left-4 top-14 z-20 flex max-w-[70%] flex-col items-start gap-1" data-aim-photo-underlay>
      <div className="flex">
        <button type="button" aria-pressed={anyOn} className={`${BUTTON} rounded-md px-3 ${plans.length > 1 ? 'rounded-r-none' : ''} ${look(anyOn)}`} onClick={onMain}>
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          {t('aimFork.photoUnderlay.label')}
        </button>
        {plans.length > 1 && (
          <button type="button" aria-expanded={open} aria-label={t('aimFork.photoUnderlay.choose')} title={t('aimFork.photoUnderlay.choose')}
            className={`${BUTTON} rounded-r-md border-l-0 px-2 ${look(false)}`} onClick={() => setOpen((v) => !v)}>
            <ChevronDown className={`h-4 w-4 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
      </div>
      {open && (
        <div className="max-h-72 w-72 max-w-full overflow-y-auto rounded-md border border-border bg-background py-1 shadow-md" data-aim-photo-underlay-list>
          {groups.map((group) => (
            <div key={group.key}>
              <p className="px-3 pb-0.5 pt-2 text-xs text-muted-foreground">{group.storey?.name}</p>
              {group.items.map((d) => (
                <label key={d.id} className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm hover:bg-muted">
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={isOn(d.id)} onChange={() => onRow(d.id)} />
                  <span className="min-w-0 truncate" title={d.name}>{d.name}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
