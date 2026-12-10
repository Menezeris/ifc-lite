/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
/**
 * Slovak and Czech (AIM D-269) are shipped feature by feature: every feature
 * file under `locales/sk/` and `locales/cs/` must cover its whole English
 * catalogue and keep every parameter, and both languages carry the same
 * features. Features not translated yet fall back to English per key.
 */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { catalogueBatchContract } from './__tests__/catalogue-batch';
import { requiredModule } from './__tests__/required-module';
import { registerLocale, resolve, setLocale } from './registry';

const features = (locale: string) => readdirSync(new URL(`./locales/${locale}/`, import.meta.url))
  .filter(name => name.endsWith('.ts') && !name.startsWith('_')).map(name => name.slice(0, -'.ts'.length)).sort();

catalogueBatchContract('sk', 269, features('sk'));
catalogueBatchContract('cs', 269, features('cs'));

test('Slovak and Czech picks (panel names) only name English keys and keep their parameters', async () => {
  const { panelNamesSk } = await import('./locales/sk/_panel-names');
  const { panelNamesCs } = await import('./locales/cs/_panel-names');
  assert.deepEqual(Object.keys(panelNamesSk).sort(), Object.keys(panelNamesCs).sort());
  for (const picks of [panelNamesSk, panelNamesCs]) {
    for (const [key, text] of Object.entries(picks)) {
      const english = resolve(key as Parameters<typeof resolve>[0]);
      assert.notEqual(english, key, `${key} is not an English message`);
      const params = (s: string) => (s.match(/\{[A-Za-z_]\w*\}/g) ?? []).sort();
      assert.deepEqual(params(String(text)), params(english), key);
    }
  }
});

test('Slovak and Czech translate the same features', () => {
  assert.deepEqual(features('sk'), features('cs'));
  assert.ok(features('sk').includes('ribbon-toolbar'));
});

test('Slovak and Czech pick the few form for 2 to 4', async () => {
  const sk = await requiredModule(() => import('./locales/sk').then(m => m.default), 'Slovak catalogue must be available');
  const cs = await requiredModule(() => import('./locales/cs').then(m => m.default), 'Czech catalogue must be available');
  try {
    registerLocale('sk', sk);
    setLocale('sk');
    assert.equal(resolve('hierarchy.panel.storeyCount', { count: 1 }), '1 podlažie');
    assert.equal(resolve('hierarchy.panel.storeyCount', { count: 3 }), '3 podlažia');
    assert.equal(resolve('hierarchy.panel.storeyCount', { count: 7 }), '7 podlaží');
    registerLocale('cs', cs);
    setLocale('cs');
    assert.equal(resolve('hierarchy.countBadge.elements', { count: 2, formatted: '2' }), '2 prvky');
    assert.equal(resolve('hierarchy.countBadge.elements', { count: 5, formatted: '5' }), '5 prvků');
    assert.equal(resolve('ribbon.tab.view'), 'Zobrazení');
  } finally { setLocale('en'); }
});
