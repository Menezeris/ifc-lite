/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM ribbon, group "Models" (AIM D-236): Models, Import model, Versions, Load last set. Each button only
 * sends `HOST_ACTION` (`aimHostActions.ts`); the host does the work. Only the actions the host announced
 * are shown. Lazy from `DocumentsRibbonTab`, which passes the entry-chunk primitives and icons.
 */

import type { ElementType } from 'react';
import type { RibbonGroup, RibbonContentLargeButton } from '@/components/viewer/ribbon/primitives';
import type { HostAction } from './aimHostActions';
import { useTranslation } from '@/i18n';

export interface ModelsRibbonUi {
  Group: typeof RibbonGroup;
  Button: typeof RibbonContentLargeButton;
  icons: Record<HostAction, ElementType>;
}

/** Texts in `aimFork.models.*` (D-269: the ribbon follows the platform language). */
const BUTTONS = [
  { action: 'models', label: 'aimFork.models.models', tooltip: 'aimFork.models.modelsHint' },
  { action: 'import', label: 'aimFork.models.import', tooltip: 'aimFork.models.importHint' },
  { action: 'versions', label: 'aimFork.models.versions', tooltip: 'aimFork.models.versionsHint' },
  { action: 'load_last', label: 'aimFork.models.loadLast', tooltip: 'aimFork.models.loadLastHint' },
] as const satisfies ReadonlyArray<{ action: HostAction; label: string; tooltip: string }>;

export interface AimModelsRibbonGroupProps {
  ui: ModelsRibbonUi;
  actions: readonly HostAction[];
  onAction: (action: HostAction) => void;
}

export function AimModelsRibbonGroup({ ui, actions, onAction }: AimModelsRibbonGroupProps) {
  const { Group, Button, icons } = ui;
  const { t } = useTranslation();
  return (
    <Group label={t('aimFork.models.group')}>
      {BUTTONS.filter((b) => actions.includes(b.action)).map((b) => (
        <Button
          key={b.action}
          icon={icons[b.action]}
          contentLabel={t(b.label)}
          contentSource="extension"
          contentId={`aim-models:${b.action}`}
          data-ribbon-extension={`aim-models:${b.action}`}
          tooltip={t(b.tooltip)}
          onClick={() => onAction(b.action)}
        />
      ))}
    </Group>
  );
}
