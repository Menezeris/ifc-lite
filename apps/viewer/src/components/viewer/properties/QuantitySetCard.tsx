/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Quantity set display component for IFC element quantities.
 */

import { Fragment } from 'react'; // AIM-FORK (D-185 UI detail row)
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { QuantitySet } from './encodingUtils';
import type { ProjectUnits } from '@ifc-lite/parser';
import { setDisplayName } from './setDisplayName';
import { useTranslation, type TranslationKey } from '@/i18n';
import { formatLocaleNumber } from '@/i18n/intlFormat';
import { PropertySearchHighlight } from './PropertySearchHighlight';
import { usePersistentDisclosure } from './usePersistentDisclosure';
import { quantityDisplayValue } from './propertyDisplayValue';
// >>> AIM-FORK: D-185 UI, fajočka overenia výmer (docs/FORK_MAINTENANCE.md)
import { AimQtoVerifyBadge, AimQtoVerifyDetail } from '@/aim/AimQtoVerify';
// <<< AIM-FORK
import { INSPECTOR_ROWS, INSPECTOR_SECTION, InspectorRow, InspectorSectionTrigger } from './inspector-ui';
import { QuantitySetSourceBadge, type QuantityEntityRef } from './edited-quantities';

/** The Quantities tab's switch sits above these cards. */
export { EditedQuantitiesSwitch } from './edited-quantities';

/** Maps quantity type to friendly name for tooltip */
const QUANTITY_TYPE_KEYS: Record<number, TranslationKey> = {
  0: 'properties.quantitySet.type.length',
  1: 'properties.quantitySet.type.area',
  2: 'properties.quantitySet.type.volume',
  3: 'properties.quantitySet.type.count',
  4: 'properties.quantitySet.type.weight',
  5: 'properties.quantitySet.type.time',
};

export interface QuantitySetCardProps {
  qset: QuantitySet;
  projectUnits: ProjectUnits;
  projectUnitsAvailable?: boolean;
  /** Per-unit-type display-unit overrides (issue #1573 proposal 2). See
   *  `PropertySetCardProps.unitDisplayOverrides`. */
  unitDisplayOverrides?: Record<string, string>;
  searchQuery?: string;
  // >>> AIM-FORK: D-185 UI, overenie len pri výmerach výskytu
  aimVerify?: boolean;
  // <<< AIM-FORK
  /** The element the set is on, when it is the selection's own: its card then says when the set was updated from edited geometry. */
  entity?: QuantityEntityRef | null;
}

// AIM-FORK (D-185 UI): next 1 line, prop aimVerify
export function QuantitySetCard({ qset, projectUnits, projectUnitsAvailable = true, unitDisplayOverrides, searchQuery, entity, aimVerify }: QuantitySetCardProps) {
  const { t, locale } = useTranslation();
  const [open, setOpen] = usePersistentDisclosure(`qset:${qset.name}`);
  return (
    <Collapsible open={open || !!searchQuery} onOpenChange={searchQuery ? undefined : setOpen} className={INSPECTOR_SECTION}>
      <InspectorSectionTrigger
        title={<PropertySearchHighlight text={setDisplayName(qset.name, t('properties.quantitySet.unnamed'))} query={searchQuery} />}
        count={formatLocaleNumber(locale, qset.quantities.length)}
        trailing={entity ? <QuantitySetSourceBadge entity={entity} qset={qset} /> : undefined}
      />
      <CollapsibleContent>
        <div className={INSPECTOR_ROWS}>
          {qset.quantities.map((q, index: number) => {
            // Names render VERBATIM: the parse path already decoded them
            // (see the note on `parsePropertyValue`), and decoding a second
            // time collapses `\\` twice.
            const typeKey = QUANTITY_TYPE_KEYS[q.type];
            const display = quantityDisplayValue(q, projectUnits, unitDisplayOverrides ?? {}, locale, projectUnitsAvailable);
            const nameNode = typeKey ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="min-w-0 truncate cursor-help text-muted-foreground" title={q.name}>
                    <PropertySearchHighlight text={q.name} query={searchQuery} />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-2xs">
                  {/* TooltipContent uses the neutral popover surface (#4767);
                      secondary text uses its semantic muted token instead
                      of a hardcoded primary-foreground opacity tier. */}
                  <span className="text-muted-foreground">{t(typeKey)}</span>
                </TooltipContent>
              </Tooltip>
            ) : <span className="min-w-0 truncate text-muted-foreground" title={q.name}><PropertySearchHighlight text={q.name} query={searchQuery} /></span>;
            // >>> AIM-FORK: D-185 UI, tick beside the value; the verification detail is its own full-width row under the
            // quantity (15 Dec: inside the name cell it shared the row with the value, the tick and the copy button,
            // which were drawn over its text)
            return (
              <Fragment key={`${q.name}-${index}`}>
                <InspectorRow label={q.name} labelCell={nameNode} value={display} mono className="hover:bg-muted/50">
                  {aimVerify && <AimQtoVerifyBadge qset={qset.name} quantity={q.name} />}
                  <PropertySearchHighlight text={display} query={searchQuery} />
                </InspectorRow>
                {aimVerify && <div className="px-3 pb-1.5 empty:hidden"><AimQtoVerifyDetail qset={qset.name} quantity={q.name} /></div>}
              </Fragment>
            // <<< AIM-FORK
            );
          })}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
