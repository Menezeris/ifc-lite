/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Records tab of the properties panel (AIM D-278), mounted by AIM-FORK lines in PropertiesPanel.tsx, only inside
 * the AIM host. Properties say what the element is (model data); Records say what is known about it and pinned to
 * it: photos, 360 and site notes (D-131, D-272) and every document. The IFC documents of the file move here from
 * the Properties tab (one link row stays there); AIM documents with their path (direct or inherited through type,
 * zone, storey or group) come from AIM_PANEL_DATA like "Len pre výber" in the Documents panel. A document known to
 * both shows once (aimRecordDocs.ts, Samuel 16 Dec): the row only names it, its detail gives the IFC facts (the
 * IfcRel that links it, what it is inherited through, Identification, Name, Location...).
 *
 * A photo click selects its pin (shown even while the pins are off) and asks the host to open the note, the same
 * CAPTURE_PIN_CLICK as a click on the pin. Grouping and filters are pure functions in aimRecords.ts.
 */

import { useMemo, useState, type ReactNode } from 'react';
import { Camera, ChevronDown, FileText, Images, Orbit } from 'lucide-react';
import type { DocumentInfo } from '@ifc-lite/parser';
import { TabsContent, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useViewerStore, type ViewerDocument } from '@/store';
import { postAimNavigate, useAimPanelStore } from './aimPanelStore';
import { useCapturePinsStore } from './capturePinsStore';
import { sendQuickRecord, sendRecordsGallery, sendRegisterAction, useAimHostActions } from './aimHostActions';
import { selectionDocuments, type CaptureMediaWire } from './documentsQuery';
import { RECORDS_FILTER_FROM, recordsPhotos, type RecordsKind } from './aimRecords';
import { recordDocuments, type RecordDocumentRow } from './aimRecordDocs';
import {
  EXPRESS_DESCRIPTION_ATTRIBUTE,
  EXPRESS_IDENTIFICATION_ATTRIBUTE,
  EXPRESS_INTENDED_USE_ATTRIBUTE,
  EXPRESS_LOCATION_ATTRIBUTE,
  EXPRESS_NAME_ATTRIBUTE,
  EXPRESS_PURPOSE_ATTRIBUTE,
  EXPRESS_REVISION_ATTRIBUTE,
} from '@/components/viewer/properties/express-labels';

/** The tab exists only inside the AIM host; standalone ifc-lite keeps its documents under Properties. */
export function useAimRecordsTab(): boolean {
  return useAimPanelStore((s) => s.embedded);
}

/** The selection's documents, one row each (AIM entries with their IFC reference merged in). */
function useRecordDocuments(ifcDocs: readonly DocumentInfo[]) {
  const panel = useAimPanelStore((s) => s.panel);
  const docs = useViewerStore((s) => s.viewerDocuments);
  const data = panel.status === 'ready' ? panel.data : null;
  return useMemo(
    () => recordDocuments(data ? selectionDocuments(data.documents, docs, '') : [], ifcDocs, docs.values()),
    [data, docs, ifcDocs],
  );
}

export function AimRecordsTrigger({ ifcDocs }: { ifcDocs: readonly DocumentInfo[] }) {
  const { t } = useTranslation();
  const embedded = useAimRecordsTab();
  const panel = useAimPanelStore((s) => s.panel);
  const rows = useRecordDocuments(ifcDocs);
  const count = (panel.status === 'ready' ? panel.data.captureMedia?.length ?? 0 : 0) + rows.length;
  if (!embedded) return null;
  return (
    <TabsTrigger value="records" title={t('aimFork.records.tabTitle')} className="properties-tab-trigger flex-1 min-w-0 text-xs">
      <Images className="h-3 w-3 shrink-0 panel-compact-icon" />
      <span className="panel-compact-text">{t('aimFork.records.tab')}</span>
      {count > 0 && <span className="ml-1 rounded bg-muted px-1 text-2xs leading-tight text-muted-foreground">{count}</span>}
    </TabsTrigger>
  );
}

/** One row in the Properties tab where the IFC documents were: they now live in Records. */
export function AimRecordsLink({ count }: { count: number }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => useViewerStore.getState().setPropertiesActiveTab('records')}
      className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-xs text-muted-foreground hover:text-foreground"
    >
      <FileText className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate underline-offset-2 hover:underline">{t('aimFork.records.moved', { count })}</span>
    </button>
  );
}

export function AimRecordsContent({ ifcDocs }: { ifcDocs: readonly DocumentInfo[] }) {
  const embedded = useAimRecordsTab();
  if (!embedded) return null;
  return (
    <TabsContent value="records" className="m-0 p-0 overflow-hidden" data-aim-records>
      <RecordsBody ifcDocs={ifcDocs} />
    </TabsContent>
  );
}

function RecordsBody({ ifcDocs }: { ifcDocs: readonly DocumentInfo[] }) {
  const { t } = useTranslation();
  const panel = useAimPanelStore((s) => s.panel);
  const hostOrigin = useAimPanelStore((s) => s.parentOrigin);
  const [kind, setKind] = useState<RecordsKind>('all');
  const data = panel.status === 'ready' ? panel.data : null;
  const photos = useMemo(() => recordsPhotos(data?.captureMedia, kind, hostOrigin), [data, kind, hostOrigin]);
  const rows = useRecordDocuments(ifcDocs);
  // Inside the shell the gallery is the register's notes view bound to this element (D-285); else the room gallery.
  const shellGallery = useAimHostActions((s) => s.recordsGallery);
  const roomGallery = data?.captureMedia?.[0]?.href;
  const openGallery = shellGallery ? () => sendRecordsGallery() : roomGallery ? () => postAimNavigate(roomGallery) : null;
  const empty = photos.total === 0 && rows.length === 0;
  // D-291 point 15: every file of the element lives in the register's Files part (one home); the link opens it.
  const registerFiles = useAimHostActions((s) => s.register.includes('register_files'));

  // AIM D-404: a record of this element is written where its records are read.
  const quickRecord = useAimHostActions((s) => s.quickRecord);

  return (
    <div className="flex flex-col gap-1 pb-3">
      {quickRecord && (
        <button
          type="button"
          onClick={() => sendQuickRecord()}
          title={t('aimFork.quickRecord.hint')}
          className="mx-3 mt-2 flex min-h-8 items-center justify-center gap-1.5 rounded border border-primary px-2 text-xs font-medium text-primary hover:bg-primary/10 pointer-coarse:min-h-11"
          data-aim-quick-record
        >
          <Camera className="size-3.5" aria-hidden />
          {t('aimFork.quickRecord.label')}
        </button>
      )}
      {panel.status === 'loading' && <Hint>{t('aimFork.records.loading')}</Hint>}
      {panel.status === 'empty' && rows.length === 0 && <Hint>{t('aimFork.records.notInAim')}</Hint>}
      {panel.status === 'ready' && empty && <Hint>{t('aimFork.records.empty')}</Hint>}

      {photos.total > 0 && (
        <section data-aim-records-photos>
          <Heading
            label={t('aimFork.records.photos')}
            count={photos.total}
            action={openGallery ? (
              <button type="button" onClick={openGallery} title={t(shellGallery ? 'aimFork.records.shellGalleryTitle' : 'aimFork.records.galleryTitle')} className="text-2xs text-primary hover:underline">
                {t(shellGallery ? 'aimFork.records.shellGallery' : 'aimFork.records.gallery')}
              </button>
            ) : null}
          />
          {photos.total > RECORDS_FILTER_FROM && photos.kinds.length > 1 && (
            <div className="flex flex-wrap gap-1 px-3 pb-1" role="group" aria-label={t('aimFork.records.photos')}>
              {[{ code: 'all', label: t('aimFork.records.all'), count: photos.total }, ...photos.kinds].map((k) => (
                <button
                  key={k.code}
                  type="button"
                  aria-pressed={kind === k.code}
                  onClick={() => setKind(k.code)}
                  className={cn('h-5 rounded border px-1.5 text-2xs', kind === k.code ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground')}
                >
                  {k.label} · {k.count}
                </button>
              ))}
            </div>
          )}
          {photos.own.length > 0 && <PhotoGrid label={t('aimFork.records.own')} items={photos.own} />}
          {photos.elements.length > 0 && <PhotoGrid label={t('aimFork.records.elements')} items={photos.elements} />}
          {photos.room.length > 0 && <PhotoGrid label={photos.room[0].via ?? t('aimFork.records.room')} items={photos.room} />}
        </section>
      )}

      {rows.length > 0 && (
        <section data-aim-records-documents>
          <Heading
            label={t('aimFork.records.documents')}
            count={rows.length}
            action={registerFiles ? (
              <button type="button" onClick={() => sendRegisterAction('register_files')} title={t('aimFork.register.filesHint')} className="text-2xs text-primary hover:underline">
                {t('aimFork.register.allInRegister')}
              </button>
            ) : null}
          />
          {rows.map((row) => <DocumentRow key={row.key} row={row} />)}
        </section>
      )}
    </div>
  );
}

function PhotoGrid({ label, items }: { label: string; items: CaptureMediaWire[] }) {
  return (
    <div className="px-3 pb-1.5">
      <div className="truncate pb-1 text-2xs text-muted-foreground" title={label}>{label}</div>
      <div className="grid grid-cols-3 gap-1">
        {items.map((item) => <PhotoTile key={item.id} item={item} />)}
      </div>
    </div>
  );
}

function PhotoTile({ item }: { item: CaptureMediaWire }) {
  const { t } = useTranslation();
  // A thumbnail that does not load (no session on the viewer origin, a file gone) shows the icon, not a broken image.
  const [broken, setBroken] = useState(false);
  const pano = item.kind === 'PANO360';
  const open = () => {
    if (item.captureId) useCapturePinsStore.getState().clickPin(item.captureId);
    else postAimNavigate(item.href);
  };
  return (
    <button
      type="button"
      onClick={open}
      title={t('aimFork.records.openPhoto', { name: item.name })}
      className="group flex min-w-0 flex-col overflow-hidden rounded border text-left hover:border-primary"
    >
      <span className="relative flex aspect-square w-full items-center justify-center bg-muted">
        {item.thumbUrl && !broken ? (
          <img src={item.thumbUrl} alt="" loading="lazy" className="size-full object-cover" onError={() => setBroken(true)} />
        ) : (
          <Camera className="size-5 text-muted-foreground" aria-hidden />
        )}
        {pano && (
          <span className="absolute right-0.5 top-0.5 flex items-center gap-0.5 rounded bg-background/80 px-0.5 text-2xs leading-none">
            <Orbit className="size-2.5" aria-hidden />360
          </span>
        )}
      </span>
      <span className="truncate px-1 py-0.5 text-2xs">{item.capturedAt ?? item.name}</span>
    </button>
  );
}

function Heading({ label, count, action }: { label: string; count: number; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3 pb-1 pt-2">
      <span className="min-w-0 flex-1 truncate text-2xs font-bold uppercase tracking-wider text-muted-foreground">
        {label} · {count}
      </span>
      {action}
    </div>
  );
}

/** One document: the name opens it, the chevron shows its IFC facts and how the element reaches it. */
function DocumentRow({ row }: { row: RecordDocumentRow<ViewerDocument, DocumentInfo> }) {
  const { t } = useTranslation();
  const openDocument = useViewerStore((s) => s.openDocument);
  const [open, setOpen] = useState(false);
  const href = row.aim?.href;
  const openIt = row.doc ? () => openDocument(row.doc!.id, { page: row.page }) : href ? () => postAimNavigate(href) : null;
  const { ifc, aim } = row;
  const inherited = aim?.aim === true;
  const sources = [ifc && t('aimFork.records.sourceIfc'), aim && t('aimFork.records.sourceAim')].filter(Boolean).join(', ');
  return (
    <div data-aim-record-document={row.key}>
      <div className="flex min-w-0 items-center gap-1.5 px-3 py-1 hover:bg-muted/60">
        <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <button
          type="button"
          onClick={openIt ?? (() => setOpen((v) => !v))}
          title={row.name}
          className="min-w-0 flex-1 truncate text-left text-xs"
        >
          {row.name}
          {row.page && <span className="ml-1.5 text-2xs text-muted-foreground">s. {row.page}</span>}
        </button>
        <button
          type="button"
          aria-expanded={open}
          aria-label={t('aimFork.records.detail')}
          title={t('aimFork.records.detail')}
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
        >
          <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </div>
      {open && (
        <dl className="pb-1 pl-8 pr-3 text-2xs" data-aim-record-detail>
          <Fact label={t('aimFork.records.detailRelation')} value={inherited ? `IfcRelAssociatesDocument (${t('aimFork.records.detailOnParent')})` : 'IfcRelAssociatesDocument'} />
          {inherited && aim?.via && <Fact label={t('aimFork.records.detailVia')} value={aim.via.replace(/^cez\s+/i, '')} />}
          {ifc?.type && <Fact label={t('aimFork.records.detailEntity')} value={ifc.expressId ? `${ifc.type} #${ifc.expressId}` : ifc.type} />}
          {ifc?.identification && <Fact label={EXPRESS_IDENTIFICATION_ATTRIBUTE} value={ifc.identification} />}
          {ifc?.name && <Fact label={EXPRESS_NAME_ATTRIBUTE} value={ifc.name} />}
          {ifc?.description && <Fact label={EXPRESS_DESCRIPTION_ATTRIBUTE} value={ifc.description} />}
          {ifc?.location && <Fact label={EXPRESS_LOCATION_ATTRIBUTE} value={ifc.location} />}
          {ifc?.purpose && <Fact label={EXPRESS_PURPOSE_ATTRIBUTE} value={ifc.purpose} />}
          {ifc?.intendedUse && <Fact label={EXPRESS_INTENDED_USE_ATTRIBUTE} value={ifc.intendedUse} />}
          {ifc?.revision && <Fact label={EXPRESS_REVISION_ATTRIBUTE} value={ifc.revision} />}
          <Fact label={t('aimFork.records.detailSource')} value={sources} />
        </dl>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 gap-2 py-0.5">
      <dt className="w-24 shrink-0 truncate text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 break-words" title={value}>{value}</dd>
    </div>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return <div className="px-3 py-6 text-center text-2xs text-muted-foreground">{children}</div>;
}
