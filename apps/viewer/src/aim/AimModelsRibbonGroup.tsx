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

export interface ModelsRibbonUi {
  Group: typeof RibbonGroup;
  Button: typeof RibbonContentLargeButton;
  icons: Record<HostAction, ElementType>;
}

const BUTTONS: ReadonlyArray<{ action: HostAction; label: string; tooltip: string }> = [
  { action: 'models', label: 'Models', tooltip: 'Choose which project models are loaded' },
  { action: 'import', label: 'Import model', tooltip: 'Import a new IFC model or a new revision' },
  { action: 'versions', label: 'Versions', tooltip: 'Revision history of the project models' },
  { action: 'load_last', label: 'Load last set', tooltip: 'Load the models that were open last time' },
];

export interface AimModelsRibbonGroupProps {
  ui: ModelsRibbonUi;
  actions: readonly HostAction[];
  onAction: (action: HostAction) => void;
}

export function AimModelsRibbonGroup({ ui, actions, onAction }: AimModelsRibbonGroupProps) {
  const { Group, Button, icons } = ui;
  return (
    <Group label="Models">
      {BUTTONS.filter((b) => actions.includes(b.action)).map((b) => (
        <Button
          key={b.action}
          icon={icons[b.action]}
          contentLabel={b.label}
          contentSource="extension"
          contentId={`aim-models:${b.action}`}
          data-ribbon-extension={`aim-models:${b.action}`}
          tooltip={b.tooltip}
          onClick={() => onAction(b.action)}
        />
      ))}
    </Group>
  );
}
