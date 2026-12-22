/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Kalibrácia strany na lište Digitalizácie (AIM D-292): nástroj Kalibrovať (K), dva kliky na konce známeho rozmeru
 * a jeho dĺžka ("33,5 m"). Nekalibrovaná strana sa ukáže upozornením; kresliť sa na ňu nedá. Mierka zvolená na
 * lište stranu nakalibruje sama (aimDigitizeSheet.ts).
 */

import { useState } from 'react';
import { Ruler } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useAimDigitize } from './aimDigitize.js';
import { setTool } from './aimDigitizeEdit.js';
import { calibrateByLength } from './aimDigitizeSheet.js';
import { parseLength } from './sheetMeta.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';

export function AimDigitizeCalibrate() {
  const { t } = useTranslation();
  const tool = useAimDigitize((s) => s.tool);
  const points = useAimDigitize((s) => (s.tool === 'calibrate' ? (s.draft?.points.length ?? 0) : 0));
  const uncalibrated = useAimDigitize((s) => !s.calibrated.includes(s.page));
  const busy = useAimDigitize((s) => s.busy);
  const [length, setLength] = useState('');
  const valid = parseLength(length) !== null;
  const submit = () => {
    if (valid) void calibrateByLength(length).then((ok) => ok && setLength(''));
  };

  return (
    <>
      <button
        type="button"
        aria-pressed={tool === 'calibrate'}
        onClick={() => setTool(tool === 'calibrate' ? 'select' : 'calibrate')}
        title={t('aimFork.digitize.calibrateHint')}
        className={docButtonClass(tool === 'calibrate' ? 'on' : 'idle')}
        data-aim-digitize-tool="calibrate"
      >
        <Ruler className={DOC_ICON} aria-hidden />
        {t('aimFork.digitize.calibrate')}
      </button>
      {tool === 'calibrate' && (
        <>
          <span className="mx-1 shrink-0 self-center text-2xs text-muted-foreground">
            {t('aimFork.digitize.calibratePoints', { count: points })}
          </span>
          <input
            value={length}
            disabled={points < 2}
            onChange={(e) => setLength(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
              e.stopPropagation();
            }}
            placeholder={t('aimFork.digitize.calibrateLength')}
            aria-label={t('aimFork.digitize.calibrateLength')}
            className="mx-1 my-0.5 w-24 shrink-0 self-center rounded border bg-background px-1 py-0.5 text-2xs"
            data-aim-digitize-length
          />
          <button type="button" disabled={busy || points < 2 || !valid} onClick={submit} className={docButtonClass('idle')} data-aim-digitize-calibrate-set>
            {t('aimFork.digitize.calibrateSet')}
          </button>
        </>
      )}
      {tool !== 'calibrate' && uncalibrated && (
        // short in the ribbon (Samuel 22 Dec: the long sentence pushed the tools into rows the ribbon cut off), the
        // whole hint on hover
        <span className="mx-1 shrink-0 self-center whitespace-nowrap text-2xs text-amber-600" title={t('aimFork.digitize.uncalibrated')} data-aim-digitize-uncalibrated>
          {t('aimFork.digitize.uncalibratedShort')}
        </span>
      )}
    </>
  );
}
