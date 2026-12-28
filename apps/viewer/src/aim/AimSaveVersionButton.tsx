/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-394: "Save as a new version" beside upstream's export of changes. Shows only while a model the host lets the
 * person save has edits; with several such models there is one button per model, in the order of the scene.
 */

import { useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { useChangedModels } from '@/hooks/useUnexportedChanges';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { postToHost } from './aimHostActions';
import { savableModels, useAimVersionSave, type SavableModel } from './aimVersionSave';
import { loadedModelUrls } from './modelUrls';
import { modelLabel } from './storeyTreeFlat';

export function AimSaveVersionButton() {
  const { t } = useTranslation();
  const versions = useAimVersionSave((s) => s.versions);
  const changed = useChangedModels();
  const [building, setBuilding] = useState<string | null>(null);
  if (versions.size === 0 || changed.models.length === 0) return null;
  const models = savableModels(changed, loadedModelUrls((id) => useViewerStore.getState().models.has(id)), versions);

  const save = async (model: SavableModel) => {
    setBuilding(model.modelId);
    try {
      const { sendModelVersion } = await import('./aimVersionExport');
      await sendModelVersion(model, postToHost);
    } catch (err) {
      toast.error(t('aimFork.version.failed', { reason: err instanceof Error ? err.message : String(err) }));
    } finally {
      setBuilding(null);
    }
  };

  return (
    <>
      {models.map((model) => (
        <Button
          key={model.modelId}
          size="sm"
          className="mr-1 h-7 shrink-0 gap-1.5 whitespace-nowrap px-2 text-xs"
          disabled={building !== null}
          aria-busy={building === model.modelId}
          title={t('aimFork.version.saveHint', { model: modelLabel(model.name), count: model.changes })}
          onClick={() => void save(model)}
        >
          {building === model.modelId ? <Spinner size="sm" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
          {models.length > 1 ? t('aimFork.version.saveModel', { model: modelLabel(model.name) }) : t('aimFork.version.save')}
        </Button>
      ))}
    </>
  );
}
