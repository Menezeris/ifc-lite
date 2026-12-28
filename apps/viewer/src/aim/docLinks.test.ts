/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptsDocLinksEvent,
  handleDocLinksMessage,
  isDocLinksMessage,
  linkTitle,
  MAX_MEMBERS,
  MAX_TARGETS,
  normalizeDocLinks,
  pageKey,
  useAimDocLinksStore,
} from './docLinks.js';
import { getLinkDraft, setLinkDraft } from './docLinkDraftStore.js';

const door = { guid: '0DoorGuid0000000000001', ref: 'DD01.08.0001' };
const link = (over: Record<string, unknown> = {}) => ({
  x: 0.1, y: 0.2, w: 0.003, h: 0.009, label: 'DD01 08', status: 'unique', targets: [door], ...over,
});

describe('isDocLinksMessage (AIM D-130)', () => {
  it('accepts only the bridge source with a documents array', () => {
    assert.equal(isDocLinksMessage({ source: 'aim-bridge', type: 'DOCUMENT_LINKS', documents: [] }), true);
    assert.equal(isDocLinksMessage({ source: 'other', type: 'DOCUMENT_LINKS', documents: [] }), false);
    assert.equal(isDocLinksMessage({ source: 'aim-bridge', type: 'DOCUMENT_OPEN', documents: [] }), false);
    assert.equal(isDocLinksMessage({ source: 'aim-bridge', type: 'DOCUMENT_LINKS', documents: {} }), false);
    assert.equal(isDocLinksMessage(null), false);
  });
});

describe('type links (AIM D-130, #167)', () => {
  const type = { guid: '0TypeGuid00000000001', ref: 'SN05.01' };
  const occ = [{ guid: 'g1', ref: 'SN05.01.0001' }, { guid: 'g2', ref: 'SN05.01.0002' }];

  it('keeps the IFC type on a candidates link', () => {
    const pages = normalizeDocLinks([{ documentId: 'doc', page: 1, links: [link({ status: 'candidates', targets: occ, type })] }]);
    const [l] = pages.get(pageKey('doc', 1)) ?? [];
    assert.deepEqual(l.type, type);
    assert.equal(l.targets.length, 2);
    assert.match(linkTitle(l), /typ SN05\.01/);
  });

  it('ignores a type on a single-target link or with a bad shape', () => {
    const one = normalizeDocLinks([{ documentId: 'doc', page: 1, links: [link({ type })] }]);
    assert.equal(one.get(pageKey('doc', 1))?.[0].type, undefined);
    const bad = normalizeDocLinks([{ documentId: 'doc', page: 1, links: [link({ targets: occ, type: { guid: 'x' } })] }]);
    assert.equal(bad.get(pageKey('doc', 1))?.[0].type, undefined);
  });
});

describe('normalizeDocLinks (AIM D-130)', () => {
  it('takes the outline of an element, and a broken one leaves a plain link (AIM D-412)', () => {
    const area = [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2]];
    const of = (raw: unknown) => normalizeDocLinks([{ documentId: 'doc', page: 1, links: [link({ area: raw })] }]).get(pageKey('doc', 1))?.[0].area;
    assert.deepEqual(of(area), area);
    for (const bad of [area.slice(1), [...area, ['x', 0]], Array(65).fill([0, 0]), 'M0 0']) assert.equal(of(bad), undefined);
  });

  it('keys links by document and page', () => {
    const pages = normalizeDocLinks([{ documentId: 'doc', page: 1, links: [link()] }]);
    assert.deepEqual([...pages.keys()], [pageKey('doc', 1)]);
    assert.deepEqual(pages.get(pageKey('doc', 1)), [
      { x: 0.1, y: 0.2, w: 0.003, h: 0.009, label: 'DD01 08', status: 'unique', targets: [door] },
    ]);
  });

  it('drops pages with a bad id or page and links without position or targets', () => {
    const pages = normalizeDocLinks([
      { documentId: '', page: 1, links: [link()] },
      { documentId: 'doc', page: 0, links: [link()] },
      { documentId: 'doc', page: 1.5, links: [link()] },
      {
        documentId: 'doc',
        page: 2,
        links: [
          link({ x: Number.NaN }),
          link({ w: 0 }),
          link({ x: 1.2 }),
          link({ targets: [] }),
          link({ targets: [{ guid: 'g' }] }),
        ],
      },
    ]);
    assert.equal(pages.size, 0);
  });

  it('clips links to the page and derives the status from the targets', () => {
    const [clipped, single] = normalizeDocLinks([
      {
        documentId: 'doc',
        page: 1,
        links: [
          link({ x: -0.1, w: 0.2, y: 0.95, h: 0.1 }),
          link({ status: 'candidates', targets: [door, { guid: 'bad' }] }),
        ],
      },
    ]).get(pageKey('doc', 1))!;
    assert.equal(clipped.x, 0);
    assert.ok(Math.abs(clipped.w - 0.1) < 1e-9);
    assert.ok(Math.abs(clipped.y + clipped.h - 1) < 1e-9);
    assert.equal(single.status, 'unique');
    assert.deepEqual(single.targets, [door]);
  });

  it('caps the candidates and keeps more than one as candidates', () => {
    const many = Array.from({ length: MAX_TARGETS + 4 }, (_, i) => ({ guid: `g${i}`, ref: `SN05.01.${i}` }));
    const [l] = normalizeDocLinks([{ documentId: 'doc', page: 1, links: [link({ targets: many })] }]).get(
      pageKey('doc', 1),
    )!;
    assert.equal(l.status, 'candidates');
    assert.equal(l.targets.length, MAX_TARGETS);
  });
});

describe('linkTitle (AIM D-130)', () => {
  it('names the element and marks the link as an AIM derivation', () => {
    assert.equal(linkTitle({ ...link(), status: 'unique', targets: [door] }), 'DD01 08 -> DD01.08.0001 (AIM: odvodené z popisku)');
    assert.equal(
      linkTitle({ ...link(), label: 'SN05 01', status: 'candidates', targets: [door, { guid: 'x', ref: 'SN05.01.0002', name: 'Murivo' }] }),
      'SN05 01 -> kandidáti (2): DD01.08.0001, SN05.01.0002 (AIM: odvodené z popisku)',
    );
  });
});

describe('useAimDocLinksStore (AIM D-130)', () => {
  it('replaces all pages on every message and bumps the nonce', () => {
    const store = useAimDocLinksStore.getState();
    const before = store.nonce;
    store.setDocuments([{ documentId: 'doc', page: 1, links: [link()] }]);
    assert.equal(useAimDocLinksStore.getState().pages.size, 1);
    useAimDocLinksStore.getState().setDocuments([]);
    assert.equal(useAimDocLinksStore.getState().pages.size, 0);
    assert.equal(useAimDocLinksStore.getState().nonce, before + 2);
  });
});

describe('handleDocLinksMessage (AIM D-130)', () => {
  it('handles only DOCUMENT_LINKS and stores its pages', () => {
    assert.equal(handleDocLinksMessage({ source: 'aim-bridge', type: 'DOCUMENT_OPEN', documentId: 'doc' }), false);
    assert.equal(
      handleDocLinksMessage({ source: 'aim-bridge', type: 'DOCUMENT_LINKS', documents: [{ documentId: 'd2', page: 3, links: [link()] }] }),
      true,
    );
    assert.deepEqual([...useAimDocLinksStore.getState().pages.keys()], [pageKey('d2', 3)]);
  });
});

describe('acceptsDocLinksEvent (AIM D-130)', () => {
  const parent = {};
  it('accepts only the parent frame from the referrer origin', () => {
    assert.equal(acceptsDocLinksEvent({ source: parent, origin: 'https://aim.example' }, parent, 'https://aim.example/ifc'), true);
    assert.equal(acceptsDocLinksEvent({ source: {}, origin: 'https://aim.example' }, parent, 'https://aim.example/ifc'), false);
    assert.equal(acceptsDocLinksEvent({ source: parent, origin: 'https://evil.example' }, parent, 'https://aim.example/ifc'), false);
    assert.equal(acceptsDocLinksEvent({ source: parent, origin: 'https://any.example' }, parent, ''), true);
  });
});

describe('zóny a ručné odkazy (AIM D-160)', () => {
  const zone = { guid: '0ZoneGuid00000000000001', ref: 'PU.N1.01', name: 'PU N1.01', members: ['0Room1', '0Room2', 7, ''] };

  it('cieľ nesie členov zóny, len textové a neprázdne', () => {
    const [l] = normalizeDocLinks([{ documentId: 'd', page: 1, links: [link({ targets: [zone] })] }]).get(pageKey('d', 1)) ?? [];
    assert.deepEqual(l.targets[0].members, ['0Room1', '0Room2']);
  });

  it('členov je najviac MAX_MEMBERS a cieľ bez nich pole nemá', () => {
    const many = Array.from({ length: MAX_MEMBERS + 5 }, (_, i) => `r${i}`);
    const [l] = normalizeDocLinks([{ documentId: 'd', page: 1, links: [link({ targets: [{ ...zone, members: many }, door]})] }]).get(pageKey('d', 1)) ?? [];
    assert.equal(l.targets[0].members?.length, MAX_MEMBERS);
    assert.equal('members' in l.targets[1], false);
  });

  it('manual prejde len ako true a mení popis', () => {
    const [auto] = normalizeDocLinks([{ documentId: 'd', page: 1, links: [link()] }]).get(pageKey('d', 1)) ?? [];
    const [hand] = normalizeDocLinks([{ documentId: 'd', page: 1, links: [link({ manual: true })] }]).get(pageKey('d', 1)) ?? [];
    const [fake] = normalizeDocLinks([{ documentId: 'd', page: 1, links: [link({ manual: 'ano' })] }]).get(pageKey('d', 1)) ?? [];
    assert.equal(auto.manual, undefined);
    assert.equal(hand.manual, true);
    assert.equal(fake.manual, undefined);
    assert.match(linkTitle(hand), /ručne priradené/);
    assert.match(linkTitle(auto), /odvodené/);
  });

  it('nová správa od hosta zruší rozpracovaný návrh opravy', () => {
    setLinkDraft({ document_id: 'd', page: 1, text: 'PU', bbox: { x: 1, y: 1, width: 1, height: 1 }, action: 'clear' });
    useAimDocLinksStore.getState().setDocuments([]);
    assert.equal(getLinkDraft(), null);
  });
});
