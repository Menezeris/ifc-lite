/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * A drawing of a package whose model the drawing agent builds, in the AIM ribbon (AIM D-444, Samuel 28 Dec: "tu uz neni toto tiez navyse nejak"): which
 * drawing is open, the way to the others, and where the model chosen in the panel Digitalizácia stands (AIM D-458). A package has one set of drawings for
 * all its models. The tools of the digitizing by hand are not here: the agent takes nothing from them, and a scale set by hand would keep the drawing from
 * being laid under the model by itself. The layer Reality is switched in the bar over the drawing (AimRealityBar) and nowhere else.
 */

import { useEffect } from 'react';
import { useTranslation } from '@/i18n';
import { AimDigitizeSheetPicker } from './AimDigitizeSheetPicker.js';
import { RunState } from './AimRunState.js';
import { modelTitle } from './aimModelName.js';
import { useModelCheck, withModelCheck } from './aimModelCheckStore.js';

export function AimAgentDrawing({ docId, packageId }: { docId: string; packageId: string }) {
  const { t } = useTranslation();
  const own = useModelCheck((s) => s.waits.find((w) => w.package_id === packageId));
  const chosen = useModelCheck((s) => s.waits.find((w) => w.package_id === s.current));
  // a further model (ventilation) is made from the drawings of the package of its building
  const other = chosen && chosen.package_id !== packageId && !(own && chosen.beside === own.model) ? chosen : null;
  const documents = useModelCheck((s) => (other ? s.packages[other.package_id]?.runs[0]?.documents : undefined));
  const unread = other && !documents ? other.package_id : null;
  useEffect(() => {
    if (unread) void withModelCheck((m) => m.loadPackage(unread));
  }, [unread]);
  const run = other ? own : (chosen ?? own);
  const instead = other && documents ? {
    label: t('aimFork.check.drawingsOf', { model: modelTitle(t, other) }),
    drawings: documents.map((d) => ({ ...d, sheetType: 'plan', role: null, storey: null, proposed: 0 })),
  } : undefined;
  return (
    <div className="flex w-max flex-col justify-center self-stretch" data-aim-agent-drawing>
      <div className="flex h-6 flex-nowrap items-center gap-x-0.5 [&>*]:my-0">
        <AimDigitizeSheetPicker docId={docId} {...(instead ? { instead } : {})} />
      </div>
      <div className="flex h-6 items-center gap-1 whitespace-nowrap px-1 text-2xs text-muted-foreground" data-aim-agent-state={run?.status ?? 'none'}>
        {other && own ? t('aimFork.check.drawingElsewhere', { model: modelTitle(t, own) })
          : run ? <><span className="font-medium">{modelTitle(t, run)}:</span> <RunState waiting={run} /></> : t('aimFork.digitize.wip.none')}
      </div>
    </div>
  );
}
