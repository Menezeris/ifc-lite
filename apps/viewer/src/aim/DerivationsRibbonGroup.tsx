/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Ribbon - AIM tab - AIM layers (D-089 phase B, one button since AIM 16 Dec 2026):
 * "AIM vrstvy" opens a menu with the global eye (derived AIM relations in the
 * Relationship records) and one eye per derivation rule. It replaces the former
 * three buttons AIM vzťahy, Pravidlá (the `aim-layers` rail panel) and Prepočítať
 * (a GitHub workflow link): in AIM our features live on this tab, not in the rail,
 * and rules are managed in the platform.
 *
 * Nothing here posts to the host: the eyes are viewer-local view state. Without a
 * layer (no AIM_DERIVATIONS_LOAD) the button stays visible but disabled.
 *
 * Tagged `data-ribbon-extension` so the ribbon command-label guard counts it as a
 * fork contribution. Loaded lazily by DocumentsRibbonTab, which passes in the store
 * state, the ribbon and menu primitives and the icons: importing them here would
 * pull those entry modules out into shared eager chunks (docs/FORK_MAINTENANCE.md).
 */

import type { ComponentType, ReactNode } from 'react';
import type { RibbonGroup, RibbonContentLargeButton } from '@/components/viewer/ribbon/primitives';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import type { DerivationsLayerWire } from './derivations-protocol';
import { hasProvisions, showProvisions } from './provisions.js';

const NO_LAYER = 'AIM vrstva nie je k dispozícii (host ju neposlal)';

/** Menu primitives from the entry chunk (DropdownMenu of components/ui). */
export interface DerivationsMenuUi {
  Menu: ComponentType<{ children: ReactNode }>;
  Trigger: ComponentType<{ asChild?: boolean; children: ReactNode }>;
  Content: ComponentType<{ align?: 'start' | 'center' | 'end'; className?: string; children: ReactNode }>;
  CheckboxItem: ComponentType<{
    checked?: boolean;
    disabled?: boolean;
    onSelect?: (event: Event) => void;
    onCheckedChange?: (checked: boolean) => void;
    className?: string;
    children: ReactNode;
  }>;
  Label: ComponentType<{ className?: string; children: ReactNode }>;
  Separator: ComponentType<Record<string, never>>;
}

/** Entry-chunk UI the caller hands in (see the header comment). */
export interface DerivationsRibbonUi {
  Group: typeof RibbonGroup;
  Button: typeof RibbonContentLargeButton;
  menu: DerivationsMenuUi;
  icon: ComponentType;
  provisionsIcon: ComponentType;
}

export interface DerivationsRibbonGroupProps {
  ui: DerivationsRibbonUi;
  layer: DerivationsLayerWire | null;
  relationsVisible: boolean;
  hiddenRuleIds: readonly string[];
  onToggleRelations: () => void;
  onToggleRule: (ruleId: string) => void;
}

/** The menu stays open while eyes are switched, like a layer list. */
const keepOpen = (event: Event) => event.preventDefault();

export function DerivationsRibbonGroup({ ui, layer, relationsVisible, hiddenRuleIds, onToggleRelations, onToggleRule }: DerivationsRibbonGroupProps) {
  const { Group, Button, menu, icon } = ui;
  const { t } = useTranslation();
  const provisions = useViewerStore(hasProvisions);
  const provisionsShown = useViewerStore((s) => s.typeVisibility.virtualElements);
  return (
    <Group label="AIM vrstvy">
      <menu.Menu>
        <menu.Trigger asChild>
          <Button
            icon={icon}
            contentLabel="AIM vrstvy"
            contentSource="extension"
            contentId="aim-derivations:layers"
            data-ribbon-extension="aim-derivations:layers"
            tooltip={layer ? 'Odvodené AIM vzťahy a ich pravidlá: zobraziť alebo skryť (len lokálne)' : NO_LAYER}
            active={layer ? relationsVisible : undefined}
            disabled={!layer}
            hasMenu
          />
        </menu.Trigger>
        <menu.Content align="start" className="max-h-96 w-72 overflow-y-auto">
          <menu.CheckboxItem checked={relationsVisible} onSelect={keepOpen} onCheckedChange={onToggleRelations}>
            Zobraziť AIM vzťahy
          </menu.CheckboxItem>
          {layer && layer.rules.length > 0 && (
            <>
              <menu.Separator />
              <menu.Label className="text-xs text-muted-foreground">Pravidlá</menu.Label>
              {layer.rules.map((rule) => (
                <menu.CheckboxItem
                  key={rule.id}
                  checked={!hiddenRuleIds.includes(rule.id)}
                  disabled={!relationsVisible}
                  onSelect={keepOpen}
                  onCheckedChange={() => onToggleRule(rule.id)}
                  className={rule.enabled ? undefined : 'opacity-60'}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2" data-aim-rule={rule.id}>
                    <span className="min-w-0 flex-1 truncate" title={`${rule.name} (${rule.targetClasses.join(', ')})`}>{rule.name}</span>
                    <span className="shrink-0 font-mono text-2xs text-muted-foreground" title="Aktívne vzťahy">{rule.count}</span>
                  </span>
                </menu.CheckboxItem>
              ))}
            </>
          )}
        </menu.Content>
      </menu.Menu>
      {provisions && (
        <Button
          icon={ui.provisionsIcon}
          contentLabel={t('aimFork.check.layer')}
          contentSource="extension"
          contentId="aim-provisions"
          data-ribbon-extension="aim-provisions"
          tooltip={t('aimFork.check.layerHint')}
          active={provisionsShown}
          onClick={() => showProvisions(!provisionsShown)}
        />
      )}
    </Group>
  );
}
