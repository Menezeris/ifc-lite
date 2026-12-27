/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Pripomienka pre agenta" in the normal Properties, right under the name of the element (AIM D-405, Samuel 27 Dec: "na ten prvok by som to mal pisat vo
 * vieweri lebo tam to zistim"). Only while the model of the element waits for its check; no mode and no window, the words are written here.
 */

import { useEffect, useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { useModelCheck, type CheckWaiting } from './aimModelCheckStore.js';
import { loadPackage, waitingOf, writeRemark } from './aimModelCheck.js';
import { guidForEntity } from './bridge-core.js';
import { Remark, WordsForm } from './AimModelCheckCards.js';

export function AimCheckRemark() {
  const { t } = useTranslation();
  const entity = useViewerStore((s) => s.selectedEntity);
  const models = useViewerStore((s) => s.models);
  // what waits for the model is read from the list, so a change of it renders this again
  useModelCheck((s) => s.waits);
  const guid = entity ? guidForEntity(models, entity) : undefined;
  const found = entity && guid ? waitingOf(entity.modelId) : null;
  if (!entity || !guid || !found) return null;
  if (found.corrected) return <p className="mx-3 my-1 text-xs text-muted-foreground">{t('aimFork.check.remarkLater')}</p>;
  const entities = models.get(entity.modelId)?.ifcDataStore?.entities;
  const name = [entities?.getName(entity.expressId), entities?.getTypeName(entity.expressId)].find((x) => x?.trim()) ?? '';
  return <ElementRemarks key={guid} guid={guid} name={name} waiting={found.waiting} />;
}

function ElementRemarks({ guid, name, waiting }: { guid: string; name: string; waiting: CheckWaiting }) {
  const { t } = useTranslation();
  const run = useModelCheck((s) => s.packages[waiting.package_id]?.runs.find((r) => r.id === waiting.id));
  const error = useModelCheck((s) => (s.open ? null : s.error));
  const [writing, setWriting] = useState(() => useModelCheck.getState().drafts[guid] !== undefined);
  const known = run !== undefined;
  useEffect(() => {
    if (!known) void loadPackage(waiting.package_id);
  }, [known, waiting.package_id]);
  const own = run?.remarks.filter((r) => r.guid === guid) ?? [];
  if (!waiting.can.edit && own.length === 0) return null;
  return (
    <div className="mx-3 my-1 grid shrink-0 gap-2" data-aim-check-element>
      {run && own.map((r) => <div key={r.id} className="rounded-md border border-active-border bg-active-surface p-2"><Remark remark={r} run={run} waiting={waiting} /></div>)}
      {waiting.can.edit && (writing ? (
        <WordsForm draft={guid} label={t('aimFork.check.remark')} placeholder={t('aimFork.check.remarkPlaceholder')} onCancel={() => setWriting(false)}
          onSave={(text) => writeRemark(waiting.package_id, waiting.id, { text, guid, ...(name ? { name } : {}) })} />
      ) : (
        <button type="button" onClick={() => setWriting(true)} title={t('aimFork.check.remarkHint')} data-aim-check-add
          className="flex min-h-8 items-center gap-1.5 justify-self-start text-xs font-medium text-primary hover:underline">
          <MessageSquarePlus className="size-3.5" aria-hidden />
          {t('aimFork.check.remark')}
        </button>
      ))}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
