/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * A drawing of a package whose model the drawing agent builds, in the AIM ribbon (AIM D-444, Samuel 28 Dec: "tu uz neni toto tiez navyse nejak"): which
 * drawing is open, the way to the others, and where the model of the package stands. The tools of the digitizing by hand (type, storey, scale, rooms,
 * elements, proposals) are not here: the agent takes nothing from them, and a scale set by hand would keep the drawing from being laid under the
 * model by itself. A drawing without a place is placed by "Umiestniť do modelu" over it or in the menu Podklady.
 */

import { useTranslation } from '@/i18n';
import { AimDigitizeSheetPicker } from './AimDigitizeSheetPicker.js';
import { RunState } from './AimRunState.js';
import { useModelCheck } from './aimModelCheckStore.js';
import { docButtonClass } from './docToolbar.js';
import { withReality } from './realityLoad.js';
import { realityShown, useReality } from './realityLayerStore.js';

export function AimAgentDrawing({ docId, packageId }: { docId: string; packageId: string }) {
  const { t } = useTranslation();
  const layer = useReality((s) => realityShown(s.layers[docId]));
  const drawing = useReality((s) => s.on);
  const run = useModelCheck((s) => s.waits.find((w) => w.package_id === packageId));
  return (
    <div className="flex w-max flex-col justify-center self-stretch" data-aim-agent-drawing>
      <div className="flex h-6 flex-nowrap items-center gap-x-0.5 [&>*]:my-0">
        <AimDigitizeSheetPicker docId={docId} />
        {layer && (
          <button type="button" aria-pressed={drawing} title={t('aimFork.reality.hint')} className={docButtonClass(drawing ? 'on' : 'idle')} data-aim-agent-reality
            onClick={() => void withReality((m) => { if (drawing) void m.hideLayer(); else m.showLayer(); })}>
            {t('aimFork.reality.layer')}
          </button>
        )}
      </div>
      <div className="flex h-6 items-center whitespace-nowrap px-1 text-2xs text-muted-foreground" data-aim-agent-state={run?.status ?? 'none'}>
        {run ? <RunState waiting={run} /> : t('aimFork.digitize.wip.none')}
      </div>
    </div>
  );
}
