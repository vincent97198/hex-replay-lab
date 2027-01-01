'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { run } = require('../scripts/riot-data.cjs');

// All requests are intercepted. The fixtures deliberately use a different
// Unreal data version, the same translated name twice, and tier != cost.
const locales = ['zh_TW', 'en_US', 'zh_CN', 'ja_JP', 'ko_KR'];
const write = ['--write', '--version', '16.24.1'];
function sample(kind, locale) {
  const type = 'tft-' + kind, data = {};
  const count = { champion: 94, item: 170, trait: 50 }[kind];
  for (let i = 0; i < count; i++) {
    const id = 'DA_Test19_' + i;
    const image = { full: id + '.png', group: type };
    const row = { id, name: locale + ' ' + (i || 1), image };
    if (kind === 'champion') {
      image.icon = id + '.png';
      image.full = id + '_Splash.png';
      row.tier = 5;
      row.cost = 7;
    }
    data[id] = row;
  }
  return { type, version: '19.2.0', data };
}

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hex-riot-'));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const file = path.join(dir, 'riot', 'catalog.json');
  const calls = [], logs = [];
  const check = (args, edit = () => {}, versions = ['16.24.1']) => {
    calls.length = logs.length = 0;
    return run(args, { file, log: s => logs.push(s), fetchImpl: async (url, options) => {
      assert.equal(options.redirect, 'error');
      assert.ok(options.signal instanceof AbortSignal);
      const parsed = new URL(url);
      assert.equal(parsed.origin, 'https://ddragon.leagueoflegends.com');
      calls.push(parsed.pathname);
      if (parsed.pathname === '/api/versions.json') return Response.json(versions);
      const [, locale, kind] = parsed.pathname.match(/^\/cdn\/16\.\d+\.1\/data\/(\w+)\/tft-(champion|item|trait)\.json$/);
      assert.ok(locales.includes(locale));
      const json = sample(kind, locale);
      const result = edit(json, kind, locale);
      return result instanceof Response ? result : Response.json(json);
    } });
  };
  return { file, calls, logs, check, read: () => fs.readFileSync(file, 'utf8') };
}

test('check is read-only, writes are pinned, output is reproducible and contains only metadata', async t => {
  const { check, file, read, calls, logs } = fixture(t);
  assert.equal(await check([]), 0);
  assert.equal(fs.existsSync(path.dirname(file)), false);
  assert.equal(calls.length, 16);
  assert.equal(new Set(calls).size, 16);
  assert.equal(await check(write, undefined, ['16.25.1', '16.24.1']), 0);
  assert.ok(calls[1].startsWith('/cdn/16.24.1/'));
  const bytes = read(), data = JSON.parse(bytes);
  assert.deepEqual(data.locales, locales);
  assert.equal(data.cdnVersion, '16.24.1');
  assert.equal(data.version, '19.2.0');
  assert.deepEqual(data.champion.DA_Test19_0, {
    names: locales.map(l => l + ' 1'),
    image: { full: 'DA_Test19_0_Splash.png', icon: 'DA_Test19_0.png', group: 'tft-champion' },
    tier: 5, cost: 7
  });
  assert.deepEqual(Object.keys(data.item.DA_Test19_0), ['names', 'image']);
  assert.equal(await check(['--check', '--ci']), 0);
  assert.ok(logs.includes('0 changes, 0 warnings'));
  assert.equal(await check(write), 0);
  assert.equal(read(), bytes);
});

test('CI identifies versions, IDs, translated names, image names, tier and cost without replacing pins', async t => {
  const { check, read, logs } = fixture(t);
  await check(write);
  const previous = read();
  const edit = (json, kind, locale) => {
    json.version = '19.3.0';
    if (kind === 'champion') {
      const unit = json.data.DA_Test19_1;
      unit.cost = 6;
      unit.tier = 4;
      unit.image.icon = 'New.png';
      if (locale === 'ko_KR') unit.name = '새 이름';
    } else if (kind === 'item') json.data.DA_Test19_4.image.full = 'Item.png';
    else {
      json.data.DA_New19 = { ...json.data.DA_Test19_3, id: 'DA_New19' };
      delete json.data.DA_Test19_3;
    }
  };
  const versions = ['16.25.1', '16.24.1'];
  assert.equal(await check(['--ci'], edit, versions), 1);
  for (const token of ['cdnVersion', '19.3.0', 'DA_Test19_1.cost', '.tier', '.image.icon',
    'DA_Test19_1.ko_KR', '새 이름', '.image.full', '+ trait DA_New19', '- trait DA_Test19_3'])
    assert.ok(logs.some(line => line.includes(token)), token);
  assert.equal(await check([], edit, versions), 0);
  assert.equal(read(), previous);
});

test('missing locale file, row or name uses pinned translations, then English for new IDs', async t => {
  const { check, read, logs } = fixture(t);
  await check(write);
  const edit = (json, kind, locale) => {
    if (kind !== 'trait') return;
    if (locale === 'ko_KR') return new Response(null, { status: 404 });
    if (locale === 'zh_TW') delete json.data.DA_Test19_1;
    if (locale === 'ja_JP') json.data.DA_Test19_2.name = '';
    if (locale === 'en_US') json.data.DA_Extra19 = { ...json.data.DA_Test19_1, id: 'DA_Extra19', name: 'New' };
  };
  await check(write, edit);
  const { trait } = JSON.parse(read());
  assert.deepEqual(trait.DA_Test19_1.names, locales.map(l => l + ' 1'));
  assert.deepEqual(trait.DA_Test19_2.names, locales.map(l => l + ' 2'));
  assert.deepEqual(trait.DA_Extra19.names, locales.map(() => 'New'));
  assert.equal(await check(['--ci'], edit), 1);
  assert.ok(logs.includes('0 changes, 6 warnings'));
  for (const label of ['ko_KR missing locale file', 'zh_TW missing ID', 'ja_JP missing name'])
    assert.ok(logs.some(line => line.includes(label)));
});

test('invalid flags, unknown version and injected paths cannot trigger writes or untrusted requests', async t => {
  const { file, calls, check } = fixture(t);
  for (const args of [['--write'], [...write, '--check'], [...write, '--ci'], [...write, '--write'],
    ['--host', 'https://example.org'], ['--version', '16.24.1/../other'], ['--version', '16.24.1\n']]) {
    await assert.rejects(check(args));
    assert.equal(calls.length, 0);
  }
  await assert.rejects(check(['--version', '17.1.1']), /Unknown Data Dragon/);
  await assert.rejects(check([], undefined, ['../../foo']), /versions list/);
  assert.equal(calls.length, 1);
  assert.ok(!fs.existsSync(file));
});

test('rejects foreign sets, unsafe labels, inconsistent translations metadata and invalid schema atomically', async t => {
  const { check, file, read } = fixture(t);
  await check(write);
  const previous = read();
  for (const [edit, expected] of [
    [j => { j.type = 'tft-item'; }, /invalid type/],
    [j => { j.version = '19.3.0'; }, /version .* differs/],
    [j => { j.data = []; }, /invalid table/],
    [j => { j.data.DA_Alien20 = { id: 'DA_Alien20' }; }, /non-S19/],
    [j => { j.data['../../unknown'] = {}; }, /invalid ID/],
    [j => { j.data.constructor = {}; }, /invalid ID/],
    [(_, u) => { u.id = 'DA_Fake19'; }, /key\/ID/],
    [(_, u) => { u.tier = 3.1; }, /invalid tier/],
    [(_, u) => { u.cost = '1'; }, /invalid cost/],
    [(_, u) => { u.cost = 5; }, /inconsistent/],
    [(_, u) => { u.extra = 'new field'; }, /unexpected fields/],
    [(_, u) => { u.image.group = 'tft-item'; }, /invalid image.group/],
    [(_, u) => { u.image.full = '../Bad.png'; }, /invalid image.full/],
    [(_, u) => { u.image.icon = 'https://example.org/icon.png'; }, /invalid image.icon/],
    ...['<script>', 'x\u202ey', 'x\ny', 'A\u0000B', '🚩'.repeat(161), '::warning::name'].map(name =>
      [(_, u) => { u.name = name; }, /invalid name/])
  ]) {
    await assert.rejects(check(write, (j, k, l) => {
      if (k === 'champion' && l === 'ko_KR') edit(j, j.data.DA_Test19_0);
    }), expected);
  }
  await assert.rejects(check(write, j => { j.data = {}; }), /truncated/);
  assert.equal(read(), previous);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['catalog.json']);
});

test('blocked redirects, HTTP errors, malformed data, oversized streams and timeout preserve pinned data', async t => {
  const { check, file, read } = fixture(t);
  await check(write);
  const previous = read();
  for (const [response, expected] of [
    [Object.defineProperty(Response.json({}), 'url', { value: 'https://example.org/file' }), /origin/],
    [new Response(null, { status: 429 }), /HTTP 429/],
    [new Response('<html>'), /invalid UTF-8 or JSON/],
    [new Response(Uint8Array.of(255)), /invalid UTF-8 or JSON/],
    [new Response('{}', { headers: { 'content-length': '2000000' } }), /response size/],
    [new Response(new Uint8Array(1024 * 1024 + 1)), /too large/]
  ]) await assert.rejects(run(write, { file, fetchImpl: async () => response }), expected);
  await assert.rejects(run(write, { file, timeout: 5, fetchImpl: async (_, { signal }) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(Response.json([])), 500);
      signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
    })
  }), { name: 'TimeoutError' });
  assert.equal(read(), previous);
});
