/*
 * PeakSlab service worker
 * - Cache-first for everything. files.json lists every file with its
 *   timestamp (element 1 of both core and dicts entries).
 * - Install builds a NEW cache, named by files.json's hash, carrying forward
 *   files from the old "peakslab*" caches that are still current; outdated
 *   core files that were cached are downloaded again. Nothing else is
 *   downloaded: every file is cached the first time it's requested.
 * - Activate deletes the old caches, but only if the new one's install
 *   finished (its "__install_complete__" marker); else they stay as a
 *   fallback.
 * - files.json is re-checked in the background (throttled, conditional)
 *   after navigations and when the app comes back to the foreground, and a
 *   changed one is applied to the current cache in place (checkFiles).
 * - A page can ask for its files to be kept ('keep': Swipe asks for everything
 *   it can use), and they're downloaded then, not when first requested.
 * - manifest.json is generated for whatever directory asks for it.
 * - An HTML request for anything files.json doesn't list gets 404.html, the
 *   app's one page.
 */

const PREFIX = 'peakslab';
const DICT_RE = /\.(peak|slab)(\.m77)?$/;

// Module state. It doesn't survive the browser restarting the worker between
// events ('install' and 'activate' may run in different lifetimes), so
// everything here can be rebuilt from the caches.
let files = new Map(); // path -> timestamp
let installed = null;  // The cache this install made
let current = null;    // The cache in use (currentCache)

const ours = async () => (await caches.keys()).filter(k => k.startsWith(PREFIX));
const tsOf = r => +(r.headers.get('x-peak-timestamp') || 0);
const slash = p => p.startsWith('/') ? p : '/' + p;
const listed = data => new Map([...(data.core || []), ...(data.dicts || [])].map(([p, t]) => [slash(p), t]));
const coreOf = data => (data.core || []).map(([p]) => slash(p)).filter(p => p !== '/files.json');
function hash(s) { // The user-visible version
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
// The cached files.json keeps the server's ETag (for cheap conditional
// checks) and its hash (the version)
const filesJson = (text, etag, map) => new Response(text, {headers: {
  'Content-Type': 'application/json', 'x-peak-version': hash(text),
  'x-peak-timestamp': String(map.get('/files.json') || 0), ...(etag && {'x-peak-etag': etag})}});
// The URL with ?v=<timestamp>: the CDN caches by URL, and right after a
// deploy it could still hand out an old copy to be saved as the new one
const versioned = (p, ts) => ts ? `${p}?v=${ts}` : p;
// It still did: sent out (Last-Modified: when the site was last deployed) before
// the version it should be. Not kept as that, or it would never be replaced
const outdated = (res, ts) => !LOCAL && Date.parse(res.headers.get('last-modified')) / 1000 < ts;

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(install()); });
self.addEventListener('activate', e => e.waitUntil(activate()));
self.addEventListener('message', e => {
  if (e.data?.type === 'getstatus') e.waitUntil(sendStatus(e.source));
  if (e.data?.type === 'checkupdate') e.waitUntil(checkFiles()); // The app back in the foreground
  if (e.data?.type === 'update') e.waitUntil(forceUpdate().then(() => e.ports[0]?.postMessage({ok: true}), x => e.ports[0]?.postMessage({error: x.message}))); // (asked for by hand)
  if (e.data?.type === 'keep') e.waitUntil(keep(e.data.paths)); // A page's files, all of them offline (Swipe's)
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  const path = decodeURIComponent(url.pathname);
  if (path.endsWith('/manifest.json')) return e.respondWith(manifest(path, e.request.referrer)); // (never the network: there's none there)
  e.respondWith(LOCAL ? networkFirst(e.request, path) : handleFetch(e.request, path, e));
  if (e.request.mode === 'navigate') e.waitUntil(checkFiles()); // (throttled)
});

// Served from this computer or the local network (development, e.g.
// utils/server-no-cache.py): the network first, so a rebuilt app shows on a
// plain reload; the cache only when that fails. A page is the app's page
// (404.html) from there, not its address: that's a 404 (/khmer/ also a
// redirect first), though it's the app either way.
const LOCAL = /^(localhost|127\.|10\.|192\.168\.|\[::1\]$)/.test(self.location.hostname);
async function networkFirst(request, path) {
  if (request.mode === 'navigate') {
    path = await pageOf(path);
    request = new Request(path);
  }
  try {
    const res = await fetch(request, {cache: 'no-store'});
    if (res.ok) {
      const name = await currentCache();
      if (res.ok && name && request.method === 'GET') await (await caches.open(name)).put(path, await tagged(res.clone(), files.get(path) || Date.now())).catch(() => {});
      return res;
    }
  } catch (e) { /* offline */ }
  return handleFetch(request, path);
}

// The version, and which files are cached (match per file, as the Cache API
// percent-encodes its keys)
async function sendStatus(client) {
  await ensureFiles();
  const cache = await caches.open(await currentCache());
  const cached = {};
  await Promise.all([...files].map(async ([p, ts]) => { if (await cache.match(p)) cached[p] = ts; }));
  const fj = await cache.match('/files.json'), app = await cache.match('/__app_updated__');
  client.postMessage({type: 'status', version: fj?.headers.get('x-peak-version') || await currentCache(), files: cached, appUpdated: app ? +(await app.text()) : 0});
}
// When the app's files last changed in the cache: a page that started
// loading before then is the old app (the status says; the page reloads).
// Not a message right then: a page still loading isn't listening yet.
const appUpdated = cache => cache.put('/__app_updated__', new Response(String(Date.now())));

// files.json from the network ('no-cache': revalidated, so the copy the page
// just downloaded is reused), else from any cache
async function loadFiles() {
  try {
    const res = await fetch('/files.json', {cache: 'no-cache'});
    return {text: await res.text(), etag: res.headers.get('etag')};
  } catch (e) {
    for (const k of await ours()) {
      const r = await (await caches.open(k)).match('/files.json');
      if (r) return {text: await r.text(), etag: r.headers.get('x-peak-etag')};
    }
    throw e;
  }
}
// The newest cache whose install FINISHED (never one still being built: its
// files would all miss and be downloaded again); caches.keys() is in
// creation order. Old caches from before the marker: the oldest.
async function installedCache() {
  const keys = await ours();
  for (const k of [...keys].reverse())
    if (await (await caches.open(k)).match('/__install_complete__')) return k;
  return keys[0] || null;
}
const currentCache = async () => current ||= (await installedCache()) || installed;
async function ensureFiles() {
  if (files.size) return;
  try {
    const r = await (await caches.open(await currentCache())).match('/files.json');
    if (r) files = listed(await r.json());
  } catch (e) { /* none yet */ }
}
// A copy at least as new as ts (any copy, without one) in these caches
async function freshIn(names, path, ts) {
  for (const k of names) {
    const r = await (await caches.open(k)).match(path);
    if (r && (!ts || tsOf(r) >= ts)) return r;
  }
  return null;
}

async function install() {
  const {text, etag} = await loadFiles();
  const data = JSON.parse(text);
  files = listed(data);
  installed = `${PREFIX}-${hash(text)}`;
  const cache = await caches.open(installed);
  const old = (await ours()).filter(k => k !== installed).reverse(); // Newest first
  await cache.put('/files.json', filesJson(text, etag, files));
  // Only what was already cached is kept: current copies carried forward,
  // outdated core files downloaded again (the app must stay available
  // offline: one that can't be had, and this worker isn't installed; the
  // old one goes on with its own, and the browser tries again).
  const core = coreOf(data);
  await Promise.all([...files].filter(([p]) => p !== '/files.json').map(async ([p, ts]) => {
    const r = await freshIn(old, p, ts).catch(() => null);
    if (r) await cache.put(p, r);
    else if (core.includes(p) && await freshIn(old, p).catch(() => null) && !await fetchInto(p, ts, cache)) throw new Error(`${p}: couldn't be downloaded`);
  }));
  // Files cached but not listed (icons, ...), else they'd be lost
  const done = new Set();
  for (const k of old) {
    try {
      const oc = await caches.open(k);
      for (const req of await oc.keys()) {
        const p = decodeURIComponent(new URL(req.url).pathname);
        if (done.has(p) || files.has(p) || DICT_RE.test(p) || p === '/' || p.startsWith('/__')) continue;
        done.add(p);
        if (!await cache.match(p)) await cache.put(p, await oc.match(req));
      }
    } catch (e) { console.warn('Carrying files forward failed:', e); }
  }
  if (old.length) await appUpdated(cache); // (a first install: the page came from the network)
  await cache.put('/__install_complete__', new Response('1'));
  const shell = await cache.match('/404.html');
  if (shell) await cache.put('/', shell);
  current = installed;
}

// One file into the cache, tagged with its timestamp; once more if the
// network failed (not for a 404: it won't appear)
async function fetchInto(path, ts, cache, force, priority = 'auto') {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(force ? `${path}?v=${ts}&f=${force}` : versioned(path, ts), {cache: force ? 'reload' : 'no-cache', priority, signal: AbortSignal.timeout(priority === 'low' ? 600e3 : 120e3)}); // (one that stalls doesn't hold up all the others)
      if (!res.ok || outdated(res, ts)) return false;
      await cache.put(path, await tagged(res, ts));
      return true;
    } catch (e) {
      if (attempt) console.warn(`Fetching ${path} failed:`, e);
    }
  }
  return false;
}
async function tagged(res, ts) {
  const headers = new Headers(res.headers);
  headers.set('x-peak-timestamp', String(ts));
  return new Response(await res.arrayBuffer(), {status: res.status, statusText: res.statusText, headers});
}

// These files cached now (those listed that aren't, or are older than listed),
// two at a time, in the order given: a page that's to work offline whatever it's
// asked for. One that fails waits for the next time. files.json is checked
// first, so a new version never waits behind these.
let keeping = Promise.resolve();
const keep = paths => keeping = keeping.then(() => keepNow(paths)).catch(e => console.warn('Keeping failed:', e)); // (one after another)
async function keepNow(paths) {
  await checkFiles(); // (a new version first: the app's own files before all these, and these as it lists them)
  await ensureFiles();
  const name = await currentCache();
  if (!name || !files.size) return;
  const cache = await caches.open(name);
  const jobs = [];
  for (const p of new Set(paths.map(slash))) {
    if (!files.has(p)) continue;
    const r = await cache.match(p);
    if (!r || tsOf(r) < files.get(p)) jobs.push(p);
  }
  const worker = async () => { for (let p; (p = jobs.shift());) await fetchInto(p, files.get(p), cache, 0, 'low'); }; // (after what the page asks for)
  await Promise.all([worker(), worker()]);
}

// files.json updates without a new service worker (the browser only
// reinstalls it when sw.js changes), at most every 10 minutes (GitHub
// Pages' CDN caches that long anyway), shared by triggers at the same time
let filesCheck = null;
const checkFiles = () => filesCheck ||= checkFilesNow().catch(e => console.warn('files.json check failed:', e)).finally(() => { filesCheck = null; });
// By hand: asked now, past every cache on the way, and the app's own files (those cached) downloaded again even if they
// look current: one could be an old copy kept as the new one. Any that can't be had: said so, the copies there are stay
async function forceUpdate() {
  const force = Date.now(), cache = await caches.open(await currentCache());
  const res = await fetch(`/files.json?f=${force}`, {cache: 'reload', signal: AbortSignal.timeout(30e3)}).catch(() => null);
  if (!res?.ok) throw new Error('Are you offline?');
  const text = await res.text(), map = listed(JSON.parse(text)), next = new Map();
  const into = {put: async (p, r) => { next.set(p, r); }}; // (all of them first, then all kept: never half of each)
  const mine = (await Promise.all(coreOf(JSON.parse(text)).map(async p => await cache.match(p) && p))).filter(Boolean);
  if ((await Promise.all(mine.map(p => fetchInto(p, map.get(p), into, force)))).includes(false)) throw new Error('Couldn’t download it all: try again in a few minutes');
  await Promise.all([...next].map(([p, r]) => cache.put(p, r)));
  const shell = await cache.match('/404.html');
  if (shell) await cache.put('/', shell);
  await cache.put('/files.json', filesJson(text, res.headers.get('etag'), map));
  files = map;
}
async function checkFilesNow() {
  if (self.registration.installing || self.registration.waiting) return; // Its install gets files.json
  const name = await currentCache();
  if (!name) return;
  const cache = await caches.open(name);
  const last = await cache.match('/__files_checked__');
  if (last && Date.now() - +(await last.text()) < 600e3) return;
  const cached = await cache.match('/files.json');
  const etag = cached?.headers.get('x-peak-etag');
  let res, text;
  try { // 'no-store': a 304 reaches us as one; given up after 15 s
    res = await fetch('/files.json', {cache: 'no-store', headers: etag ? {'If-None-Match': etag} : {}, signal: AbortSignal.timeout(30e3)});
    await cache.put('/__files_checked__', new Response(String(Date.now()))); // (asked: not again for 10 minutes; offline, next time)
    if (!res.ok) return; // (304: unchanged)
    text = await res.text();
  } catch (e) { return; } // Offline: on a later trigger
  const oldText = cached ? await cached.text() : '';
  let data;
  try { data = JSON.parse(text); } catch (e) { return; } // Cut off
  const map = listed(data);
  const save = () => cache.put('/files.json', filesJson(text, res.headers.get('etag'), map));
  if (text === oldText) return save(); // (a new ETag)
  // In place: 1. the core files already cached, BEFORE the new list takes
  // effect; if any can't be had, nothing changes (the next check retries)
  const stale = async p => { const r = await cache.match(p); return r && tsOf(r) < map.get(p); };
  const core = coreOf(data);
  const fresh = (await Promise.all(core.map(async p => await stale(p) && p))).filter(Boolean);
  // (all of them first, then all kept: a page is never half the old app and half the new, however slowly they come)
  const next = new Map(), into = {put: async (p, r) => { next.set(p, r); }};
  const ok = await Promise.all(fresh.map(p => fetchInto(p, map.get(p), into)));
  if (ok.includes(false)) throw new Error('core files could not be downloaded');
  await Promise.all([...next].map(([p, r]) => cache.put(p, r)));
  if (fresh.length) await appUpdated(cache);
  const shell = await cache.match('/404.html');
  if (shell) await cache.put('/', shell);
  // 2. The new list; files no longer on it go
  await save();
  let oldMap = new Map();
  try { if (oldText) oldMap = listed(JSON.parse(oldText)); } catch (e) { /* unreadable */ }
  files = map;
  await Promise.all([...oldMap.keys()].filter(p => !map.has(p)).map(p => cache.delete(p)));
  (await self.clients.matchAll()).forEach(c => c.postMessage({type: 'filesupdated'}));
  // 3. The dictionaries already downloaded that changed (the old copy is
  //    served until then), two at a time
  const jobs = [];
  for (const p of map.keys()) if (!core.includes(p) && p !== '/files.json' && await stale(p)) jobs.push(p);
  const worker = async () => { for (let p; (p = jobs.shift());) await fetchInto(p, map.get(p), cache, 0, 'low'); };
  await Promise.all([worker(), worker()]);
}

// The other caches go, if the one kept is really there and complete. (After
// a restart, installed is found again from the caches, not the network:
// page requests wait for activation.)
async function activate() {
  installed ||= await installedCache();
  const keys = await ours();
  if (installed && keys.includes(installed)) {
    if (await (await caches.open(installed)).match('/__install_complete__'))
      await Promise.all(keys.filter(k => k !== installed).map(k => caches.delete(k)));
    else console.warn('The new cache is incomplete: keeping the old ones until an install succeeds.');
    current = installed;
  }
  await self.clients.claim();
}

async function handleFetch(request, path, event) {
  if (request.mode === 'navigate' || path.endsWith('.html') || path.endsWith('/')) {
    const p = await pageOf(path);
    // A directory without its slash (/swipe): to it with the slash, as
    // GitHub Pages does, so its page's relative addresses are its own
    if (p === '/404.html' && request.mode === 'navigate' && files.has(path + '/404.html')) {
      const u = new URL(request.url); u.pathname += '/';
      return Response.redirect(u.href, 301);
    }
    const hit = await (await caches.open(await currentCache())).match(p);
    if (hit) return hit;
    if (p !== '/404.html') { // A page of its own (/swipe/404.html) not yet cached: downloaded
      const res = await cacheFirst(new Request(p), p, event).catch(() => null);
      if (res?.ok) return res;
    }
    return cacheFirst(new Request('/404.html'), '/404.html', event);
  }
  return cacheFirst(request, path, event);
}
// The file a page's address is: one files.json lists, else the app's page
async function pageOf(path) {
  await ensureFiles();
  const p = path.endsWith('/') ? path + '404.html' : path;
  return files.has(p) ? p : '/404.html';
}

// The manifest for the page's directory: the referrer's (a relative
// manifest.json from /khmer/music is requested as /khmer/manifest.json),
// else the request's
function manifest(path, referrer) {
  let dirs = [];
  try { if (new URL(referrer).origin === self.location.origin) dirs = new URL(referrer).pathname.split('/').filter(Boolean); } catch (e) { /* none */ }
  if (!dirs.length) dirs = path.split('/').filter(Boolean).slice(0, -1);
  const dir = dirs.length ? `/${dirs.join('/')}/` : '/', label = dirs.map(s => s[0].toUpperCase() + s.slice(1)).join(' ');
  return new Response(JSON.stringify({
    name: label ? `PeakSlab ${label}` : 'PeakSlab', short_name: label ? `PS ${label}` : 'PeakSlab', description: 'A dictionary app.',
    theme_color: '#664433', background_color: '#664433', display: 'standalone', scope: dir, start_url: dir,
    icons: [...['32x32', '192x192', '512x512'].map(s => ({src: `/peak${s}.png`, sizes: s, type: 'image/png'})), {src: '/peakslab.svg', sizes: 'any'}],
    share_target: {action: dir, method: 'GET', enctype: 'application/x-www-form-urlencoded', params: {text: 'text'}},
  }), {headers: {'Content-Type': 'application/manifest+json'}});
}

// The cache, else a fresh copy in an old cache (copied forward), else the
// network (cached, so it works offline from now on)
async function cacheFirst(request, path, event) {
  await ensureFiles();
  const name = await currentCache();
  const cache = await caches.open(name);
  const hit = (await cache.match(path)) || (await cache.match(request));
  if (hit) return hit;
  const ts = files.get(path);
  const other = await freshIn((await ours()).filter(k => k !== name).reverse(), path, ts).catch(() => null);
  if (other) {
    cache.put(path, other.clone()).catch(() => {});
    return other;
  }
  try {
    const res = await (ts ? fetch(versioned(path, ts), {cache: 'no-cache'}) : fetch(request));
    // (A dictionary no longer listed is served, not cached)
    if (res.ok && !outdated(res, ts) && !(DICT_RE.test(path) && files.size && !files.has(path))) {
      const kept = tagged(res.clone(), ts || Date.now()).then(t => cache.put(path, t)).catch(e => console.warn(`Keeping ${path} failed:`, e));
      event ? event.waitUntil(kept) : await kept; // (the page has it as it comes in: it shows how far it is)
    }
    return res;
  } catch (e) {
    return new Response('Offline', {status: 503});
  }
}
