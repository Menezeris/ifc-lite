/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The bar of the wall editor (AIM D-303, D-321): tools, values of the chosen wall or opening, saving and its steps. */

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowUpDown, Check, Combine, DoorOpen, Loader2, MousePointer2, Minus, Ruler, SeparatorVertical, Trash2, Undo2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { applyDraft, discardWalls, dropOpening, dropWall, saveWalls, undoWalls, useRoomsEdit, type SaveProgress, type SaveStep, type WallNote, type WallTool } from './roomsEdit.js';
import { fillingOf, LEAF_WAYS, MIN_OPENING_M, OPENING_KINDS, setFilling, setOpeningKind, setOpeningWidth, shownOpenings, tagsOf, type LeafWay, type OpeningKind, type ShownOpening } from './wallOpenings.js';
import { changesOf, keptJoins, MAX_WALL_M, setThickness, unjoinAll, type WallDraft } from './wallPlan.js';

const NOTE_KEYS = {
  reading: 'aimFork.rooms.reading',
  unread: 'aimFork.rooms.unread',
  short: 'aimFork.rooms.short',
  wide: 'aimFork.rooms.wide',
  noWall: 'aimFork.rooms.noWall',
  many: 'aimFork.rooms.many',
  unsaved: 'aimFork.rooms.unsaved',
  restored: 'aimFork.rooms.restored',
} as const satisfies Record<NonNullable<WallNote>, string>;

export const TOOLS = [
  { tool: 'select', icon: MousePointer2, label: 'aimFork.rooms.move', hint: 'aimFork.rooms.moveHint' },
  { tool: 'wall', icon: Minus, label: 'aimFork.rooms.wall', hint: 'aimFork.rooms.wallHint' },
  { tool: 'line', icon: SeparatorVertical, label: 'aimFork.rooms.line', hint: 'aimFork.rooms.lineHint' },
  { tool: 'join', icon: Combine, label: 'aimFork.rooms.join', hint: 'aimFork.rooms.joinHint' },
  { tool: 'opening', icon: DoorOpen, label: 'aimFork.rooms.opening', hint: 'aimFork.rooms.openingHint' },
] as const satisfies readonly { tool: WallTool; icon: unknown; label: string; hint: string }[];

export const BUTTON = 'inline-flex h-7 items-center gap-1 rounded border border-zinc-300 bg-white px-2 text-xs text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-700';

/**
 * The label of a tool that has an icon. In a pane too narrow for all of them (Split) only the tool in use keeps its
 * label: the row scrolled sideways and hid "Otvor", "Kóty" and "Odstrániť" (audit 24 Dec). Outside a container it stays.
 */
const LABEL = '@max-5xl:sr-only';

const CM = 100;
const MM = 1000;
const KIND_KEYS = { door: 'aimFork.rooms.kindDoor', window: 'aimFork.rooms.kindWindow', opening: 'aimFork.rooms.kindOpening' } as const satisfies Record<OpeningKind, string>;

/** A number taken over on Enter or on leaving the field, so that half of it typed changes nothing. `onClear`: an emptied one. */
function NumberField({ value, min, onValue, onClear, usual, name = 'width' }: {
  value: number | null; min: number; onValue: (v: number) => void; onClear?: () => void; usual?: number; name?: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const take = () => {
    const v = Number(typed);
    if (typed === '') onClear?.();
    else if (typed !== null && v >= min && v !== value) onValue(v);
    setTyped(null);
  };
  return (
    <input
      type="number"
      min={min}
      step={10}
      className="h-7 w-20 rounded border border-zinc-300 bg-white px-1 text-right"
      value={typed ?? value ?? ''}
      placeholder={usual === undefined ? undefined : `~${usual}`}
      onChange={(e) => setTyped(e.target.value)}
      onBlur={take}
      onKeyDown={(e) => e.key === 'Enter' && take()}
      data-aim-opening-field={name}
    />
  );
}

const WAY_KEYS = { swing: 'aimFork.rooms.leafSwing', double: 'aimFork.rooms.leafDouble', sliding: 'aimFork.rooms.leafSliding' } as const satisfies Record<LeafWay, string>;
/** What the model takes where the drawing prints nothing (AIM: etl/openings.py OPENING_SIZE_M), mm. */
const USUAL = { door: { h: 2000, z: 0 }, window: { h: 1500, z: 900 }, opening: { h: 2000, z: 0 } } as const satisfies Record<OpeningKind, { h: number; z: number }>;
const TAGS_ID = 'aim-opening-tags';

/** The door or window in the chosen opening: its type, height, sill and how it opens. */
function FillingFields({ draft, hole }: { draft: WallDraft; hole: ShownOpening }) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState<string | null>(null);
  const { h, z, tag, leaf } = fillingOf(hole);
  const say = (change: Parameters<typeof setFilling>[2]) => applyDraft(setFilling(draft, hole.id, change));
  const takeTag = () => {
    if (typed !== null) say({ tag: typed.trim() || null });
    setTyped(null);
  };
  const mm = (v: number | undefined) => (v === undefined ? null : Math.round(v * MM));
  return (
    <>
      <label className="inline-flex items-center gap-1">
        {t('aimFork.rooms.openingHeight')}
        <NumberField name="height" value={mm(h)} min={MIN_OPENING_M * MM} usual={USUAL[hole.kind].h} onValue={(v) => say({ h: v / MM })} onClear={() => say({ h: null })} />
        mm
      </label>
      {hole.kind === 'window' ? (
        <label className="inline-flex items-center gap-1">
          {t('aimFork.rooms.openingSill')}
          <NumberField name="sill" value={mm(z)} min={0} usual={USUAL.window.z} onValue={(v) => say({ z: v / MM })} onClear={() => say({ z: null })} />
          mm
        </label>
      ) : null}
      {hole.kind === 'opening' ? null : (
        <label className="inline-flex items-center gap-1" title={t('aimFork.rooms.openingTagHint')}>
          {t('aimFork.rooms.openingTag')}
          <input
            type="text"
            maxLength={40}
            list={TAGS_ID}
            className="h-7 w-20 rounded border border-zinc-300 bg-white px-1"
            value={typed ?? tag ?? ''}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={takeTag}
            onKeyDown={(e) => e.key === 'Enter' && takeTag()}
            data-aim-opening-field="tag"
          />
          <datalist id={TAGS_ID}>{tagsOf(draft, hole.kind).map((code) => <option key={code} value={code} />)}</datalist>
        </label>
      )}
      {hole.kind === 'door' && hole.host ? (
        <>
          <select
            className="h-7 rounded border border-zinc-300 bg-white px-1"
            aria-label={t('aimFork.rooms.leaf')}
            title={t('aimFork.rooms.leaf')}
            value={leaf?.way ?? ''}
            onChange={(e) => {
              const way = LEAF_WAYS.find((w) => w === e.target.value);
              say({ leaf: way ? { hinge: 'a', side: 'left', ...leaf, way } : null });
            }}
            data-aim-opening-leaf-way
          >
            <option value="">{t('aimFork.rooms.leafDrawn')}</option>
            {LEAF_WAYS.map((way) => <option key={way} value={way}>{t(WAY_KEYS[way])}</option>)}
          </select>
          {leaf && leaf.way !== 'double' ? (
            <button type="button" className={BUTTON} title={t('aimFork.rooms.leafHinge')} aria-label={t('aimFork.rooms.leafHinge')} onClick={() => say({ leaf: { ...leaf, hinge: leaf.hinge === 'a' ? 'b' : 'a' } })} data-aim-opening-flip="hinge">
              <ArrowLeftRight className="size-3.5" aria-hidden />
            </button>
          ) : null}
          {leaf ? (
            <button type="button" className={BUTTON} title={t('aimFork.rooms.leafSide')} aria-label={t('aimFork.rooms.leafSide')} onClick={() => say({ leaf: { ...leaf, side: leaf.side === 'left' ? 'right' : 'left' } })} data-aim-opening-flip="side">
              <ArrowUpDown className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/** The fields of the door or window in the chosen opening, null when none is chosen (over the PDF only, D-321). */
export function ChosenFilling() {
  const edit = useRoomsEdit((s) => s.edit);
  const opening = useRoomsEdit((s) => s.opening);
  const hole = edit && opening ? shownOpenings(edit.draft).find((o) => o.id === opening) : null;
  return edit && hole ? <FillingFields key={hole.id} draft={edit.draft} hole={hole} /> : null;
}

/** What to do now, or what went wrong. */
export function WallSays({ idle }: { idle?: string }) {
  const { t } = useTranslation();
  const { edit, tool, note, error } = useRoomsEdit();
  let said = idle ?? '';
  if (edit) said = t(TOOLS.find((item) => item.tool === tool)!.hint);
  if (note) said = t(NOTE_KEYS[note]);
  return <output className={error ? 'text-red-700' : ''} title={error ?? said}>{error ?? said}</output>;
}

const STEPS = [
  { step: 'computing', label: 'aimFork.rooms.stepComputing' },
  { step: 'building', label: 'aimFork.rooms.stepBuilding' },
  { step: 'done', label: 'aimFork.rooms.stepDone' },
] as const satisfies readonly { step: SaveStep; label: string }[];

/** Seconds since `since`, counted again every second while shown. */
function useSeconds(since: number, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return Math.max(0, Math.round((now - since) / 1000));
}

/**
 * Samuel 23 Dec: after a save the real steps of the server (rooms computed, model built, model here) with the seconds
 * so far, and what may be done meanwhile: the job runs on the server, so looking around, another storey or another page
 * are fine; only the walls of this plan wait (AIM answers job_busy until the rooms are computed).
 */
export function SaveSteps({ progress }: { progress: SaveProgress }) {
  const { t } = useTranslation();
  const running = progress.step === 'computing' || progress.step === 'building';
  const seconds = useSeconds(progress.since, running);
  const at = progress.step === 'slow' ? -1 : STEPS.findIndex((item) => item.step === progress.step);
  return (
    <div
      className="flex flex-col items-center gap-1 text-xs text-zinc-700"
      data-aim-rooms-progress={progress.step}
      role="status"
    >
      <ol className="flex flex-wrap items-center justify-center gap-1.5">
        {STEPS.map((item, i) => {
          const state = progress.step === 'done' || i < at ? 'done' : i === at ? 'now' : 'next';
          return (
            <li
              key={item.step}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${state === 'done' ? 'bg-green-50 text-green-800' : state === 'now' ? 'bg-blue-50 font-semibold text-blue-800' : 'text-zinc-400'}`}
              data-aim-rooms-step={state}
            >
              {state === 'done' ? <Check className="size-3.5" aria-hidden /> : state === 'now' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <span aria-hidden>{i + 1}</span>}
              {t(item.label)}
              {state === 'now' ? ` ${t('aimFork.rooms.seconds', { count: seconds })}` : null}
            </li>
          );
        })}
      </ol>
      <span className="text-center">
        {t(progress.step === 'done' ? 'aimFork.rooms.stepsDone' : progress.step === 'slow' ? 'aimFork.rooms.stepsSlow' : 'aimFork.rooms.stepsMeanwhile')}
      </span>
    </div>
  );
}

/** The tools, the chosen wall or opening, Undo and Save: the same over the PDF and in 3D. */
/**
 * Undo, save and cancel. Samuel 24 Dec: in a narrow split pane the bar scrolled and Save was out of reach, so over the PDF
 * they stand on their own at the right end of the row (`actions={false}` on WallTools there).
 */
export function WallActions({ builtAt = null }: { builtAt?: string | null }) {
  const { t } = useTranslation();
  const { edit, busy } = useRoomsEdit();
  const changed = useMemo(() => (edit ? changesOf(edit.draft).length : 0), [edit]);
  if (!edit) return null;
  return (
    <>
      <button type="button" className={BUTTON} disabled={edit.past.length === 0 || busy} onClick={undoWalls} data-aim-walls-undo>
        <Undo2 className="size-3.5" aria-hidden />
        {t('aimFork.rooms.undo')}
      </button>
      <button
        type="button"
        className={`${BUTTON} border-blue-600 bg-blue-600 text-white hover:bg-blue-700`}
        disabled={changed === 0 || busy}
        onClick={() => void saveWalls(builtAt)}
        data-aim-walls-save
      >
        {t('aimFork.rooms.save', { count: changed })}
      </button>
      <button type="button" className={BUTTON} disabled={busy} onClick={discardWalls} data-aim-walls-cancel>
        {t('aimFork.rooms.cancel')}
      </button>
    </>
  );
}

export function WallTools({ builtAt = null, actions = true }: { builtAt?: string | null; actions?: boolean }) {
  const { t } = useTranslation();
  const { edit, tool, selected, opening, openingKind, thickness, busy, dims } = useRoomsEdit();
  const wall = edit?.draft.walls.find((w) => w.key === selected) ?? null;
  const hole = edit && opening ? (shownOpenings(edit.draft).find((o) => o.id === opening) ?? null) : null;
  if (!edit) return null;
  // the field belongs to the chosen wall, else to the next one drawn; a boundary has no thickness
  const thick = wall ? !wall.line : tool === 'wall';
  const setThick = (cm: number) => {
    const m = cm / CM;
    if (!(m > 0) || m > MAX_WALL_M) return;
    if (wall) applyDraft(setThickness(edit.draft, wall.key, m));
    else useRoomsEdit.setState({ thickness: m });
  };
  return (
    <>
      {TOOLS.map(({ tool: item, icon: Icon, label, hint }) => (
        <button
          key={item}
          type="button"
          className={BUTTON}
          aria-pressed={tool === item}
          title={t(hint)}
          onClick={() => useRoomsEdit.setState({ tool: item, selected: null, opening: null, note: null })}
          data-aim-wall-tool={item}
        >
          <Icon className="size-3.5" aria-hidden />
          <span className={tool === item ? '' : LABEL}>{t(label)}</span>
        </button>
      ))}
      {thick ? (
        <label className="inline-flex items-center gap-1">
          {t('aimFork.rooms.thickness')}
          <input
            type="number"
            min={1}
            max={MAX_WALL_M * CM}
            className="h-7 w-16 rounded border border-zinc-300 bg-white px-1 text-right"
            value={Math.round((wall?.t ?? thickness) * CM)}
            onChange={(e) => setThick(e.target.valueAsNumber)}
            data-aim-wall-thickness
          />
          cm
        </label>
      ) : null}
      {hole || tool === 'opening' ? (
        <select
          className="h-7 rounded border border-zinc-300 bg-white px-1"
          aria-label={t('aimFork.rooms.openingKind')}
          value={hole?.kind ?? openingKind}
          onChange={(e) => {
            const kind = e.target.value as OpeningKind;
            useRoomsEdit.setState({ openingKind: kind });
            if (hole) applyDraft(setOpeningKind(edit.draft, hole.id, kind));
          }}
          data-aim-opening-kind
        >
          {OPENING_KINDS.map((kind) => <option key={kind} value={kind}>{t(KIND_KEYS[kind])}</option>)}
        </select>
      ) : null}
      {hole?.host ? (
        <label className="inline-flex items-center gap-1">
          {t('aimFork.rooms.openingWidth')}
          <NumberField value={Math.round(hole.w * MM)} min={MIN_OPENING_M * MM} onValue={(mm) => applyDraft(setOpeningWidth(edit.draft, hole.id, mm / MM))} />
          mm
        </label>
      ) : null}
      {tool === 'join' && keptJoins(edit.draft).length > 0 ? (
        // Samuel 23 Dec: a saved join that went wrong is taken back here; the rooms are computed again on save
        <button type="button" className={BUTTON} disabled={busy} onClick={() => applyDraft(unjoinAll(edit.draft))} data-aim-walls-unjoin>
          {t('aimFork.rooms.unjoin', { count: keptJoins(edit.draft).length })}
        </button>
      ) : null}
      <button
        type="button"
        className={`${BUTTON} ${dims ? 'border-blue-600 text-blue-700' : ''}`}
        aria-pressed={dims}
        title={t('aimFork.rooms.dims')}
        onClick={() => useRoomsEdit.setState({ dims: !dims })}
        data-aim-walls-dims
      >
        <Ruler className="size-3.5" aria-hidden />
        <span className={LABEL}>{t('aimFork.rooms.dims')}</span>
      </button>
      <button type="button" className={BUTTON} disabled={!wall && !hole} title={t('aimFork.rooms.remove')} onClick={() => (hole ? dropOpening(hole.id) : wall && dropWall(wall.key))} data-aim-wall-remove>
        <Trash2 className="size-3.5" aria-hidden />
        <span className={LABEL}>{t('aimFork.rooms.remove')}</span>
      </button>
      {actions ? <WallActions builtAt={builtAt} /> : null}
    </>
  );
}
