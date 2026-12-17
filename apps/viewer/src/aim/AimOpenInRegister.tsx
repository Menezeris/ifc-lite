/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Otvoriť v Databáze" beside the export of a list's results (AIM D-291 point 15, viewer plan 16 Dec): the shown list's
 * conditions and property columns open in the register's Database part beside the model, where the view is saved for
 * the whole project. Shown only when the AIM host announced `register_list` (inside the platform shell).
 */

import { Database } from 'lucide-react';
import { useViewerStore } from '@/store';
import { listRunDefinition } from '@/lib/lists/run-provenance';
import { useTranslation } from '@/i18n';
import { sendRegisterList, useAimHostActions } from './aimHostActions';
import { registerListOf } from './aimRegisterList';

export function AimOpenInRegister() {
  const { t } = useTranslation();
  const announced = useAimHostActions((st) => st.register.includes('register_list'));
  const result = useViewerStore((s) => s.listResult);
  const definition = result ? listRunDefinition(result) : null;
  if (!announced || !definition) return null;
  return (
    <div className="flex items-center px-1 py-1.5 border-b">
      <button
        type="button"
        data-testid="aim-open-in-register"
        title={t('aimFork.register.listHint')}
        onClick={() => sendRegisterList(registerListOf(definition))}
        className="min-h-6 inline-flex items-center gap-1 rounded px-2 text-2xs hover:bg-muted"
      >
        <Database className="h-3.5 w-3.5" />
        {t('aimFork.register.listAction')}
      </button>
    </div>
  );
}
