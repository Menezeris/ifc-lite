/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { applyHostLocale, availableLocale, hostLocaleFromSearch, isSetLocaleMessage } from './aimLocale.js';
import { SOURCE } from './bridge-core.js';

function fakeChoice(available: string[], chosen: string | null = null) {
  const picks: string[] = [];
  return {
    picks,
    available,
    chosen: () => chosen,
    choose: async (locale: string) => { picks.push(locale); chosen = locale; return locale; },
  };
}

describe('AIM host language (D-269)', () => {
  it('accepts only SET_LOCALE from the AIM source with a language tag', () => {
    assert.equal(isSetLocaleMessage({ source: SOURCE, type: 'SET_LOCALE', locale: 'sk' }), true);
    assert.equal(isSetLocaleMessage({ source: SOURCE, type: 'SET_LOCALE', locale: 'cs-CZ' }), true);
    assert.equal(isSetLocaleMessage({ source: 'other', type: 'SET_LOCALE', locale: 'sk' }), false);
    assert.equal(isSetLocaleMessage({ source: SOURCE, type: 'SET_LOCALE', locale: '<script>' }), false);
    assert.equal(isSetLocaleMessage({ source: SOURCE, type: 'SET_LOCALE' }), false);
  });

  it('maps a regional tag to the catalogue the viewer has', () => {
    const choice = fakeChoice(['en', 'cs', 'sk']);
    assert.equal(availableLocale(choice, 'sk-SK'), 'sk');
    assert.equal(availableLocale(choice, 'EN'), 'en');
    assert.equal(availableLocale(choice, 'hu'), null);
  });

  it('switches through the Settings choice, once, and ignores unknown tags', async () => {
    const choice = fakeChoice(['en', 'cs', 'sk'], 'en');
    assert.equal(await applyHostLocale('cs', choice), 'cs');
    assert.equal(await applyHostLocale('cs', choice), null);
    assert.equal(await applyHostLocale('hu', choice), null);
    assert.equal(await applyHostLocale('sk', null), null);
    assert.deepEqual(choice.picks, ['cs']);
  });

  it('reads the start language from the frame URL', () => {
    assert.equal(hostLocaleFromSearch('?embed=1&lang=sk'), 'sk');
    assert.equal(hostLocaleFromSearch('?lang=%3Cx%3E'), null);
    assert.equal(hostLocaleFromSearch(''), null);
  });
});
