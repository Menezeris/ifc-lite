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
import { stringToEntityRef } from '@/store/types';
import { remarkGuids, useModelCheck, type CheckWaiting } from './aimModelCheckStore.js';
import { loadPackage, openCheck, waitingOf, writeRemark } from './aimModelCheck.js';
import { modelTitle } from './aimModelName.js';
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
  return <ElementRemarks key={guid} guids={[guid]} name={name} waiting={found.waiting} />;
}

/** The most elements one remark takes; the platform refuses more. */
export const MOST_ELEMENTS = 200;

/** One remark on all the selected elements (AIM D-411, Samuel 27 Dec), over the summary of the selection. */
export function AimCheckRemarkMany() {
  const { t } = useTranslation();
  const selected = useViewerStore((s) => s.selectedEntitiesSet);
  const models = useViewerStore((s) => s.models);
  useModelCheck((s) => s.waits);
  const refs = [...selected].map(stringToEntityRef);
  const found = refs.map((r) => ({ ref: r, found: waitingOf(r.modelId) })).find((x) => x.found);
  if (!found?.found) return null;
  if (found.found.corrected) return <p className="mx-3 my-1 text-xs text-muted-foreground">{t('aimFork.check.remarkLater')}</p>;
  // of a selection over more models only the elements of the one that waits
  const { modelId } = found.ref;
  const own = refs.filter((r) => r.modelId === modelId).map((r) => ({ ref: r, guid: guidForEntity(models, r) })).filter((x) => x.guid !== undefined);
  const guids = [...new Set(own.map((x) => x.guid as string))].slice(0, MOST_ELEMENTS);
  if (guids.length === 0) return null;
  const entities = models.get(modelId)?.ifcDataStore?.entities;
  const first = own[0]!.ref.expressId;
  const name = [entities?.getName(first), entities?.getTypeName(first)].find((x) => x?.trim()) ?? '';
  return <ElementRemarks key={guids.join()} guids={guids} name={name && guids.length > 1 ? `${name} (+${guids.length - 1})` : name} waiting={found.found.waiting} />;
}

function ElementRemarks({ guids, name, waiting }: { guids: string[]; name: string; waiting: CheckWaiting }) {
  const { t } = useTranslation();
  const run = useModelCheck((s) => s.packages[waiting.package_id]?.runs.find((r) => r.id === waiting.id));
  const error = useModelCheck((s) => (s.open ? null : s.error));
  const draft = guids.join();
  const label = guids.length > 1 ? t('aimFork.check.remarkMany', { count: guids.length }) : t('aimFork.check.remark');
  const [writing, setWriting] = useState(() => useModelCheck.getState().drafts[draft] !== undefined);
  // the panel shows another model and stays on it, the element says whose it is (AIM D-458)
  const elsewhere = useModelCheck((s) => s.open && s.packageId !== null && s.packageId !== waiting.package_id);
  const known = run !== undefined;
  useEffect(() => {
    if (!known) void loadPackage(waiting.package_id);
  }, [known, waiting.package_id]);
  // of one element all that is about it, of several what was written about all of them
  const own = run?.remarks.filter((r) => { const about = new Set(remarkGuids(r)); return guids.every((g) => about.has(g)); }) ?? [];
  if (!waiting.can.edit && own.length === 0) return null;
  return (
    <div className="mx-3 my-1 grid shrink-0 gap-2" data-aim-check-element>
      {elsewhere && (
        <p className="text-xs text-muted-foreground" data-aim-check-elsewhere>
          {t('aimFork.check.elsewhere', { model: modelTitle(t, waiting) })}{' '}
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => void openCheck(waiting.package_id)}>{t('aimFork.check.switchTo')}</button>
        </p>
      )}
      {run && own.map((r) => <div key={r.id} className="rounded-md border border-active-border bg-active-surface p-2"><Remark remark={r} run={run} waiting={waiting} /></div>)}
      {waiting.can.edit && (writing ? (
        <WordsForm draft={draft} label={label} placeholder={t('aimFork.check.remarkPlaceholder')} onCancel={() => setWriting(false)}
          onSave={(text) => writeRemark(waiting.package_id, waiting.id, { text, ...(guids.length > 1 ? { guids } : { guid: guids[0]! }), ...(name ? { name } : {}) })} />
      ) : (
        <button type="button" onClick={() => setWriting(true)} title={t('aimFork.check.remarkHint')} data-aim-check-add
          className="flex min-h-8 items-center gap-1.5 justify-self-start text-xs font-medium text-primary hover:underline">
          <MessageSquarePlus className="size-3.5" aria-hidden />
          {label}
        </button>
      ))}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
