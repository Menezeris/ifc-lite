/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What of the derived AIM relations is shown (D-089 phase B): all of them, or some rules only. It stands in the heading of the relations themselves in
 * Properties (AIM D-444); before, it was the button "AIM vrstvy" of the AIM ribbon, far from the only place it changes. View state of this viewer,
 * nothing is posted to the host; rules are managed in the platform.
 *
 * Lazy with the body of the group; the menu primitives come from the entry chunk by `ui` (docs/FORK_MAINTENANCE.md).
 */

import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from '@/i18n';
import { useAimDerivationsStore } from './aimDerivationsStore.js';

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

/** The menu stays open while eyes are switched, like a layer list. */
const keepOpen = (event: Event) => event.preventDefault();

export function DerivationsMenu({ ui }: { ui: DerivationsMenuUi }) {
  const { t } = useTranslation();
  const rules = useAimDerivationsStore((s) => s.layer?.rules);
  const on = useAimDerivationsStore((s) => s.relationsVisible);
  const hidden = useAimDerivationsStore((s) => s.hiddenRuleIds);
  const { toggleRelationsVisible, toggleRuleVisible } = useAimDerivationsStore.getState();
  return (
    <ui.Menu>
      <ui.Trigger asChild>
        <button type="button" className="ml-auto min-h-6 px-1 normal-case tracking-normal text-primary hover:underline" data-aim-relations-menu>{t('aimFork.relations.menu')}</button>
      </ui.Trigger>
      <ui.Content align="end" className="max-h-96 w-72 overflow-y-auto">
        <ui.CheckboxItem checked={on} onSelect={keepOpen} onCheckedChange={toggleRelationsVisible}>{t('aimFork.relations.show')}</ui.CheckboxItem>
        {rules && rules.length > 0 && (
          <>
            <ui.Separator />
            <ui.Label className="text-xs text-muted-foreground">{t('aimFork.relations.rules')}</ui.Label>
            {rules.map((rule) => (
              <ui.CheckboxItem key={rule.id} checked={!hidden.includes(rule.id)} disabled={!on} onSelect={keepOpen} onCheckedChange={() => toggleRuleVisible(rule.id)}
                className={rule.enabled ? undefined : 'opacity-60'}>
                <span className="flex min-w-0 flex-1 items-center gap-2" data-aim-rule={rule.id}>
                  <span className="min-w-0 flex-1 truncate" title={`${rule.name} (${rule.targetClasses.join(', ')})`}>{rule.name}</span>
                  <span className="shrink-0 font-mono text-2xs text-muted-foreground">{rule.count}</span>
                </span>
              </ui.CheckboxItem>
            ))}
          </>
        )}
      </ui.Content>
    </ui.Menu>
  );
}
