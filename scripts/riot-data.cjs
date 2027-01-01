#!/usr/bin/env node
'use strict';
// Maintenance only. The browser and the offline build never run this script.
// https://developer.riotgames.com/docs/tft#data-dragon
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');

const HOST = 'https://ddragon.leagueoflegends.com';
const CATALOG = path.resolve(__dirname, '../src/riot/catalog.json');
const LOCALES = ['zh_TW', 'en_US', 'zh_CN', 'ja_JP', 'ko_KR'];
const KINDS = ['champion', 'item', 'trait'];
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,5}$/;
const MAX_BYTES = 1024 * 1024;
const valid = (ok, message) => { if (!ok) throw new Error(message); };
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const version = v => typeof v === 'string' && VERSION.test(v);

function options(args) {
  const seen = new Set();
  let target;
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    valid(['--version', '--check', '--ci', '--write'].includes(flag) && !seen.has(flag),
      'Usage: node scripts/riot-data.cjs [--check] [--ci] [--version X.Y.Z] | --write --version X.Y.Z');
    seen.add(flag);
    if (flag === '--version') valid(version(target = args[++i]), 'Expected --version X.Y.Z');
  }
  const write = seen.has('--write');
  valid(!write || (target && seen.size === 2), 'Writing requires only --write --version X.Y.Z');
  return { write, target, ci: seen.has('--ci') };
}

async function readRiot(route, fetchImpl, timeout) {
  // Only fixed paths and validated versions reach here. No redirects or asset URLs.
  const url = HOST + route;
  const response = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(timeout) });
  valid(!response.redirected && (!response.url || response.url === url), 'Unexpected Data Dragon origin or path');
  if (response.status !== 200) {
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) return null;
    throw new Error(route + ' HTTP ' + response.status);
  }
  const bytes = Number(response.headers.get('content-length') || 0);
  valid(Number.isSafeInteger(bytes) && bytes >= 0 && bytes <= MAX_BYTES, route + ' invalid response size');
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    valid(size <= MAX_BYTES, route + ' response too large');
    chunks.push(chunk);
  }
  let json;
  try { json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
  catch { throw new Error(route + ' invalid UTF-8 or JSON'); }
  valid(json !== null, route + ' empty JSON');
  return json;
}

function shape(obj, allowed, label) {
  valid(object(obj) && Object.keys(obj).every(k => allowed.includes(k)), label + ' unexpected fields');
}
function checkName(name, label) {
  valid(typeof name === 'string' && name.trim() && name.length <= 160 &&
    !/[\p{Cc}\p{Cf}\p{Cs}<>\u2028\u2029\\]|::|(?:javascript|data):/iu.test(name), label + ' invalid name');
}
function checkTable(kind, rows, pinned, label) {
  valid(object(rows) && Object.keys(rows).length <= 2000, label + ' invalid table');
  const hero = kind === 'champion';
  for (const [id, row] of Object.entries(rows)) {
    valid(/^(DA|TFT)_[A-Za-z0-9_]{1,96}$/.test(id), label + ' invalid ID');
    if (kind !== 'item' || /\d/.test(id))
      valid(id.startsWith('DA_') && /(?<!\d)19(?:_|$)/.test(id), label + ' non-S19 ID ' + id);
    const where = label + ' ' + id;
    shape(row, [...(pinned ? ['names'] : ['id', 'name']), 'image', ...(hero ? ['tier', 'cost'] : [])], where);
    if (pinned) {
      valid(Array.isArray(row.names) && row.names.length === LOCALES.length, where + ' missing names');
      row.names.forEach(n => checkName(n, where));
    } else {
      valid(row.id === id, where + ' key/ID mismatch');
      if (row.name != null && row.name !== '') checkName(row.name, where);
    }
    const files = hero ? ['full', 'icon'] : ['full'];
    shape(row.image, [...files, 'group'], where + ' image');
    valid(row.image.group === 'tft-' + kind, where + ' invalid image.group');
    for (const field of files) {
      const file = row.image[field];
      // Riot documents an empty image.full for unavailable art.
      valid((field === 'full' && file === '') ||
        (typeof file === 'string' && /^[A-Za-z0-9_][A-Za-z0-9_-]{0,143}\.png$/.test(file)), where + ' invalid image.' + field);
    }
    if (hero) for (const field of ['tier', 'cost'])
      valid(Number.isInteger(row[field]) && row[field] >= 1 && row[field] <= 10, where + ' invalid ' + field);
  }
}

function pinnedCatalog(file) {
  if (!fs.existsSync(file)) return null;
  valid(fs.statSync(file).size <= MAX_BYTES, 'Pinned catalog too large');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  shape(data, ['cdnVersion', 'version', 'locales', ...KINDS], 'Pinned catalog');
  valid(version(data.cdnVersion) && version(data.version) && isDeepStrictEqual(data.locales, LOCALES),
    'Invalid pinned catalog version or locales');
  for (const kind of KINDS) checkTable(kind, data[kind], true, 'Pinned ' + kind);
  return data;
}

async function collect(cdnVersion, old, get, warn) {
  const next = { cdnVersion, version: null, locales: LOCALES };
  for (const kind of KINDS) {
    const type = 'tft-' + kind;
    const tables = await Promise.all(LOCALES.map(async locale => {
      const url = '/cdn/' + cdnVersion + '/data/' + locale + '/' + type + '.json';
      const json = await get(url);
      if (!json) return null;
      shape(json, ['type', 'version', 'data'], url);
      valid(json.type === type && version(json.version), url + ' invalid type or version');
      checkTable(kind, json.data, false, url);
      return json;
    }));
    // The CDN path version and the Unreal data version are independent.
    for (const [i, table] of tables.entries()) {
      const label = type + ' ' + LOCALES[i];
      if (!table) { warn(label + ' missing locale file, using fallback names'); continue; }
      next.version ??= table.version;
      valid(table.version === next.version, label + ' version ' + table.version + ' differs from ' + next.version);
    }
    const ids = [...new Set(tables.flatMap(t => Object.keys(t?.data ?? {})))].sort();
    // S19 currently has 94/170/50 entries. Refuse a truncated or unrelated export.
    valid(ids.length >= ({ champion: 75, item: 130, trait: 40 })[kind] && ids.length <= 2000 &&
      ids.some(id => id.includes('19')), type + ' missing, truncated or not S19');
    next[kind] = {};
    for (const id of ids) {
      const rows = tables.map(t => t?.data[id]);
      const { image, tier, cost } = rows.find(Boolean);
      const names = rows.map((row, i) => {
        const label = type + ' ' + id + ' ' + LOCALES[i];
        if (row) valid(isDeepStrictEqual(row.image, image) && row.tier === tier && row.cost === cost,
          label + ' inconsistent image, tier or cost across locales');
        if (row?.name) return row.name;
        const fallback = old?.[kind][id]?.names[i] || rows[1]?.name || rows[0]?.name || rows.find(r => r?.name)?.name;
        valid(fallback, label + ' no usable name');
        if (tables[i]) warn(label + (row ? ' missing name' : ' missing ID') + ', using fallback ' + JSON.stringify(fallback));
        return fallback;
      });
      next[kind][id] = kind === 'champion' ? { names, image, tier, cost } : { names, image };
    }
  }
  return next;
}

function changes(old, next) {
  const lines = [];
  function compare(label, a, b) {
    if (a !== b) lines.push(label + ' ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b));
  }
  for (const field of ['cdnVersion', 'version']) compare(field, old?.[field] ?? null, next[field]);
  for (const kind of KINDS) {
    const before = old?.[kind] ?? {}, after = next[kind];
    for (const id of Object.keys(before).sort()) if (!after[id]) lines.push('- ' + kind + ' ' + id);
    for (const [id, b] of Object.entries(after)) {
      const label = kind + ' ' + id, a = before[id];
      if (!a) { lines.push('+ ' + label); continue; }
      for (const field of ['tier', 'cost']) compare(label + '.' + field, a[field], b[field]);
      for (const field of Object.keys(b.image)) compare(label + '.image.' + field, a.image[field], b.image[field]);
      LOCALES.forEach((locale, i) => compare(label + '.' + locale, a.names[i], b.names[i]));
    }
  }
  return lines;
}

function save(file, next) {
  const body = JSON.stringify(next, null, 2) + '\n';
  valid(Buffer.byteLength(body) <= MAX_BYTES, 'Catalog too large');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(tmp, body, { flag: 'wx', flush: true });
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, { force: true }); }
}

async function run(args, { file = CATALOG, fetchImpl = fetch, log = console.log, timeout = 15000 } = {}) {
  const { write, target, ci } = options(args);
  const old = pinnedCatalog(file);
  const get = route => readRiot(route, fetchImpl, timeout);
  const versions = await get('/api/versions.json');
  valid(Array.isArray(versions) && version(versions[0]), 'Invalid Data Dragon versions list');
  const cdnVersion = target ?? versions[0];
  valid(versions.includes(cdnVersion), 'Unknown Data Dragon version ' + cdnVersion);
  let warnings = 0;
  const next = await collect(cdnVersion, old, get, msg => { warnings++; log('Warning: ' + msg); });
  const diff = changes(old, next);
  log('Data Dragon CDN ' + cdnVersion + ', data ' + next.version + ', ' +
    KINDS.map(k => k + ' ' + Object.keys(next[k]).length).join(', '));
  diff.forEach(line => log(line));
  log(diff.length + ' changes, ' + warnings + ' warnings');
  if (write) { save(file, next); log('Wrote src/riot/catalog.json'); }
  return ci && (warnings || diff.length) ? 1 : 0;
}

module.exports = { run };
if (require.main === module) run(process.argv.slice(2)).then(code => { process.exitCode = code; })
  .catch(error => { console.error('Data Dragon:', error.message); process.exitCode = 2; });
