/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileStem, libraryDocumentFor, type LinkableDocument } from './docReferenceLink';

const vent: LinkableDocument = {
  id: 'c9eb', url: 'https://x.supabase.co/storage/v1/object/public/documents/OCB/vetranie.pdf',
  meta: { 'Identifikácia': 'OCB_SO01_TZB_TP-003_NUTENE-VETRANIE', Druh: 'CA Výpočty' },
};
const plan: LinkableDocument = {
  id: '7fed', url: 'https://x.supabase.co/storage/v1/object/public/documents/OCB/OCB_SO01_ASR_D-1-1-03_PODORYS-3NP.pdf',
};
const local: LinkableDocument = { id: 'local:a.pdf:1', url: 'blob:http://localhost/1' };

describe('fileStem', () => {
  it('drops folders, extension and query', () => {
    assert.equal(fileStem('../Dokumentacia/OCB_SO01_TZB_TP-003_NUTENE-VETRANIE.pdf'), 'ocb_so01_tzb_tp-003_nutene-vetranie');
    assert.equal(fileStem('C:\\Projekt\\Výkresy\\Pôdorys 1NP.PDF?x=1'), 'podorys 1np');
    assert.equal(fileStem('https://h/a/b%20c.pdf#page=2'), 'b c');
  });
  it('keeps a raw % and returns empty for a bare folder', () => {
    assert.equal(fileStem('../100%.pdf'), '100%');
    assert.equal(fileStem('../'), '');
  });
});

describe('libraryDocumentFor', () => {
  const library = [vent, plan, local];

  it('matches the Identification to the library Identifikácia', () => {
    assert.equal(libraryDocumentFor({ identification: 'ocb_so01_tzb_tp-003_nutene-vetranie' }, library), vent);
  });

  it('falls back to the file name of a relative Location', () => {
    assert.equal(libraryDocumentFor({ identification: 'other', location: '../Dokumentacia/OCB_SO01_TZB_TP-003_NUTENE-VETRANIE.pdf' }, library), vent);
    assert.equal(libraryDocumentFor({ location: '..\\Dokumentacia\\OCB_SO01_ASR_D-1-1-03_PODORYS-3NP.pdf' }, library), plan);
  });

  it('leaves web locations, unknown files and an empty library alone', () => {
    assert.equal(libraryDocumentFor({ location: 'https://h/OCB_SO01_ASR_D-1-1-03_PODORYS-3NP.pdf' }, library), null);
    assert.equal(libraryDocumentFor({ identification: 'X', location: '../nic.pdf' }, library), null);
    assert.equal(libraryDocumentFor({ identification: 'OCB_SO01_TZB_TP-003_NUTENE-VETRANIE' }, []), null);
  });

  it('opens the library copy for an address of the host files (AIM D-304)', () => {
    const issued = { ...plan, url: 'https://aim.example/aim/api/files/f1-x/documents/OCB/OCB_SO01_ASR_D-1-1-03_PODORYS-3NP.pdf' };
    const old = 'https://x.supabase.co/storage/v1/object/public/documents/OCB/OCB_SO01_ASR_D-1-1-03_PODORYS-3NP.pdf';
    assert.equal(libraryDocumentFor({ location: old }, [vent, issued]), issued);
    assert.equal(libraryDocumentFor({ location: 'https://aim.example/aim/api/projects/p1/documents/7fed/file' }, [vent, issued]), issued);
    assert.equal(libraryDocumentFor({ location: 'https://aim.example/aim/api/projects/p1/documents/none/file' }, [vent, issued]), null);
  });

  it('never matches a local blob by its URL', () => {
    assert.equal(libraryDocumentFor({ location: '../1.pdf' }, library), null);
  });

  it('opens nothing when two documents fit', () => {
    const twin = { ...vent, id: 'twin' };
    assert.equal(libraryDocumentFor({ identification: 'OCB_SO01_TZB_TP-003_NUTENE-VETRANIE' }, [vent, twin]), null);
  });
});
