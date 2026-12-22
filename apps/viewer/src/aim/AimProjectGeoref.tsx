/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Form of the project's coordinate system in the viewer (AIM D-303, step 1); see AimGeoreferencingPanel.tsx. */

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { MapConversion, ProjectedCRS } from '@ifc-lite/parser';
import type { CoordinateInfo } from '@ifc-lite/geometry';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { parseLocaleNumber, useTranslation, type TranslationKey } from '@/i18n';
import { formatLocaleNumber } from '@/i18n/intlFormat';
import { AimMapSection, type PickedPosition } from './AimMapSection';
import { georefProblem, loadGeoref, saveGeoref, type GeorefOrigin, type GeorefState, type GeorefValues } from './passportSetup.js';

type NumberField = 'orthogonal_height' | 'eastings' | 'northings' | 'rotation_deg';

const NUMBERS: { key: NumberField; label: TranslationKey; digits: number }[] = [
  { key: 'orthogonal_height', label: 'aimFork.setup.zeroHeight', digits: 3 },
  { key: 'eastings', label: 'aimFork.setup.eastings', digits: 3 },
  { key: 'northings', label: 'aimFork.setup.northings', digits: 3 },
  { key: 'rotation_deg', label: 'aimFork.setup.rotation', digits: 6 },
];
const ORIGIN: Record<GeorefOrigin, TranslationKey> = {
  stored: 'aimFork.setup.originStored',
  drawing: 'aimFork.setup.originDrawing',
  none: 'aimFork.setup.originNone',
};
const PROBLEM: Record<NonNullable<ReturnType<typeof georefProblem>>, TranslationKey> = {
  crs: 'aimFork.setup.needCrs',
  height: 'aimFork.setup.needHeight',
  position: 'aimFork.setup.needBoth',
};
const RADIANS = Math.PI / 180;

interface Draft {
  crs: string;
  vertical_datum: string;
  numbers: Record<NumberField, string>;
}

interface Props {
  modelId?: string;
  coordinateInfo?: CoordinateInfo;
  lengthUnitScale?: number;
  fallback: ReactNode;
}

export default function AimProjectGeoref({ modelId, coordinateInfo, lengthUnitScale, fallback }: Props) {
  const { t, locale } = useTranslation();
  const [state, setState] = useState<GeorefState | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const show = (s: GeorefState) => {
    const text = (v: number | null, digits: number) => (v === null ? '' : formatLocaleNumber(locale, v, { maximumFractionDigits: digits }));
    setState(s);
    setDraft({
      crs: s.crs,
      vertical_datum: s.vertical_datum ?? '',
      numbers: Object.fromEntries(NUMBERS.map((f) => [f.key, text(s[f.key], f.digits)])) as Draft['numbers'],
    });
  };
  useEffect(() => {
    let live = true;
    loadGeoref().then((s) => { if (live) show(s); }).catch((err) => {
      console.warn('[aim setup] coordinate system failed', err);
      if (live) setFailed(true);
    });
    return () => { live = false; };
    // The values load once per opened panel; a change of language must not drop what the person typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const values = useMemo((): GeorefValues | null => {
    if (!draft) return null;
    const read = (key: NumberField) => parseLocaleNumber(locale, draft.numbers[key]);
    return {
      crs: draft.crs, vertical_datum: draft.vertical_datum.trim() || null, orthogonal_height: read('orthogonal_height'),
      eastings: read('eastings'), northings: read('northings'), rotation_deg: read('rotation_deg') ?? 0,
    };
  }, [draft, locale]);
  /** Text that is not a number must not be saved as "missing". */
  const badNumber = !!draft && NUMBERS.some((f) => draft.numbers[f.key].trim() !== '' && parseLocaleNumber(locale, draft.numbers[f.key]) === null);

  const map = useMemo(() => {
    if (!values?.crs) return null;
    const conversion = values.eastings === null || values.northings === null ? undefined : {
      eastings: values.eastings, northings: values.northings, orthogonalHeight: values.orthogonal_height ?? 0,
      xAxisAbscissa: Math.cos(values.rotation_deg * RADIANS), xAxisOrdinate: Math.sin(values.rotation_deg * RADIANS), scale: 1,
    };
    return {
      crs: { name: values.crs, mapUnit: 'METRE', mapUnitScale: 1, ...(values.vertical_datum ? { verticalDatum: values.vertical_datum } : {}) } as ProjectedCRS,
      conversion: conversion as MapConversion | undefined,
    };
  }, [values]);

  // A reader, or a host that does not know the request: the file's own values stay visible.
  if (failed) return fallback;
  if (!state || !draft || !values) return <p className="px-3 py-1.5 text-xs text-muted-foreground">{t('aimFork.setup.loading')}</p>;

  const change = (next: Partial<Draft>) => {
    setDraft({ ...draft, ...next });
    setSaved(false);
    setError(null);
  };
  const pick = (p: PickedPosition) => change({
    numbers: {
      ...draft.numbers,
      eastings: formatLocaleNumber(locale, p.easting, { maximumFractionDigits: 3 }),
      northings: formatLocaleNumber(locale, p.northing, { maximumFractionDigits: 3 }),
    },
  });
  const problem = georefProblem(values);
  const problemKey = badNumber ? 'aimFork.setup.needNumber' as const : problem ? PROBLEM[problem] : null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || problemKey) return;
    setBusy(true);
    setError(null);
    try {
      show(await saveGeoref(values));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const systems = draft.crs && !state.supported.includes(draft.crs) ? [draft.crs, ...state.supported] : state.supported;

  return (
    <form onSubmit={submit} className="space-y-2 px-3 py-2" data-aim-project-georef>
      <p className="text-xs font-semibold">{t('aimFork.setup.georefTitle')}</p>
      <p className="text-xs text-muted-foreground">{t(ORIGIN[state.origin])}</p>
      <Field label={t('aimFork.setup.crs')}>
        <select className="h-7 w-full rounded border border-input bg-background px-1.5 text-xs" value={draft.crs} onChange={(e) => change({ crs: e.target.value })}>
          <option value="">{t('aimFork.setup.choose')}</option>
          {systems.map((s) => <option key={s} value={s}>{s === 'EPSG:5514' ? 'S-JTSK (EPSG:5514)' : s}</option>)}
        </select>
      </Field>
      <Field label={t('aimFork.setup.verticalDatum')}>
        <Input className="h-7 text-xs" value={draft.vertical_datum} maxLength={40} onChange={(e) => change({ vertical_datum: e.target.value })} />
      </Field>
      {NUMBERS.map((f) => (
        <Field key={f.key} label={t(f.label)}>
          <Input
            className="h-7 text-xs tabular-nums" inputMode="decimal" value={draft.numbers[f.key]}
            onChange={(e) => change({ numbers: { ...draft.numbers, [f.key]: e.target.value } })}
          />
        </Field>
      ))}
      {values.eastings === null && values.northings === null && <p className="text-xs text-muted-foreground">{t('aimFork.setup.positionLater')}</p>}
      {map && (
        <AimMapSection
          modelId={modelId} mapConversion={map.conversion} projectedCRS={map.crs} coordinateInfo={coordinateInfo}
          geometryResult={null} instancedModelRange={null} lengthUnitScale={lengthUnitScale} editable onApplyPosition={pick}
        />
      )}
      {problemKey && <p className="text-xs text-warn">{t(problemKey)}</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" className="h-7 text-xs" disabled={busy || problemKey !== null}>{t('aimFork.setup.saveProject')}</Button>
        {saved && <span role="status" className="text-xs text-muted-foreground">{t('aimFork.setup.savedProject')}</span>}
      </div>
      <p className="text-xs text-muted-foreground">{t('aimFork.setup.allModels')}</p>
    </form>
  );
}
