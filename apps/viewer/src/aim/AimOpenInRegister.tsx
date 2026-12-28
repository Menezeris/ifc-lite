/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Otvoriť v Databáze" beside the export of a list's results (AIM D-291 point 15, viewer plan 16 Dec): the shown list
 * opens in the register's Database part beside the model, where the view is saved for the whole project. Over the
 * saved lists the same button sends all of them, to choose from there (AIM D-424). Shown only when the AIM host
 * announced it (inside the platform shell).
 */

import { Database } from 'lucide-react';
import { useViewerStore } from '@/store';
import type { ListDefinition } from '@/lib/lists';
import { listRunDefinition } from '@/lib/lists/run-provenance';
import { useTranslation } from '@/i18n';
import { sendRegisterLists, useAimHostActions } from './aimHostActions';

async function send(action: 'register_list' | 'register_lists', lists: readonly ListDefinition[]) {
  const { registerListsOf } = await import('./aimRegisterList');
  sendRegisterLists(action, registerListsOf(lists, useViewerStore.getState(), action === 'register_lists'));
}

function RegisterButton({ testId, title, label, onClick }: { testId: string; title: string; label: string; onClick: () => void }) {
  return (
    <div className="flex items-center px-1 py-1.5 border-b">
      <button type="button" data-testid={testId} title={title} onClick={onClick}
        className="min-h-6 inline-flex items-center gap-1 rounded px-2 text-2xs hover:bg-muted">
        <Database className="h-3.5 w-3.5" />
        {label}
      </button>
    </div>
  );
}

export function AimOpenInRegister() {
  const { t } = useTranslation();
  const announced = useAimHostActions((st) => st.register.includes('register_list'));
  const result = useViewerStore((s) => s.listResult);
  const definition = result ? listRunDefinition(result) : null;
  if (!announced || !definition) return null;
  return (
    <RegisterButton testId="aim-open-in-register" title={t('aimFork.register.listHint')} label={t('aimFork.register.listAction')}
      onClick={() => void send('register_list', [definition])} />
  );
}

/** Above the library of lists: all of them with their groups, tags and zones. */
export function AimListsToRegister() {
  const { t } = useTranslation();
  const announced = useAimHostActions((st) => st.register.includes('register_lists'));
  const lists = useViewerStore((s) => s.listDefinitions);
  if (!announced) return null;
  return (
    <RegisterButton testId="aim-lists-to-register" title={t('aimFork.register.listsHint')} label={t('aimFork.register.listsAction')}
      onClick={() => void send('register_lists', lists)} />
  );
}
