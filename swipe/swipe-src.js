"use strict";
// PeakSlab Swipe: the Bible a passage a screen, like reels. Swipe up for the next passage, down to go back,
// left for another book (always somewhere you haven't read yet), right back to where you were (left again: on through
// where you've been, then another book). A double tap saves it (it comes back now and then, spaced out). The plan is every book in Bible order (or, in Settings, roughly chronological):
// wherever you wander it keeps your place in each book and brings you back to your journey. When you go to another book it tries a passage from inside one, and watches what
// you do with it (how long you stay, whether you read on, save it or swipe it away) to learn which books
// to bring you more of. Every book has its own look (themes.js). Read with the PeakSlab engine
// (/peakworker.js, the same .peak.m77 files as the rest of the site, cached offline by /sw.js). Comments
// go to the comments server (utils/swipe-server/), or stay on this device when there isn't one; the
// commentaries' notes are there too, each commentary a comment, its other paragraphs replies. A verse can be
// recorded (read aloud, filed under a translation: Listen plays it) and corrected, and a comment can be
// spoken: these go to the comments server too, the recordings as Opus at 24 kbps.

// The shared comments server (utils/swipe-server/README.md). Empty: comments and likes stay on this device.
const COMMENTS_SERVER = 'https://peakslab-swipe.peakslab.workers.dev';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const KEY = 'swipe-v1';
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d } catch (e) { return d } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { /* private mode */ } };

// ---- The books ----
// [code (as the .peak files have them), English name, genre]
const BOOKS = [
	['gen', 'Genesis', 'law'], ['exo', 'Exodus', 'law'], ['lev', 'Leviticus', 'law'], ['num', 'Numbers', 'law'], ['deu', 'Deuteronomy', 'law'],
	['jos', 'Joshua', 'history'], ['jdg', 'Judges', 'history'], ['rut', 'Ruth', 'history'], ['1sa', '1 Samuel', 'history'], ['2sa', '2 Samuel', 'history'],
	['1ki', '1 Kings', 'history'], ['2ki', '2 Kings', 'history'], ['1ch', '1 Chronicles', 'history'], ['2ch', '2 Chronicles', 'history'],
	['ezr', 'Ezra', 'history'], ['neh', 'Nehemiah', 'history'], ['est', 'Esther', 'history'],
	['job', 'Job', 'wisdom'], ['psa', 'Psalms', 'wisdom'], ['pro', 'Proverbs', 'wisdom'], ['ecc', 'Ecclesiastes', 'wisdom'], ['sol', 'Song of Songs', 'wisdom'],
	['isa', 'Isaiah', 'prophets'], ['jer', 'Jeremiah', 'prophets'], ['lam', 'Lamentations', 'prophets'], ['eze', 'Ezekiel', 'prophets'], ['dan', 'Daniel', 'prophets'],
	['hos', 'Hosea', 'minor'], ['joe', 'Joel', 'minor'], ['amo', 'Amos', 'minor'], ['oba', 'Obadiah', 'minor'], ['jon', 'Jonah', 'minor'], ['mic', 'Micah', 'minor'],
	['nah', 'Nahum', 'minor'], ['hab', 'Habakkuk', 'minor'], ['zep', 'Zephaniah', 'minor'], ['hag', 'Haggai', 'minor'], ['zec', 'Zechariah', 'minor'], ['mal', 'Malachi', 'minor'],
	['mat', 'Matthew', 'gospels'], ['mar', 'Mark', 'gospels'], ['luk', 'Luke', 'gospels'], ['joh', 'John', 'gospels'], ['act', 'Acts', 'acts'],
	['rom', 'Romans', 'paul'], ['1co', '1 Corinthians', 'paul'], ['2co', '2 Corinthians', 'paul'], ['gal', 'Galatians', 'paul'], ['eph', 'Ephesians', 'paul'],
	['phi', 'Philippians', 'paul'], ['col', 'Colossians', 'paul'], ['1th', '1 Thessalonians', 'paul'], ['2th', '2 Thessalonians', 'paul'],
	['1ti', '1 Timothy', 'paul'], ['2ti', '2 Timothy', 'paul'], ['tit', 'Titus', 'paul'], ['phm', 'Philemon', 'paul'],
	['heb', 'Hebrews', 'letters'], ['jam', 'James', 'letters'], ['1pe', '1 Peter', 'letters'], ['2pe', '2 Peter', 'letters'],
	['1jo', '1 John', 'letters'], ['2jo', '2 John', 'letters'], ['3jo', '3 John', 'letters'], ['jud', 'Jude', 'letters'], ['rev', 'Revelation', 'apocalypse'],
];
const BOOK = Object.fromEntries(BOOKS.map(([c, n, g]) => [c, {code: c, en: n, genre: g}]));
// The journey: book by book in about the order things happened (the Old Testament) and were written (the
// letters). Approximate: books overlap, and the order of some is argued about.
const CHRONO = ('gen job exo lev num deu jos jdg rut 1sa 2sa 1ch psa 1ki pro sol ecc 2ch joe jon amo hos 2ki isa mic nah zep hab ' +
	'jer lam oba eze dan ezr hag zec est neh mal mat mar luk joh act jam gal 1th 2th 1co 2co rom eph phi col phm 1ti tit 1pe heb 2ti 2pe jud 1jo 2jo 3jo rev').split(' ');
const CANON = BOOKS.map(b => b[0]);

// Short names for the commentaries (files.json's descriptions are long)
// The commentaries' names (each one's username in the comments)
const NOTE_NAMES = {
	'en-tn': 'Translation Notes', 'en-jfb': 'Jamieson-Fausset-Brown Commentary', 'en-mhc': 'Matthew Henry’s Commentary',
	'en-mhcc': 'Matthew Henry’s Concise Commentary', 'en-tyndale': 'Tyndale Open Study Notes', 'en-bc': 'English Bible Commentary',
	'en-gill': 'John Gill’s Exposition', 'en-clarke': 'Adam Clarke’s Commentary', 'en-wesley': 'John Wesley’s Notes', 'en-barnes': 'Barnes’ Notes', 'en-spurgeon': 'Spurgeon’s Treasury of David',
	'km-tn': 'កំណត់ចំណាំសម្រាប់អ្នកបកប្រែ', 'lo-biblecommentary': 'ຄູ່ມືອະທິບາຍພຣະຄຳພີ',
};
// The Treasury of Scripture Knowledge, Enhanced: the cross references (refsIn), which pick passages too (fromSaved); not among the
// commentaries (nor the original one, which it has all of)
const TSK = 'english/bible/notes/en-tsk.peak.m77', isTsk = p => /\/en-tske?\.peak/.test(p);
const DEFAULT_TRS = ['english/bible/text/en-bsb.peak.m77']; // (the BSB: plain modern English, and the one the audio Bible reads)
// The Hebrew Old Testament and the Greek New (STEPBible's, word by word with Strong's numbers), and both as one
// translation: Original languages
const ORIG = {ot: 'biblical-hebrew/bible/text/hbo-tahot.peak.m77', nt: 'ancient-greek/bible/text/grc-tagnt.peak.m77'};
const ORIGINAL = 'original';
const filesOf = p => p === ORIGINAL ? [ORIG.ot, ORIG.nt] : S.collabs?.[p] ? [...new Set([S.collabs[p].base, ...refsOf(p)].flatMap(filesOf))] : [p]; // (one made together: those it's from)
// Those shown with a translation made together, to go by: your own choice of them (S.refs), or else its owner's
const theirRefs = p => S.collabs[p].refs?.length || S.collabs[p].full ? S.collabs[p].refs || [] : [S.collabs[p].base], refsOf = p => S.refs?.[p] || theirRefs(p);
const mayEdit = p => S.collabs?.[p] ? S.collabs[p].can !== false : isMine(p); // (only an open translation, by who its owner lets; every other's closed, but for a file of your own on this device)
const HEAVY_NOTES = ['mhc', 'gill', 'clarke'].map(n => `english/bible/notes/en-${n}.peak.m77`); // 6 to 12 MB: off until chosen

// ---- What's saved ----
const S = Object.assign({
	trs: DEFAULT_TRS, notes: null, layout: 'stack', size: 18, order: 'canon', name: '', server: '',
	pos: {}, read: {}, mode: 'journey', detour: null, streak: 0, bored: 0, interest: {}, taste: {}, recent: [], liked: {}, device: '', helped: false, edits: {}, auth: null, again: {}, days: {}, hl: {}, hlColor: 'y',
}, load(KEY, {}));
for (const k in S.hl) if (typeof S.hl[k] === 'string') S.hl[k] = {y: S.hl[k]}; // (highlights from before colours: yellow)
S.device ||= (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36));
// Saved. (Swipe open twice, a tab and the installed app: what the other's saved since is taken in first, not written over)
const rawS = () => { try { return localStorage.getItem(KEY) } catch (e) { return null } };
let savedS = rawS();
function persist() {
	const now = rawS();
	if (now && now !== savedS) { const was = savedS; savedS = now; try { takeIn(JSON.parse(now), JSON.parse(was || '{}')) } catch (e) { console.warn('The other window’s:', e) } }
	save(KEY, S); savedS = rawS();
}
const glosses = () => { const l = document.documentElement.classList; l.toggle('gloss', !!S.gloss); l.toggle('gram', !!S.gram) }; // (Settings: each Hebrew and Greek word's gloss under it, and its grammar)
glosses();
if (!S.canon) { S.order = 'canon'; S.canon = 1 } // (Bible order became the default: chronological was everyone's before)
const order = () => S.order === 'canon' ? CANON : CHRONO;

// What's worked on in Create (Translate, Tag, Record, Commentary) is its own, apart from what's read: S.work, chosen in
// Create's menu (at first: your first Bible then). There, it comes before the Bibles you read; elsewhere it isn't shown
const work = () => S.work || S.trs.find(p => p !== ORIGINAL) || S.trs[0];
const shown = () => CREATE[S.view] ? [work(), ...S.trs.filter(p => p !== work())] : S.trs;
let came = 0; // (when the last of a first Bible's download came in)
const allTexts = () => [...new Set([...S.trs, work()])];
// (an address that isn't https: no cache there. Nothing's kept, and it works)
if (!window.caches) { const none = async () => undefined, c = {match: none, put: none, delete: none, keys: async () => []}; window.caches = {...c, open: async () => c} }
// ---- The engine (peakworker.js): load a file, its headwords, its entries ----
const engine = (() => {
	const worker = new Worker('/peakworker.js', {name: JSON.stringify(allTexts().flatMap(filesOf))}); // (its name: what to read from the cache early)
	worker.onerror = () => { starting &&= 'failed'; status('Couldn’t load the Bible’s engine. Check your connection and reload.') };
	const files = (window.FILES || fetch('/files.json', {cache: 'no-cache'})).then(r => r.json()).then(f => { f.dicts.push(...Object.keys(S.mine || {}).map(p => mineEntry(p))); return f }); // (and your own files)
	const entry = async path => (await files).dicts.find(d => d[0] === path);
	const ts = async path => { const f = await files; return ((f.dicts.find(d => d[0] === path) || f.core.find(c => c[0] === path)) || [])[1] || 0 };
	const paths = [], ready = [], dids = new Map(), waits = new Map();
	let tag = 0, wasm = null;
	worker.onmessage = async ({data: m}) => {
		if (m.type === 'needwasm') {
			// (a failed download or compile is tried again, twice: otherwise the worker waits for it forever)
			for (let i = 0; ; i++) {
				try {
					wasm ??= fetch(`/peak.wasm?v=${await ts('peak.wasm')}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer() }).then(b => WebAssembly.compile(b));
					worker.postMessage({type: 'wasm', wasm: await wasm});
					break;
				} catch (err) {
					console.warn('peak.wasm', err); wasm = null;
					if (i === 2) { starting &&= 'failed'; status(`Couldn't load the Bible's engine (${err.message}). Check your connection and reload.`); break }
					await new Promise(r => setTimeout(r, 1000 * (i + 1)));
				}
			}
		} else if (m.type === 'needbytes') {
			const path = paths[m.did], e = await entry(path);
			const have = isMine(path) || await caches.match('/' + path).catch(() => null); // (here already: only opened)
			status(have ? `Opening ${label(path)}…` : `Downloading ${label(path)}${e ? ` (${(e[7] / 1e6).toFixed(1)} MB, once)` : ''}…`);
			try {
				const buf = isMine(path) ? await blobs.get(path) : await fetch(`/${path}?v=${e ? e[1] : 0}`).then(async r => {
					if (!r.ok) throw new Error(r.status);
					if (have || !e || !$('#loadMsg') || path !== filesOf(S.trs[0])[0]) return r.arrayBuffer();
					const bs = []; // (the first one, waited for: how far it is)
					for (let n = 0, rd = r.body.getReader(), x; !(x = await rd.read()).done;) { bs.push(x.value); n += x.value.length; came = Date.now(); status(`Downloading ${label(path)}… ${Math.min(100, Math.round(n / e[7] * 100))}%`) }
					return new Blob(bs).arrayBuffer();
				});
				worker.postMessage({type: 'bytes', did: m.did, buf}, [buf]);
			} catch (err) { console.warn(path, err); worker.postMessage({type: 'bytes', did: m.did, buf: null}) }
		} else if (m.type === 'loaded' || m.type === 'loadfailed') ready[m.did]?.(m.type === 'loaded');
		else if (m.type === 'rendered') { const w = waits.get(m.tag); if (w) { waits.delete(m.tag); w(m) } }
	};
	const ask = msg => new Promise(res => { const t = ++tag; waits.set(t, res); worker.postMessage({...msg, tag: t}) });
	const started = files.then(async () => worker.postMessage({type: 'init', id: 1, wasmTimestamp: await ts('peak.wasm')}));
	// The file loaded: its number, or null
	function open(path) {
		if (!dids.has(path)) dids.set(path, (async () => {
			const did = paths.length; paths.push(path);
			const ok = new Promise(r => ready[did] = r);
			await started;
			const e = await entry(path);
			if (!e) return null;
			worker.postMessage({type: 'load', did, msg: [path, path, e[3]], timestamp: e[1]});
			if (await ok) return did;
			dids.delete(path); // (asked again, tried again)
			return null;
		})());
		return dids.get(path);
	}
	// (one of your own files, deleted)
	const forget = path => { dids.get(path)?.then(did => { if (did != null) worker.postMessage({type: 'destroy', did}) }); dids.delete(path) };
	return {
		files, open, ts, forget,
		heads: async did => (await ask({type: 'heads', did})).heads,
		// A slab's files named each of words: [filetype, bytes, its details], or null
		media: async (did, words) => (await ask({type: 'media', did, words})).files,
		find: async (did, query, max) => {
			// (answered in order: the empty question after it answered first, the worker's one from before there was a search, kept
			// by mistake as the new one: dropped, and a reload gets it)
			const r = await Promise.race([ask({type: 'find', did, query, st: 0, max}), ask({type: 'renderlines', did, lines: []})]);
			if (r.hits) return r.hits;
			for (const k of await caches.keys()) await (await caches.open(k)).delete('/peakworker.js');
			throw new Error('old worker');
		}, // (0: anywhere in the text, * + ! ^ @ as in PeakSlab)
		render: async (did, lines) => lines.length ? (await ask({type: 'renderlines', did, lines: lines.map(i => [i, 3])})).entries : [], // (3: the first index)
	};
})();

// ---- Your own files: Bibles and commentaries (.peak, .peak.m77) from this device, kept on it (blobs) and nowhere else.
// S.mine: {path: {name, ts, size}}. The path's like the site's (mine/bible/text/en-my_1abc.peak.m77), so everything else
// takes one as any other; its name is a number, and neither its text nor its name is ever sent ----
const isMine = p => /^(mine\/|[a-z]+-my_)/.test(p); // (a path, or its noteKey)
const mineEntry = (p, x = S.mine[p]) => [p, x.ts, x.name, 1 << 20, 0, '', 0, x.size]; // (as in files.json; room for its longest entry)
const sentKey = path => isMine(path) ? langOf(path) + '-mine' : noteKey(path); // (a comment on it: only its language)
const label = path => S.mine?.[path] ? S.mine[path].name : path === ORIGINAL ? 'Original languages' : S.collabs?.[path]?.abbr || S.collabs?.[path]?.name || path.split('/').pop().replace(/\.peak(\.m77)?$/, '').toUpperCase();
const noteKey = path => path.split('/').pop().replace(/\.peak(\.m77)?$/, '');
const stripTags = s => String(s || '').replace(/<[^>]*>/g, '');
const REF = /^([0-9a-z]{3}) (\d+)\.(\d+)/;

// ---- A Bible text: which verses it has, a chapter's verses ----
class Text {
	constructor(path, did, heads) {
		this.path = path; this.did = did; this.chapters = new Map(); this.books = new Map(); this.cache = new Map(); this.names = {};
		heads.forEach((h, i) => {
			const m = REF.exec(h); if (!m) return;
			const k = m[1] + ' ' + +m[2];
			if (!this.chapters.has(k)) { this.chapters.set(k, []); (this.books.get(m[1]) || this.books.set(m[1], []).get(m[1])).push(+m[2]) }
			this.chapters.get(k).push([+m[3], i]);
		});
		for (const cs of this.books.values()) cs.sort((a, b) => a - b);
	}
	// Every book's name in this translation (from its first verse's title: "លោកុប្បត្តិ 1:1")
	async loadNames() {
		const bs = [...this.books.keys()], lines = bs.map(b => this.chapters.get(b + ' ' + this.books.get(b)[0])[0][1]);
		(await engine.render(this.did, lines)).forEach((e, i) => {
			const f = e?.body.split('\t');
			if (f?.length > 1) this.names[bs[i]] = stripTags(f[0]).replace(/\s*\d+\s*:\s*[\d\-–]+\s*$/, '').trim();
		});
	}
	// A chapter's verses: Map(verse -> {html, para}) (para: a new paragraph starts)
	chapter(b, c) {
		const k = b + ' ' + c;
		if (!this.cache.has(k)) this.cache.set(k, (async () => {
			const vs = this.chapters.get(k) || [];
			const es = await engine.render(this.did, vs.map(v => v[1]));
			const out = new Map();
			es.forEach((e, i) => {
				if (!e) return;
				const f = e.body.split('\t'), raw = f.pop(); // (its title, "Genesis 1:1", then its text)
				if (!this.names[b] && f.length) this.names[b] = stripTags(f[0]).replace(/\s*\d+\s*:\s*[\d\-–]+\s*$/, '').trim();
				const {text, strongs} = parseVerse(raw);
				out.set(vs[i][0], {para: /^\s*¶/.test(stripTags(raw)), text, raw, strongs, html: verseHtml(text, langOf(this.path), null, strongs)});
			});
			return out;
		})().catch(e => { this.cache.delete(k); throw e })); // (not got: tried again)
		return this.cache.get(k);
	}
}
// Both originals as one translation: the Hebrew's books, then the Greek's
class Merged {
	constructor(path, parts) {
		this.path = path; this.parts = parts; this.books = new Map(); this.chapters = new Map(); this.names = {};
		for (const t of parts) { for (const [b, cs] of t.books) this.books.set(b, cs); for (const [k, vs] of t.chapters) this.chapters.set(k, vs); Object.assign(this.names, t.names) }
	}
	chapter(b, c) { return this.parts.find(t => t.books.has(b)).chapter(b, c) }
}
// An open translation (Settings: Start an open translation): the verses of the one it's made from, each as people have
// translated it (their corrections, under its id: the most approved, then the newest); not yet: blank, or (full) as it was
// (of a verse's versions, the one shown: the most approved, then the newest; its original, if it began as another's text, is
// one of them, the oldest: firstText, with its votes)
const byVotes = (x, y) => (y.up || 0) - (y.down || 0) - (x.up || 0) + (x.down || 0) || y.ts - x.ts;
const firstText = (d, tr, v, text) => ({up: 0, down: 0, vote: null, ...d.origs?.find(o => o.tr === tr && o.v === v), id: 'orig', v, text, ts: 0});
class Collab {
	constructor(path, base, full) { Object.assign(this, {path, base, full, books: base.books, chapters: base.chapters, names: full ? base.names : {}}) }
	async chapter(b, c) {
		const asked = social.chapter(b, c), [from, d] = await Promise.all([this.base.chapter(b, c), Promise.race([asked, wait(2000).then(() => ({offline: true}))])]), best = new Map(), lang = langOf(this.path);
		asked.then(x => x !== d && !x.offline && current?.b === b && current.c === c && redraw()).catch(() => {}); // (too slow: drawn again when it's here)
		if (this.full) for (const o of d.origs || []) if (o.tr === this.path) best.set(o.v, firstText(d, o.tr, o.v, ''));
		for (const e of d.edits || []) if (e.tr === this.path && e.text) best.set(e.v, [best.get(e.v) || (this.full ? firstText(d, e.tr, e.v, '') : e), e].sort(byVotes)[0]);
		return new Map([...from].map(([v, x]) => { const text = best.get(v)?.text || ''; return [v, this.full && !text ? x : {para: x.para, text, strongs: null,
			html: text ? verseHtml(text, lang) : `<span class="missing">${d.offline ? 'Not loaded yet: the connection is slow, or there’s none' : 'Not translated yet: Edit, to translate it'}</span>`}] }));
	}
}
// A verse's text: the markup (word tags, Strong's) out
const plain = raw => stripTags(raw).replace(/¶/g, '').replace(/\s+/g, ' ').trim();
// ...and where its Strong's numbers were (<p-w s=G3056>word</p-w>): {text (as plain's), strongs: [[from, to, 'G3056']]}
function parseVerse(raw) {
	// (word by word, the Hebrew's and Greek's: word|transliteration|gloss|Strong's|grammar ¦ ...: each word with its
	// Strong's number, its gloss and its grammar, [from, to, 'H430', 'God', 'HNcmpa'])
	if (/<p-il\b/.test(raw)) {
		let text = '';
		const strongs = [];
		for (const w of stripTags(raw).split(' ¦ ')) {
			const [x = '', , g = '', sn, m = ''] = w.split('|').map(f => f.replace(/¶/g, '').trim());
			if (!x) continue;
			if (text && !text.endsWith('־')) text += ' '; // (joined by a maqaf: one)
			strongs.push([text.length, (text += x).length, /[GH]\d+/.exec(sn || '')?.[0] || '', g, m]);
		}
		return {text, strongs};
	}
	let text = '', gap = false;
	const strongs = [];
	for (const [, s, inner, other] of String(raw).matchAll(/<p-w s="?([^">\s]+)"?>([^<]*)<\/p-w>|([^<]+|<[^>]*>)/g)) {
		const from = text.length + (gap && text ? 1 : 0);
		for (const ch of (inner ?? (other.startsWith('<') ? '' : other)).replace(/¶/g, '')) {
			if (/\s/.test(ch)) { gap = true; continue }
			if (gap && text) text += ' ';
			gap = false; text += ch;
		}
		if (s && text.length > from) strongs.push([from, text.length, s]);
	}
	return {text, strongs};
}
// A verse's words (each a word the browser's dictionary finds, or the text marks; cut further at cut's places): [{s, w (a word's number), at}]
const segmenters = {};
function wordsOf(text, lang = 'en', cut = []) {
	const seg = segmenters[lang] ||= (() => { try { return new Intl.Segmenter(lang, {granularity: 'word'}) } catch (e) { return new Intl.Segmenter('en', {granularity: 'word'}) } })();
	const out = [], marked = text.includes('\u200b'); // (a text that marks its words, a zero width space between them: its words, not the dictionary's)
	for (const x of seg.segment(text)) {
		if (!x.isWordLike) { out.push({s: x.segment, at: x.index}); continue }
		const last = out.at(-1);
		if (marked && last?.word && last.at + last.s.length === x.index) { out.pop(); x.segment = last.s + x.segment; x.index = last.at }
		const end = x.index + x.segment.length, at = [x.index, ...cut.filter(o => o > x.index && o < end), end];
		for (let i = 0; i + 1 < at.length; i++) out.push({s: text.slice(at[i], at[i + 1]), at: at[i], word: true});
	}
	let w = 0;
	for (const x of out) if (x.word) x.w = w++;
	return out;
}
// A translation's language: its file's name's start ("km-ulb": km)
const langOf = path => noteKey(path).split('-')[0];
// Shown: each word its own (numbered, to highlight; Khmer's split by the browser's dictionary), its
// {implied words} in italics, the words in marks highlighted in their colours (marks: word → colour; and the
// spaces between two words of one colour)
// (a word in a Strong's number's span: tap it for its entry)
function verseHtml(text, lang = 'en', marks, strongs, cut) {
	const xs = wordsOf(text, lang, cut);
	return xs.map((x, i) => {
		const st = x.w != null && strongs?.find(([a, z]) => x.at >= a && x.at < z), sn = st?.[2], first = st?.[0] === x.at, gl = first && st[3], gm = first && st[4]; // (a gloss and the grammar: under the original's word, if they're on)
		if (x.w != null) return `<span data-w="${x.w}"${sn ? ` data-s="${esc(sn)}"` : ''}${gl ? ` data-g="${esc(gl)}"` : ''}${gm ? ` data-m="${esc(gm)}"` : ''}${marks?.has(x.w) ? ` data-hl="${marks.get(x.w)}"` : ''}>${esc(x.s)}</span>`;
		const h = esc(x.s).replace(/\{/g, '<i>').replace(/\}/g, '</i>'), c = marks?.get(xs[i - 1]?.w);
		return c && c === marks.get(xs[i + 1]?.w) && /^\s+$/.test(x.s) ? `<span data-hl="${c}">${h}</span>` : h;
	}).join('');
}
const spoken = text => (text || '').replace(/[{}]/g, '');
// A verse as you have it: your correction (Edit) in its place, if you made one
const editKey = (path, b, c, v) => `${noteKey(path)} ${b} ${c}:${v}`;
const verseIn = (t, ch, b, c, v) => { const e = S.edits[editKey(t.path, b, c, v)], x = ch.get(v); return e == null || !mayEdit(t.path) ? x : {...x, text: e, strongs: null, html: verseHtml(e, langOf(t.path)), edited: true} };
// Highlights: the words you highlighted, in a translation, by colour: S.hl["km-ulb gen 1:1"] = {y: "2-4", g: "9"} (the words' numbers)
const HL = ['y', 'o', 'r', 'p', 'v', 'b', 't', 'g', 'n']; // (yellow, orange, red, pink, purple, blue, teal, green, brown: index.html has them, and the palace; x: the eraser)
let hlMode = false; // (🖍 on: a touch on a word highlights it, no holding)
const hlOf = (path, b, c, v) => new Map(Object.entries(S.hl[editKey(path, b, c, v)] || {}).flatMap(([c, r]) => expand(r).map(w => [w, c])));

// ---- A commentary: which verses it has notes on, a chapter's notes ----
class Notes {
	constructor(path, did, heads) {
		this.path = path; this.did = did; this.byChap = new Map(); this.cache = new Map();
		heads.forEach((h, i) => {
			const m = REF.exec(h); if (!m) return; // (a book's introduction: not a passage's)
			const k = m[1] + ' ' + +m[2];
			(this.byChap.get(k) || this.byChap.set(k, []).get(k)).push([+m[3], i]);
		});
	}
	// A chapter's notes: [{c, v, c2, v2, ref, html}]: where each starts (its headword) and ends (its title's range)
	chapter(b, c) {
		const k = b + ' ' + c;
		if (!this.cache.has(k)) this.cache.set(k, (async () => {
			const ns = this.byChap.get(k) || [];
			const es = await engine.render(this.did, ns.map(n => n[1]));
			return es.map((e, i) => {
				if (!e) return null;
				const v = ns[i][0], f = e.body.split('\t'), html = f.pop(), ref = stripTags(f[0] || e.header);
				const r = /(\d+)\s*:\s*(\d+)(?:\s*[–—-]\s*(?:(\d+)\s*:\s*)?(\d+))?/.exec(ref) || [];
				const c2 = r[4] ? +(r[3] || c) : c, v2 = r[4] ? +r[4] : v;
				return {c, v, c2, v2: c2 === c ? Math.max(v, v2) : v2, ref, html};
			}).filter(Boolean);
		})());
		return this.cache.get(k);
	}
	// This passage's notes
	async on(b, c, v1, v2) {
		return (await this.chapter(b, c)).filter(n => n.v <= v2 && (n.c2 > c || n.v2 >= v1));
	}
}

// ---- What's loaded ----
const texts = new Map(), notes = new Map();
async function openText(path) {
	if (path === ORIGINAL) {
		if (!texts.has(path)) { const ts = (await Promise.all(filesOf(path).map(openText))).filter(Boolean); if (!ts.length) return null; texts.set(path, new Merged(path, ts)) }
		return texts.get(path);
	}
	if (S.collabs?.[path]) {
		if (!texts.has(path)) { const base = await openText(S.collabs[path].base); if (!base) return null; texts.set(path, new Collab(path, base, S.collabs[path].full)) }
		return texts.get(path);
	}
	const did = await engine.open(path); if (did == null) return null;
	if (!texts.has(path)) { const t = new Text(path, did, await engine.heads(did)); await t.loadNames().catch(() => {}); texts.set(path, t) }
	return texts.get(path);
}
async function openNotes(path) {
	if (!notes.has(path)) notes.set(path, (async () => {
		const did = await engine.open(path); if (did == null) return null;
		return new Notes(path, did, await engine.heads(did));
	})().catch(e => { notes.delete(path); throw e })); // (not got: tried again next time)
	return notes.get(path);
}
const activeTexts = () => shown().map(p => texts.get(p)).filter(Boolean);
// The text whose verse numbering the cards follow: the first one chosen that has the book
// The one you read, listen, record, correct and comment in: always your first (the first that has the book)
const primary = b => activeTexts().find(t => t.books.has(b));
const has = b => !!primary(b);
// A book's name: always in your first translation's language (in the one after it, if the first hasn't that book)
const bookName = b => { for (const t of activeTexts()) if (t.names[b]) return t.names[b]; return BOOK[b]?.en || b };
// The languages you read (your translations'), in your order: comments and commentaries in them
const myLangs = () => [...new Set(shown().map(langOf))];
// The commentaries you've turned on: none until you say (a language's are offered when you first read a Bible in it)
async function notePaths() { const ds = new Set((await engine.files).dicts.map(d => d[0])); return (S.notes || []).filter(p => !isTsk(p) && ds.has(p)) } // (one taken off the site: gone)
const allNotes = async () => (await engine.files).dicts.filter(d => d[0].includes('/bible/notes/') && !d[0].includes('_articles') && !isTsk(d[0]));
// A Bible in a language whose commentaries you haven't been asked about: asked now, once (the light ones picked)
async function askNotes() {
	if (starting) return;
	const ns = await allNotes(), asked = S.notesAsked ||= [...new Set((S.notes || []).map(langOf))]; // (yours picked before: asked)
	const l = myLangs().find(l => !asked.includes(l) && ns.some(d => langOf(d[0]) === l));
	if (!l || document.querySelector('.sheet-bg')) return;
	const mine = ns.filter(d => langOf(d[0]) === l), ab = (await engine.files).abbr || {}, dir = Object.keys(ab).find(k => ab[k][0] === l);
	const lang = dir ? `${dir[0].toUpperCase()}${dir.slice(1).replace(/-/g, ' ')}` : l.toUpperCase();
	let pick = mine.map(d => d[0]).filter(p => !HEAVY_NOTES.includes(p));
	const s = sheet(`Commentaries in ${esc(lang)}`, `<p class="legend">Load the ${esc(lang)} commentaries? Their notes show in the comments on each verse. They download once, then work offline. (Settings → Commentaries, to change it later.)</p>
		<div class="chips">${mine.map(d => `<button class="chip nt-chip" data-p="${d[0]}" title="${esc(stripTags(d[2]))}">${esc(NOTE_NAMES[noteKey(d[0])] || label(d[0]))} <small>${(d[7] / 1e6).toFixed(1)}MB</small></button>`).join('')}</div>
		<div class="row" style="justify-content:center;margin-top:14px"><button class="btn" id="nNo">Not now</button><button class="btn" id="nYes" style="background:var(--accent);color:#fff;border-color:var(--accent)">Load them</button></div>`, {onclose: () => { if (!asked.includes(l)) asked.push(l); persist(); askNotes() }});
	const draw = () => s.querySelectorAll('.nt-chip').forEach(c => c.classList.toggle('on', pick.includes(c.dataset.p)));
	s.querySelectorAll('.nt-chip').forEach(c => c.onclick = () => { pick = pick.includes(c.dataset.p) ? pick.filter(p => p !== c.dataset.p) : [...pick, c.dataset.p]; draw() });
	draw();
	s.querySelector('#nNo').onclick = () => s.close();
	s.querySelector('#nYes').onclick = () => {
		S.notes = [...new Set([...(S.notes || []), ...pick])];
		pick.forEach(openNotes);
		s.close();
		if (current?.kind === 'passage') fillCounts(deck.querySelector('.card:last-child'), current);
	};
}

// ---- Where you are ----
const chaptersOf = b => primary(b)?.books.get(b) || [];
// (a chapter's verses, listed once: what's asked of every chapter at each swipe. seen: {the ranges read: how many of them it has}, counted
// once too, the last few: reading and tagging each have their own)
const NONE = [], listed = new WeakMap();
const chapOf = (t, b, c) => {
	const x = t?.chapters.get(b + ' ' + c);
	if (!x) return null;
	if (!listed.has(x)) listed.set(x, {vs: Object.freeze(x.map(v => v[0])), seen: new Map()});
	return listed.get(x);
};
const versesOf = (b, c) => chapOf(primary(b), b, c)?.vs || NONE;
const totalVerses = b => { const t = primary(b); return chaptersOf(b).reduce((n, c) => n + t.chapters.get(b + ' ' + c).length, 0) };
const refText = (b, c, v1, v2) => `${c}:${v1}${v2 > v1 ? '–' + v2 : ''}`;
// What you've read: each book's chapters' verses, as ranges ("1-5,8")
const expand = s => (s || '').split(',').filter(Boolean).flatMap(r => { const [a, z = a] = r.split('-').map(Number); return Array.from({length: z - a + 1}, (_, i) => a + i) });
const ranges = vs => { const o = []; for (const v of [...vs].sort((a, b) => a - b)) { const l = o.at(-1); if (l && v === l[1] + 1) l[1] = v; else o.push([v, v]) } return o.map(([a, z]) => a === z ? `${a}` : `${a}-${z}`).join(',') };
// Read: the verses marked; counted (count), each time again too (S.again), and how many a day (S.days)
// Food for the palace's pet: a chapter read, for 12 hours (palace.js); and what you've listened to of it. Older ones go
function stock(b, c, v1, v2, by) { // (by: whose voice: b the audio Bible's, p the phone's, r a recording)
	const now = Date.now(), k = `${b} ${c}`, old = (o, h) => { for (const x in o) if (now - o[x].ts > h * 36e5) delete o[x]; return o };
	if (v1) { const o = old(S.heard ||= {}, 72); o[k] = {v: ranges(new Set([...expand(o[k]?.v), ...versesOf(b, c).filter(v => v >= v1 && v <= v2)])), k: by, ts: now} }
	else old(S.larder ||= {}, 24)[k] = {ts: now};
}
delete S.stay; // (from when time in the palace was limited)
function markRead(b, c, v1, v2, count = true, st = S) {
	const book = st.read[b] ||= {};
	const set = new Set(expand(book[c])), idle = count && speech.idle(b, c, v1);
	for (const v of versesOf(b, c)) if (v >= v1 && v <= v2) {
		if (count) {
			const k = `${b} ${c}:${v}`, d = today();
			if (st.readDay?.day !== d) st.readDay = {day: d, k: []}; // (read again: counted once a day)
			if (idle && (!set.has(v) || !st.readDay.k.includes(k))) { const o = S.idle ||= {}; o[S.device] = {n: (o[S.device]?.n || 0) + 1, ts: Date.now()} }
			if (set.has(v) && !st.readDay.k.includes(k)) st.again[k] = (st.again[k] || 0) + 1;
			if (!st.readDay.k.includes(k)) st.readDay.k.push(k);
			st.days[d] = (st.days[d] || 0) + 1;
			if (st === S && (S.track || 'read') === 'read') views.add(b, c); // (read: a view, however quickly)
		}
		set.add(v);
	}
	const more = set.size > expand(book[c]).length;
	book[c] = ranges(set);
	if (count && st === trackOf('read') && (more ? versesOf(b, c).every(v => set.has(v)) : v2 >= versesOf(b, c).at(-1))) { stock(b, c); earn({b, c}) } // (the chapter's done, or done again)
}
const today = (ago = 0) => { const d = new Date(); d.setDate(d.getDate() - ago); return d.toLocaleDateString('en-CA') }; // (YYYY-MM-DD, here)
// ---- Two tracks, each its own place in every book, likes, swipes and progress: reading, and tagging (a
// verse done there when you've linked its words to the Hebrew or Greek). The one in use is in S itself;
// the other waits in S.tracks. ----
const TRACK = ['pos', 'read', 'mode', 'detour', 'streak', 'bored', 'interest', 'taste', 'recent', 'readAt', 'patience', 'again', 'days', 'liked', 'gone', 'since', 'readDay', 'trail'];
function useTrack(t) {
	const was = S.track || 'read';
	if (was === t) return;
	S.tracks ||= {};
	S.tracks[was] = Object.fromEntries(TRACK.map(k => [k, S[k]]));
	Object.assign(S, {pos: {}, read: {}, mode: 'journey', detour: null, streak: 0, bored: 0, interest: {}, taste: {}, recent: [], readAt: null, patience: undefined, again: {}, days: {}, liked: {}, gone: {}, since: {}, trail: null}, S.tracks[t]);
	delete S.tracks[t];
	S.track = t;
	linkTag();
}
// Tagging's progress is a translation's own: your first translation's (S.tagRead, by translation), whichever is tagged
const tagRead = () => (S.tagRead ||= {})[noteKey(work())] ||= {};
const linkTag = () => { const st = (S.track || 'read') === 'tag' ? S : S.tracks?.tag; if (st) st.read = tagRead() };
if (!S.tagRead) S.tagRead = {[noteKey(work())]: ((S.track === 'tag' ? S : S.tracks?.tag)?.read) || {}}; // (from before: your first's)
linkTag();
const trackOf = t => (S.track || 'read') === t ? S : S.tracks?.[t] || {read: t === 'tag' ? tagRead() : {}, again: {}, days: {}, liked: {}};
const ownTrack = t => (S.track || 'read') === t ? S : ((S.tracks ||= {})[t] ||= {read: {}, again: {}, days: {}, liked: {}});
// Unsaved: gone, and kept gone on your other devices (when: a save after it counts)
const forget = k => { palaceSoon(); delete S.liked[k]; (S.gone ||= {})[k] = Date.now() };
// Started again from the start: these books' reading before now is forgotten, on your other devices too
// (but how many times you'd read each verse is kept: S.again)
const restart = (...bs) => { for (const b of bs) { for (const c in S.read[b]) for (const v of expand(S.read[b][c])) { const k = `${b} ${c}:${v}`; S.again[k] = (S.again[k] || 0) + 1 } delete S.read[b]; delete S.pos[b]; (S.since ||= {})[b] = Date.now() } };
// How many times you've read it (0: not yet)
const timesRead = (b, c, v) => new Set(expand(S.read[b]?.[c])).has(v) ? 1 + (S.again[`${b} ${c}:${v}`] || 0) : 0;
// How many times you've read all of a book
const timesBook = (b, st = S) => { let n = 1e9; for (const c of chaptersOf(b)) { const set = new Set(expand(st.read?.[b]?.[c])); for (const v of versesOf(b, c)) if (!(n = Math.min(n, set.has(v) + (st.again?.[`${b} ${c}:${v}`] || 0)))) return 0 } return n < 1e9 ? n : 0 };
function readCount(b, st = S) {
	const t = primary(b), read = st.read?.[b];
	let n = 0;
	for (const c in read) {
		const x = chapOf(t, b, c), r = read[c];
		if (!x) continue;
		if (!x.seen.has(r)) { if (x.seen.size > 3) x.seen.clear(); const has = new Set(expand(r)); x.seen.set(r, x.vs.filter(v => has.has(v)).length) }
		n += x.seen.get(r);
	}
	return n;
}
const isDone = (b, st = S) => { const t = totalVerses(b); return t > 0 && readCount(b, st) >= t };
const pct = b => { const t = totalVerses(b); return t ? +(tally().count(b) * 100 / t).toFixed(1) : 0 }; // (a book's ring: of what the tab you're in counts)
const bibleTotal = (st = S) => { let r = 0, t = 0; for (const b of order()) if (has(b)) { r += readCount(b, st); t += totalVerses(b) } return t ? r * 100 / t : 0 };
// (a chapter's verses read; tagging together: or tagged by anyone)
const readIn = (b, c) => new Set([...expand(S.read[b]?.[c]), ...(S.track === 'tag' ? othersIn(b, c) : [])]);
const firstUnread = b => { for (const c of chaptersOf(b)) { const read = readIn(b, c); const v = versesOf(b, c).find(v => !read.has(v)); if (v) return [c, v] } return null };
// The first verse at or after (c, v) you haven't read; null if you've read the rest of the book
function unreadFrom(b, c, v) {
	for (let at = [c, versesOf(b, c).find(x => x >= v) ?? v]; at; at = after(b, ...at)) if (!readIn(b, at[0]).has(at[1]) && versesOf(b, at[0]).includes(at[1])) return at;
	return null;
}
// Where you were in b: the first verse you haven't read from after the last passage you read there (else
// its first unread verse)
const posOf = b => (S.pos[b] && unreadFrom(b, ...S.pos[b])) || firstUnread(b) || [chaptersOf(b)[0] || 1, 1];
// The journey's book: the first unfinished one, in the plan's order
const journeyBook = () => order().find(b => has(b) && !isDone(b)) || order().find(has);
// The verse after (b, c, v), across chapters; null at the book's end
function after(b, c, v) {
	const n = versesOf(b, c).find(x => x > v);
	if (n) return [c, n];
	const nc = chaptersOf(b).find(x => x > c);
	return nc ? [nc, versesOf(b, nc)[0] || 1] : null;
}
// The verse before; null at the book's start
function before(b, c, v) {
	const p = versesOf(b, c).filter(x => x < v).at(-1);
	if (p) return [c, p];
	const pc = chaptersOf(b).filter(x => x < c).at(-1);
	return pc ? [pc, versesOf(b, pc).at(-1)] : null;
}
// From the old way of keeping your place (a place in each book, finished books)
if (S.done) {
	S.migrate = {done: S.done, pos: {...S.pos}};
	delete S.done;
}
function migrate() {
	const m = S.migrate; if (!m) return;
	for (const b in m.done) for (const c of chaptersOf(b)) markRead(b, c, 1, 999, false);
	for (const [b, [pc, pv]] of Object.entries(m.pos)) for (const c of chaptersOf(b)) if (c < pc) markRead(b, c, 1, 999, false); else if (c === pc && pv > 1) markRead(b, c, 1, pv - 1, false);
	delete S.migrate;
}

// A card: the verse at (c, v)
function passageCard(b, reason, at, extra) {
	const [c, v] = at || posOf(b);
	const vs = versesOf(b, c);
	const v1 = vs.find(x => x >= v) ?? vs[0] ?? 1;
	return {kind: 'passage', b, c, v1, v2: v1, reason, ...extra}; // (one verse)
}
// Back on the journey (quietly: just its next passage)
const journeyPassage = () => { S.mode = 'journey'; S.streak = S.bored = 0; return passageCard(journeyBook(), 'Back on your journey') };

// ---- What you like: interest in each book, learned from what you do ----
// Each passage is timed: long enough to read it (for its length) counts as attention. Reading on (up)
// counts, saving counts most, going back (down) a little, opening its comments or sharing it too;
// swiping it away (left) counts against, less so after reading it, more so at a glance.
const ATTN = card => {
	const chars = card.chars || 200, expected = Math.max(2500, Math.min(45000, chars * 55));
	return Math.min(2, (performance.now() - (card.t0 || performance.now())) / expected);
};
function learn(card, how) {
	if (card?.kind !== 'passage') return;
	const a = ATTN(card), quick = performance.now() - (card.t0 || 0) < 2500;
	const d = {up: .4 + .6 * Math.min(a, 1.5), save: 2, down: .2, comments: .6, share: 1, away: -1.2 + (a > .8 ? .6 : 0) - (quick ? .5 : 0)}[how] || 0;
	for (const k in S.interest) if ((S.interest[k] *= .97) ** 2 < .0004) delete S.interest[k];
	S.interest[card.b] = Math.max(-5, Math.min(10, (S.interest[card.b] || 0) + d));
	const g = BOOK[card.b].genre;
	S.taste[g] = Math.max(-5, Math.min(8, (S.taste[g] || 0) * .98 + d * .3));
}
const seen = b => { S.recent.push(b); S.recent = S.recent.slice(-16) };
// Another book. Mostly, while it's still learning, a taste: a passage from inside a book (a paragraph's
// start somewhere in it), the kinds you like more likely, the ones you've passed on less. Once some
// books have caught your interest, more and more often one of those, where you left off in it.
// How much a book pulls you: what you've done in it (interest), the verses you've saved in it, how much
// everyone likes it (the comments server's likes; here, without one, yours), and how far you are in it
let bookLikes = null; // {b: likes}, asked once a session
async function likesByBook() {
	if (!bookLikes) bookLikes = social.books().catch(() => ({}));
	return bookLikes;
}
async function pullOf() {
	const likes = await likesByBook(), saves = {};
	for (const x of Object.values(S.liked)) saves[x.b] = (saves[x.b] || 0) + 1;
	return b => {
		const t = totalVerses(b), p = t ? readCount(b) / t : 0;
		return (S.interest[b] || 0) + 1.2 * Math.log1p(saves[b] || 0) + .6 * Math.log1p(likes[b] || 0) + (p > 0 && p < 1 ? 1 + 2 * p : 0);
	};
}
const pickWeighted = (xs, w) => { let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (i < xs.length - 1 && (r -= w[i]) > 0) i++; return xs[i] };
// A chapter you're partway through (5 verses or more read, not all): the nearer done, the likelier; from
// its first unread verse
function unfinished(from) {
	const xs = [];
	for (const b of order().filter(b => has(b) && b !== from))
		for (const [c, r] of Object.entries(S.read[b] || {})) {
			const vs = versesOf(b, +c), set = new Set(expand(r)), n = vs.filter(v => set.has(v)).length;
			if (n >= 5 && n < vs.length) xs.push({b, c: +c, v: vs.find(v => !set.has(v)), w: n / vs.length});
		}
	if (!xs.length) return null;
	const x = pickWeighted(xs, xs.map(x => .3 + x.w));
	return passageCard(x.b, `Finish ${bookName(x.b)} ${x.c}`, [x.c, x.v], {side: x.b !== journeyBook()});
}
async function suggest(from) {
	const jb = journeyBook(), seq = order().filter(b => has(b) && !isDone(b) && b !== from && b !== jb);
	if (!seq.length) return journeyPassage();
	const f = Math.random() < .55 && unfinished(from);
	if (f) return f;
	const x = Math.random() < .35 && await fromSaved(from);
	if (x) return x;
	const pull = await pullOf(), last = S.recent.slice(-4);
	// The books that pull you, more and more often (where you left off in them)
	const fav = seq.filter(b => pull(b) > 1 && !last.includes(b)).sort((x, y) => pull(y) - pull(x)).slice(0, 6);
	const explore = fav.length ? Math.max(.3, .75 - fav.length * .08) : 1;
	if (Math.random() > explore) {
		const b = pickWeighted(fav, fav.map(b => pull(b)));
		return passageCard(b, readCount(b) ? `Back to ${bookName(b)}` : `More ${bookName(b)}`, posOf(b), {side: true});
	}
	// Else a taste from inside one: the kinds you like and the books that pull you more likely; Psalms and Proverbs too
	// while you're new (3 times, down to the same as any by 1000 verses read)
	const fresh = 1 + 2 * Math.max(0, 1 - readTotal() / 1000);
	const b = pickWeighted(seq, seq.map(b => {
		let w = Math.exp((S.taste[BOOK[b].genre] || 0) * .3) * Math.exp(Math.max(-3, Math.min(4, pull(b))) * .35);
		if (b === 'psa' || b === 'pro') w *= fresh;
		if (S.recent.includes(b)) w *= .25;
		if (BOOK[b].genre !== BOOK[from]?.genre) w *= 1.4;
		return w;
	}));
	// (a chapter with verses you haven't read, a paragraph's start among them)
	const unread = c => { const r = readIn(b, c); return versesOf(b, c).filter(v => !r.has(v)) };
	const cs = chaptersOf(b).filter(c => unread(c).length), c = cs[Math.floor(Math.random() * cs.length)];
	const ch = await primary(b).chapter(b, c), vs = unread(c);
	const starts = vs.filter(v => ch.get(v)?.para);
	const v = starts.length ? starts[Math.floor(Math.random() * starts.length)] : vs[Math.floor(Math.random() * vs.length)];
	return passageCard(b, `A taste of ${bookName(b)}`, [c, v], {probe: true, side: true});
}

// A verse's note in the TSK: [{on: the verse's words, refs: [[b, c, v, to verse, (in chapter)]]}]: verses side by side as one; those
// on no word of it last; not the chapter's outline (at its first verse: "Gen 1.3 the light;"), nor the verse itself
function crossRefs(html, b0, c0, v0) {
	const out = [];
	for (const [, p] of html.matchAll(/<p>(.*?)<\/p>/gs)) {
		if (/^<p-a>[^<]*<\/p-a>(?:–\d+)?,? [A-Za-z]/.test(p)) continue;
		const on = stripTags(/^<b>(.*?)<\/b>/.exec(p)?.[1] || '').replace(/^(?:(?:A\.M|B\.C|A\.D|cir|An)\.[^.]*\.\s*)+/i, '').split('.')[0].trim(), refs = [];
		for (const m of p.matchAll(/<p-a>(\S+) (\d+)\.(\d+)<\/p-a>(?:–(?:(\d+)|<p-a>\S+ (\d+)\.(\d+)<\/p-a>))?/g)) {
			const b = m[1].toLowerCase(), c = +m[2], v = +m[3], z = +(m[4] || m[6] || v), last = refs.at(-1);
			if (!has(b) || !versesOf(b, c).includes(v) || b === b0 && c === c0 && v === v0 && z === v) continue;
			if (last && !last[4] && !m[5] && last[0] === b && last[1] === c && v === last[3] + 1) last[3] = z; else refs.push([b, c, v, z, +m[5] || 0]);
		}
		if (refs.length) out.push({on, refs});
	}
	return [...out.filter(g => g.on), ...out.filter(g => !g.on)];
}
// One of the cross references of a passage you saved lately, now and then
async function fromSaved(from) {
	const lately = Object.values(S.liked).filter(x => Date.now() - x.at < 21 * DAY && has(x.b)).sort((x, y) => y.at - x.at).slice(0, 6);
	if (!lately.length) return null;
	const x = lately[Math.floor(Math.random() * lately.length)];
	const tsk = await openNotes(TSK).catch(() => null);
	if (!tsk) return null;
	const refs = (await tsk.on(x.b, x.c, x.v1, x.v2)).flatMap(n => crossRefs(n.html, x.b, x.c, n.v)).flatMap(g => g.refs)
		.filter(([b, c, v]) => b !== from && !(b === x.b && c === x.c && v >= x.v1 && v <= x.v2) && !timesRead(b, c, v));
	if (!refs.length) return null;
	const [b, c, v] = refs[Math.floor(Math.random() * refs.length)];
	return passageCard(b, `Because you saved ${bookName(x.b)} ${refText(x.b, x.c, x.v1, x.v2)}`, [c, v], {side: true});
}

// ---- Saved passages come back, spaced out: a day, 3, a week, 2 weeks, 5, 12, 26 ----
// Back again: right, you want it more (later than last time); left, never again (and unsaved).
const DAY = 864e5, STEPS = [1, 3, 7, 16, 35, 80, 180];
const likeKey = x => `${x.b} ${x.c}:${x.v1}-${x.v2}`;
function remember(card, st = S) {
	palaceSoon();
	(st.liked ||= {})[likeKey(card)] ||= {b: card.b, c: card.c, v1: card.v1, v2: card.v2, at: Date.now(), step: 0, due: Date.now() + DAY};
}
// ---- Your categories: saved verses under names of your own (Healing), each a room in your palace's own wing. S.cats: {id: {name,
// at, ts, hid: friends don't see it, off: deleted}}; S.filed: {"id gen 1:1-1": when it was put there (less than 0: taken out)};
// S.walls: {id: {room, text, at, ts}}: what you've written for a palace room's wall (text '': deleted). ts: when it was last
// changed: the newer is kept, on all your devices ----
const cats = () => Object.entries(S.cats || {}).filter(([, c]) => !c.off).map(([id, c]) => ({id, ...c})).sort((x, y) => x.at - y.at);
const newId = () => Math.random().toString(36).slice(2, 9);
const setCat = (id, o) => { (S.cats ||= {})[id] = {...S.cats[id], ...o, ts: Date.now()}; persist() };
function newCat(name) {
	name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!name) return null;
	const was = cats().find(c => c.name.toLowerCase() === name.toLowerCase()); if (was) return was.id;
	if (cats().length >= 60) { toast('That’s as many categories as there’s room for'); return null }
	const id = newId(); setCat(id, {name, at: Date.now()}); return id;
}
const savedRead = () => ownTrack('read').liked ||= {};
const inCat = (id, x) => (S.filed?.[`${id} ${likeKey(x)}`] || 0) > 0 && !!savedRead()[likeKey(x)];
const filed = id => Object.entries(S.filed || {}).filter(([k, t]) => t > 0 && k.startsWith(id + ' ')).map(([k, at]) => { const x = savedRead()[k.slice(id.length + 1)]; return x && {...x, at} }).filter(Boolean).sort((x, y) => y.at - x.at);
function fileIn(id, x, on) {
	(S.filed ||= {})[`${id} ${likeKey(x)}`] = on ? Date.now() : -Date.now();
	if (on) saveToo(x);
	persist();
}
function saveToo(x) { if (!savedRead()[likeKey(x)]) { remember(x, ownTrack('read')); setLike(x, true); persist() } }
const newer = (a = {}, z = {}) => { const t = x => typeof x === 'number' ? Math.abs(x) : x?.ts || 0, o = {...a}; for (const k in z) if (!(k in o) || t(z[k]) > t(o[k])) o[k] = z[k]; return o };
// Which it's under (tap what's said when it's saved)
function openCats(x, done) { catsIn(sheet('Save under', '<div class="cats"></div>', {onclose: () => done?.()}).querySelector('.cats'), x, true) }
// Your categories, to tap, and a new one (in that sheet, or with its likes and views; changed: once it's under another, or not)
function catsIn(body, x, named, changed) {
	const draw = () => {
		const xs = cats();
		body.innerHTML = `${named ? `<p class="legend" translate="no">${esc(bookName(x.b))} ${refText(x.b, x.c, x.v1, x.v2)}</p>` : ''}${xs.length ? `<div class="chips">${xs.map(c => `<button class="chip${inCat(c.id, x) ? ' on' : ''}" data-id="${c.id}" translate="no">${esc(c.name)}</button>`).join('')}</div>` : ''}
			<div class="row" style="margin-top:12px"><input type="text" maxlength="40" placeholder="A new category: Healing, Promises…"><button class="btn">Add</button></div><p class="legend">Each category is a room in your Bible palace, with its verses on the walls.</p>`;
		body.querySelectorAll('.chip').forEach(b => b.onclick = () => { fileIn(b.dataset.id, x, !inCat(b.dataset.id, x)); draw(); seen() });
		const i = body.querySelector('input'), add = () => { const id = newCat(i.value); if (!id) return i.focus(); fileIn(id, x, true); draw(); seen() };
		body.querySelector('.btn').onclick = add; i.onkeydown = e => { if (e.key === 'Enter') add() };
	};
	const seen = () => { const el = deck.querySelector('.card:last-child'); if (current?.kind === 'passage' && el?.querySelector('.lk')) fillCounts(el, current); changed?.() };
	draw();
}
const savedToast = card => toast('Saved. Put it in a category ›', () => openCats(card));

// ---- What comes next ----
// Up: the next verse (into the next chapter, the next book); left (at the end of where you've been: the trail, below):
// another book (or a saved verse back again).
async function nextCard(card, how) {
	if (S.view === 'review') {
		const x = card.review && S.liked[likeKey(card)];
		if (x && how === 'save') { x.step = Math.min(x.step + 1, STEPS.length - 1); x.due = Date.now() + STEPS[x.step] * DAY }
		else if (x && how === 'away') { forget(likeKey(card)); setLike(card, false) }
		else if (x) x.due = Math.max(x.due, Date.now() + STEPS[x.step] * DAY);
		tabs();
		return reviewCard((card.ri ?? -1) + 1);
	}
	if (S.view === 'edits') {
		if (/^(edit|tagrev)$/.test(card.kind) && how !== 'up') deed('recheck', card.tr || '', card.b, card.c, card.v1);
		if (card.around) { proofread(card, how); return aroundCard(card, 1) || editCard(card.ri + 1) }
		if (card.kind === 'proof') proofread(card, how); else if (how !== 'up' && card.kind !== 'need') card.src.done = true;
		if (/^(edit|tagrev)$/.test(card.kind) && how !== 'up') deed('review', card.tr || '', card.b, card.c, card.v1);
		if (card.kind === 'edit' && how !== 'up') social.post('review', {edit: card.id, ok: how === 'save'}).catch(e => toast('Couldn’t send it: ' + e.message));
		if (card.kind === 'tagrev' && how !== 'up' && !card.dirty && !card.changed) social.post('tagreview', {tag: card.id, ok: how === 'save'}).catch(e => toast('Couldn’t send it: ' + e.message));
		return editCard((card.ri ?? -1) + 1);
	}
	if (S.view === 'record') return recordCard((card.ri ?? -1) + 1);
	if (S.view === 'comment') { writeOn(card, how); return proofCard((card.ri ?? -1) + 1) }
	if (card.review) { // A saved verse back: right, later again (later than last time); left, never again
		const x = S.liked[likeKey(card)];
		if (x && how === 'save') { x.step = Math.min(x.step + 1, STEPS.length - 1); x.due = Date.now() + STEPS[x.step] * DAY }
		else if (x && how === 'away') { forget(likeKey(card)); setLike(card, false) }
		else if (x) x.due = Date.now() + STEPS[x.step] * DAY;
	}
	if (how !== 'away') return readOn(card);
	S.bored = (S.bored || 0) + 1;
	if (S.mode === 'detour' && S.bored >= 5) return journeyPassage(); // Nothing grabbing you: where you were
	S.mode = 'detour'; S.streak = 0;
	const s = await suggest(card.b);
	S.detour = s.b;
	return s;
}
// The next verse (read this one), across chapters and books
async function readOn(card) {
	S.bored = 0;
	const {b} = card, wasJourney = b === journeyBook();
	if (S.track !== 'tag') markRead(b, card.c, card.v1, card.v2);
	let nx = after(b, card.c, card.v2);
	if (nx && S.track === 'tag' && !solo('tag')) nx = unreadFrom(b, ...nx) || nx; // (together: on to one nobody's tagged)
	if (nx) S.pos[b] = nx; else delete S.pos[b];
	if (!nx) { // The book's end: all read, a celebration, then the book you're most into; else back to what you haven't read in it
		if (isDone(b)) {
			const next = await favouriteNext(b);
			await celebrate(b, next.b);
			S.mode = next.b === journeyBook() ? 'journey' : 'detour'; S.detour = S.mode === 'detour' ? next.b : null;
			return next;
		}
		const at = firstUnread(b);
		S.pos[b] = at;
		if (!wasJourney) { S.mode = 'detour'; S.detour = b }
		return passageCard(b, `Back to what you haven’t read of ${bookName(b)}`, at, {side: !wasJourney});
	}
	if (wasJourney) { S.mode = 'journey'; return passageCard(b, 'Your journey', nx) }
	S.mode = 'detour'; S.detour = b;
	return passageCard(b, card.review || card.probe || /^(A taste|Because|A proverb|Psalm break)/.test(card.reason || '') ? `Reading on in ${bookName(b)}` : card.reason, nx, {side: true});
}
// ---- Two modes: Read (new reading) and Saved (only your saved verses, the due ones first) ----
// In Saved: right, it comes back later than last time; left, forget it; up, the next one (it comes back
// when it's due again); down, the one before.
let reviewList = [];
const reviewQueue = () => { const now = Date.now(); return Object.values(S.liked).filter(x => has(x.b)).sort((x, y) => (x.due > now) - (y.due > now) || x.due - y.due) };
const dueCount = () => Object.values(S.liked).filter(x => x.due <= Date.now()).length;
function reviewCard(i) {
	const x = reviewList[i];
	if (!x) return {kind: 'empty', ri: i};
	const due = x.due <= Date.now(), days = Math.ceil((x.due - Date.now()) / DAY);
	return {kind: 'passage', review: true, fixed: true, ri: i, b: x.b, c: x.c, v1: x.v1, v2: x.v2,
		reason: due ? `Due · saved ${since(x.at)}` : `Saved ${since(x.at)} · due in ${days} day${days === 1 ? '' : 's'}`};
}
// ---- Record: the active translation's verses in the Bible's order, by your goal: every verse yourself
// (by yourself), or the ones nobody has recorded, an audio Bible's reader neither (together). Its progress (the bars, the chapters, the books)
// is the verses you've recorded; nothing here counts as read. One tap records, another saves and goes on. ----
let rec = {tr: null, any: new Set(), mine: new Set(), list: []};
async function loadRecorded() {
	const tr = shown().find(p => !isMine(p) && p !== ORIGINAL); if (!tr) throw new Error('recordings are shared, and your Bible is private');
	const t = texts.get(tr), k = noteKey(tr), any = new Set(), mine = new Set(), others = new Set();
	const add = (b, c, v1, v2, me, n = 1) => { for (let v = v1; v <= v2; v++) { const x = `${b} ${c}:${v}`; any.add(x); if (me) mine.add(x); if (n > (me ? 1 : 0)) others.add(x) } };
	if (social.shared()) {
		const r = await net(`${server()}/v1/recorded?tr=${encodeURIComponent(k)}&d=${S.device}`, {quick: () => {}, headers: authed()});
		if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
		for (const [b, c, v1, v2, me, n] of await r.json()) add(b, c, v1, v2, me, n);
	} else for (const x of local.get().recordings || []) if (x.tr === k) add(x.b, x.c, x.v1, x.v2, true);
	for (const b of CANON.filter(b => t?.books.has(b))) for (const c of chaptersOf(b)) if (await bibleAudio.of(t, b, c)) for (const v of versesOf(b, c)) { any.add(`${b} ${c}:${v}`); others.add(`${b} ${c}:${v}`) }
	const list = [], all = solo('record');
	for (const b of CANON.filter(b => t?.books.has(b))) for (const c of chaptersOf(b)) for (const v of versesOf(b, c)) {
		const x = `${b} ${c}:${v}`;
		if (all ? !mine.has(x) : !any.has(x)) list.push([b, c, v]);
	}
	rec = {tr, any, mine, others, list};
}
const recorded = (b, c, v) => { const x = `${b} ${c}:${v}`; if (rec.mine.has(x)) return; rec.any.add(x); rec.mine.add(x) };
// A set of verses ("gen 1:3") by chapter, sorted out again only when it's grown: {"gen 1": [3]}
const byChapter = (() => {
	const kept = new WeakMap();
	return m => {
		if (kept.get(m)?.n !== m.size) {
			const by = new Map();
			for (const x of m) { const i = x.indexOf(':'), k = x.slice(0, i); (by.get(k) || by.set(k, []).get(k)).push(+x.slice(i + 1)) }
			kept.set(m, {n: m.size, by});
		}
		return kept.get(m).by;
	};
})();
// What progress counts: in Record, the verses you've recorded (of its translation's books); else what you've read
const tally = () => S.view === 'record' && rec.tr ? {word: 'recorded', doing: 'Recording', yours: 'Your recording', verb: 'record', tr: rec.tr, ...progressOf((b, c) => byChapter(solo('record') ? rec.mine : rec.any).get(`${b} ${c}`) || [], CANON.filter(b => texts.get(rec.tr)?.books.has(b)))}
	: S.view === 'edits' && proofText() ? proofTally(proofText().path)
	: S.view === 'comment' && proofText() ? {word: 'commented on', doing: 'Writing about', yours: 'Your commentary', verb: 'comment on', tr: proofText().path, ...progressOf(commentedIn)}
	: {word: S.track === 'tag' ? 'tagged' : 'read', has: (b, c, v) => readIn(b, c).has(v), books: order().filter(has), count: b => S.track === 'tag' && !solo('tag') ? chaptersOf(b).reduce((n, c) => { const r = readIn(b, c); return r.size ? n + versesOf(b, c).filter(v => r.has(v)).length : n }, 0) : readCount(b), chap: chapRead};
// (done(b, c): the verses of a chapter that are done)
function progressOf(done, books = CANON.filter(has)) {
	const n = (b, c) => { const d = new Set(done(b, c)); return d.size && versesOf(b, c).filter(v => d.has(v)).length };
	return {books, has: (b, c, v) => new Set(done(b, c)).has(v), count: b => chaptersOf(b).reduce((x, c) => x + n(b, c), 0), chap: (b, c) => n(b, c) / (versesOf(b, c).length || 1)};
}
// ---- Creating: translating, tagging, recording, writing commentary; each by yourself or together (S.solo: {tag: true}). All of it
// is public; it's whose work counts, in what's done and what comes next: yours, or anyone's (everyones: "gen 1" -> {verse: how}) ----
// Till you choose: translating (tagging's its last stage) is together, with everyone who has that translation; commentary's by yourself
const solo = kind => S.solo?.[kind] ?? (kind === 'record' ? S.recGoal === 'all' : kind === 'comment');
const together = () => !!CREATE[S.view] && !solo(S.view) && social.shared() && !isMine(proofText()?.path || work());
let everyones = new Map();
// (an open translation begun as another's text: that one's key. A verse found good there is good here, till it's changed)
const begunAs = k => S.collabs?.[k]?.full && S.collabs[k].base ? noteKey(S.collabs[k].base) : null;
async function loadEveryones(kind) {
	everyones = new Map();
	const tr = noteKey(proofText()?.path || work());
	if (kind === 'record' || solo(kind) || !social.shared() || isMine(tr)) return;
	const done = async tr => { const r = await net(`${server()}/v1/done?what=${kind}&tr=${encodeURIComponent(tr)}`, {quick: () => {}}); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status); return r.json() };
	const was = kind === 'edits' && begunAs(tr), [xs, before] = await Promise.all([done(kind === 'tag' ? noteKey(work()) : tr), was && !isMine(was) ? done(was) : []]);
	for (const [k, b, c, vs] of [...before.filter(x => x[0] === 'good'), ...xs]) { const o = everyones.get(`${b} ${c}`) || {}; for (const v of vs.split(',')) o[v] = k; everyones.set(`${b} ${c}`, o) }
}
const othersIn = (b, c) => Object.keys(everyones.get(`${b} ${c}`) || {}).map(Number);
const commentedIn = (b, c) => new Set([...expand(S.deeds?.[`comment ${b} ${c}`]).map(v => v % 1000), ...othersIn(b, c)]);
// In Translate: the verses you've corrected (or written), flagged, or said are good; not those only read
function proofTally(tr) {
	const k = noteKey(tr), own = new Map(), add = (b, c, v, w) => own.set(`${b} ${c}`, {...own.get(`${b} ${c}`), [v]: w}); // (kept on this device: a private Bible's)
	for (const x of local.needs()) if (x.tr === k) add(x.b, x.c, x.v, 'flag');
	for (const e in S.edits) { const m = /^(\S+) (\S+) (\d+):(\d+)$/.exec(e); if (m?.[1] === k) add(m[2], +m[3], m[4], 'fix') }
	const was = begunAs(k), of = (b, c) => { const o = {}, good = was ? Object.fromEntries(expand(S.deeds?.[`review ${was} ${b} ${c}`]).map(v => [v, 'good'])) : {}; for (const [w, l] of [['review', 'good'], ['need', 'flag'], ['edit', 'fix'], ['made', 'fix']]) for (const v of expand(S.deeds?.[`${w} ${k} ${b} ${c}`])) o[v] = l; return Object.assign(good, everyones.get(`${b} ${c}`), o, own.get(`${b} ${c}`)) };
	return {word: 'reviewed', doing: 'Reviewing', yours: 'Your review', verb: 'review', tr, of, ...progressOf((b, c) => Object.keys(of(b, c)).map(Number))};
}
function recordCard(i) {
	const x = rec.list[i];
	if (!x) return {kind: 'empty', ri: i};
	const [b, c, v] = x;
	return {kind: 'passage', review: true, fixed: true, ri: i, b, c, v1: v, v2: v, tr: rec.tr, rec: true,
		reason: label(rec.tr)};
}
// ---- Edits: others' corrections in your translations, before and after; right approves, left rejects ----
let edList = [];
async function loadEdits() {
	const ts = [proofText()].filter(Boolean), trs = ts.map(t => noteKey(t.path)).filter(k => !isMine(k)).join(','), of = e => ts.find(t => noteKey(t.path) === e.tr); // (a book it hasn't too: written in Review)
	// (the verses flagged: a card each, whoever flagged it; those only you did last)
	const flagged = xs => { const m = new Map(); for (const x of xs.filter(of)) { const k = `${x.tr} ${x.b} ${x.c}:${x.v}`, o = m.get(k); o ? o.needs.push(x) : m.set(k, {...x, needs: [x]}) } const mine = o => o.needs.every(x => x.mine); return [...m.values()].sort((x, y) => mine(x) - mine(y)) };
	edList = flagged(local.needs());
	if (!server() || !S.auth) return;
	const [nr, r, tr] = await Promise.all([
		net(`${server()}/v1/needs?tr=${encodeURIComponent(trs)}&d=${S.device}`, {quick: () => {}, headers: authed()}).catch(() => null),
		net(`${server()}/v1/review?tr=${encodeURIComponent(trs)}&d=${S.device}`, {quick: () => {}, headers: authed()}),
		net(`${server()}/v1/tagreview?tr=${encodeURIComponent(trs)}&d=${S.device}`, {quick: () => {}, headers: authed()}),
	]), needs = nr?.ok ? await nr.json() : [], j = await r.json().catch(() => ({}));
	if (!r.ok) throw new Error(j.error || r.status);
	const tj = tr.ok ? await tr.json() : [];
	edList = [...tj.map(x => ({...x, tag: true})), ...j].filter(of).concat(flagged([...local.needs(), ...needs]));
}
const editCard = i => revNew() ? proofCard(i) : changeCard(i);
function changeCard(i) {
	const e = edList.filter(e => stageOf(e) === stage())[i];
	if (!e) return {kind: 'empty', ri: i};
	return {...e, kind: e.tag ? 'tagrev' : e.needs ? 'need' : 'edit', src: e, review: !e.tag, ri: i, v1: e.v, v2: e.v, path: activeTexts().find(t => noteKey(t.path) === e.tr).path, ...(e.tag && {links: structuredClone(e.links)})};
}
// Translate's cards: left, the next in the list, right, back; up and down, the verses around it, to read (and mark) it in
// its place (proofreading, on past one: it's read) (around: the list's still at ri, and it's there again when you come back to its verse)
const fixing = () => S.view === 'edits';
function aroundCard({b, c, v, ri, path, tr}, d) {
	const x = (d > 0 ? after : before)(b, c, v), home = editCard(ri); if (!x) return null;
	return home.b === b && home.c === x[0] && home.v === x[1] ? home : {kind: 'proof', around: true, review: true, ri, b, c: x[0], v: x[1], v1: x[1], v2: x[1], path, tr};
}
const fixStamps = ({around, ri}) => { const h = around && editCard(ri); return `<div class="stamp yes back"${h ? ' translate="no"' : ''}>${h ? `‹ ${esc(bookName(h.b))} ${refText(h.b, h.c, h.v, h.v)}` : 'Back'}</div><div class="stamp no">Next</div>` };
async function fixMove(x, y) { // (x: along the list; y: to the verse after or before)
	const card = current, end = card.kind === 'empty';
	if (card.kind === 'proof' && revNew() && x >= 0) proofread(card, 'up'); // (all but going back)
	const next = y ? !end && aroundCard(card, y) : x > 0 ? !end && editCard(card.ri + 1) : card.around ? editCard(card.ri) : card.ri > 0 && editCard(card.ri - 1), el = deck.querySelector('.card:last-child');
	if (!next) {
		if (el) { el.classList.add('snap'); el.style.transform = el.style.opacity = ''; el.querySelectorAll('.stamp').forEach(s => s.style.opacity = 0) }
		if (!end) toast(!y ? 'The first one' : y > 0 ? `The end of ${bookName(card.b)}` : `The start of ${bookName(card.b)}`);
		return;
	}
	busy = true;
	if (el) {
		el.classList.remove('snap', 'in-up', 'in-down', 'in-book', 'in-save', 'in-left', 'in-right'); el.classList.add('go');
		el.style.transform = y ? `translateY(${-70 * y}%)` : `translateX(${-130 * x}%) rotate(${-18 * x}deg)`; el.style.opacity = 0;
	}
	await wait(150);
	try { await show(next, y ? y > 0 ? 'in-up' : 'in-down' : x > 0 ? 'in-right' : 'in-left') } catch (e) { console.error(e); toast('Something went wrong: ' + e.message) }
	busy = false;
	if (!S.fixTold) { S.fixTold = 1; persist(); toast('Left: the next one. Up and down: the verses around it') }
}
// ---- Review's other side, proofreading: every verse of your first translation, on from where you were, but for those you've
// read here already (S.deeds has them: "proof km-ulb gen 1": "1-5"; or reviewed, flagged or corrected). Good (its
// button), and it's on to the next. One it hasn't yet (that another of your translations has): to
// write. S.proof: {"km-ulb": [b, c, v]}: where you are ----
// A verse's four stages: proofread; corrected, if it was flagged; what others corrected proofread again (yours is
// theirs to); then tagged (S.view 'tag'). S.stage: the one you're at
const stage = () => S.view === 'tag' ? 4 : S.stage || 1, revNew = () => stage() === 1;
const stageOf = e => e.needs ? 2 : 3;
const ownEdits = () => Object.entries(S.edits).map(([k, text]) => { const m = /^(\S+) (\S+) (\d+):(\d+)$/.exec(k); return m && mayEdit(m[1]) && {tr: m[1], b: m[2], c: +m[3], v: +m[4], text} }).filter(Boolean);
let proofs = [];
const drafts = new Map(); // (what's written in a card and not sent: kept till it is)
const proofText = () => activeTexts().find(t => t.path !== ORIGINAL) || activeTexts()[0];
const provedIn = (k, b, c) => new Set(['proof', 'review', 'need', 'edit', 'made'].flatMap(w => expand(S.deeds?.[`${w} ${k} ${b} ${c}`])).concat(expand(begunAs(k) && S.deeds?.[`review ${begunAs(k)} ${b} ${c}`])));
function nextProof(from, on) { // (from this verse; on: after it)
	const W = S.view === 'comment', t = proofText(), k = noteKey(t.path), ts = W || mayEdit(t.path) ? activeTexts() : [t], books = CANON.filter(b => ts.some(t => t.books.has(b))), waits = new Set(edList.filter(e => !e.tag && e.tr === k).map(e => `${e.b} ${e.c}:${e.v}`));
	const at = Math.max(0, books.indexOf(from?.[0]));
	for (let i = 0; i <= books.length; i++) {
		const b = books[(at + i) % books.length], first = !i && b === from?.[0], last = i === books.length;
		for (const c of [...new Set(ts.flatMap(t => t.books.get(b) || []))].sort((x, y) => x - y)) {
			if (first && c < from[1] || last && c > from?.[1]) continue;
			const vs = [...new Set(ts.flatMap(t => (t.chapters.get(`${b} ${c}`) || []).map(v => v[0])))].sort((x, y) => x - y), done = W ? commentedIn(b, c) : new Set([...provedIn(k, b, c), ...othersIn(b, c)]);
			for (const v of vs) if (!(first && c === from[1] && (on ? v <= from[2] : v < from[2])) && !done.has(v) && (W || (S.edits[editKey(t.path, b, c, v)] == null && !waits.has(`${b} ${c}:${v}`)))) return [b, c, v];
		}
	}
	return null;
}
function proofCard(i) {
	const t = proofText(); if (!t) return {kind: 'empty', ri: i};
	const W = S.view === 'comment', tr = noteKey(t.path), k = W ? 'comment' : tr, r = S.readAt;
	while (proofs.length <= i) { const l = proofs.at(-1), x = l ? nextProof(l, true) : nextProof(S.proof?.[k] || (r && [r.b, r.c, r.v1])); if (!x || proofs.some(y => y + '' === x + '')) return {kind: 'empty', ri: i}; proofs.push(x) }
	const [b, c, v] = proofs[i]; (S.proof ||= {})[k] = proofs[i];
	return {kind: W ? 'write' : 'proof', review: true, ri: i, b, c, v, v1: v, v2: v, path: t.path, tr, seen: !W && provedIn(k, b, c).has(v)};
}
// (a verse gone past: read; and good, flagged, or written)
async function proofread(card, how) {
	const {b, c, v, tr, path} = card, k = editKey(path, b, c, v), text = drafts.get(k)?.replace(/\s+/g, ' ').trim(), M = card.missing;
	if (!M) deed('proof', tr, b, c, v);
	if (!M && how !== 'up') deed('check', tr, b, c, v);
	if (how === 'up' || (M && (how !== 'save' || !text))) return;
	if (M && !mayEdit(path)) return;
	try {
		if (!isMine(path) && !await ready()) return;
		if (M) {
			drafts.delete(k); S.edits[k] = text; persist();
			if (isMine(path)) { deed('edit', tr, b, c, v); persist() } else await social.post('edit', {b, c, v, tr, text, name: myName()});
			toast(isMine(path) || !social.shared() ? 'Saved on this device' : 'Saved, and sent for the translators');
		} else if (how === 'away') {
			await need({tr, b, c, v, why: card.why || '', marks: card.marks || []});
			toast(isMine(path) || !social.shared() ? 'Flagged, on this device' : 'Flagged, for others to correct');
		} else {
			deed('review', tr, b, c, v); persist();
			if (!isMine(path) && social.shared()) await social.post('check', {tr, b, c, v});
		}
		social.cache.delete(`${b} ${c}`);
	} catch (e) { toast('Couldn’t send it: ' + e.message) }
}
// A commentary, a verse at a time: yours on it (written before: changed), posted with the comments, for everyone
async function writeOn(card, how) {
	const {b, c, v} = card, k = `comment ${b} ${c}:${v}`, text = drafts.get(k)?.trim();
	if (how !== 'save' || !text || text === card.was) return;
	try {
		if (!await ready()) return;
		await (card.mine ? social.post('recomment', {comment: card.mine, text}) : social.post('comment', {b, c, v1: v, v2: v, tr: sentKey(card.path), name: myName(), text}));
		drafts.delete(k); social.cache.delete(`${b} ${c}`); toast('Posted');
	} catch (e) { toast("Couldn't post it: " + e.message) }
}
const LISTS = {review: i => reviewCard(i), record: recordCard, edits: editCard, comment: i => proofCard(i)};
const inList = () => !!LISTS[S.view];
async function openList(m) {
	useTrack('read');
	if (CREATE[m]) S.work = work();
	S.view = m; tabs(); persist();
	if (m === 'review') { reviewList = reviewQueue(); return show(reviewCard(0), 'in-book') }
	speech.stop(); proofs = [];
	try {
		if (CREATE[m] && !texts.get(work())) await openWork();
		await Promise.all([loadEveryones(m).catch(e => toast('Couldn’t load them: ' + e.message)), m === 'record' ? loadRecorded() : m === 'edits' && loadEdits()]);
	} catch (e) { toast('Couldn’t load them: ' + e.message); if (m === 'record') rec = {...rec, list: []}; else edList = []; if (m === 'edits' && /sign in/i.test(e.message)) signOut() }
	if (S.view === m) show(LISTS[m](0), 'in-book');
}
function tabs() {
	document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.m === (CREATE[S.view] ? 'create' : S.view || 'read')));
	$('#modes [data-m="create"] span').textContent = CREATE[S.view]?.[1] || 'Create';
	const n = Object.values(trackOf('read').liked || {}).filter(x => x.due <= Date.now()).length;
	$('#modes .n').textContent = n || '';
}
// The Create button's menu: what to make, and each by yourself or together
const CREATE = {edits: ['pencil', 'Translate', 'Proofread, correct, recheck'], tag: ['link', 'Tag', 'Link words to the Hebrew and Greek'], record: ['mic', 'Record', 'Read verses aloud'], comment: ['bubble', 'Commentary', 'Write about each verse']};
function openCreate(bt) {
	if (document.querySelector('#create')) return document.querySelector('#create').remove();
	const m = document.createElement('div'), r = bt.getBoundingClientRect();
	m.id = 'create';
	m.innerHTML = `<div class="menu" style="top:${r.bottom + 6}px"><div class="wks"><button class="wk" title="What you’re working on: change it">🌐 <span>${esc(langNames[langOf(work())] || langOf(work()).toUpperCase())}</span> · <b translate="no">${esc(S.collabs?.[work()]?.name || label(work()))}</b><i>▾</i></button>${S.collabs?.[work()] ? '<button class="co" title="Its name, references, who can edit it">⚙</button>' : ''}</div>${Object.entries(CREATE).map(([k, [i, l, d]]) => `<div class="cr${S.view === k ? ' on' : ''}" data-k="${k}"><button class="go">${ICON[i]}<span><b>${l}</b><small>${d}</small></span></button><button class="whose" title="Whose work counts"></button></div>`).join('')}
		<p>Everything you make is public. <b>By myself</b>: your progress is what you’ve done. <b>Together</b>: it’s what everyone with that translation has done.</p></div>`;
	m.onclick = e => { if (e.target === m) m.remove() };
	m.querySelector('.co')?.addEventListener('click', () => { m.remove(); openCollab(work()) });
	m.querySelector('.wk').onclick = () => { m.remove(); pickWork(() => openCreate(bt)) };
	m.querySelectorAll('.cr').forEach(x => {
		const k = x.dataset.k, w = x.querySelector('.whose'), draw = () => { w.textContent = solo(k) ? 'By myself' : 'Together'; w.classList.toggle('both', !solo(k)) };
		draw();
		x.querySelector('.go').onclick = () => { m.remove(); setView(k) };
		w.onclick = () => { S.solo = {...S.solo, [k]: !solo(k)}; persist(); draw(); if (S.view === k) { m.remove(); setView(k, true) } };
	});
	document.body.append(m);
}
async function setView(m, again) {
	if ((S.view || 'read') === m && current && !again) return;
	if (LISTS[m]) return openList(m);
	if (CREATE[m]) S.work = work();
	useTrack(m === 'tag' ? 'tag' : 'read');
	S.view = m; tabs();
	if (m === 'tag' && !texts.get(work())) await openWork();
	if (m === 'tag') await loadEveryones(m).catch(e => toast('Couldn’t load them: ' + e.message)); else everyones = new Map();
	const r = S.readAt;
	show(r && has(r.b) ? {...r, kind: 'passage'} : passageCard(journeyBook(), 'Your journey'), 'in-book');
}

// After a book's finished: the unfinished book that pulls you most (where you left off in it), else the journey
async function favouriteNext(from) {
	const pull = await pullOf(), seq = order().filter(b => has(b) && !isDone(b) && b !== from);
	const best = seq.sort((x, y) => pull(y) - pull(x))[0];
	if (best && pull(best) > .5) return passageCard(best, `Next: ${bookName(best)}, you’ve been into it`, posOf(best), {side: best !== journeyBook()});
	return passageCard(journeyBook(), 'Your journey');
}

// Read before: on to the first verse after it you haven't read (in this book; past its end, its first
// unread verse; else another book)
async function readNew(card) {
	if (busy) return;
	const nx = after(card.b, card.c, card.v2), at = (nx && unreadFrom(card.b, ...nx)) || firstUnread(card.b);
	if (at) { S.pos[card.b] = at; return show(passageCard(card.b, 'Something new', at, {side: card.side}), 'in-up') }
	toast(`You’ve read the rest of ${bookName(card.b)}`);
	go('away');
}

// Down: the verse before (across chapters and books)
function previousCard(card) {
	let p = before(card.b, card.c, card.v1), b = card.b;
	if (!p) {
		const seq = order().filter(has), i = seq.indexOf(b);
		if (i <= 0) return null;
		b = seq[i - 1];
		const lc = chaptersOf(b).at(-1);
		p = [lc, versesOf(b, lc).at(-1)];
	}
	return passageCard(b, b === journeyBook() ? 'Your journey' : b !== card.b || card.review ? `Reading in ${bookName(b)}` : card.reason, p, {side: b !== journeyBook()});
}

// ---- Likes and comments ----
// The server's API (utils/swipe-server/worker.js), or the same kept in this browser
const server = () => (S.server || COMMENTS_SERVER).replace(/\/+$/, '');
// The comments server, offline too: what it last answered (a GET's) is kept and given when there's no connection
// (or it doesn't answer in 10 seconds); what you send without one waits in the outbox (social.post).
// quick: given after 1.2 seconds already, if there is one (a weak connection never keeps you waiting for what's only
// extra), and at once for the half minute after that; quick is then called with the answer, still coming (and kept for the next time)
const NET = 'swipe-net';
let slowTill = 0;
async function net(url, {quick, ...opts} = {}) {
	if (quick) {
		const asked = net(url, opts), r = await Promise.race([asked, wait(Date.now() < slowTill ? 0 : 1200)]);
		if (r) return r;
		slowTill = Date.now() + 30e3;
		const hit = await caches.open(NET).then(c => c.match(url, {ignoreVary: true})).catch(() => null);
		if (!hit) return asked;
		asked.then(quick).catch(() => {});
		return hit;
	}
	const get = !opts.method || opts.method === 'GET';
	try {
		const r = await fetch(url, {...opts, signal: AbortSignal.timeout(get ? 10e3 : 60e3)});
		if (get && r.ok) { const copy = r.clone(); caches.open(NET).then(c => c.put(url, copy)).catch(() => {}) }
		if (get && r.status >= 500) { const hit = await caches.open(NET).then(c => c.match(url, {ignoreVary: true})).catch(() => null); if (hit) return hit } // (the server down: what it said last)
		return r;
	} catch (e) {
		const hit = get && await caches.open(NET).then(c => c.match(url, {ignoreVary: true})).catch(() => null);
		if (hit) return hit;
		throw Object.assign(e, {offline: true});
	}
}
const sameVerse = (x, y) => x.tr === y.tr && x.b === y.b && x.c === y.c && x.v === y.v;
const local = {
	get: () => load('swipe-social', {comments: [], likes: [], clikes: []}),
	put: v => save('swipe-social', v),
	chapter(b, c) {
		const d = this.get();
		const likes = {};
		for (const l of d.likes.filter(l => l.b === b && l.c === c)) (likes[l.v1 + '-' + l.v2] ||= {v1: l.v1, v2: l.v2, n: 0, mine: true}).n++;
		const notes = Object.fromEntries((d.nlikes || []).filter(id => id.includes(`:${b}.${c}.`)).map(id => [id, {n: 1, mine: true}]));
		return {comments: d.comments.filter(x => x.b === b && x.c === c).map(x => ({...x, likes: d.clikes.includes(x.id) ? 1 : 0, liked: d.clikes.includes(x.id), mine: true})), likes: Object.values(likes), notes,
			recordings: (d.recordings || []).filter(x => x.b === b && x.c === c).map(x => ({...x, mine: true})), edits: [], needs: []};
	},
	like({b, c, v1, v2, comment, note, on, off}) {
		const d = this.get();
		if (off) { const gone = new Set(off.map(String)); d.likes = d.likes.filter(l => !gone.has(String([l.b, l.c, l.v1, l.v2]))); return this.put(d) }
		d.nlikes ||= [];
		if (note) { const i = d.nlikes.indexOf(note); i < 0 ? d.nlikes.push(note) : d.nlikes.splice(i, 1) }
		else if (comment) { const i = d.clikes.indexOf(comment); i < 0 ? d.clikes.push(comment) : d.clikes.splice(i, 1) }
		else { const i = d.likes.findIndex(l => l.b === b && l.c === c && l.v1 === v1 && l.v2 === v2); if (on == null || on === i < 0) i < 0 ? d.likes.push({b, c, v1, v2}) : d.likes.splice(i, 1) }
		this.put(d);
	},
	// (a recording: into IndexedDB, its key "idb:…")
	async comment(x) {
		const id = 'l' + Date.now();
		if (x.audio) { await blobs.put('idb:' + id, x.audio); x = {...x, audio: 'idb:' + id} }
		if (x.master) { await blobs.put('idb:' + id + 'm', x.master); x = {...x, master: 'idb:' + id + 'm'} }
		const d = this.get(); d.comments.push({...x, id, ts: Date.now()}); this.put(d);
	},
	recomment({comment, text}) { const d = this.get(), x = d.comments.find(x => x.id === comment); if (x) { x.text = text; x.edited = true; this.put(d) } },
	async recording(x) { // Yours again replaces yours
		const id = 'l' + Date.now(), same = o => o.tr === x.tr && o.b === x.b && o.c === x.c && o.v1 === x.v1 && o.v2 === x.v2;
		await blobs.put('idb:' + id, x.audio);
		if (x.master) await blobs.put('idb:' + id + 'm', x.master);
		const d = this.get();
		(d.recordings ||= []).filter(same).forEach(o => [o.audio, o.master].forEach(k => k && blobs.del(k).catch(() => {})));
		d.recordings = d.recordings.filter(o => !same(o)).concat({...x, audio: 'idb:' + id, ...(x.master && {master: 'idb:' + id + 'm'}), id, ts: Date.now()});
		this.put(d);
	},
	edit() { /* (yours are kept in S.edits) */ },
	needs() { return (this.get().needs || []).map(x => ({...x, mine: true})) },
	need({off, ...x}) { const d = this.get(); d.needs = (d.needs || []).filter(o => !sameVerse(o, x)); if (!off) d.needs.push({...x, ts: Date.now()}); this.put(d) },
	async delete({comment, recording}) {
		const d = this.get(), k = comment ? 'comments' : 'recordings', id = comment || recording, x = (d[k] || []).find(x => x.id === id);
		for (const k of [x?.audio, x?.master]) if (k) await blobs.del(k).catch(() => {});
		d[k] = (d[k] || []).filter(x => x.id !== id); this.put(d);
	},
	flag() { /* (here everything's yours) */ },
};
// Recordings kept on this device: IndexedDB (too big for localStorage)
const blobs = (() => {
	let db;
	const open = () => db ||= new Promise((res, rej) => {
		const r = indexedDB.open('swipe-audio', 1);
		r.onupgradeneeded = () => r.result.createObjectStore('a');
		r.onsuccess = () => { r.result.onclose = () => { db = null }; res(r.result) }; r.onerror = () => { db = null; rej(r.error) };
	});
	// (the phone closes it now and then, short of room or left a while: opened again)
	const store = async mode => { const on = async () => (await open()).transaction('a', mode).objectStore('a'); try { return await on() } catch (e) { db = null; return on() } };
	const req = q => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error) });
	return {put: async (k, v) => req((await store('readwrite')).put(v, k)), get: async k => req((await store('readonly')).get(k)), del: async k => req((await store('readwrite')).delete(k)),
		keys: async () => req((await store('readonly')).getAllKeys())};
})();
// A recording's sound: {url}, as it was recorded (Opus, or an iPhone's AAC; 2 KB a second), or {tn: its tnefar} (125 bytes a second)
// where that's not to be had: a slow connection, a phone that can't decode it, or the small sound chosen. The last few are kept
const TNEFAR_TYPE = 'application/x-tnefar';
const soundsKept = new Map();
const audioUrl = key => `${server()}/v1/audio/${key.split('/').map(encodeURIComponent).join('/')}`;
const smallSound = () => S.small === true || !!navigator.connection?.saveData;
// As it was recorded, from beside its tnefar (the same name, its own extension; kept on this device: idb:...m). Decoded here, into
// what any media element plays; null if it can't be
async function original(key) {
	if (smallSound()) return null;
	try {
		const signal = AbortSignal.timeout(4000); let b = null;
		if (key.startsWith('idb:')) b = await blobs.get(key + 'm');
		else for (const e of ['webm', 'm4a', 'ogg']) { const r = await fetch(audioUrl(key.replace(/\w+$/, e)), {signal}); if (r.ok) { b = await r.blob(); break } if (r.status !== 404) break }
		return b && await asWav(b);
	} catch (e) { console.warn('As it was recorded:', e.message); return null }
}
async function asWav(b) {
	const x = (await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 24000).decodeAudioData(await b.arrayBuffer())).getChannelData(0);
	return wav(Int16Array.from(x, v => Math.max(-1, Math.min(1, v)) * 32767), 24000);
}
async function soundOf(key) {
	if (key.startsWith('blob:')) return {url: key};
	const here = key.startsWith('idb:'), tn = /\.tnefar$/.test(key), k = smallSound() + key;
	if (!here && !tn) return {url: audioUrl(key)}; // (played as it is)
	if (!soundsKept.has(k)) {
		soundsKept.set(k, (async () => {
			const o = await original(key); if (o) return {url: URL.createObjectURL(o)};
			const b = here ? await blobs.get(key) : await net(audioUrl(key)).then(r => { if (!r.ok) throw new Error(r.status); return r.blob() });
			if (!b) throw new Error('it isn’t on this device');
			return tn || b.type === TNEFAR_TYPE ? {tn: new Uint8Array(await b.arrayBuffer())} : {url: URL.createObjectURL(b)};
		})().catch(err => { soundsKept.delete(k); throw err }));
		for (const [k, x] of soundsKept) { if (soundsKept.size <= 20) break; soundsKept.delete(k); x.then(x => x.url && URL.revokeObjectURL(x.url), () => {}) }
	}
	return soundsKept.get(k);
}
// Played: a tnefar heard as it's decoded (bibleAudio.clip), another by the media element a (blessed in the tap). begun(): it's
// heard; ended(): its end (not if it's stopped)
async function playSound(x, a, ended, {rate = 1, begun, ...more} = {}) {
	if (x.tn) return bibleAudio.clip(x.tn, ended, {rate, begun, ...more});
	a.onended = ended; a.src = x.url; a.playbackRate = a.defaultPlaybackRate = rate;
	await a.play(); begun?.();
}
// ---- The outbox: what you send while there's no connection (likes, comments, recordings, edits, taggings, views),
// in IndexedDB (a recording's sound too), sent in order once there is one. A comment, recording or tagging waiting
// shows as yours meanwhile ----
const outbox = (() => {
	let n = 0, sending = null;
	const all = async () => { const ks = (await blobs.keys()).filter(k => String(k).startsWith('out:')).sort(); return Promise.all(ks.map(async key => ({key, ...await blobs.get(key)}))) };
	async function add(path, body) {
		const key = `out:${String(Date.now()).padStart(15, '0')}:${n++}`;
		if (body.audio instanceof Blob) await blobs.put(key.replace('out:', 'idb:out') + 'a', body.master || body.audio); // (played from here meanwhile)
		await blobs.put(key, {path, body, ts: Date.now()});
	}
	const change = async (key, x) => { const o = await blobs.get(key); if (!o) throw new Error('it has just been sent: try again'); await blobs.put(key, {...o, body: {...o.body, ...x}}) };
	const drop = async key => { await blobs.del(key); await blobs.del(key.replace('out:', 'idb:out') + 'a').catch(() => {}) };
	// Sent in order; stopped at the first that can't get through (tried again later); one the server refuses is dropped
	const send = () => sending ||= (async () => {
		let sent = 0;
		try {
			for (const x of await all()) {
				try { await social.send(x.path, x.body) } catch (e) {
					if (e.offline || e.status === 401) break;
					toast(`Couldn’t send it: ${e.message}`);
				}
				await drop(x.key); sent++;
			}
		} finally { sending = null }
		if (sent) { social.reset(); if (current?.kind === 'passage') fillCounts(deck.querySelector('.card:last-child'), current) }
	})();
	addEventListener('online', () => send());
	document.addEventListener('visibilitychange', () => document.hidden || send());
	setInterval(() => send(), 60e3);
	return {add, all, change, drop, send};
})();
const social = {
	cache: new Map(),
	shared: () => !!server(),
	async chapter(b, c, fresh) { // (fresh: asked again, and waited for; 'soon': asked again, but what's kept will do if it's slow)
		const k = b + ' ' + c;
		if (fresh || !this.cache.has(k)) this.cache.set(k, (async () => {
			if (!server()) return local.chapter(b, c);
			let d;
			try {
				const r = await net(`${server()}/v1/chapter?b=${b}&c=${c}&d=${encodeURIComponent(S.device)}`, {...(fresh !== true && {quick: () => this.cache.delete(k)}), headers: authed()});
				if (!r.ok) throw new Error(r.status);
				d = await r.json();
			} catch (e) { this.cache.delete(k); d = {comments: [], likes: [], offline: true} }
			// (yours still in the outbox: as if sent)
			// (views not sent yet, or in the outbox: counted, as they will be)
			views.unsent(d, b, c);
			if (d.seen != null) d.seen += (await outbox.all().catch(() => [])).filter(o => o.path === 'views' && o.body.views.some(x => x[0] === b && x[1] === c)).length;
			for (const {key, path, body: x, ts} of await outbox.all().catch(() => [])) {
				if (x.b !== b || x.c !== c) continue;
				const it = {...x, id: key, ts, mine: true, pending: true, likes: 0, name: x.name || myName(), ...(x.audio instanceof Blob && {audio: key.replace('out:', 'idb:out') + 'a'})};
				if (path === 'comment') d.comments = [...d.comments, it];
				if (path === 'recording') d.recordings = [...(d.recordings || []).filter(r => !(r.mine && r.tr === x.tr && r.v1 === x.v1 && r.v2 === x.v2)), it];
				if (path === 'need') d.needs = [...(d.needs || []).filter(n => !(n.mine && sameVerse(n, x))), ...(x.off ? [] : [it])];
			}
			return d;
		})());
		return this.cache.get(k);
	},
	// like, comment, recording, edit; with a recording (audio: a Blob), as a form
	// (no connection, or others waiting before it: into the outbox, sent when there is one)
	async post(path, body, opts) {
		const r = await this.sendOr(path, body, opts);
		if (DEEDS[path]?.(body)) persist();
		if (/^(comment|recording|tag|edit)$/.test(path)) earn({did: path});
		return r;
	},
	async sendOr(path, body, opts) {
		if (!server()) { await local[path](body); return true }
		if (path === 'delete' && String(body.comment || body.recording || body.note).startsWith('out:')) { await outbox.drop(body.comment || body.recording || body.note); this.reset(); return true } // (not sent yet: just not)
		if (path === 'recomment' && String(body.comment).startsWith('out:')) { await outbox.change(body.comment, {text: body.text}); this.reset(); return true } // (nor this: changed where it waits)
		if (!(await outbox.all()).length) try { return await this.send(path, body, opts) } catch (e) { if (!e.offline) throw e }
		await outbox.add(path, body);
		if (path !== 'views') toast('No connection: it’s sent when there is one');
		this.reset();
		outbox.send();
		return 'queued';
	},
	async send(path, body, opts) {
		const x = {...body, d: S.device}, f = new FormData();
		if (x.audio instanceof Blob) for (const k in x) f.append(k, x[k]);
		const r = await net(`${server()}/v1/${path}`, {method: 'POST', ...opts, ...(x.audio instanceof Blob ? {body: f, headers: authed()} : {headers: {'Content-Type': 'application/json', ...authed()}, body: JSON.stringify(x)})});
		if (r.status === 401 && S.auth) signOut(); // (its token expired: signed in again next time)
		if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).error || r.status), {status: r.status});
		return true;
	},
	// The server's settings: {google: its Google client id (signing in), or null, names: a name and password will do too}
	config() {
		return this._config ||= server() ? net(`${server()}/v1/config`, {quick: () => {}}).then(r => r.json()).catch(() => { this._config = null; return {} }) : Promise.resolve({});
	},
	reset() { this.cache.clear(); this._config = null; bookLikes = null },
	// The translations made together: [{id, name, lang, base, by, verses, mine}]
	async collabs() {
		if (!server()) return [];
		const r = await net(`${server()}/v1/collabs`, {quick: () => {}, headers: authed()});
		return r.ok ? r.json() : [];
	},
	// Likes by book: {b: n}
	async books() {
		if (!server()) { const n = {}; for (const l of local.get().likes) n[l.b] = (n[l.b] || 0) + 1; return n }
		const r = await net(`${server()}/v1/books`, {quick: () => {}});
		if (!r.ok) throw new Error(r.status);
		return r.json();
	},
	// A passage's: its likes, whether one's yours, its comments
	async of(card) {
		const d = await this.chapter(card.b, card.c);
		const over = x => x.v1 <= card.v2 && x.v2 >= card.v1;
		const on = x => activeTexts().some(t => noteKey(t.path) === x.tr); // (in a translation you've on)
		const likes = d.likes.filter(over), said = [...d.comments.filter(over).filter(m => myLangs().includes(langOf(m.tr || ''))), ...jotsOn(card)].sort((x, y) => x.ts - y.ts);
		return {likes: likes.reduce((n, l) => n + l.n, 0), liked: likes.some(l => l.mine && l.v1 === card.v1 && l.v2 === card.v2),
			comments: said.filter(m => !m.re).map(m => ({...m, replies: repliesTo(d, 'c' + m.id)})), notes: d.notes || {}, offline: d.offline,
			views: d.seen, // (its chapter's)
			edits: editsIn(d, card).filter(on), needs: needsIn(d, card).filter(on)};
	},
};
// Verses flagged as needing correction: a passage's, everyone's; those of a private Bible (and all, with no server) are only on this device
const needsIn = (d, {b, c, v1, v2}) => [...d.needs || [], ...local.needs()].filter(x => x.b === b && x.c === c && x.v >= v1 && x.v <= v2);
// A passage's edits, in the open translations you've on (yours not sent yet, too). In one begun from scratch a verse's first text isn't an edit: only another of it
function editsIn(d, {b, c, v1, v2}) {
	const all = [...d.edits || []].filter(e => e.text);
	for (const e of ownEdits()) if (e.b === b && e.c === c && !all.some(x => x.mine && x.tr === e.tr && x.v === e.v)) all.push(e);
	return all.filter(e => e.v >= v1 && e.v <= v2 && activeTexts().some(t => noteKey(t.path) === e.tr) && (S.collabs?.[e.tr]?.full !== false || all.some(x => x !== e && x.tr === e.tr && x.v === e.v)));
}
const repliesTo = (d, re) => (d.comments || []).filter(m => m.re === re).sort((x, y) => x.ts - y.ts);
// What's said of a verse's translation: its flags, and the comments on it, each with its replies
const talkOf = (d, b, c, v, tr) => ({needs: needsIn(d, {b, c, v1: v, v2: v}).filter(n => n.tr === tr).map(n => ({...n, replies: n.id ? repliesTo(d, 'n' + n.id) : []})),
	notes: [...(d.comments || []), ...jotsOn({b, c, v1: v, v2: v})].filter(m => m.topic === 'tr' && !m.re && m.tr === tr && m.v1 <= v && m.v2 >= v).map(m => ({...m, replies: repliesTo(d, 'c' + m.id)}))});
const need = async x => isMine(x.tr) ? local.need(x) : social.post('need', {...x, name: myName()});
// A passage's recordings in a translation: yours first, then your friends', then the newest
const recordable = b => activeTexts().filter(t => t.books.has(b) && !isMine(t.path)); // (the translations whose recordings you see)
async function recordingsOf(card, path) {
	const d = await social.chapter(card.b, card.c), tr = noteKey(path);
	return (d.recordings || []).filter(r => r.tr === tr && r.v1 === card.v1 && r.v2 === card.v2).sort((x, y) => y.mine - x.mine || !!y.friend - !!x.friend || y.ts - x.ts);
}

// ---- Recording: the microphone, as Opus at 16 kbps, mono (2 KB a second; where there's no Opus, AAC at 32 kbps): the
// master, which is what's played; its tnefar (bibleAudio.encode: 1000 bps, about 125 bytes a second) for slow connections (soundOf).
// No echo cancellation: nothing plays while you record, and it can make a voice sound watery ----
const MIC_TYPE = typeof MediaRecorder === 'undefined' ? null : ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) ?? '';
// Recording: {stop() and done: its {blob, dur}}; it stops by itself after max seconds
async function record(onTick, max = 300) {
	if (MIC_TYPE == null || !navigator.mediaDevices?.getUserMedia) throw new Error('this browser can’t record');
	speech.stop(); player.stop();
	const stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true}});
	const mr = new MediaRecorder(stream, {...(MIC_TYPE && {mimeType: MIC_TYPE}), audioBitsPerSecond: /opus/.test(MIC_TYPE) ? 16000 : 32000}), parts = [], t0 = Date.now();
	const tick = setInterval(() => { const s = (Date.now() - t0) / 1000; onTick?.(s); if (s >= max) stop() }, 250);
	const stop = () => { if (mr.state !== 'inactive') mr.stop() };
	mr.ondataavailable = e => { if (e.data.size) parts.push(e.data) };
	const done = new Promise(res => mr.onstop = () => {
		clearInterval(tick); stream.getTracks().forEach(t => t.stop());
		res({blob: new Blob(parts, {type: (mr.mimeType || MIC_TYPE || 'audio/webm').split(';')[0]}), dur: (Date.now() - t0) / 1000});
	});
	mr.start(1000);
	return {stop: () => { stop(); return done }, done};
}
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// Phones let a media element sound only from a tap, and a recording is fetched and decoded first (the tap's over by
// then): in the tap it plays a moment of silence, and is let play from then on
const silence = (n, hiss) => URL.createObjectURL(wav(Int16Array.from({length: n / 2}, () => hiss ? Math.random() * 3 - 1 | 0 : 0), 16000)); // (n bytes, 32000 a second; hiss: the last bit of it flickers, unheard, for whatever ignores a sound that's nothing at all)
function wav(x, rate) { // (samples x, 16 bits each, as a file)
	const v = new DataView(new ArrayBuffer(44)), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))), n = x.length * 2;
	w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
	v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n, true);
	return new Blob([v, x], {type: 'audio/wav'});
}
const SILENT = silence(320);
const bless = a => { if (a.blessed) return; a.blessed = true; a.src = SILENT; a.play().catch(() => {}) };
// One recording playing at a time; its button (a .aud) shows it
const player = (() => {
	const a = new Audio();
	let btn = null, wa = false; // (wa: what's playing is bibleAudio's: an audio Bible's, or a tnefar)
	const off = () => { btn?.classList.remove('on'); btn = null; a.pause(); if (wa) { wa = false; bibleAudio.stop() } };
	return {
		async toggle(bt, key) {
			const was = btn;
			off();
			if (was === bt) return;
			speech.stop();
			btn = bt; bt.classList.add('on');
			if (key.startsWith('bible:')) { // (a passage of an audio Bible: bibleKey)
				const [path, b, c, v1, v2] = JSON.parse(key.slice(6)), end = () => { if (btn === bt) off() };
				wa = true; bibleAudio.unlock();
				try { if (!await bibleAudio.play(texts.get(path), {b, c, v1, v2}, deck.querySelector('.card:last-child'), end) && btn === bt) { off(); toast('It hasn’t this passage') } } catch (e) { if (btn === bt) { off(); toast('Couldn’t play it: ' + e.message) } }
				return;
			}
			bless(a); bibleAudio.unlock();
			try { const x = await soundOf(key); if (btn === bt) { wa = !!x.tn; await playSound(x, a, () => { if (btn === bt) off() }) } } catch (e) { if (btn === bt) { off(); toast('Couldn’t play it: ' + e.message) } }
		},
		stop: off,
	};
})();
const bibleKey = (path, {b, c, v1, v2}) => 'bible:' + JSON.stringify([path, b, c, v1, v2]);
const audBtn = (key, dur) => `<button class="aud" data-a="${esc(key)}"><span class="pl">${ICON.tri}</span><span class="ps">${ICON.pause}</span>${key.startsWith('bible:') ? '' : mmss(dur || 0)}</button>`;
// A comment's words as shown: **bold**, *italic* (or __ and _), ~~struck out~~, `as it is`, > a quote; the rest as written
const md = t => esc(t).split(/(`[^`\n]+`)/).map((x, i) => i % 2 ? `<code>${x.slice(1, -1)}</code>` : x
	.replace(/\*\*\*(?=[^\s*])([^*\n]*?[^\s*])\*\*\*/g, '<b><i>$1</i></b>')
	.replace(/^&gt; ?(.*)\n?/gm, '<q>$1</q>')
	.replace(/\*\*(?=\S)([^\n]*?[^\s*])\*\*(?!\*)|(?<![\p{L}\p{N}_])__(?=\S)([^\n]*?[^\s_])__(?![\p{L}\p{N}_])/gu, (_, a, z) => `<b>${a ?? z}</b>`)
	.replace(/\*(?=[^\s*])([^*\n]*?[^\s*])\*|(?<![\p{L}\p{N}_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\p{L}\p{N}_])/gu, (_, a, z) => `<i>${a ?? z}</i>`)
	.replace(/~~(?=\S)([^\n]*?\S)~~/g, '<s>$1</s>')).join('');
const mdText = t => `<div class="c-text plain" translate="no" data-md="${esc(t)}">${md(t)}</div>`;
// B and I for a comment being written in ta (Ctrl+B, Ctrl+I too): around what's selected, or off again; put in row
function mdBar(ta, row) {
	const bar = document.createElement('span'); bar.className = 'mdbar';
	bar.innerHTML = '<button type="button" title="Bold"><b>B</b></button><button type="button" title="Italic"><i>I</i></button>';
	const wrap = m => {
		ta.focus();
		const n = m.length, v = ta.value; let a = ta.selectionStart, z = ta.selectionEnd;
		while (a < z && /\s/.test(v[a])) a++; while (z > a && /\s/.test(v[z - 1])) z--;
		const l = /\**$/.exec(v.slice(0, a))[0].length, on = l >= n && v.slice(z, z + n) === m && (n === 2 || l !== 2); // (italic: not one of bold's two)
		on ? ta.setRangeText(v.slice(a, z), a - n, z + n, 'select') : ta.setRangeText(m + v.slice(a, z) + m, a, z, 'select');
		const at = on ? a - n : a + n; ta.setSelectionRange(at, at + z - a);
		ta.dispatchEvent(new Event('input', {bubbles: true}));
	};
	bar.querySelectorAll('button').forEach((b, i) => { b.onpointerdown = e => e.preventDefault(); b.onclick = () => wrap(i ? '*' : '**') });
	ta.addEventListener('keydown', e => { const k = (e.ctrlKey || e.metaKey) && !e.altKey && {b: '**', i: '*'}[e.key.toLowerCase()]; if (k) { e.preventDefault(); wrap(k) } });
	row.append(bar);
}
// Yours: delete it; another's: report it (once)
// Your private comments: never sent to the comments server; only in your own reading kept on your devices. S.jots: {id: {b, c,
// v1, v2, tr, text, at, ts}} (text '': deleted). Shown among a verse's comments, to you: their id 'me:' and this
// (re: what it's a reply to)
const replyBtn = (re, x) => x.pending || x.only ? '' : `<button class="c-act" data-act="reply" data-re="${esc(re)}" data-to="${esc(x.name || 'Anonymous')}" data-at="${esc(x.re ? '@' : '')}">Reply</button>`;
const threadHtml = (re, xs) => xs?.length ? `<div class="thread">${xs.map(m => `<div class="c-main"><b class="who-f" translate="no">${esc(m.name || 'Anonymous')}</b> <small>${ago(m.ts)}${m.edited ? ' · <span>edited</span>' : ''}</small>${mdText(m.text)}${replyBtn(re, m)}${acts('comment', m)}</div>`).join('')}</div>` : '';
// Writing something: a reply, a comment on a translation; post(text), then it's closed
function say(title, hint, post, was = '') {
	const s = sheet(title, `<form class="flagform"><div class="mdrow"></div><textarea rows="4" maxlength="4000" placeholder="${esc(hint)}"></textarea><button class="btn">Post</button></form>`), f = s.querySelector('form'), ta = f.querySelector('textarea'), bt = f.querySelector('.btn');
	mdBar(ta, f.querySelector('.mdrow')); ta.value = was; ta.focus();
	f.onsubmit = async e => {
		e.preventDefault(); const text = ta.value.trim(); if (!text || text === was.trim()) return ta.focus();
		bt.disabled = true;
		try { await post(text); s.close() } catch (e) { bt.disabled = false; toast("Couldn't post it: " + e.message) }
	};
}
const jotsOn = card => Object.entries(S.jots || {}).filter(([, x]) => x.text && x.b === card.b && x.c === card.c && x.v1 <= card.v2 && x.v2 >= card.v1).map(([id, x]) => ({...x, id: 'me:' + id, name: myName() || 'You', ts: x.at, mine: true, only: true}));
const jot = (id, o) => { (S.jots ||= {})[id] = {...S.jots[id], ...o, ts: Date.now()}; persist() };
const acts = (kind, x) => x.mine ? `${kind === 'comment' ? `<button class="c-act" data-act="edit" data-k="comment" data-id="${esc(x.id)}">Edit</button> ` : ''}<button class="c-act" data-act="delete" data-k="${kind}" data-id="${esc(x.id)}">Delete</button>`
	: `<button class="c-act" data-act="flag" data-k="${kind}" data-id="${esc(x.id)}"${x.flagged ? ' disabled>Reported' : '>Report'}</button>`;
const bindActs = (el, redraw, at) => el.querySelectorAll('.c-act[data-act]').forEach(bt => bt.onclick = async () => {
	if (bt.dataset.act === 'edit') return editComment(bt, redraw);
	if (bt.dataset.act === 'reply') {
		if (!await ready()) return;
		const {re, to} = bt.dataset;
		return say('Reply', `Reply to ${to}…`, async text => { await social.post('comment', {...at, re, name: myName(), text}); await redraw() }, bt.dataset.at ? `@${to} ` : '');
	}
	const del = bt.dataset.act === 'delete', what = bt.dataset.k;
	let reason = '';
	if (del ? !confirm(`Delete your ${what}?`) : (reason = prompt(`Report this ${what} to the moderators? Why (optional):`, '')) == null) return;
	if (bt.dataset.id.startsWith('me:')) { jot(bt.dataset.id.slice(3), {text: ''}); toast('Deleted'); return redraw() }
	if (!await ready()) return;
	try {
		await social.post(bt.dataset.act, {[what]: bt.dataset.id, ...(!del && {reason})});
		toast(del ? 'Deleted' : 'Reported: thank you');
		await redraw();
	} catch (e) { toast(`Couldn’t ${del ? 'delete' : 'report'} it: ${e.message}`) }
});
// Your comment's words, to change where they are
function editComment(bt, redraw) {
	const main = bt.closest('.c-main'), t = main.querySelector('.c-text'), was = t?.dataset.md || '', bts = main.querySelectorAll('.c-act');
	const f = document.createElement('div');
	f.className = 'c-edit'; f.innerHTML = '<textarea maxlength="4000" rows="1"></textarea><span class="mdrow"></span><button class="c-act">Save</button> <button class="c-act">Cancel</button>';
	const ta = f.firstChild, [save, cancel] = f.querySelectorAll('.c-act'), off = on => { if (t) t.hidden = on; bts.forEach(b => b.hidden = on) }, end = () => { f.remove(); off(false) };
	off(true); main.append(f);
	const size = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px' };
	mdBar(ta, f.querySelector('.mdrow')); ta.value = was; ta.oninput = size; size(); ta.focus();
	ta.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); end() } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save.click() };
	cancel.onclick = end;
	save.onclick = async () => {
		const text = ta.value.trim();
		if (text === was) return end();
		if (!text && !main.querySelector('.aud')) return toast('To take it away, delete it');
		if (bt.dataset.id.startsWith('me:')) { jot(bt.dataset.id.slice(3), {text}); return redraw() }
		if (!await ready()) return;
		save.disabled = true;
		try { await social.post('recomment', {comment: bt.dataset.id, text}); await redraw() } catch (e) { save.disabled = false; toast(`Couldn’t save it: ${e.message}`) }
	};
}
const bindAud = el => { el.querySelectorAll('.aud').forEach(b => b.onclick = () => player.toggle(b, b.dataset.a)); if (el.querySelector('.aud[data-a$=".tnefar"]')) bibleAudio.ready().catch(() => {}) }; // (a tnefar to play: the decoder ready for it)
// ---- Who you are: signed in (when the comments server has it), else a name you type ----
const authed = () => S.auth ? {Authorization: 'Bearer ' + S.auth.token} : {};
const myName = () => S.auth?.name || S.name;
// Before you post: signed in (if the server wants it), else your name asked once
async function ready() {
	if ((await social.config()).google) return !!S.auth || signIn();
	return askName();
}
const loadScript = src => loadScript[src] ||= new Promise((res, rej) => {
	const t = document.createElement('script');
	t.src = src; t.onload = res; t.onerror = () => { delete loadScript[src]; rej(new Error('are you offline?')) };
	document.head.append(t);
});
// Sign in, with Google or a name and password: true once you are, false if you close it
// What you post is everyone's: said where you sign in
const PUBLIC = 'Everything you post here (comments, recordings, corrections, taggings and translations) is dedicated to the public domain (CC0), so that Bible resources can be free for anyone, in any language, to use and share. What’s made from a CC BY-SA 4.0 Bible (like the ULB) is CC BY-SA 4.0 instead.';
function signIn() {
	return new Promise(res => {
		let done = false;
		const s = sheet('Sign in', `<p class="legend">Sign in to comment, record and correct. Your name shows on what you post; an email never does (a friend who knows yours can ask to add you).</p>${readTotal() ? '' : '<p class="legend"><b>Read here before?</b> <span>Nothing’s been read in this browser. If you read in another one, or in the installed app, sign in there too, with the same account: it’s all added together.</span></p>'}<div class="gbtn"></div><div class="named"></div><p class="legend pd">${PUBLIC}</p>`, {onclose: () => done || res(false)});
		const box = s.querySelector('.gbtn');
		const login = async (path, x) => {
			const j = await account(path, x);
			S.auth = {token: j.token, ...j.user}; persist(); social.reset(); here.check(); sync().then(fillViews);
			navigator.storage?.persist?.().catch(() => {}); done = true; s.close(); toast(`Signed in as ${j.user.name}`); res(true);
		};
		signIn.done = ({credential}) => login('login', {credential}).catch(e => toast('Couldn’t sign in: ' + e.message)); // (Google calls it: set up once, it's this sheet's)
		(async () => {
			const {google: client, names, reset} = await social.config();
			if (names) nameForm(s.querySelector('.named'), '<p class="legend"><span>Or without Google (if its page stays blank, use this):</span></p>', `<p class="legend"><span>${reset ? 'New here? Choose a name and a password of 8 or more letters.' : 'New here? Choose a name and a password of 8 or more letters. A forgotten password can’t be sent to you: keep it safe.'}</span></p>`,
				[['Sign in', 'login'], ['Create account', 'signup']], login, {reset});
			await loadScript('https://accounts.google.com/gsi/client');
			if (signIn.client !== client) google.accounts.id.initialize({client_id: (signIn.client = client), callback: x => signIn.done(x)});
			google.accounts.id.renderButton(box, {theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with'});
		})().catch(e => { box.textContent = 'Couldn’t open Google sign-in: ' + e.message });
	});
}
async function account(path, x) {
	const r = await net(`${server()}/v1/${path}`, {method: 'POST', headers: {'Content-Type': 'application/json', ...authed()}, body: JSON.stringify(x)}).catch(() => { throw new Error('Are you offline?') }), j = await r.json().catch(() => ({}));
	if (!r.ok) throw new Error(j.error || r.status);
	return j;
}
// A name and password, asked: then what's done with them (send: the server's path, {name, pw}). The password stays here:
// what's sent is made from it, slowly, so it can't be guessed back (the name as the server's nameKey has it)
async function stretch(name, password) {
	const enc = x => new TextEncoder().encode(x), key = name.normalize('NFKC').replace(/\s+/g, ' ').trim().replace(/\p{C}/gu, '').toLowerCase();
	const k = await crypto.subtle.importKey('raw', enc(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
	const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: enc('peakslab-swipe|' + key), iterations: 600000}, k, 256);
	return btoa(String.fromCharCode(...new Uint8Array(bits))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const EMAIL_FOR = 'Email, to reset a forgotten password (optional)';
// (reset: the server can email a code: an email's asked, when making an account or a new password, and there's Forgot password?)
function nameForm(box, above, below, btns, send, {name = '', reset} = {}) {
	const login = btns[0][1] === 'login';
	box.innerHTML = `${above}<form><div class="row"><input name="username" autocomplete="username" autocapitalize="words" spellcheck="false" maxlength="40" placeholder="Name" value="${esc(name)}"><input name="password" type="password" autocomplete="${login ? 'current' : 'new'}-password" placeholder="Password"></div>${reset ? `<div class="row" id="emRow"${login ? ' hidden' : ''}><input name="email" type="email" autocomplete="email" maxlength="200" placeholder="${EMAIL_FOR}"></div>` : ''}<div class="row">${btns.map(([t, p], i) => `<button class="btn" type="${i ? 'button' : 'submit'}" data-p="${p}">${t}</button>`).join('')}${reset && login ? '<button class="btn" type="button" id="forgot">Forgot password?</button>' : ''}</div></form>${below}`;
	const f = box.querySelector('form'), bs = [...f.querySelectorAll('[data-p]')], em = f.querySelector('#emRow');
	if (reset && login) f.querySelector('#forgot').onclick = () => forgotten(f.username.value.trim(), send);
	const go = async path => {
		const name = f.username.value.trim(), password = f.password.value;
		if (!name) return f.username.focus();
		if (!password) return f.password.focus();
		if (path !== 'login' && password.length < 8) return toast('A password is 8 or more letters');
		if (path === 'signup' && em?.hidden) { em.hidden = false; return f.email.focus() } // (asked once; again, with it or not: made)
		for (const b of bs) b.disabled = true;
		try { await send(path, {name, pw: await stretch(name, password), ...(path !== 'login' && em && {email: f.email.value.trim()})}) } catch (e) { toast(e.message) } finally { for (const b of bs) b.disabled = false }
	};
	f.onsubmit = e => { e.preventDefault(); go(bs[0].dataset.p) };
	bs.slice(1).forEach(b => b.onclick = () => go(b.dataset.p));
}
// A name and password for the account you're in (Google's too), to sign in with where Google won't; or a new password
async function setPassword() {
	const {reset} = await social.config(), s = sheet('Name and password', '<div></div>');
	nameForm(s.querySelector('.sheet-body > div'), '<p class="legend"><span>Sign in to this same account with these, on any device. They replace the ones it had, if any.</span></p>', '', [['Save', 'password']], async (path, x) => { await account(path, x); s.close(); toast('Saved') }, {name: S.auth.name, reset});
}
// A forgotten password: a code emailed, then it, the name and a new password (send: signs in with them)
function forgotten(who, send) {
	const s = sheet('Forgot password?', `<div class="named"><form><p class="legend"><span>Your name or email. If the account has an email, a code is sent to it.</span></p><div class="row"><input name="who" autocapitalize="off" spellcheck="false" maxlength="200" placeholder="Name or email" value="${esc(who)}"><button class="btn" type="submit">Send the code</button></div></form><form hidden><p class="legend"><span>If there’s an email for it, the code is on its way (look in spam too). It works for 30 minutes.</span></p>
		<div class="row"><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="Code"><input name="username" autocomplete="username" spellcheck="false" maxlength="40" placeholder="Name"><input name="password" type="password" autocomplete="new-password" placeholder="New password"></div><div class="row"><button class="btn" type="submit">Save and sign in</button></div></form></div>`);
	const [a, z] = s.querySelectorAll('form');
	const busy = (f, go) => f.onsubmit = async e => {
		e.preventDefault();
		const b = f.querySelector('button'); b.disabled = true;
		try { await go() } catch (e) { toast(e.message) } finally { b.disabled = false }
	};
	busy(a, async () => {
		const who = a.who.value.trim(); if (!who) return a.who.focus();
		await account('forgot', {who});
		if (!who.includes('@')) z.username.value = who;
		z.hidden = false; z.code.focus();
	});
	busy(z, async () => {
		const name = z.username.value.trim(), code = z.code.value.trim(), password = z.password.value;
		if (!code) return z.code.focus();
		if (!name) return z.username.focus();
		if (password.length < 8) return toast('A password is 8 or more letters');
		await send('reset', {name, code, pw: await stretch(name, password)}); s.close();
	});
}
function signOut() { S.auth = null; localStorage.removeItem('swipe-friends'); persist(); social.reset(); here.check(); window.google?.accounts.id.disableAutoSelect() }
// Your friends as last loaded (kept for the next time, and for no connection), yours only
function friendsKept(j) {
	const key = 'swipe-friends';
	if (j) { try { localStorage.setItem(key, JSON.stringify({who: S.auth?.id, j})) } catch (e) { /* full */ } return j }
	try { const x = JSON.parse(localStorage.getItem(key)); return x?.who === S.auth?.id ? x.j : null } catch (e) { return null }
}
// Your name, asked once (on comments, recordings, corrections), when there's no signing in
function askName() {
	if (S.name) return true;
	const n = prompt('Your name, as others will see it:', '');
	if (n == null) return false;
	S.name = n.trim().slice(0, 40) || 'Anonymous'; persist();
	return true;
}

// ---- On the screen ----
const deck = $('#deck');
let current = null, busy = false;
const hueOf = b => (THEMES[b] || [200])[0];
const themeVars = b => `--g1:hsl(${hueOf(b)} 70% 46%);--g2:hsl(${hueOf(b) + 40} 80% 62%);--p:${pct(b)}`;
const avatar = (b, cls = '') => `<div class="avatar ${cls}" style="${themeVars(b)}"><b>${esc(b)}</b></div>`;
const ICON = {
	heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>',
	bubble: '<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 11.5z"/></svg>',
	share: '<svg viewBox="0 0 24 24"><path d="M21 4L10 14M21 4l-7 17-4-7-7-4z"/></svg>',
	play: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
	pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
	link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1.200 1.200M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1.200-1.200"/></svg>', // (Create's Tag)
	mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
	marker: '<svg viewBox="0 0 24 24"><path d="M14.5 4.5l5 5L11 18H6v-5zM6 18l-2 2h6M12 7l5 5"/></svg>',
	check: '<svg viewBox="0 0 24 24"><path d="M4.5 12.5l5 5L20 7"/></svg>',
	cross: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
	book: '<svg viewBox="0 0 24 24"><path d="M12 6.5C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20"/></svg>',
	flag: '<svg viewBox="0 0 24 24"><path d="M6 21V4M6 4.500c4-2.500 7 2.500 12 0v9c-5 2.500-8-2.500-12 0"/></svg>',
	pencil: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>',
	tri: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
	stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
};
const wait = ms => new Promise(r => setTimeout(r, ms));

// A verse's block: each translation's line
function verseBlock(ts, chs, b, c, v, cols, para) {
	const multi = ts.length > 1;
	const lines = ts.map((t, i) => {
		const x = verseIn(t, chs[i], b, c, v);
		return `<span class="tr t${i}${x?.edited ? ' edited' : ''}" data-p="${esc(t.path)}"${/[\u0590-\u05ff]/.test(x?.text) ? ' dir="rtl"' : ''}>${i || cols ? '' : `<span class="vn">${v}</span>`}${multi ? `<span class="tl">${esc(label(t.path))}</span>` : ''}${x?.text ? verseHtml(x.text, langOf(t.path), hlOf(t.path, b, c, v), x.strongs) : x ? x.html : '<span class="missing">—</span>'}</span>`;
	});
	const a = `data-v="${v}"${para ? ' data-para="1"' : ''}`;
	return cols ? `<div class="verse" ${a} style="--n:${ts.length}"><div class="vn-row"><span class="vn">${v}</span></div>${lines.join('')}</div>` : `<p class="verse" ${a}>${lines.join('')}</p>`;
}
// The verses from..to (at most 40) of b's chapter c: their blocks
async function verseBlocks(b, c, from, to, only) {
	const ts = only ? [texts.get(only)] : activeTexts().filter(t => t.books.has(b));
	const chs = await Promise.all(ts.map(t => t.chapter(b, c)));
	const cols = ts.length > 1 && S.layout === 'cols' && innerWidth >= 560, pv = await primary(b).chapter(b, c);
	let vs = versesOf(b, c).filter(v => v >= from && v <= to);
	vs = to === Infinity ? vs.slice(0, 40) : vs.slice(-40);
	return {cols, html: vs.map(v => verseBlock(ts, chs, b, c, v, cols, pv.get(v)?.para)).join('')};
}
async function passageEl(card) {
	const {b, c} = card;
	const {cols, html} = await verseBlocks(b, c, card.v1, card.v2, card.tr);
	const name = bookName(b), en = BOOK[b].en;
	const el = document.createElement('div');
	el.className = 'card' + (card.seen ? ' was-read' : ''); // (read before: dimmed, and says so at the top)
	el.innerHTML = `<div class="head">
			<div class="prog"></div>
			<button class="refbtn" title="Chapters of ${esc(en)}">${avatar(b)}<span><b>${esc(name)} <span class="ref"></span></b>${name !== en ? ` <small>${esc(en)}</small>` : ''} <i><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg></i></span></button>
			${card.seen ? `<div class="seen">✓ ${card.times > 1 ? `Read ${card.times} times` : 'Read before'} <button class="fresh">Read something new ›</button></div>` : ''}
		</div>
		<div class="card-body ${cols ? 'cols' : ''}">${html}</div>
		<div class="chbar" title="Where you are in chapter ${c}"><i></i><b></b><small></small></div>
		<div class="caption">
			<div class="hlbar">${[...HL, 'x'].map(c => `<button class="sw" data-c="${c}" title="${c === 'x' ? 'Eraser' : 'This colour'}">${c === 'x' ? '⌫' : ''}</button>`).join('')}<button class="done">Done</button></div>
			${card.reason && (card.review || card.rec || card.from) ? `<span class="why">${esc(card.reason)}</span>` : ''}
			<div class="metarow"><div class="meta"></div></div>
			${card.rec ? `<div class="voices"></div><div class="recbar onCard"><button class="mic-btn" title="Record">${ICON.mic}</button><span class="rec-t">Tap, then read it aloud</span><span class="take"></span><button class="post" hidden>Save</button></div>` : ''}
		</div>
		<div class="rail">
			<button class="lk" title="Like it: saved, as a double tap does. Hold it: who likes it, and your categories">${ICON.heart}<span>Like</span></button>
			<button class="tts${speech.on ? ' on' : ''}" title="Listen (it reads on by itself). Hold it: speed, repeat, a sleep timer, whose voice">${speech.on ? ICON.pause : ICON.play}<span>${speech.on ? 'Pause' : 'Listen'}</span></button>
			<button class="rec" title="Record it (read it aloud)"${card.rec ? ' hidden' : ''}>${ICON.mic}<span>Record</span></button>
			<button class="cmt" title="Comments and commentaries">${ICON.bubble}<span class="n">·</span><small class="nb"></small></button>
			<button class="hlb" title="Highlight words, in colours">${ICON.marker}<span>Highlight</span></button>
			<button class="edt"${activeTexts().some(t => t.books.has(card.b) && mayEdit(t.path)) ? '' : ' hidden'} title="Correct it, or say it needs correcting">${ICON.pencil}<span>Edit</span><small class="nb fl"></small></button>
			<button class="shr" title="Share">${ICON.share}<span>Share</span></button>
		</div>
		${card.rec || card.review ? `<div class="stamp yes">${card.rec ? 'Skip' : 'Later ♥'}</div><div class="stamp no">${card.rec ? 'Skip' : 'Forget'}</div>` : trailStamps()}`;
	el.querySelector('.refbtn').onclick = () => openChapters(b, c);
	drawProgress(el, card);
	el.querySelector('.cmt').onclick = () => openComments(card);
	el.querySelector('.shr').onclick = () => share(card);
	el.querySelector('.rec').onclick = () => openRecord(card);
	el.querySelector('.edt').onclick = () => openEdit(card);
	// Highlighting (🖍): its colours (and the eraser); on, a touch on a word paints it and the words you drag over
	const hlSet = () => {
		el.classList.toggle('hling', hlMode); el.querySelector('.hlb').classList.toggle('on', hlMode);
		el.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x.dataset.c === S.hlColor));
	};
	el.querySelector('.hlb').onclick = () => { hlMode = !hlMode; hlSet(); fitText(el, card); if (hlMode) toast('Touch words, or drag over them') };
	el.querySelectorAll('.sw').forEach(x => x.onclick = () => { S.hlColor = x.dataset.c; persist(); hlSet() });
	el.querySelector('.hlbar .done').onclick = () => { hlMode = false; hlSet(); fitText(el, card) };
	hlSet();
	holdable(el.querySelector('.lk'), () => S.liked[likeKey(card)] ? unsave(card) : saveHere(), () => openLikes(card, true));
	holdable(el.querySelector('.tts'), () => speech.toggle(), () => openListen(card));
	el.querySelector('.fresh')?.addEventListener('click', () => readNew(card));
	if (card.rec) recordHere(el, card);
	return el;
}
// Record mode's bar: record, hear it, save it, and on to the next
function recordHere(el, card) {
	const st = el.querySelector('.rec-t'), save = el.querySelector('.recbar .post');
	let take = null;
	const send = async () => {
		if (!take) return;
		save.hidden = true; st.textContent = 'Saving…';
		try {
			await social.post('recording', {b: card.b, c: card.c, v1: card.v1, v2: card.v2, tr: noteKey(card.tr), name: myName(), dur: Math.round(take.dur), ...await takeFiles(take)});
			recorded(card.b, card.c, card.v1);
			social.chapter(card.b, card.c, true);
			if (current === card) go('up');
		} catch (e) { st.textContent = 'Couldn’t save it: ' + e.message; save.hidden = false; save.textContent = 'Try again' }
	};
	// Tap: recording; tap again: saved, and on to the next
	card.stopRec = recButton(el.querySelector('.mic-btn'), t => { st.textContent = `Recording ${t}… tap ■ when you’re done`; save.hidden = true },
		t => { take = t; if (t) send(); else st.textContent = 'Too short: tap and read it again' });
	save.onclick = send;
}
// ---- Tagging: a verse's words linked to the Hebrew (OT) or Greek (NT) they translate, from STEPBible's tagged
// texts. Tap a Hebrew or Greek word, then the words above that translate it; again, and it's unlinked. Kept
// when you move on (yours: everyone sees it; your change to a friend's: theirs to take, in their Review). ----
const origOf = b => CANON.indexOf(b) >= CANON.indexOf('mat') ? ORIG.nt : ORIG.ot;
// The original's words: [{w: word, tr: transliteration, g: gloss, s: Strong's, m: grammar}]
async function origWords(b, c, v) {
	const t = await openText(origOf(b)), x = t && (await t.chapter(b, c)).get(v);
	if (!x) return [];
	const d = document.createElement('div'); d.innerHTML = x.raw;
	return d.textContent.split(' ¦ ').map(w => w.split('|')).filter(f => f.length >= 4).map(([w, tr, g, s, m = '']) => ({w: w.trim(), tr, g, s, m: m.trim()}));
}
// The chapter's taggings, everyone's: [{id, v, links, name, ts, mine}] (here only: yours, S.tagsHere)
const tagCache = new Map();
async function tagsOf(tr, b, c, fresh) {
	const k = `${noteKey(tr)} ${b} ${c}`;
	if (!social.shared() || isMine(tr)) return Object.entries(S.tagsHere || {}).filter(([x]) => x.startsWith(k + ':')).map(([x, links]) => ({v: +x.split(':')[1], links, mine: true}));
	if (fresh || !tagCache.has(k)) tagCache.set(k, net(`${server()}/v1/tags?tr=${encodeURIComponent(noteKey(tr))}&b=${b}&c=${c}&d=${S.device}`, {...(!fresh && {quick: () => tagCache.delete(k)}), headers: authed()}).then(r => r.ok ? r.json() : []).catch(() => []));
	// (yours still in the outbox: as if sent)
	const out = (await outbox.all().catch(() => [])).filter(x => x.path === 'tag' && x.body.tr === noteKey(tr) && x.body.b === b && x.body.c === c);
	return [...(await tagCache.get(k)).filter(t => !(t.mine && out.some(x => x.body.v === t.v))), ...out.map(x => ({...x.body, id: x.key, ts: x.ts, mine: true, pending: true}))];
}
// Your tagging kept: everyone's to see; or your change to another's, for them; the verse done (tagging's progress)
async function saveTag(card) {
	card.dirty = false;
	const links = packTag(card), any = Object.values(card.links).some(ws => ws.length), tr = noteKey(card.path);
	const k = `${tr} ${card.b} ${card.c}`;
	try {
		if (card.kind === 'tagrev') { // Reviewing: your change to a friend's (theirs to take), or yours instead of a change to yours
			if (card.base) { await social.post('tag', {tr, b: card.b, c: card.c, v: card.v1, links, name: myName()}); await social.post('tagreview', {tag: card.id, ok: false}) }
			else await social.post('tag', {tr, b: card.b, c: card.c, v: card.v1, links, base: card.id, name: myName()});
			return toast(card.base ? 'Yours changed' : 'Sent to them to look at');
		}
		if (social.shared() && !isMine(tr)) await social.post('tag', {tr, b: card.b, c: card.c, v: card.v1, links, name: myName()});
		else { S.tagsHere ||= {}; any ? S.tagsHere[`${k}:${card.v1}`] = links : delete S.tagsHere[`${k}:${card.v1}`] }
		tagCache.delete(k);
		if (any) { markRead(card.b, card.c, card.v1, card.v1, true, trackOf('tag')); persist() }
	} catch (e) { card.dirty = true; toast('Couldn’t keep your tagging: ' + e.message) }
}
const hueOfWord = i => (i * 137.5 + 20) % 360;
// A tagging as kept: the original's words' links ({"0": [2, 3]}) and where you cut a word further (cut: places in
// the verse's text: the words' numbers count the pieces)
const unpackTag = (o = {}) => { const {cut = [], ...links} = o; return {links: structuredClone(links), cut: [...cut]} };
const packTag = ({links, cut}) => ({...Object.fromEntries(Object.entries(links).filter(([, ws]) => ws.length)), ...(cut.length ? {cut} : {})});
async function tagEl(card) {
	const R = card.kind === 'tagrev', path = card.path = R ? card.path : primary(card.b)?.path || work(), {b, c, v1: v} = card, t = texts.get(path) || await openText(path), lang = langOf(path);
	const [ch, ow, all] = await Promise.all([t.chapter(b, c), origWords(b, c, v), R ? [] : tagsOf(path, b, c)]);
	const text = ch.get(v)?.text || '', mine = all.find(x => x.v === v && x.mine), others = all.filter(x => x.v === v && !x.mine);
	// A translation with its own Strong's numbers (BSB, KJVS, ULT...) comes tagged: its words linked by them, shown, nothing to do
	const own = R ? [] : (ch.get(v)?.strongs || []).filter(x => x[2]), built = own.length > 0;
	if (built) {
		const nums = x => [...String(x).matchAll(/([GH])0*(\d+)/g)].map(m => m[1] + m[2]), ws = wordsOf(text, lang).filter(x => x.word), links = {};
		ow.forEach((o, i) => {
			const want = new Set(nums(o.s));
			const hit = ws.filter(w => own.some(([f, z, sn]) => w.at < z && f < w.at + w.s.length && nums(sn).some(n => want.has(n)))).map(w => w.w);
			if (hit.length) links[i] = hit;
		});
		Object.assign(card, {links, cut: []});
	} else if (!card.cut) Object.assign(card, unpackTag(R ? card.links : mine?.links));
	const was = R && card.was && unpackTag(card.was).links; // (a change to yours: what yours is)
	let sel = null, edit = !R && !built, view = card, cutting = false; // (view: whose you see: yours, or someone else's)
	const el = document.createElement('div');
	el.className = 'card tagcard' + (R ? ' rev' : '');
	const heb = origOf(b) === ORIG.ot, name = bookName(b);
	el.innerHTML = `<div class="head">${segHtml()}${R ? '' : '<div class="prog"></div>'}
			<button class="refbtn">${avatar(b)}<span><b>${esc(name)} <span class="ref">${refText(b, c, v, v)}</span></b> ${nameTag(path)}</span></button></div>
		<div class="card-body">
			${R ? `<div class="ed-who">🏷 <b>${esc(card.name || 'Anonymous')}</b> · ${ago(card.ts)} · ${card.base ? 'a change to yours' : 'their tagging'}</div>` : ''}
			${built ? `<div class="ed-who">✓ <b>${esc(label(path))}</b> is tagged already: its words come linked to the ${heb ? 'Hebrew' : 'Greek'} by its own Strong’s numbers. Nothing to tag here. To tag, pick a translation without them, under Create.</div>` : ''}
			<div class="tg-verse scroll"></div>
			<div class="tg-tools">${mayEdit(path) ? '<button class="edtag" title="Correct it, or say it needs correcting">✎ Edit</button>' : ''}<button class="cutbtn"${built ? ' hidden' : ''}>✂ Split a word</button>${TNOTES}${others.length ? `<button class="who on" data-i="-1">You</button>${others.map((x, i) => `<button class="who" data-i="${i}"><span class="tg-name">${esc(x.name || 'Anonymous')}</span></button>`).join('')}<button class="take" hidden>Use theirs</button>` : ''}</div>
			${R ? await refsHtml(b, c, v, path) : ''}
			<div class="tg-orig scroll" dir="${heb ? 'rtl' : 'ltr'}">${ow.map((o, i) => `<button class="og" data-i="${i}" title="${esc(o.s)} · ${esc(o.tr)}"><b>${esc(o.w)}</b><small>${esc(o.g)}</small><i></i></button>`).join('') || `<div class="empty">No ${heb ? 'Hebrew' : 'Greek'} for this verse</div>`}</div>
		</div>
		<div class="caption"><div class="metarow"><div class="meta"></div></div></div>
		${R ? '<div class="judge"><button class="no">✗ Reject</button><button class="skip">Change</button><button class="yes">✓ Approve</button></div>' : ''}
		${R ? fixStamps(card) : trailStamps()}`;
	bindSeg(el); el.querySelector('.tn')?.addEventListener('click', () => openTnotes(card));
	const vEl = el.querySelector('.tg-verse'), chips = [...el.querySelectorAll('.og')];
	let words = [];
	const paint = () => {
		vEl.innerHTML = verseHtml(text, lang, null, null, view.cut); words = [...vEl.querySelectorAll('[data-w]')];
		const owner = new Map();
		for (const [i, ws] of Object.entries(view.links)) for (const w of ws) if (!owner.has(w)) owner.set(w, +i);
		words.forEach(w => { const i = owner.get(+w.dataset.w); w.style.background = i == null ? '' : `hsl(${hueOfWord(i)} 70% 45% / .55)`; w.classList.toggle('sel', sel != null && view.links[sel]?.includes(+w.dataset.w)) });
		chips.forEach(ch => {
			const i = +ch.dataset.i, ws = view.links[i] || [], changed = was && JSON.stringify(was[i] || []) !== JSON.stringify(ws);
			ch.classList.toggle('on', sel === i); ch.classList.toggle('linked', ws.length > 0); ch.classList.toggle('changed', !!changed);
			ch.style.setProperty('--h', hueOfWord(i));
			ch.querySelector('i').textContent = ws.map(w => words[w]?.textContent || '').join(' ');
		});
		el.classList.toggle('cutting', cutting);
		el.querySelector('.cutbtn').classList.toggle('on', cutting);
		const n = Object.values(view.links).filter(ws => ws.length).length;
		el.querySelector('.meta').textContent = built ? `${n} of ${ow.length} ${heb ? 'Hebrew' : 'Greek'} words linked · tap one to see its words` : R ? `${n} of ${ow.length} words linked${was ? ' · changed ones marked' : ''}`
			: `${n} of ${ow.length} ${heb ? 'Hebrew' : 'Greek'} words linked · you’ve tagged ${(n => `${n.toLocaleString()} verse${n === 1 ? '' : 's'}`)(Object.keys(trackOf('tag').read).reduce((m, x) => m + readCount(x, trackOf('tag')), 0))}${others.length ? ` · ${others.length} other${others.length === 1 ? '' : 's'} tagged it` : ''}`;
	};
	const editing = () => edit && view === card;
	// Your cuts changed: the links follow their words (a word cut: its links on both pieces; joined: on the whole)
	const recut = cut => {
		const a = wordsOf(text, lang, card.cut).filter(x => x.word), z = wordsOf(text, lang, cut).filter(x => x.word);
		const over = (x, y) => x.at < y.at + y.s.length && y.at < x.at + x.s.length;
		for (const [i, ws] of Object.entries(card.links)) card.links[i] = [...new Set(ws.flatMap(w => a[w] ? z.filter(y => over(a[w], y)).map(y => y.w) : []))].sort((p, q) => p - q);
		card.cut = cut.sort((p, q) => p - q); card.dirty = true; paint();
	};
	// Splitting a word: its letters, and between them, places to tap to cut it there (again: joined)
	const splitter = at => {
		const base = wordsOf(text, lang).find(x => x.word && at >= x.at && at < x.at + x.s.length); if (!base) return;
		const gs = [...new Intl.Segmenter(lang, {granularity: 'grapheme'}).segment(base.s)];
		if (gs.length < 2) return toast('That’s one letter');
		const s = sheet('Split it', '<p class="legend">Tap between the letters where it breaks (again, and it’s joined).</p><div class="cutter"></div>', {foot: '<div class="compose"><span></span><button class="post">Done</button></div>'});
		const box = s.querySelector('.cutter');
		const draw = () => box.innerHTML = gs.map((g, i) => (i ? `<button class="gap${card.cut.includes(base.at + g.index) ? ' on' : ''}" data-o="${base.at + g.index}"></button>` : '') + `<span>${esc(g.segment)}</span>`).join('');
		box.onclick = e => { const o = +e.target.closest('.gap')?.dataset.o; if (!o) return; recut(card.cut.includes(o) ? card.cut.filter(x => x !== o) : [...card.cut, o]); draw() };
		s.querySelector('.post').onclick = () => s.close();
		draw();
	};
	// (held, then let go: its entry in the lexicon, not picked; opened on letting go, or the lift would close it)
	let held = false;
	chips.forEach(ch => {
		let t = null;
		const stop = () => clearTimeout(t);
		ch.addEventListener('pointerdown', () => { held = false; stop(); t = setTimeout(() => { held = true; navigator.vibrate?.(12) }, 500) });
		ch.addEventListener('pointerup', () => {
			stop();
			const o = ow[+ch.dataset.i], sn = snOf(o);
			if (!held || !sn) return;
			eatClick();
			openStrongs(sn, o.w, 'en', o.m);
		});
		['pointercancel', 'pointerleave', 'pointermove'].forEach(k => ch.addEventListener(k, e => { if (k !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 3) stop() }));
		ch.addEventListener('contextmenu', e => e.preventDefault());
	});
	el.querySelector('.edtag')?.addEventListener('click', () => openEdit({kind: 'passage', b, c, v1: v, v2: v, tr: path}, path));
	chips.forEach(ch => ch.onclick = () => { if (held) { held = false; return } if (!editing() && !built) return; cutting = false; sel = sel === +ch.dataset.i ? null : +ch.dataset.i; paint() });
	vEl.addEventListener('click', e => {
		const w = e.target.closest('[data-w]'); if (!w || !editing()) return;
		const x = +w.dataset.w;
		if (cutting) return splitter(wordsOf(text, lang, card.cut).find(y => y.w === x).at);
		if (sel == null) { const i = Object.entries(card.links).find(([, ws]) => ws.includes(x))?.[0]; if (i == null) return toast(`Tap a ${heb ? 'Hebrew' : 'Greek'} word first`); sel = +i; return paint() }
		const ws = card.links[sel] ||= [];
		ws.includes(x) ? ws.splice(ws.indexOf(x), 1) : ws.push(x);
		ws.sort((p, q) => p - q); card.dirty = true; paint();
	});
	el.querySelector('.cutbtn').onclick = () => { if (!edit) return; view = card; cutting = !cutting; sel = null; showWho(-1) };
	// Someone else's tagging (before anyone's approved it): yours stays as it is unless you take theirs
	const take = el.querySelector('.take');
	const showWho = i => {
		view = i < 0 ? card : {...unpackTag(others[i].links)};
		if (i >= 0) { cutting = false; sel = null }
		el.querySelectorAll('.who').forEach(b => b.classList.toggle('on', +b.dataset.i === i));
		if (take) { take.hidden = i < 0; take.onclick = () => { Object.assign(card, unpackTag(others[i].links)); card.dirty = true; showWho(-1) } }
		paint();
	};
	el.querySelectorAll('.who').forEach(b => b.onclick = () => showWho(+b.dataset.i));
	el.querySelector('.refbtn').onclick = () => openChapters(b, c);
	if (R) {
		el.querySelector('.judge .no').onclick = () => go('away');
		el.querySelector('.judge .yes').onclick = () => go('save');
		el.querySelector('.judge .skip').onclick = e => { edit = !edit; cutting = false; e.target.textContent = edit ? 'Done' : 'Change'; el.classList.toggle('editing', edit); paint(); if (!edit && card.dirty) { deed('recheck', card.tr || '', b, c, v); deed('review', card.tr || '', b, c, v); card.src.done = card.changed = true; persist(); saveTag(card) } }; // (sent; on to the next only when you say)
	} else drawProgress(el, card);
	paint();
	return el;
}
// The translation notes on a passage, in the languages you read (in English, if they have none), then your commentaries: turned
// on in Settings or not (a language's downloaded once, 2.7 MB)
const TNOTES = '<button class="tn">📖 <span>Translation notes</span></button>';
async function openTnotes(card) {
	const s = sheet(`Translation notes · ${esc(bookName(card.b))} ${refText(card.b, card.c, card.v1, card.v2)}`, '<div class="empty">Loading…</div>'), body = s.querySelector('.sheet-body');
	const all = (await allNotes()).map(d => d[0]).filter(p => /-tn$/.test(noteKey(p))), own = all.filter(p => myLangs().includes(langOf(p))).sort((x, y) => myLangs().indexOf(langOf(x)) - myLangs().indexOf(langOf(y)));
	let missed = false;
	const tn = await Promise.all((own.length ? own : all.filter(p => langOf(p) === 'en')).map(async p => {
		try { const n = await openNotes(p); return {path: p, name: NOTE_NAMES[noteKey(p)] || label(p), notes: n ? await n.on(card.b, card.c, card.v1, card.v2) : []} } catch (e) { missed = true; return null }
	}));
	const ns = [...tn.filter(n => n?.notes.length), ...(await notesFor(card)).filter(n => !tn.some(x => x?.path === n.path))];
	body.innerHTML = (missed ? '<div class="banner">Some notes couldn’t be downloaded: try again with a connection.</div>' : '')
		+ (ns.map(n => `<div class="sec">${esc(n.name)}</div>${paragraphs(n.notes).map(p => `<div class="comment"><div class="c-main"><div class="c-text">${p.html}</div></div></div>`).join('')}`).join('') || (missed ? '' : '<div class="empty">No notes on this verse</div>'));
	body.querySelectorAll('[data-xref]').forEach(x => x.replaceWith(x.textContent));
}
// The verse in your other translations, under one you're reviewing, to go by, and the translation notes
// (of one made together: its references)
const othersOf = async (b, c, v, path) => (await Promise.all((S.collabs?.[path] ? (await Promise.all(refsOf(path).map(p => openText(p).catch(() => null)))).filter(Boolean) : activeTexts()).filter(t => t.path !== path && t.books.has(b)).map(async t => { const x = verseIn(t, await t.chapter(b, c), b, c, v); return [t, x?.text, x] }))).filter(([, s]) => s);
// A verse's words in Create, as in Read: to look up and highlight (bad: those marked wrong)
const wordsHtml = (path, x, b, c, v, bad = []) => `<span class="tx">${verseHtml(x?.text || '', langOf(path), new Map([...bad, ...hlOf(path, b, c, v)]), x?.strongs)}</span>`;
async function refsHtml(b, c, v, path) {
	const shown = await othersOf(b, c, v, path);
	return shown.length ? `<div class="refs">${shown.map(([t, s]) => `<div class="sec">${esc(label(t.path))}</div><div class="plain" translate="no"${/[\u0590-\u05ff]/.test(s) ? ' dir="rtl"' : ''}>${esc(spoken(s))}</div>`).join('')}</div>` : '';
}
// What's wrong in a flagged verse, its words marked: [[where it starts, "the words"], …]. Found again by where they are, or
// (the verse changed since) wherever they are now: a map of its words, for verseHtml
const wrongIn = (text, lang, marks) => {
	const m = new Map(), xs = wordsOf(text, lang).filter(x => x.word);
	for (const [at, s] of marks || []) {
		const a = text.startsWith(s, at) ? at : text.indexOf(s);
		if (a >= 0) for (const x of xs) if (x.at < a + s.length && x.at + x.s.length > a) m.set(x.w, 'bad');
	}
	return m;
};
// A flag's form: the verse, its words to mark (tapped, or dragged over; again: unmarked), and why
const flagForm = (text, why = '', go = 'Flag it') => `${text ? '<div class="pickt">Tap or drag over the words you don’t like</div><div class="pick" translate="no"></div>' : ''}<input type="text" maxlength="300" placeholder="What’s wrong with it? (if you like)" value="${esc(why)}"><button class="btn">${go}</button>`;
function bindFlag(f, text, lang, done, marks) {
	const el = f.querySelector('.pick'), xs = wordsOf(text, lang).filter(x => x.word);
	let sel = new Set(wrongIn(text, lang, marks).keys()), was = null, from, to;
	const draw = () => { el.innerHTML = verseHtml(text, lang, new Map([...sel].map(w => [w, 'bad']))) };
	const over = e => { const w = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pick [data-w]'); return w && el.contains(w) ? +w.dataset.w : null };
	const mark = () => {
		sel = new Set(was); const on = !was.has(from);
		for (let w = Math.min(from, to); w <= Math.max(from, to); w++) on ? sel.add(w) : sel.delete(w);
		el.querySelectorAll('[data-w]').forEach(x => sel.has(+x.dataset.w) ? x.dataset.hl = 'bad' : delete x.dataset.hl);
	};
	if (el) {
		draw(); if (/[\u0590-\u05ff]/.test(text)) el.dir = 'rtl';
		el.onpointerdown = e => { const w = over(e); if (w == null || e.button) return; e.preventDefault(); el.setPointerCapture(e.pointerId); was = sel; from = to = w; mark() };
		el.onpointermove = e => { const w = was && over(e); if (w != null && w !== to) { to = w; mark() } };
		el.onpointerup = () => { if (was) { was = null; draw() } }; // (drawn again: the spaces between them too)
		el.onpointercancel = () => { if (was) { sel = was; was = null; draw() } }; // (it was a scroll: not a mark)
	}
	f.onsubmit = e => {
		e.preventDefault();
		const runs = []; // (words side by side: one mark)
		for (const x of xs) if (sel.has(x.w)) sel.has(x.w - 1) ? runs.at(-1)[1] = x : runs.push([x, x]);
		done({why: f.querySelector('input').value.trim(), marks: runs.map(([a, z]) => [a.at, text.slice(a.at, z.at + z.s.length)])});
	};
}
// A verse flagged as needing correction: who by, what in it, and why; correcting it answers it
const needsHtml = xs => xs.map(x => `<div class="need">${ICON.flag}<span>${x.mine ? '<b>You flagged this verse</b>' : `<b class="who-f">${esc(x.name || 'Anonymous')}</b> <b>flagged this verse</b>`} <small>${ago(x.ts)}</small>${x.marks?.length ? `<br><span class="wrong plain" translate="no">${x.marks.map(m => `<mark>${esc(spoken(m[1]))}</mark>`).join(' ')}</span>` : ''}${x.why ? `<br><span class="plain" translate="no">“${esc(x.why)}”</span>` : ''}<span class="c-acts">${x.id ? replyBtn('n' + x.id, x) : ''}${x.mine ? '<button class="c-act reflag">Edit</button><button class="c-act unflag">Take it back</button>' : ''}</span>${threadHtml('n' + x.id, x.replies)}</span></div>`).join('');
// ...and the comments on its translation, under them
const talkHtml = ({needs, notes}) => needsHtml(needs) + notes.map(m => `<div class="note"><div class="c-main"><b class="who-f" translate="no">${m.mine ? 'You' : esc(m.name || 'Anonymous')}</b> <small>${ago(m.ts)}${m.edited ? ' · <span>edited</span>' : ''}${m.only ? ' · <span>🔒 only you</span>' : ''}</small>${mdText(m.text)}${replyBtn('c' + m.id, m)}${acts('comment', m)}</div>${threadHtml('c' + m.id, m.replies)}</div>`).join('');
// (at: {b, c, v, tr, path}, text: the verse as it's read; redraw(), after each change; gone(): your flag taken back)
function bindTalk(el, at, text, needs, redraw, gone = redraw) {
	const {b, c, v, tr, path} = at;
	bindActs(el, redraw, {b, c, v1: v, v2: v, tr});
	const send = async (o, then) => { try { if (!isMine(tr) && !await ready()) return; await need({tr, b, c, v, ...o}); await then(); return true } catch (e) { toast('Couldn’t send it: ' + e.message) } };
	el.querySelector('.unflag')?.addEventListener('click', () => send({off: true}, gone));
	el.querySelector('.reflag')?.addEventListener('click', () => {
		const n = needs.find(n => n.mine), s = sheet('Your flag', `<form class="flagform">${flagForm(text, n.why, 'Save')}</form>`);
		bindFlag(s.querySelector('form'), text, langOf(path), async o => { if (await send(o, redraw)) s.close() }, n.marks);
	});
}
// A comment on a verse's translation (a private Bible's: only yours)
const remark = async ({b, c, v, tr}, redraw) => {
	const mine = isMine(tr); if (!mine && !await ready()) return;
	say('Comment on the translation', mine ? 'A note only you see…' : 'A word that’s unclear, a better way to say it, a question…', async text => {
		if (mine) jot(newId(), {b, c, v1: v, v2: v, tr, text, topic: 'tr', at: Date.now()});
		else await social.post('comment', {b, c, v1: v, v2: v, tr, topic: 'tr', name: myName(), text});
		await redraw();
	});
};
// Translate's stages, at the top of its cards and tagging's
const segHtml = () => `<div class="seg">${['Proofread', 'Correct', 'Recheck', 'Tag'].map((l, i) => { const n = i + 1, c = n === 2 || n === 3 ? edList.filter(e => !e.done && stageOf(e) === n).length : 0; return `<button data-n="${n}" class="${n === stage() ? 'on' : ''}"><i>${n}</i> <span>${l}</span>${c ? ` <b>${c}</b>` : ''}</button>` }).join('')}</div>`;
const bindSeg = el => el.querySelectorAll('.seg button').forEach(x => x.onclick = () => { const n = +x.dataset.n; if (n === stage()) return; if (n < 4) S.stage = n; setView(n < 4 ? 'edits' : 'tag', true) });
// Review's card, laid out as Read's: a correction (what's changed marked, what it was below), a flagged verse (and why), or one
// to proofread (or, if the translation hasn't it yet, to write); your other translations under it
async function reviewEl(card) {
	const {b, c, v, path, kind} = card, t = texts.get(path), P = kind === 'proof', W = kind === 'write', may = mayEdit(path), x = verseIn(t, t.books.has(b) ? await t.chapter(b, c) : new Map(), b, c, v), k = editKey(path, b, c, v), el = document.createElement('div');
	const M = card.missing = P && !x?.text, line = (l, html, i = 1, s = '', p = path) => `<span class="tr t${i}"${p ? ` data-p="${esc(p)}"` : ''}${/[\u0590-\u05ff]/.test(s) ? ' dir="rtl"' : ''}>${i ? '' : `<span class="vn">${v}</span>`}${i || activeTexts().length > 1 || S.collabs?.[path] ? `<span class="tl">${esc(l)}</span>` : ''}${html}</span>`;
	const d = await social.chapter(b, c, (W || kind === 'need') && 'soon').catch(() => ({})), tr = noteKey(path), talk = talkOf(d, b, c, v, tr), needs = kind === 'need' && !talk.needs.length ? card.needs : kind === 'edit' || W ? [] : talk.needs;
	let lines, meta = '', under = '', btns;
	const N = ['nts', ICON.book, 'Notes', 'Translation notes'], E = ['fix', ICON.pencil, 'Edit', 'Correct it'], C = ['say', ICON.bubble, 'Comment', 'Comment on the translation'], T = '<div class="talk"></div>';
	if (kind === 'edit') {
		const was = (await originalOf(t, b, c)).get(v)?.text || '';
		lines = line(label(path), `<span class="diff">${diffWords(was, card.text, langOf(path))}</span>`, 0) + T;
		meta = `<span>✎ <b translate="no">${card.own ? 'You' : esc(card.name || 'Anonymous')}</b>${card.own ? '' : ` · ${ago(card.ts)}`}${card.up || card.down ? ` · ✓ ${card.up} · ✗ ${card.down}` : ''}</span>`;
		btns = card.own ? [E, C, N] : [...(may ? [['yes', ICON.check, 'Approve'], ['no', ICON.cross, 'Reject']] : []), C, N];
	} else if (W) {
		const cs = (await social.of(card)).comments.filter(m => !m.only && !m.topic && (m.text || m.audio)), own = cs.filter(m => m.mine && !m.audio && m.v1 === v && m.v2 === v).at(-1);
		card.mine = own?.id; card.was = own?.text;
		lines = line(label(path), wordsHtml(path, x, b, c, v), 0, x?.text);
		under = `<div class="edit"><div class="mdrow"></div><textarea rows="5" maxlength="4000" placeholder="Write about this verse…"></textarea><div class="put"><button class="post">${own ? 'Save' : 'Post'}</button></div></div>` + cs.filter(m => m !== own).map(m => `<div class="note"><div class="c-main"><b translate="no">${esc(m.name || 'Anonymous')}</b> <small>${ago(m.ts)}</small>${m.audio ? `<div>${audBtn(m.audio, m.dur)}</div>` : ''}${mdText(m.text)}${replyBtn('c' + m.id, m)}</div>${threadHtml('c' + m.id, m.replies)}</div>`).join('');
		btns = [['cms', ICON.bubble, 'Comments', 'Comments and commentaries']];
	} else {
		lines = M && !may ? line(label(path), '<span class="missing">Not translated yet</span>', 0) : M ? '<div class="edit"><textarea rows="4" maxlength="3000" placeholder="Your translation"></textarea><div class="put"><button class="post">Save</button></div></div>' : line(label(path), wordsHtml(path, x, b, c, v, card.bad = wrongIn(x?.text || '', langOf(path), needs.flatMap(n => n.marks || []))), 0, x?.text);
		const good = P && d.checks?.find(y => y.tr === card.tr && y.v === v)?.n;
		meta = M ? '<span>Not translated yet</span>' : good ? `<span>✓ ${good === 1 ? '1 person says it’s good' : `${good} people say it’s good`}</span>` : '';
		if (needs.length) lines = lines.replace('<span class="vn">', `<span class="flagmark" title="Flagged">${ICON.flag}</span><span class="vn">`);
		const ne = editsIn(d, {b, c, v1: v, v2: v}).filter(e => e.tr === tr).length;
		if (ne) { lines = lines.replace('<span class="vn">', `<span class="flagmark" title="Edited">${ICON.pencil}</span><span class="vn">`); E[2] = `${ne} edit${ne === 1 ? '' : 's'}` }
		lines += T;
		btns = M ? [N] : P ? [['yes', ICON.check, 'Good'], ['no', ICON.flag, 'Flag', 'Needs changes'], ...(may ? [E] : []), C, N] : [...(may ? [E] : []), C, N];
	}
	lines += (await othersOf(b, c, v, path)).map(([t, s, x], i) => line(label(t.path), wordsHtml(t.path, x, b, c, v), i + 1, s, t.path)).join('');
	el.className = 'card revcard' + (card.seen ? ' was-read' : '');
	el.innerHTML = `<div class="head">${W ? '' : segHtml()}${P || W ? '<div class="prog"></div>' : ''}
			<button class="refbtn" title="Chapters of ${esc(BOOK[b].en)}">${avatar(b)}<span><b>${esc(bookName(b))} <span class="ref">${refText(b, c, v, v)}</span></b> ${nameTag(path)}</span></button>
			${card.seen ? `<div class="seen"><span>${proofTally(path).of(b, c)[v] ? '✓ Reviewed' : '✓ Read before'}</span> <button class="fresh">Read something new ›</button></div>` : ''}</div>
		<div class="card-body"><div class="verse" data-v="${v}">${lines}</div>${under}</div>
		<div class="chbar" title="Where you are in chapter ${c}"><i></i><b></b><small></small></div>
		<div class="caption"><div class="metarow"><div class="meta">${meta}</div></div></div>
		<div class="rail">${btns.map(([k, i, l, tip]) => `<button class="${k}" title="${tip || l}">${i}<span>${l}</span></button>`).join('')}</div>
		${fixing() ? fixStamps(card) : '<div class="stamp yes">Save</div><div class="stamp no">Skip</div>'}`;
	const on = (q, f) => el.querySelector(q)?.addEventListener('click', f), ta = el.querySelector('textarea');
	bindSeg(el); bindAud(el); if (P || W) drawProgress(el, card);
	if (el.querySelector('.mdrow')) mdBar(ta, el.querySelector('.mdrow'));
	on('.refbtn', () => openChapters(b, c)); on('.fresh', () => W ? go('up') : sideways(false)); on('.nts', () => openTnotes(card));
	// (what's saved, flagged or posted shows here: on to the next only when you say)
	const stay = async () => { social.cache.delete(`${b} ${c}`); if (current === card) await show(card, 'stay') };
	let busy = false; const once = async f => { if (busy) return; busy = true; try { await f(); await stay() } finally { busy = false } };
	on('.rail .yes', () => go('save')); on('.put .post', () => ta.value.trim() ? once(() => (W ? writeOn : proofread)(card, 'save')) : ta.focus()); if (ta) inView(ta);
	on('.cms', () => openComments({kind: 'passage', b, c, v1: v, v2: v}));
	on('.fix', () => openEdit({kind: 'passage', b, c, v1: v, v2: v, tr: path}, path, () => {
		if (!P) { card.src.done = true; card.needs = []; if (kind === 'edit' && S.edits[k]) for (const o of [card, card.src]) Object.assign(o, {own: true, text: S.edits[k]}) } // (yours now, for others to recheck)
		stay();
	}));
	on('.rail .no', () => {
		if (!P) return go('away');
		const text = x?.text || '', s = sheet('Needs changes', `<form class="flagform">${flagForm(text)}</form>`);
		bindFlag(s.querySelector('form'), text, langOf(path), o => {
			Object.assign(card, o); s.close();
			once(() => proofread(card, 'away'));
		});
	});
	const fresh = async () => { await social.chapter(b, c, true); await reviewTalk() };
	const reviewTalk = async () => {
		const box = el.querySelector('.talk'); if (!box) return;
		const d = await social.chapter(b, c).catch(() => ({})), t = talkOf(d, b, c, v, tr); if (kind === 'edit') t.needs = []; else if (kind === 'need' && !t.needs.length) t.needs = card.needs;
		box.innerHTML = talkHtml(t);
		const tx = kind !== 'edit' && el.querySelector('.t0 .tx');
		if (tx) tx.outerHTML = wordsHtml(path, x, b, c, v, card.bad = wrongIn(x?.text || '', langOf(path), t.needs.flatMap(n => n.marks || [])));
		bindTalk(box, {b, c, v, tr, path}, x?.text || '', t.needs, fresh, () => { card.needs = []; stay() });
	};
	await reviewTalk();
	on('.say', () => remark({b, c, v, tr}, fresh));
	if (W) bindActs(el, async () => { await social.chapter(b, c, true); if (current === card) show(card, 'in-book') }, {b, c, v1: v, v2: v, tr: sentKey(path)});
	if (ta) { const dk = W ? `comment ${b} ${c}:${v}` : k; ta.value = drafts.get(dk) ?? card.was ?? ''; ta.oninput = () => drafts.set(dk, ta.value) }
	return el;
}
// Words of a script with no spaces, which the browser cuts by what's beside them (ហើយ|លោកយ៉ូហាន, but ហើយយ៉ូហាន): cut again where
// one begins or ends with a word that's the other text's
const NOSPACE = /[\p{Script=Khmer}\p{Script=Thai}\p{Script=Lao}\p{Script=Myanmar}\p{Script=Han}]/u;
const cutAs = (ws, other) => {
	const has = [...new Set(other)].filter(w => w.length > 1 && NOSPACE.test(w)).sort((a, b) => b.length - a.length);
	const cut = w => {
		if (!NOSPACE.test(w) || has.includes(w)) return [w];
		for (const h of has) {
			if (w.startsWith(h) && !/^\p{M}/u.test(w.slice(h.length))) return [h, ...cut(w.slice(h.length))];
			if (w.endsWith(h) && !/^\p{M}/u.test(h) && !/\u17d2$/.test(w.slice(0, -h.length))) return [...cut(w.slice(0, -h.length)), h];
		}
		return [w];
	};
	return ws.flatMap(cut);
};
// A text as it's become, word by word against its original: what went <del> (red), what came <ins> (green); no original: just it
function diffWords(a, b, lang) {
	const seg = new Intl.Segmenter(lang, {granularity: 'word'}), split = s => [...seg.segment(s)].map(x => x.segment);
	let x = split(a || b), y = split(b); x = cutAs(x, y); y = cutAs(y, x); x = cutAs(x, y);
	const n = x.length, m = y.length;
	const L = Array.from({length: n + 1}, () => new Uint16Array(m + 1));
	for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
	let i = 0, j = 0, at = 0, out = '';
	const Y = () => { const s = y[j++]; at += s.length; return /\p{L}/u.test(s) ? `<span data-o="${at - s.length}">${esc(s)}</span>` : esc(s) }; // (each word: where it starts, to look up)
	while (i < n || j < m) {
		if (i < n && j < m && x[i] === y[j]) { i++; out += Y() }
		else if (i < n && (j >= m || L[i + 1][j] >= L[i][j + 1])) out += `<del>${esc(x[i++])}</del>`;
		else out += `<ins>${Y()}</ins>`;
	}
	return out.replace(/<\/del><del>|<\/ins><ins>/g, '');
}
// The text a verse's edits are of: its translation's, or what an open one began as ('': begun from nothing)
const originalOf = async (t, b, c) => t.base ? t.full ? t.base.chapter(b, c) : new Map() : t.chapter(b, c);
// Progress where you are: this book and the whole Bible at the top; the chapter down the right edge
const chapRead = (b, c) => { const vs = versesOf(b, c), r = readIn(b, c); return vs.length ? vs.filter(v => r.has(v)).length / vs.length : 0 };
function drawProgress(el, card) {
	const {b} = card, R = card.rec, T = tally(), all = T.books.reduce((n, x) => n + T.count(x), 0) * 100 / Math.max(1, T.books.reduce((n, x) => n + totalVerses(x), 0));
	const bk = totalVerses(b) ? T.count(b) * 100 / totalVerses(b) : 0;
	const bar = (lbl, p, cls, dp) => `<span class="pb ${cls}" title="${esc(lbl)}: ${p.toFixed(3)}% read"><em>${esc(lbl)}</em><i><u style="width:${p}%"></u></i><small>${p.toFixed(dp)}%</small></span>`;
	const mark = R ? '🎙 ' : S.view === 'tag' ? '🏷 ' : '';
	el.querySelector('.prog').innerHTML = bar(mark + bookName(b), bk, 'b', 1) + bar(mark + 'Bible', all, 'a', 3);
}

// One verse a screen (likes, comments, commentaries and suggestions are about just it), as big as fits:
// from large type down to 13px, then it scrolls. (A saved range from before is shown whole, the same way.)
function fit(el, card) {
	fitText(el, card);
	// The chapter bar: from below the head to above the buttons on the right, filled to this verse
	const bar = el.querySelector('.chbar'), head = el.querySelector('.head')?.getBoundingClientRect().bottom, rail = el.querySelector('.rail')?.getBoundingClientRect().top;
	if (bar && head && rail) {
		const vs = versesOf(card.b, card.c), f = vs.length ? vs.filter(v => v <= card.v2).length / vs.length : 0;
		Object.assign(bar.style, {top: head + 14 + 'px', bottom: el.getBoundingClientRect().bottom - rail + 16 + 'px'});
		bar.style.setProperty('--f', f * 100 + '%');
		bar.querySelector('small').textContent = `${card.v2}/${vs.at(-1) ?? ''}`;
	}
	done(el, card);
}
function fitText(el, card) {
	const body = el.querySelector('.card-body');
	const over = () => body.scrollHeight > body.clientHeight + 1;
	body.classList.remove('scroll');
	const head = el.querySelector('.head')?.getBoundingClientRect().bottom; // (the text between the head and the caption)
	if (head) body.style.top = head + 10 + 'px';
	const cap = el.querySelector('.caption').getBoundingClientRect().top; // (the text ends above the caption, however tall it is)
	if (cap > 0) body.style.bottom = Math.max(0, el.getBoundingClientRect().bottom - cap + 14) + 'px';
	let px = Math.round(S.size * (card.v2 > card.v1 ? 1 : innerHeight <= 500 && innerWidth > innerHeight ? 1.9 : 1.45)); // (a phone on its side: wide lines, bigger)
	body.style.fontSize = px + 'px';
	while (over() && px > 13) body.style.fontSize = --px + 'px';
	if (over()) body.classList.add('scroll');
}
// The passage's range known: its reference, how long it is (for attention), its counts
function done(el, card) {
	el.querySelector('.ref').textContent = refText(card.b, card.c, card.v1, card.v2);
	card.chars = [...el.querySelectorAll('.tr.t0')].reduce((n, x) => n + x.textContent.length, 0);
	fillCounts(el, card);
}
async function fillCounts(el, card) {
	if (!el?.querySelector('.lk')) return; // (Review's: none)
	const [s, ns, heard] = await Promise.all([social.of(card), notesFor(card), Promise.all(recordable(card.b).map(async t => (await recordingsOf(card, t.path).catch(() => [])).length + !!await bibleAudio.of(t, card.b, card.c).catch(() => null)))]);
	if (!el.isConnected) return;
	const mine = !!S.liked[likeKey(card)] || s.liked;
	const nr = heard.reduce((n, x) => n + x, 0), ne = s.edits.length, nc = s.comments.reduce((n, m) => n + 1 + m.replies.length, 0);
	el.querySelector('.lk').classList.toggle('on', mine);
	el.querySelector('.lk span').textContent = s.likes ? s.likes.toLocaleString() : 'Like';
	el.querySelector('.cmt .n').textContent = nc || (ns.length ? '' : 'Comment');
	el.querySelector('.cmt .nb').textContent = ns.length ? `${ns.length} notes` : '';
	el.querySelector('.rec span').textContent = nr ? `${nr} voice${nr === 1 ? '' : 's'}` : 'Record';
	// (a flagged verse: a flag before it, in the translation it's in; tapped: why)
	el.querySelectorAll('.flagged:not(.editmark)').forEach(x => x.remove());
	for (const n of s.needs) {
		const line = [...el.querySelectorAll(`.verse[data-v="${n.v}"] .tr`)].find(x => noteKey(x.dataset.p) === n.tr);
		if (!line || line.querySelector('.flagged:not(.editmark)')) continue;
		const f = document.createElement('button'); f.className = 'flagged'; f.title = 'Needs correction'; f.innerHTML = ICON.flag;
		f.onclick = () => openEdit(card, line.dataset.p); line.prepend(f);
	}
	// (an edited one: a pencil; tapped: its edits)
	el.querySelectorAll('.editmark').forEach(x => x.remove());
	for (const n of s.edits) {
		const line = [...el.querySelectorAll(`.verse[data-v="${n.v}"] .tr`)].find(x => noteKey(x.dataset.p) === n.tr);
		if (!line || line.querySelector('.editmark')) continue;
		const f = document.createElement('button'); f.className = 'flagged editmark'; f.title = 'Edited'; f.innerHTML = ICON.pencil;
		f.onclick = () => openEdit(card, line.dataset.p); line.prepend(f);
	}
	el.querySelector('.edt .fl').innerHTML = s.needs.length ? `${ICON.flag}${s.needs.length}` : '';
	el.querySelector('.edt span').textContent = ne ? `${ne} edit${ne === 1 ? '' : 's'}` : 'Edit';
	if (card.rec) { // Yours, how many others have recorded, and this verse's voices to hear (yours first)
		const n = rec.others.size, k = `${card.b} ${card.c}:${card.v1}`;
		let rs = await recordingsOf(card, card.tr).catch(() => []);
		const bible = await bibleAudio.of(texts.get(card.tr), card.b, card.c).catch(() => null);
		if (!bible && rec.others.has(k) && !rs.some(r => !r.mine)) { await social.chapter(card.b, card.c, true); rs = await recordingsOf(card, card.tr).catch(() => []) } // (newer than what's kept)
		if (!el.isConnected) return;
		el.querySelector('.meta').textContent = `You’ve recorded ${rec.mine.size.toLocaleString()} verse${rec.mine.size === 1 ? '' : 's'} · others, ${n.toLocaleString()}`;
		el.querySelector('.voices').innerHTML = (bible ? `<span class="voice">${audBtn(bibleKey(card.tr, card))}<small>${esc(bible.name)}</small></span>` : '') + rs.map(r => `<span class="voice">${audBtn(r.audio, r.dur)}<small>${r.mine ? 'You' : esc(r.name || 'Anonymous')}</small></span>`).join('');
		bindAud(el.querySelector('.voices'));
		return;
	}
	const m = el.querySelector('.meta'); // (just the views; tapped: who likes it, how many times you've read it, which friends have seen it)
	m.innerHTML = social.shared() && s.views != null ? `<button class="vw">${s.views.toLocaleString()} view${s.views === 1 ? '' : 's'}</button>` : '';
	m.querySelector('.vw')?.addEventListener('click', () => openLikes(card));
}
// Who likes a passage: which of your friends, and how many others. Above that, the heart held (heart): your categories; its
// views tapped: its chapter's, how many times you've read it, and which of your friends have been in the chapter (and when)
async function openLikes(card, heart) {
	const {b, c, v1, v2} = card, t = Math.min(...versesOf(b, c).filter(v => v >= v1 && v <= v2).map(v => timesRead(b, c, v)), Infinity), ref = refText(b, c, v1, v2);
	const s = sheet(heart ? 'Like' : `Views · ${esc(bookName(b))} ${c}`, `<div class="set">
		${heart ? '<h4>Your categories</h4><div class="cats" id="lcat"></div>' : `<p id="vn" hidden></p>
		${t && t < Infinity ? `<p><b translate="no">${ref}</b> · <span>You’ve read it</span> <b>${t === 1 ? 'once' : `${t} times`}</b></p>` : ''}
		<h4>Your friends who’ve been in this chapter</h4><div class="rows" id="vwho"><p class="legend">Loading…</p></div>`}
		<h4><span>Who likes it</span> · <span translate="no">${ref}</span></h4><div class="rows" id="lwho"><p class="legend">Loading…</p></div></div>`);
	const $s = x => s.querySelector(x), note = x => `<p class="legend">${x}</p>`;
	const get = async q => { const r = await net(`${server()}/v1/${q}`, {headers: authed()}); if (!r.ok) throw new Error(r.status); return r.json() };
	const day = d => !d ? 'before views were counted' : d === today() ? 'today' : d === today(1) ? 'yesterday' : new Date(d + 'T12:00').toLocaleDateString();
	const row = (f, more) => `<div class="trrow">${f.picture ? `<img class="me" src="${esc(f.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="av" style="background:hsl(${hue(f.name || '')} 55% 48%)">${esc((f.name || '?')[0].toUpperCase())}</span>`}<span class="nm"><b${f.mine ? '' : ' translate="no"'}>${f.mine ? 'You' : esc(f.name || 'Anonymous')}</b><small>${more}</small></span></div>`;
	const likes = async () => {
		const x = await social.of(card).catch(() => ({likes: 0}));
		if (!heart && x.views != null) { $s('#vn').hidden = false; $s('#vn').innerHTML = `<b>${x.views.toLocaleString()}</b> <span>${x.views === 1 ? 'view of this chapter' : 'views of this chapter'}</span>` }
		const some = n => note(n ? `${n.toLocaleString()} ${n === 1 ? 'person likes it' : 'people like it'}` : 'Nobody yet');
		if (!S.auth) return $s('#lwho').innerHTML = some(x.likes) + note('Sign in (Settings) to see which of your friends have.');
		try {
			const {people, others} = await get(`likers?b=${b}&c=${c}&v1=${v1}&v2=${v2}`);
			$s('#lwho').innerHTML = (people.length ? people.map(f => row(f, day(new Date(f.ts).toLocaleDateString('en-CA')))).join('') + (others ? note(`and ${others.toLocaleString()} ${others === 1 ? 'other' : 'others'}`) : '') : some(others))
				+ note('Your friends see when you like or highlight a verse. Everyone else sees only how many do.');
		} catch (e) { $s('#lwho').innerHTML = some(x.likes) + note('Couldn’t load who') }
	};
	const seen = async () => {
		if (!S.auth) return $s('#vwho').innerHTML = note('Sign in (Settings) to see which of your friends have.');
		try { $s('#vwho').innerHTML = (await get(`viewers?b=${b}&c=${c}`)).map(f => row(f, day(f.day))).join('') || note('None of your friends yet') }
		catch (e) { $s('#vwho').innerHTML = note(`Couldn’t load them${e.offline ? ': no connection' : ''}`) }
	};
	if (heart) catsIn($s('#lcat'), card, false, () => liking.then(likes)); // (put in one: liked too)
	await Promise.all([likes(), heart || seen()]);
}
// The cross references of a passage, in its comments' sheet s: for each phrase of its verses, buttons, each in its book's colour
async function refsIn(body, s, card) {
	const {b, c, v1, v2} = card, name = `${bookName(b)} ${refText(b, c, v1, v2)}`;
	let ns; body.innerHTML = '<div class="empty">Loading…</div>';
	try { ns = await (await openNotes(TSK)).on(b, c, v1, v2) } catch (e) { body.innerHTML = '<div class="empty">Couldn’t load them: no connection?</div>'; return }
	const nameOf = ([b, c, v, z, c2]) => `${esc(bookName(b))} ${refText(b, c, v, c2 ? v : z)}${c2 ? `–${c2}:${z}` : ''}`, all = [];
	body.innerHTML = ns.map(n => {
		const gs = crossRefs(n.html, b, c, n.v);
		return gs.length ? (v2 > v1 ? `<div class="sec" translate="no">${esc(bookName(b))} ${c}:${n.v}</div>` : '') + gs.map((g, i) => (g.on ? `<div class="xr-h"><span translate="no">“${esc(g.on)}”</span></div>` : gs[i - 1]?.on ? '<div class="xr-h">Other verses</div>' : '')
			+ `<div class="xrefs">${g.refs.map(r => `<button data-r="${all.push(r) - 1}" style="--h:${hueOf(r[0])}" translate="no">${nameOf(r)}</button>`).join('')}</div>`).join('') : '';
	}).join('') || '<div class="empty">None for this verse</div>';
	body.insertAdjacentHTML('beforeend', '<p class="legend" translate="no">The Treasury of Scripture Knowledge</p>');
	// One tapped: its words, under its line of buttons (tapped again: away)
	let open = null;
	body.querySelectorAll('[data-r]').forEach(x => x.onclick = async () => {
		const was = open; open?.classList.remove('on'); open = null; body.querySelector('.xr-peek')?.remove(); if (was === x) return;
		open = x; x.classList.add('on');
		const r = all[x.dataset.r], [b, c, v] = r, z = r[4] ? 999 : r[3], t = primary(b), ch = await t.chapter(b, c).catch(() => null); if (open !== x) return;
		const vs = versesOf(b, c).filter(n => n >= v && n <= z).map(n => [n, spoken(verseIn(t, ch || new Map(), b, c, n)?.text || '')]).filter(([, s]) => s), some = vs.slice(0, 12);
		const el = document.createElement('div'); el.className = 'xr-peek'; el.style.setProperty('--h', hueOf(b));
		el.innerHTML = `<b translate="no">${nameOf(r)}</b>${some.length ? `<p translate="no" lang="${langOf(t.path)}">${some.map(([n, s]) => (z > v ? `<sup>${n}</sup> ` : '') + esc(s)).join(' ')}${vs.length > 12 || r[4] ? ' …' : ''}</p>` : '<p>This translation doesn’t have it</p>'}<button class="btn">Go there</button>`;
		let l = x; while (l.nextElementSibling && l.nextElementSibling.offsetTop === x.offsetTop) l = l.nextElementSibling;
		l.after(el); el.scrollIntoView({block: 'nearest', behavior: 'smooth'});
		el.querySelector('.btn').onclick = () => { s.close(); show(passageCard(b, `From ${name}`, [c, v], {side: true}), 'in-book') };
	});
}
// The commentaries with notes on this passage: [{path, name, notes}]
async function notesFor(card) {
	const out = await Promise.all((await notePaths()).map(async p => {
		const n = await openNotes(p).catch(() => null);
		if (!n) return null;
		const ns = await n.on(card.b, card.c, card.v1, card.v2);
		return ns.length ? {path: p, name: NOTE_NAMES[noteKey(p)] || label(p), notes: ns} : null;
	}));
	return out.filter(Boolean);
}
// ---- Views: each chapter you look at (a verse of it for 2 seconds, or read), once a day; sent now and then. (Which verses
// you've read, and how often, is kept here: S.read, S.again; the server's only told the chapter) ----
const views = (() => {
	const q = [];
	let timer = null;
	const flush = keepalive => {
		clearTimeout(timer); timer = null;
		if (!q.length || !server()) return;
		social.post('views', {views: q.splice(0).map(x => x.slice(0, 2)), day: today()}, {keepalive}).catch(() => {});
	};
	addEventListener('visibilitychange', () => document.hidden && flush(true));
	// Counted here at once too (as the server will: once a day a person, whatever the device)
	const add = (b, c) => {
		if (!server()) return;
		if (S.viewed?.day !== today()) S.viewed = {day: today(), k: []};
		const k = `${b} ${c}`;
		if (S.viewed.k.includes(k)) return;
		S.viewed.k.push(k);
		const x = [b, c];
		q.push(x);
		social.chapter(b, c).then(d => count(d, x)).catch(() => {});
		timer ||= setTimeout(flush, 300e3); // (sent 5 minutes after the first, or on leaving, however many come meanwhile)
	};
	// A card looked at (2 seconds): its chapter seen. (A verse marked read: it is too: markRead)
	const shown = card => setTimeout(async () => {
		if (current !== card || !server()) return;
		add(card.b, card.c);
		persist();
		await social.chapter(card.b, card.c).catch(() => {});
		if (current === card && card.kind === 'passage') fillCounts(deck.querySelector('.card:last-child'), card);
	}, 2000);
	// (one not sent yet counted in a chapter's: once, whether here or when it's fetched)
	const count = (d, x) => { if (d.seen != null && x.in !== d) { d.seen++; x.in = d } };
	return Object.assign(shown, {add, unsent: (d, b, c) => q.filter(x => x[0] === b && x[1] === c).forEach(x => count(d, x))});
})();
// The chapters you've read in: a view each that you aren't counted in yet (read before views were counted), once for
// each of you (signed in, or this device); the server knows whose views it has, so other devices count nothing more
async function fillViews() {
	const who = S.auth?.id || S.device;
	if (S.viewsFilled === who || !server()) return;
	const fill = Object.entries(trackOf('read').read || {}).flatMap(([b, cs]) => Object.keys(cs).map(c => [b, +c]));
	const r = await net(`${server()}/v1/views`, {method: 'POST', headers: {'Content-Type': 'application/json', ...authed()}, body: JSON.stringify({views: [], fill, d: S.device})});
	if (!r.ok) return; // (next time)
	S.viewsFilled = who; persist(); social.reset();
}

// Translating, all time: a verse for each stage you've done on it: proofread (good, or flagged), corrected (or written), rechecked, tagged
const tagsDone = () => Object.values(S.tagRead || {}).reduce((m, bs) => m + Object.values(bs).reduce((m, cs) => m + Object.values(cs).reduce((m, r) => m + expand(r).length, 0), 0), 0);
function translated() {
	const at = new Map(); // ("km-ulb gen 1" -> {what: its verses})
	for (const [k, vs] of Object.entries(S.deeds || {})) { const m = /^(check|recheck|review|need|edit|made) (.+)$/.exec(k); if (m) at.set(m[2], {...at.get(m[2]), [m[1]]: expand(vs)}) }
	let n = tagsDone();
	for (const {check = [], recheck = [], review = [], need = [], edit = [], made = []} of at.values()) n += new Set([...check, ...need, ...review.filter(v => !recheck.includes(v))]).size + edit.length + made.length + recheck.length; // (review: either, from before they were told apart)
	return n;
}
// ---- Friends: how far you've read (the Bible, this week, today, days in a row, books finished, where), sent
// to the comments server when you're signed in, for the people who follow you ----
function progress() {
	const R = trackOf('read'), T = trackOf('tag'), seq = order().filter(has);
	for (const st of [R, T]) for (const k in st.days || {}) if (k < today(60)) delete st.days[k];
	let streak = 0;
	for (let i = R.days[today()] ? 0 : 1; R.days[today(i)]; i++) streak++;
	const verses = seq.reduce((n, b) => n + readCount(b, R), 0), week = st => [0, 1, 2, 3, 4, 5, 6].reduce((n, i) => n + (st.days?.[today(i)] || 0), 0);
	// reads: all time, every verse you've read (from before the app kept days too) and each time again
	return {pct: +bibleTotal(R).toFixed(3), verses, reads: verses + Object.values(R.again).reduce((n, k) => n + k, 0), week: week(R),
		log: [today(), Array.from({length: 30}, (_, i) => R.days[today(i)] || 0)], // (the last 30 days', today first)
		today: R.days[today()] || 0, streak, books: seq.filter(b => isDone(b, R)).length, at: R.readAt ? `${R.readAt.b} ${R.readAt.c}:${R.readAt.v1}` : '',
		tagPct: +bibleTotal(T).toFixed(3), tagWeek: week(T), tl: translated()};
}
// ---- Palace dollars, to spend in its shop: what each thing you do is worth (reading: $1 a verse, and again each time it's
// read again). S.deeds: {"recording km-ulb gen 1": "1-3"}: what you've done, and in which verses of a chapter: each counts once,
// whatever's undone later or done again, on whichever device (a second comment on verse 3: 1003). S.bought: {id: {i: what,
// cost (less than 0: sold), ts}}; S.gifts: {id: {n, by, ts}}: what friends gave you; S.idle: {device: {n, ts}}: verses only
// listened to, nobody touching the phone (a third of a dollar each) ----
const WORTH = {made: 20, edit: 10, tag: 5, recording: 3, need: 3, comment: 2, remark: 2, review: 1, hl: 1, saved: 1};
const kindOf = (kind, tr) => kind === 'edit' && /-co[a-z2-9]{6}$/.test(tr) && !S.collabs?.[tr]?.full ? 'made' : kind; // (a verse of a translation made together: a new one)
function deed(kind, tr, b, c, vs) { // (vs: "3" or "3-5")
	const k = [kindOf(kind, tr), ...(tr ? [tr] : []), b, c].join(' '), D = S.deeds ||= {}, was = D[k] || '';
	D[k] = ranges(new Set([...expand(was), ...expand(String(vs))]));
	return D[k] !== was;
}
function commented(b, c, v, n, kind = 'comment') { // (n: how many you've written there, in all; else one more)
	const had = expand(S.deeds?.[`${kind} ${b} ${c}`]).filter(x => x % 1000 === v).length;
	for (let i = had; i < (n ?? had + 1); i++) deed(kind, '', b, c, v + i * 1000);
}
const DEEDS = { // (what's sent, as it counts)
	comment: x => commented(x.b, x.c, x.v1, null, x.re || x.topic ? 'remark' : 'comment'), // (a remark: a reply, or on the translation: not commentary)
	 recording: x => deed('recording', x.tr, x.b, x.c, `${x.v1}-${x.v2}`),
	edit: x => x.text && deed('edit', x.tr, x.b, x.c, x.v), need: x => !x.off && deed('need', x.tr, x.b, x.c, x.v),
};
function purse() {
	let more = false;
	for (const k in S.hl || {}) { const m = /^\S+ (\S+) (\d+):(\d+)$/.exec(k); if (m) more = deed('hl', '', m[1], m[2], m[3]) || more }
	for (const x of Object.values(trackOf('read').liked || {})) more = deed('saved', '', x.b, x.c, `${x.v1}-${x.v2}`) || more;
	if (more) persist();
	const n = Object.fromEntries(Object.keys(WORTH).map(k => [k, 0]));
	for (const [k, vs] of Object.entries(S.deeds || {})) { const w = k.split(' ')[0]; if (w in n) n[w] += expand(vs).length }
	n.tag = tagsDone(); // (tagging's progress says so already)
	const sum = (o, k) => Object.values(o || {}).reduce((m, x) => m + (+x[k] || 0), 0), idle = sum(S.idle, 'n'), gifts = sum(S.gifts, 'n');
	const read = progress().reads - Math.ceil(idle * 2 / 3), all = read + Object.keys(n).reduce((m, k) => m + n[k] * WORTH[k], 0) + gifts + sum(S.kept, 'n'), spent = sum(S.bought, 'cost'); // (kept: what a start over left you with: startOver)
	return {n: {read, ...n}, gifts, all, raw: all - spent, left: Math.max(0, all - spent)};
}
// What you'd posted before there was a shop (or on a device that didn't count them): asked for once
async function pastDeeds() {
	const who = S.auth?.id;
	if (!who || !server() || S.deedsOf === who || S.wiped?.made) return false;
	const r = await net(`${server()}/v1/deeds`, {headers: authed()});
	if (!r.ok) return false;
	const xs = await r.json();
	if (S.auth?.id !== who) return false;
	for (const [kind, tr, b, c, vs] of xs) {
		if (kind === 'comment' || kind === 'remark') { const n = {}; for (const v of vs.split(',')) n[v] = (n[v] || 0) + 1; for (const v in n) commented(b, c, +v, n[v], kind) }
		else deed(kind, tr, b, c, vs);
	}
	S.deedsOf = who; persist();
	return true;
}
// ---- Starting over: only what you pick. S.wiped: {read: when, ...}, on all your devices: whatever's from before then on
// another of them, or on the server, is forgotten as it's merged (startedOver), and nothing comes back ----
const WIPES = {
	read: ['What I’ve read', 'Every verse counts as unread; days in a row too'],
	places: ['My place in each book', 'Where you left off, and the history you swipe back through'],
	likes: ['Saved and liked verses', 'And which categories they’re in'],
	marks: ['Highlights', ''],
	jots: ['Private comments', 'The ones only you see'],
	cats: ['Categories and what I’ve written on walls', ''],
	made: ['Translating progress', 'What you’ve proofread, corrected and tagged; what you’ve sent stays'],
	won: ['Achievements', 'The things in your palace and the materials they unlocked. They’re earned by reading, so what you’ve read goes too'],
	colours: ['Unlocked colours', ''],
	decor: ['How I’ve arranged my palace', 'Decorations, where things stand and which verses hang where'],
	bought: ['Shop purchases', 'Not refunded'],
	money: ['Palace dollars', 'If you don’t pick this, you keep what you have now'],
	pets: ['Pets', 'And their food and gravestones'],
};
const MADE = /^(proof|check|recheck|review|need|edit|made) /;
// k, from T or before, taken out of D: this device's (as mineAll gives it), or what the server sent
function forgetIn(D, k, T) {
	const after = o => Object.fromEntries(Object.entries(o || {}).filter(([, x]) => (typeof x === 'number' ? Math.abs(x) : x?.ts || 0) > T)), day = new Date(T).toLocaleDateString('en-CA');
	const none = t => { t.read = {}; t.again = {}; t.days = Object.fromEntries(Object.entries(t.days || {}).filter(([d]) => d > day)); t.since = {...t.since}; for (const b of CANON) t.since[b] = Math.max(t.since[b] || 0, T) };
	const R = D.read ||= {}, G = D.tag ||= {};
	if (k === 'read') { none(R); D.idle = after(D.idle) }
	if (k === 'places') { R.pos = {}; if (!(R.readAt?.at > T)) R.readAt = null }
	if (k === 'likes') { R.gone = {...R.gone}; for (const [x, v] of Object.entries(R.liked || {})) if (!(v.at > T)) { R.gone[x] = Math.max(R.gone[x] || 0, T); delete R.liked[x] } D.filed = after(D.filed) }
	if (k === 'jots') D.jots = after(D.jots);
	if (k === 'cats') { D.cats = after(D.cats); D.walls = after(D.walls); D.filed = after(D.filed) }
	if (k === 'made') { none(G); G.pos = {}; D.tagRead = {}; D.deeds = Object.fromEntries(Object.entries(D.deeds || {}).filter(([x]) => !MADE.test(x))) }
	if (k === 'won' || k === 'bought') { const x = after(D.bought); for (const [id, o] of Object.entries(D.bought || {})) if ((o.i === 'sold') === (k === 'bought')) x[id] = o; D.bought = x } // (sold: an achievement, for money: yours again when it's earned again)
	if (k === 'bought') for (const [id, p] of Object.entries(D.pets || {})) if (p.hat && !(p.ts > T)) D.pets[id] = {...p, hat: undefined, ts: T};
	if (k === 'pets') { D.pets = after(D.pets); D.larder = after(D.larder); D.heard = after(D.heard); D.meals = Object.fromEntries(Object.entries(D.meals || {}).filter(([m]) => parseInt(m) > T)) }
}
// Forgotten here: what's kept on all your devices, and what only this one has
function forgetHere(ks, T) {
	const KEYS = ['tagRead', 'deeds', 'filed', 'cats', 'walls', 'jots', 'bought', 'pets', 'larder', 'heard', 'meals', 'idle'], R = ownTrack('read'), G = ownTrack('tag');
	const D = {read: R, tag: G, ...Object.fromEntries(KEYS.map(k => [k, S[k]]))}, off = new Map(), was = x => off.set(likeKey(x), x);
	if (ks.includes('likes')) Object.values(R.liked || {}).forEach(was);
	if (ks.includes('marks')) for (const k in S.hl) { const m = /^\S+ (\S+) (\d+):(\d+)$/.exec(k); if (m) was({b: m[1], c: +m[2], v1: +m[3], v2: +m[3]}) }
	for (const k of ks) forgetIn(D, k, T);
	for (const k of KEYS) if (D[k]) S[k] = D[k];
	if (ks.includes('read')) Object.assign(R, {interest: {}, taste: {}, recent: [], streak: 0, bored: 0, readDay: null});
	if (ks.includes('places')) Object.assign(R, {trail: null, mode: 'journey', detour: null});
	if (ks.includes('marks')) S.hl = {};
	if (ks.includes('made')) { Object.assign(S, {proof: {}, checked: {}, stage: 1}); Object.assign(G, {trail: null, readAt: null, readDay: null, mode: 'journey', detour: null}) }
	linkTag();
	// (the hearts others see: off, but for what's still saved or highlighted)
	const gone = [...off.values()].filter(x => !R.liked?.[likeKey(x)] && !(x.v1 === x.v2 && marked(x.b, x.c, x.v1)));
	for (let i = 0; i < gone.length; i += 1000) social.post('like', {off: gone.slice(i, i + 1000).map(x => [x.b, x.c, x.v1, x.v2])}).then(() => social.reset()).catch(e => console.warn('Likes:', e));
	S.toWipe = [...new Set([...(S.toWipe || []), ...ks])]; persist(); wipePalace();
}
// (what the palace keeps on each device: palace.js; if it can't be loaded now, the next time the app's opened)
const wipePalace = () => S.toWipe?.length ? palace().then(p => { if (S.toWipe) p.forget(S.toWipe); delete S.toWipe; persist() }).catch(e => console.warn('Palace:', e)) : Promise.resolve();
// What's come from the server and this device, each rid of what was wiped since on the other
function startedOver(D) {
	const L = S.wiped || {}, R = D.wiped || {}, all = {...L}, here = new Map();
	for (const k in R) if (WIPES[k] && R[k] > (L[k] || 0)) { all[k] = R[k]; here.set(R[k], [...(here.get(R[k]) || []), k]) }
	for (const k in L) if (L[k] > (R[k] || 0)) forgetIn(D, k, L[k]);
	S.wiped = all;
	for (const [T, ks] of here) forgetHere(ks, T);
}
async function startOver(ks) {
	await Promise.race([sync(), wait(4000)]); // (what your other devices have: counted in what you keep)
	const T = Date.now(), had = purse().left;
	S.wiped = {...S.wiped, ...Object.fromEntries(ks.map(k => [k, T]))};
	forgetHere(ks, T);
	const {raw} = purse(); // (your dollars come from what you've done: made up to what you had, or down to none)
	S.kept = {all: {n: (S.kept?.all?.n || 0) + (ks.includes('money') ? 0 : had) - raw, ts: T}};
	persist(); sync();
}
function openStartOver(done) {
	const R = trackOf('read'), n = o => Object.keys(o || {}).length, has_ = {read: readTotal(), likes: n(R.liked), marks: n(S.hl), jots: Object.values(S.jots || {}).filter(x => x.text).length, cats: cats().length, money: purse().left, pets: n(S.pets), bought: Object.values(S.bought || {}).filter(x => x.i !== 'sold').length};
	const s = sheet('Start over', `<p class="legend">Pick what to forget${S.auth ? ', on all your devices' : ''}. It can’t be undone.</p>
		<div class="wipes">${Object.entries(WIPES).map(([k, [t, d]]) => `<label><input type="checkbox" value="${k}"><span><b>${t}</b>${has_[k] != null ? ` <small translate="no">${k === 'money' ? '$' : ''}${has_[k].toLocaleString()}</small>` : ''}${d ? `<em>${d}</em>` : ''}</span></label>`).join('')}</div>
		<p class="legend">Your comments, recordings, corrections, taggings and friends always stay.</p>`, {foot: '<div class="row wipe-go"><button class="btn" id="wAll">Pick everything</button><button class="btn warn" id="wGo">Forget these</button></div>'});
	const xs = [...s.querySelectorAll('.wipes input')], of = k => xs.find(x => x.value === k), go = s.querySelector('#wGo'), all = s.querySelector('#wAll');
	const draw = () => { const m = xs.filter(x => x.checked).length; go.disabled = !m; all.textContent = m === xs.length ? 'Pick none' : 'Pick everything' };
	of('read').checked = of('places').checked = true; draw();
	xs.forEach(x => x.onchange = () => { if (x.value === 'won' && x.checked) of('read').checked = true; if (x.value === 'read' && !x.checked) of('won').checked = false; draw() }); // (achievements are what's been read: they'd be back at once)
	all.onclick = () => { const on = xs.some(x => !x.checked); xs.forEach(x => x.checked = on); draw() };
	go.onclick = async () => {
		const ks = xs.filter(x => x.checked).map(x => x.value);
		if (!confirm(`${i18n.tr('Forget these for good?')}\n\n${ks.map(k => '• ' + i18n.tr(WIPES[k][0])).join('\n')}`)) return;
		go.disabled = all.disabled = true;
		try { await startOver(ks) } catch (e) { toast('Something went wrong: ' + e.message); go.disabled = all.disabled = false; return }
		s.close(); done(ks); toast('Forgotten');
	};
}
// ---- Your reading on every device (signed in): each track's verses read, times again, days, places, saved
// verses, kept on the server; the server's merged with this device's (verses read: both; counts: the higher;
// places, saves: the newer; a book started again: its reading from before forgotten) and sent back ----
const SYNC = ['read', 'again', 'days', 'pos', 'liked', 'gone', 'since', 'readAt'];
function mergeTrack(L, R) {
	const since = {...L.since};
	for (const [b, t] of Object.entries(R.since || {})) since[b] = Math.max(since[b] || 0, t);
	const ok = (x, b) => (x.since?.[b] || 0) >= (since[b] || 0); // (x's reading of b isn't from before it was started again)
	const max = (a = {}, z = {}, keep = () => true) => { const o = {}; for (const x of [a, z]) for (const k in x) if (keep(k)) o[k] = Math.max(o[k] || 0, x[k]); return o };
	const byBook = k => k.split(' ')[0];
	const read = {};
	for (const x of [L, R]) for (const b in x.read || {}) if (ok(x, b)) for (const c in x.read[b]) (read[b] ||= {})[c] = ranges(new Set([...expand(read[b]?.[c]), ...expand(x.read[b][c])]));
	const pos = {};
	for (const x of [L, R]) for (const b in x.pos || {}) if (ok(x, b) && (!pos[b] || x.pos[b][0] > pos[b][0] || (x.pos[b][0] === pos[b][0] && x.pos[b][1] > pos[b][1]))) pos[b] = x.pos[b];
	const gone = max(L.gone, R.gone), liked = {};
	for (const x of [L, R]) for (const [k, v] of Object.entries(x.liked || {})) {
		const o = liked[k];
		if ((gone[k] || 0) < v.at && (!o || v.step > o.step || (v.step === o.step && v.due > o.due))) liked[k] = v;
	}
	const readAt = (R.readAt?.at || 0) > (L.readAt?.at || 0) && ok(R, R.readAt.b) ? R.readAt : L.readAt || null;
	Object.assign(L, {read, pos, liked, gone, since, readAt, again: max(...[L, R].map(x => Object.fromEntries(Object.entries(x.again || {}).filter(([k]) => ok(x, byBook(k)))))), days: max(L.days, R.days, d => d >= today(60))});
}
const readTotal = () => Object.values(trackOf('read').read || {}).reduce((n, b) => n + Object.values(b).reduce((m, r) => m + expand(r).length, 0), 0);
const NEWER = ['cats', 'filed', 'walls', 'jots', 'closed', 'pets', 'meals', 'larder', 'heard', 'bought', 'gifts', 'idle', 'kept', 'pal']; // (pal: the palace itself: palace.js, S.pal) (pets to heard: the palace's pets; then its shop's: purse())
// D (the server's, or another window's), taken into this device's
function merge(D) {
	startedOver(D);
	for (const t of ['read', 'tag']) if (D[t]) mergeTrack(ownTrack(t), D[t]);
	for (const [k, read] of Object.entries(D.tagRead || {})) { const x = {read: (S.tagRead ||= {})[k] || {}}; mergeTrack(x, {read}); S.tagRead[k] = x.read }
	for (const k of NEWER) S[k] = newer(S[k], D[k]);
	for (const [k, vs] of Object.entries(D.deeds || {})) (S.deeds ||= {})[k] = ranges(new Set([...expand(S.deeds[k]), ...expand(vs)]));
	linkTag();
	if (window.palaceHere) Palace.pull(); // (else when it's opened)
}
// Signed in here for the first time: what was done here before it was an account's (or in another) isn't undone by what was
// started over in it, nor the other way round: both kept, whole
function joined(D) {
	const both = (a, z) => { const o = {...a}; for (const k in z || {}) o[k] = Math.max(o[k] || 0, z[k]); return o };
	S.wiped = both(S.wiped, D.wiped); D.wiped = {...S.wiped};
	for (const t of ['read', 'tag']) { const L = ownTrack(t), R = D[t]; if (R) { L.since = both(L.since, R.since); R.since = {...L.since} } }
}
// What another window of Swipe on this device saved (x; was: as this one last saw it): its reading and the rest merged, and
// whatever else it changed that this one hasn't
function takeIn(x, was) {
	const at = t => (x.track || 'read') === t ? x : x.tracks?.[t];
	merge({...x, read: at('read'), tag: at('tag')});
	const done = new Set([...TRACK, ...NEWER, 'track', 'tracks', 'tagRead', 'deeds', 'wiped', 'view', 'device']);
	for (const k of new Set([...Object.keys(x), ...Object.keys(was)])) if (!done.has(k)) {
		const a = JSON.stringify(was[k]), z = JSON.stringify(x[k]);
		if (a !== z && JSON.stringify(S[k]) === a) x[k] === undefined ? delete S[k] : S[k] = x[k];
		else if (a !== z && /^(edits|hl)$/.test(k)) S[k] = {...x[k], ...S[k]};
	}
}
const sync = (() => {
	let busy = null;
	const canon = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [z]) => a < z ? -1 : a > z)) : v); // (the same, in any order)
	const mine = () => ({...Object.fromEntries(['read', 'tag'].map(t => [t, Object.fromEntries(SYNC.filter(k => t === 'read' || k !== 'read').map(k => [k, trackOf(t)[k] ?? null]))])), tagRead: S.tagRead || {}, deeds: S.deeds || {}, wiped: S.wiped || {}, ...Object.fromEntries(NEWER.map(k => [k, S[k] || {}]))}); // (tagging's progress: by translation)
	// S.synced: what the server had when last asked or sent (ts), and this device's then (h: its hash): the same, nothing's sent
	// or asked. (Kept in S: if S wasn't saved, nor was this, and the server's is asked for again, not written over)
	const EVERY = 290e3;
	let sent = 0;
	const hash = x => { let h = 5381; for (let i = 0; i < x.length; i++) h = (h * 33 ^ x.charCodeAt(i)) >>> 0; return h + '.' + x.length };
	// theirs: the ts the server has now (here.check), when it's known: newer, and another device has sent its own.
	// (then what's yours goes at most every 5 minutes; else at once)
	async function go(theirs) {
		const who = server() + ' ' + S.auth.id;
		let kept = S.synced || {}, ask = kept.who !== who || theirs > kept.ts;
		const keep_ = (ts, h) => { S.synced = kept = {who, ts, h}; persist() };
		for (let i = 0; i < 3; i++) {
			if (!ask) {
				if (starting) return; // (without a Bible, how far you are can't be told: sent once it's here)
				const now = mine(), how = progress(), h = hash(canon([now, how]));
				if (h === kept.h || (theirs != null && !i && Date.now() - sent < EVERY)) return;
				const body = JSON.stringify({data: now, base: kept.ts, progress: how});
				const p = await net(`${server()}/v1/state`, {method: 'POST', keepalive: document.hidden && body.length < 2e4, headers: {'Content-Type': 'application/json', ...authed()}, body});
				if (p.status === 401) return signOut();
				if (p.ok) { sent = Date.now(); return keep_((await p.json()).ts, h) }
				if (p.status !== 409) return;
			} // (409: another device sent its own meanwhile: merged)
			const r = await net(`${server()}/v1/state`, {headers: authed()});
			if (r.status === 401) return signOut();
			if (!r.ok) return;
			const {data, ts} = await r.json(), was = canon(mine()), n = readTotal();
			if (kept.who !== who && data) joined(data);
			merge(data || {});
			const now = mine(), changed = canon(now) !== was;
			if (changed) {
				persist();
				const more = readTotal() - n;
				if (more > 0) toast(`${more} verse${more > 1 ? 's' : ''} you read on your other devices`);
			}
			ask = false; keep_(ts, data && canon(data) === canon(now) ? hash(canon([now, progress()])) : ''); // (the server has it all: nothing to send)
		}
	}
	const run = theirs => !S.auth || !server() ? Promise.resolve() : busy ? busy.then(() => run(theirs)) : (busy = go(theirs).catch(() => {}).finally(() => { busy = null }));
	document.addEventListener('visibilitychange', () => { if (!document.hidden && rawS() !== savedS) persist() }); // (back: what another window saved)
	document.addEventListener('visibilitychange', () => document.hidden && run()); // (leaving the app: what you read here; what you read elsewhere: here.check)
	return run;
})();
// The friends button: how many are online (they have the app open) and how many people have asked you. Asked
// every 4 minutes it's open, which is also what makes you online to them, and says if another device of yours has sent more
const here = (() => {
	const b = $('#friendsBtn'), on = b.querySelector('.on'), n = b.querySelector('.n');
	const show = j => {
		on.hidden = !j; n.hidden = !j?.requests;
		if (j?.note > (load('swipe-palace', {}).noteSeen || 0)) $('#palaceBtn').classList.add('lit'); // (a friend's left you a message there)
		if (j) { on.textContent = `${j.online} online`; on.classList.toggle('none', !j.online); n.textContent = j.requests }
	};
	let last = 0;
	async function check() {
		if (!server() || !S.auth) return show(null);
		if (document.hidden) return;
		last = Date.now();
		const me = S.auth.id;
		let j = null;
		try {
			const r = await net(`${server()}/v1/here`, {method: 'POST', headers: {'Content-Type': 'application/json', ...authed()}, body: JSON.stringify({d: S.device})});
			if (r.ok) j = await r.json();
		} catch (e) { /* no connection: just the button */ }
		if (S.auth?.id === me) { show(j); if (j) sync(j.state ?? Infinity) } // (an older server doesn't say: asked)
	}
	setInterval(check, 240e3);
	document.addEventListener('visibilitychange', () => Date.now() - last > 60e3 && check());
	addEventListener('online', check); addEventListener('offline', () => show(null));
	return {check};
})();
// You and your friends, ranked: this week's verses, days in a row, or how much of the Bible; who's asked you; add one by
// their code (friends at once), or by their email or from the suggestions (asked: once they say yes)
// An invite opened in a browser you're not signed in in. An installed app keeps its own sign-in, and an iPhone never opens a
// link in one (nor WhatsApp's or Facebook's own browser, anywhere): copied here, pasted in the app's Friends; or on here
const inviteUrl = code => `${location.origin}${location.pathname}?friend=${code}`, codeIn = t => /[?&]friend=([\w-]+)/.exec(t)?.[1] || t.trim();
function openInvite(code) {
	if (S.auth || !matchMedia('(display-mode: browser)').matches) return openFriends(code);
	const s = sheet('A friend invited you', `<h4>Swipe is on your Home Screen already?</h4><p class="legend">This link opened in a browser, which doesn’t share the app’s sign-in. Copy the invite, open Swipe from your Home Screen, tap Friends, then Paste an invite.</p>
		<div class="row"><button class="btn" id="cp">Copy the invite</button></div><p class="legend"><span>Or type this friend code there:</span> <b translate="no" style="user-select:text;-webkit-user-select:text">${esc(code)}</b></p>
		<h4>New here, or reading in this browser?</h4><div class="row"><button class="btn" id="on">Go on here</button></div>`);
	s.querySelector('#cp').onclick = async e => { try { await navigator.clipboard.writeText(inviteUrl(code)); e.target.textContent = 'Copied: now open Swipe from your Home Screen' } catch (err) { toast('Couldn’t copy it: type the code there instead') } };
	s.querySelector('#on').onclick = () => { s.close(); openFriends(code) };
}
async function openFriends(add) {
	const s = sheet('You and your friends', '<div class="empty">Loading…</div>'), body = s.querySelector('.sheet-body');
	const vs = n => `${n.toLocaleString()} verse${n === 1 ? '' : 's'}`;
	const tlOf = x => Math.max(x.progress?.tl ?? x.stats?.tags ?? 0, x.stats?.since?.translated?.[2] || 0); // (an older app's: only what it tagged)
	// What's compared (the four at the top), and since when (the buttons under them)
	const WHEN = {day: ['Today', 0], week: ['This week', 6], month: ['This month', 29], all: ['All time']}, start = n => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return +d };
	const readSince = (x, n) => { const p = x.progress || {}; if (p.log) return p.log[1].reduce((m, k, i) => { const d = new Date(p.log[0] + 'T00:00'); d.setDate(d.getDate() - i); return m + (+d >= start(n) ? k : 0) }, 0); return (x.ts || Date.now()) < start(n) ? 0 : (n ? p.week : p.today) || 0 }; // (an older app's: only its week)
	// Days in a row, now: a friend's as last sent, till it must have lapsed (by how long ago, as their day may not be yours)
	const row = x => x.me ? progress().streak : Date.now() - (x.ts || 0) < (x.progress?.today ? 2 : 1) * DAY ? x.progress?.streak || 0 : 0;
	const TYPES = {all: ['📖', 'read', vs, x => x.progress?.reads ?? x.progress?.verses ?? 0], tag: ['✍️', 'translated', vs, tlOf, 'translated'], rec: ['🎙', 'recorded', vs, x => x.stats?.recordings || 0, 'recordings'],
		cmt: ['💬', 'comments', n => `${n.toLocaleString()} comment${n === 1 ? '' : 's'}`, x => x.stats?.comments || 0, 'comments']};
	const count = (k, w, x) => w === 'all' ? TYPES[k][3](x) : k === 'all' ? readSince(x, WHEN[w][1]) : x.stats?.since?.[TYPES[k][4]]?.[['day', 'week', 'month'].indexOf(w)] || 0;
	const draw = async () => {
		if (!server()) { body.innerHTML = '<div class="empty">Friends need the comments server (Settings).</div>'; return }
		if (!S.auth) {
			body.innerHTML = '<p class="legend">Sign in to add friends, see how far they’ve read, and keep each other going.</p><div class="row" style="justify-content:center"><button class="btn" id="in">Sign in</button></div>';
			body.querySelector('#in').onclick = async () => { if (await signIn()) draw() };
			return;
		}
		const was = friendsKept();
		if (was) paint(was); // (the last ones at once; then what's new)
		await sync();
		if (add) { const code = add; add = null; try { await social.post('follow', {code}); toast('Friend added') } catch (e) { toast(e.message) } }
		let j;
		// (who you may know: the server's costliest question, so asked once a day, or when your friends or requests have changed)
		const get = async more => { const r = await net(`${server()}/v1/friends?from=${[0, 6, 29].map(start)}${more ? '' : '&suggest=0'}`, {headers: authed()}), j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j };
		const key = j => `${j.friends.length} ${j.requests?.length || 0}`;
		try {
			const old = was?.sugAt > Date.now() - DAY && was.suggested;
			j = await get(!old);
			if (!j.suggested && key(j) !== key(was)) j = await get(true);
			if (j.suggested) j.sugAt = Date.now(); else Object.assign(j, {suggested: old, sugAt: was.sugAt});
		}
		catch (e) { if (was) paint(was, e.message); else body.innerHTML = `<div class="empty">Couldn’t load your friends: ${esc(e.message)}</div>`; return }
		friendsKept(j); here.check();
		if (!body.isConnected) return;
		paint(j);
	};
	// Your friends as they were last loaded (stale: why they couldn't be now)
	const paint = (j, stale) => {
		const pic = x => x.picture ? `<img src="${esc(x.picture)}" referrerpolicy="no-referrer" alt="">` : `<span class="av" style="background:hsl(${hue(x.name)} 55% 48%)">${esc((x.name || '?')[0])}</span>`;
		const person = (x, why, btns) => `<div class="friend ask" data-r="${esc(x.ref)}">${pic(x)}<span class="who"><b>${esc(x.name)}</b><small>${x.mutual ? `${x.mutual} mutual friend${x.mutual === 1 ? '' : 's'}` : why}</small></span><span class="btns">${btns}</span></div>`;
		const by = TYPES[S.friendsBy] ? S.friendsBy : 'all', when = WHEN[S.friendsIn] ? S.friendsIn : 'all', val = x => count(by, when, x), fmt = TYPES[by][2];
		const all = [...(j.me ? [{...j.me, me: true}] : []), ...j.friends].sort((x, y) => val(y) - val(x));
		// Your profile: each thing you do, and where you stand among your friends in it
		const place = k => { const v = x => count(k, when, x); return 1 + all.filter(x => !x.me && v(x) > v(j.me || {})).length };
		const prof = j.me ? `<div class="profile">${Object.entries(TYPES).map(([k, [ic, w]]) =>
			`<button class="stat${k === by ? ' on' : ''}" data-k="${k}" aria-pressed="${k === by}"><span>${ic}</span><b>${count(k, when, j.me).toLocaleString()}</b><small>${w}</small>${j.friends.length ? `<em>#${place(k)} of ${all.length}</em>` : ''}</button>`).join('')}</div>` : '';
		const where = p => { const b = (p.at || '').split(' ')[0]; return BOOK[b] ? ` · in ${esc(bookName(b))}` : '' };
		body.innerHTML = (stale ? `<p class="legend">As they were when last loaded (couldn’t now: ${esc(stale)})</p>` : '') + (j.requests?.length ? `<div class="sec">Friend requests</div>${j.requests.map(x => person(x, 'Wants to be your friend', '<button class="btn yes">Accept</button><button class="unf no" title="Decline">×</button>')).join('')}` : '')
			+ `<div class="sec">Add a friend</div>
			<div class="row"><input id="fc" placeholder="Their email or friend code" inputmode="email" autocapitalize="off" autocomplete="off" spellcheck="false" enterkeyhint="send"><button class="btn" id="add">Add</button></div>
			<p class="legend">Your friend code: <b>${esc(j.me?.code || '…')}</b> · <a href="#" id="inv">Send an invite</a> · <a href="#" id="pst">Paste an invite</a></p>`
			+ prof + `<div class="chips">${Object.entries(WHEN).map(([k, [l]]) => `<button class="chip when${k === when ? ' on' : ''}" data-k="${k}">${l}</button>`).join('')}</div>${by === 'tag' ? '<p class="legend">A verse for each stage of translating it.</p>' : ''}
			${all.map((x, i) => { const p = x.progress || {}; return `<div class="friend${x.me ? ' me' : ''}" data-c="${esc(x.code)}" data-n="${esc(x.name)}" title="What they’ve posted"><b class="rank">${['🥇', '🥈', '🥉'][i] || i + 1}</b>
				${pic(x)}
				<span class="who"><b>${esc(x.name)}${x.me ? ' (you)' : x.online && navigator.onLine ? '<i class="dot" title="Online"></i>' : ''}${row(x) ? `<span class="days" title="Days in a row">🔥 ${row(x)}</span>` : ''}</b><small>${(p.pct || 0).toFixed(1)}% of the Bible${where(p)}${!x.me && x.ts ? ` · ${ago(x.ts)}` : ''}</small></span>
				<span class="score">${fmt(val(x))}</span>${x.me ? '' : `<button class="call" title="Visit their Bible palace"><svg viewBox="0 0 24 24"><path d="M4 9l8-5 8 5zM5 20h14M7 12v5M12 12v5M17 12v5"/></svg></button><button class="unf" data-c="${esc(x.code)}" title="Remove">×</button>`}</div>` }).join('')}
			${j.friends.length ? '' : '<p class="legend">No friends yet: send them an invite, or add theirs.</p>'}
			${j.suggested?.length ? `<div class="sec">People you may know</div>${j.suggested.map(x => person(x, 'Posts on Swipe', `<button class="btn askb"${x.asked ? ' disabled' : ''}>${x.asked ? 'Asked' : 'Add'}</button>`)).join('')}
			<p class="legend">They’re your friend once they accept.</p>` : ''}`;
		body.querySelectorAll('.when, .stat').forEach(c => c.onclick = () => { S[c.classList.contains('stat') ? 'friendsBy' : 'friendsIn'] = c.dataset.k; persist(); paint(j, stale) });
		body.querySelectorAll('.call').forEach(b => b.onclick = () => { const f = b.closest('.friend'); palace().then(p => p.callOn(f.dataset.c, f.dataset.n)).then(ok => ok && s.close()).catch(e => toast(e.message)) });
		body.querySelectorAll('.friend:not(.ask)').forEach(f => f.onclick = e => { if (!e.target.closest('.unf, .call')) openActivity(f.dataset.c, f.dataset.n, f.classList.contains('me')) });
		body.querySelectorAll('.unf:not(.no)').forEach(u => u.onclick = async () => { if (!confirm('Remove this friend?')) return; try { await social.post('follow', {code: u.dataset.c, off: true}) } catch (e) { toast(e.message) } draw() });
		// (said only once it's sent: with no connection it waits in the outbox, which says so)
		const post = async (b, path, x, said) => {
			b.disabled = true;
			try { if (await social.post(path, x) !== 'queued') toast(said); return true } catch (e) { b.disabled = false; toast(e.message) }
		};
		const add1 = body.querySelector('#add'), fc = body.querySelector('#fc');
		add1.onclick = async () => {
			const v = codeIn(fc.value);
			if (v && await (v.includes('@') ? post(add1, 'ask', {email: v}, 'Asked, if they use Swipe with that email') : post(add1, 'follow', {code: v}, 'Friend added'))) draw();
		};
		fc.onkeydown = e => { if (e.key === 'Enter') add1.click() };
		body.querySelectorAll('.askb').forEach(b => b.onclick = async () => { if (await post(b, 'ask', {to: b.closest('.friend').dataset.r}, 'Asked: they’re your friend once they accept')) { b.textContent = 'Asked'; const x = j.suggested.find(x => x.ref === b.closest('.friend').dataset.r); if (x) { x.asked = true; friendsKept(j) } } });
		body.querySelectorAll('.yes, .no').forEach(b => b.onclick = async () => { const ok = b.classList.contains('yes'); if (await post(b, 'answer', {from: b.closest('.friend').dataset.r, ok}, ok ? 'Friend added' : 'Request declined')) draw() });
		body.querySelector('#pst').onclick = async e => {
			e.preventDefault();
			const t = await navigator.clipboard?.readText?.().catch(() => '') || '', v = codeIn(t);
			if (v === t.trim() && !/^[\w-]{4,16}$/.test(v)) { fc.focus(); return toast('No invite copied: paste it in the box, or type the code') }
			fc.value = v; add1.click();
		};
		body.querySelector('#inv').onclick = async e => {
			e.preventDefault();
			const url = inviteUrl(j.me?.code), text = i18n.tr('Read the Bible with me on PeakSlab Swipe');
			try { if (navigator.share) await navigator.share({text, url}); else { await navigator.clipboard.writeText(`${text}: ${url}`); toast('Invite copied') } } catch (e) { /* cancelled */ }
		};
	};
	draw();
}
// Someone's comments, recordings, taggings and corrections (a friend's, or yours), the newest first: each takes you to its verse
const KINDS = {comment: ['💬', 'Comments', 'Comment'], recording: ['🎙', 'Recordings', 'Recording'], tag: ['🌐', 'Translations', 'Translation'], edit: ['✎', 'Corrections', 'Correction']};
async function openActivity(code, name, me) {
	const s = sheet(esc(me ? 'What you’ve posted' : name), '<div class="empty">Loading…</div>'), body = s.querySelector('.sheet-body');
	let xs;
	try { const r = await net(`${server()}/v1/activity?code=${encodeURIComponent(code)}`, {headers: authed()}); xs = await r.json(); if (!r.ok) throw new Error(xs.error || r.status) }
	catch (e) { body.innerHTML = `<div class="empty">Couldn’t load it: ${esc(e.message)}</div>`; return }
	let only = null;
	const draw = () => {
		const shown = xs.filter(x => (!only || x.kind === only) && BOOK[x.b]);
		body.innerHTML = `<div class="chips"><button class="chip kd${only ? '' : ' on'}" data-k="">All · ${xs.length}</button>${Object.entries(KINDS).map(([k, [, l]]) => { const n = xs.filter(x => x.kind === k).length; return n ? `<button class="chip kd${only === k ? ' on' : ''}" data-k="${k}">${l} · ${n}</button>` : '' }).join('')}</div>
			${shown.map(x => `<div class="act" data-i="${xs.indexOf(x)}"><span class="ic">${KINDS[x.kind][0]}</span><span class="what"><b>${esc(bookName(x.b))} ${refText(x.b, x.c, x.v1, x.v2)}</b><small>${x.tr ? `${esc(x.tr.toUpperCase())} · ` : ''}${ago(x.ts)}</small>${x.text ? `<em>${x.kind === 'comment' ? md(x.text) : esc(x.text)}</em>` : ''}${x.audio ? audBtn(x.audio, x.dur) : ''}</span><b class="go">›</b></div>`).join('') || `<div class="empty">${me ? 'You haven’t posted anything yet.' : 'Nothing posted yet.'}</div>`}`;
		body.querySelectorAll('.kd').forEach(c => c.onclick = () => { only = c.dataset.k || null; draw() });
		body.querySelectorAll('.act').forEach(a => a.onclick = e => { if (!e.target.closest('.aud')) visit(xs[a.dataset.i], me ? 'You' : name) });
		bindAud(body);
	};
	draw();
}
// To a friend's comment, recording, tagging or correction: its verse (tagging: in Tag), and its sheet open
async function visit(x, who) {
	document.querySelectorAll('.sheet-bg').forEach(s => s.close?.());
	const m = x.kind === 'tag' ? 'tag' : 'read';
	if ((S.view || 'read') !== m) { useTrack(m); S.view = m; tabs() }
	S.mode = x.b === journeyBook() ? 'journey' : 'detour'; S.detour = S.mode === 'detour' ? x.b : null; S.streak = S.bored = 0;
	const card = {kind: 'passage', b: x.b, c: x.c, v1: x.v1, v2: x.v2, from: true, reason: `${who} · ${KINDS[x.kind][2]}`};
	await show(card, 'in-book');
	const tr = activeTexts().find(t => noteKey(t.path) === x.tr)?.path;
	(x.re?.startsWith('n') ? openEdit : {comment: openComments, recording: openRecord, edit: openEdit}[x.kind])?.(card, tr); // (a reply to a flag: where the flag is)
}

// ---- Where you've been: S.trail = {i, xs: [{a, at, z}]}, a stretch each time you jump (another book, a passage picked, a cross
// reference): a: where you came in, at: where you are in it (or were, when you left), z: where you'd read to when you swiped
// right to its start. Right: the start of this stretch, then where you left the one before; left: the same way back, and at the
// end another book. A jump from the middle forgets what was after it, as a browser does. Not in Create's or Saved's lists ----
const TRAIL = 100, placeOf = ({b, c, v1, v2, reason, side, fixed}) => ({b, c, v1, v2, reason, side, fixed});
const samePlace = (x, y) => !!x && !!y && ['b', 'c', 'v1', 'v2'].every(k => x[k] === y[k]);
function trace(card, step) { // (step: read on, or back a verse: the same stretch)
	const p = placeOf(card), T = S.trail ||= {i: -1, xs: []}, x = T.xs[T.i], n = p => p.c * 1000 + p.v1;
	if (samePlace(x?.at, p)) return;
	if (x && step && x.at.b === p.b) { x.at = p; if (x.z && (n(p) - n(x.z)) * (n(x.z) - n(x.a)) >= 0) delete x.z; return }
	if (x) delete x.z;
	T.xs = [...T.xs.slice(0, T.i + 1), {a: p, at: p}].slice(-TRAIL); T.i = T.xs.length - 1;
}
// The place a swipe goes to (d: -1 back, 1 forward): [which stretch, a, at or z]; null: none (past those your Bibles haven't got)
function along(d) {
	const {i, xs} = S.trail || {i: 0, xs: []}, x = xs[i];
	if (d < 0 ? x && !samePlace(x.at, x.a) : x?.z && !samePlace(x.at, x.z)) return [i, d < 0 ? 'a' : 'z'];
	for (let j = i + d; xs[j]; j += d) if (has(xs[j].a.b)) return [j, d < 0 ? 'at' : 'a'];
	return null;
}
const trailStamps = () => {
	const [l, r] = [-1, 1].map(d => { const w = along(d), p = w && S.trail.xs[w[0]][w[1]]; return p && `${bookName(p.b)} ${refText(p.b, p.c, p.v1, p.v2)}` });
	return `<div class="stamp yes back"${l ? ' translate="no"' : ''}>${l ? `‹ ${esc(l)}` : 'The beginning'}</div><div class="stamp no"${r ? ' translate="no"' : ''}>${r ? `${esc(r)} ›` : 'Other book'}</div>`;
};
// Swiped right or left, reading or tagging
async function travel(d) {
	if (busy || !current || current.kind === 'empty') return;
	const w = along(d), el = deck.querySelector('.card:last-child');
	if (!w) {
		if (d > 0) return go('away');
		if (el) { el.classList.add('snap'); el.style.transform = ''; el.querySelectorAll('.stamp').forEach(s => s.style.opacity = 0) }
		return toast('This is where your history begins');
	}
	busy = true;
	const T = S.trail, [i, k] = w, x = T.xs[i];
	if (i === T.i && k === 'a') x.z = x.at;
	if (d < 0 && !S.backTold) { S.backTold = 1; toast('Swiping right goes back now. Double tap a verse to save it') } // (it used to save)
	T.i = i; x.at = x[k]; if (k === 'z') delete x.z;
	S.mode = x.at.b === journeyBook() ? 'journey' : 'detour'; S.detour = S.mode === 'detour' ? x.at.b : null; S.streak = S.bored = 0;
	if (el) {
		el.classList.remove('snap', 'in-up', 'in-down', 'in-book', 'in-save', 'in-left', 'in-right');
		el.classList.add('go');
		el.style.transform = `translateX(${-130 * d}%) rotate(${-18 * d}deg)`; el.style.opacity = 0;
	}
	await wait(150);
	try { await show({...x.at, kind: 'passage'}, d < 0 ? 'in-left' : 'in-right') } catch (e) { console.error(e); toast('Something went wrong: ' + e.message) }
	busy = false;
}
// (in a list, right is yes and left no; else they're along the trail)
const sideways = right => notYet() ? undefined : fixing() ? busy || fixMove(right ? -1 : 1, 0) : inList() ? go(right ? 'save' : 'away') : travel(right ? -1 : 1);

const FRIENDS = $('#friendsBtn'); // (it moves: into each card, beside the views)
async function show(card, enter = 'in-up', step) { // ('stay': the same card, as it is now)
	const at = enter === 'stay' && deck.querySelector('.card:last-child .card-body')?.scrollTop;
	const prev = current;
	prev?.stopRec?.(); // (a recording on the card before: stopped)
	if (prev?.dirty) saveTag(prev); // (your tagging of the card before: kept)
	current = card;
	card.t0 = performance.now();
	if (card.kind === 'passage' && !card.review) seen(card.b);
	if (card.kind === 'passage' && !card.review && !inList()) { card.times = timesRead(card.b, card.c, card.v1); card.seen = card.times > 0 }
	if ((card.kind === 'passage' && !card.rec && S.view !== 'tag') || card.kind === 'edit' || card.kind === 'need' || card.kind === 'proof' || card.kind === 'write' || card.kind === 'tagrev') if (enter !== 'stay') views(card); // (Review's: each time)
	if (card.kind === 'passage' && !inList()) S.readAt = {at: ['b', 'c', 'v1', 'v2'].every(k => S.readAt?.[k] === card[k]) ? S.readAt.at : Date.now(), b: card.b, c: card.c, v1: card.v1, v2: card.v2, reason: card.reason, side: card.side, fixed: card.fixed};
	if (card.kind === 'passage' && !inList()) trace(card, step);
	persist();
	if (card.kind === 'empty') { speech.stop(); return showEmpty() }
	backdrop.set(themeOf(card.b, card.c));
	const tagging = card.kind === 'tagrev' || (card.kind === 'passage' && S.view === 'tag');
	const el = /^(edit|need|proof|write)$/.test(card.kind) ? await reviewEl(card) : tagging ? await tagEl(card) : await passageEl(card);
	if (current !== card) return;
	deck.querySelectorAll('.card').forEach(c => c.remove());
	el.style.visibility = 'hidden';
	deck.append(el);
	const row = el.querySelector('.metarow'); // (the friends button: beside the views, else at the bottom)
	(row || document.body).append(FRIENDS); FRIENDS.classList.toggle('inrow', !!row);
	if (el.querySelector('.rail')) { // (measured in its font; one that's slow to come: measured again then)
		if (!fontsLate && !await Promise.race([document.fonts.ready, wait(1500)])) { fontsLate = true; document.fonts.ready.then(() => { fontsLate = false; redraw() }) }
		fit(el, card);
	}
	if (tagging) el.querySelector('.card-body').style.bottom = el.getBoundingClientRect().bottom - Math.min(...[...el.querySelectorAll('.caption, .judge')].map(x => x.getBoundingClientRect().top)) + 4 + 'px'; // (down to the caption, however tall)
	if (at) el.querySelector('.card-body').scrollTop = at;
	el.style.visibility = '';
	el.classList.add(enter);
	$('#loading')?.remove();
	if (!card.rec && !tagging && card.kind === 'passage') speech.say(card); // (listening: this one, now)
	if (wordTapped && !speech.on && !tagging && card.kind === 'passage') setTimeout(() => { if (current === card && !speech.on) bibleAudio.warm(primary(card.b), card).catch(() => {}) }, 700);
}
let fontsLate = false;
let wordTapped = false; // (you've tapped a word to hear it: the cards after are made ready for it)

// The end of Saved (or nothing saved yet)
function showEmpty() {
	const el = document.createElement('div');
	el.className = 'card journey in-book';
	const any = Object.keys(S.liked).length;
	if (S.view === 'record' || S.view === 'edits' || S.view === 'comment') {
		const W = S.view === 'comment', R = S.view === 'record', trs = label(proofText()?.path || work());
		const [h, p] = R ? [rec.list.length ? 'That’s all of them' : 'All recorded', rec.list.length ? `You went through all ${rec.list.length.toLocaleString()} verses still to record.` : solo('record') ? `Every verse of ${label(rec.tr || work())} has your voice. Thank you!` : `Every verse of ${label(rec.tr || work())} has a recording. To help where there are none, pick another translation under Create.`]
			: W ? ['All written', `Every verse of ${esc(label(proofText()?.path || work()))} has a comment${solo('comment') ? ' of yours' : ''}. Thank you!`]
			: revNew() ? ['All read', `You’ve been through every verse of ${esc(label(proofText()?.path || work()))}. Thank you!`]
			: !server() ? ['Edits need the comments server', 'People’s corrections are shared there (Settings → Comments server).']
			: !S.auth ? ['Review and proofread', 'Sign in to see the corrections people suggest for your translations, and to proofread verses: good as they are, or needing changes.']
			: stage() === 2 ? ['Nothing to correct', `No more flagged verses in ${esc(trs)}. Thank you!`]
			: ['Nothing to recheck', `No more corrections or taggings to look at in ${esc(trs)}. Thank you!`];
		el.innerHTML = `<div class="card-body">${R || W ? '' : segHtml()}<h2>${h}</h2><div class="hint">${p}</div><div class="row" style="justify-content:center">
			${!R && !W && !revNew() && server() && !S.auth ? '<button class="pill in">Sign in</button>' : `<button class="pill again">${R ? 'Start again' : 'Look again'}</button>`}${R && !solo('record') ? '<button class="pill all">Every verse, myself</button>' : ''}<button class="pill read">Read</button></div></div>`;
		bindSeg(el);
		el.querySelector('.in')?.addEventListener('click', async () => { if (await signIn()) openList(S.view) });
		el.querySelector('.again')?.addEventListener('click', () => openList(S.view));
		el.querySelector('.all')?.addEventListener('click', () => { S.solo = {...S.solo, record: true}; openList('record') });
	} else el.innerHTML = `<div class="card-body"><h2>${any ? 'All caught up' : 'Nothing saved yet'}</h2>
		<div class="hint">${any ? `That’s all ${reviewList.length} of your saved verses. They come back here as they’re due again: sooner if you’d forgotten them, later each time you swipe right.` : 'Double tap a verse while reading to save it. It comes back here, spaced out like flash cards.'}</div>
		<div class="row" style="justify-content:center"><button class="pill read">Read</button>${any ? '<button class="pill again">Go through them again</button>' : ''}</div></div>`;
	el.querySelector('.read').onclick = () => setView('read');
	if (S.view === 'review') el.querySelector('.again')?.addEventListener('click', () => { reviewList = reviewQueue(); show(reviewCard(0), 'in-book') });
	deck.querySelectorAll('.card').forEach(c => c.remove());
	deck.append(el);
	$('#loading')?.remove();
}

// Swiping: up and down move the screen, right and left throw the card; far or fast enough, it goes
(() => {
	let x0 = null, y0, t0, ys, ts, yl, dx = 0, dy = 0, axis = null, lastTap = 0, el = null, hold = null, holdT = null, pend = null;
	// What scrolls under your finger (the text, when it's long; a tagging's verse, its Hebrew or Greek), and its glide once let go
	let sc = null, vel = 0, tl = 0, gliding = 0;
	const glide = (b, v) => {
		let at = b.scrollTop, t = performance.now();
		const step = now => { const dt = Math.min(40, now - t); t = now; at -= v * dt; v *= Math.exp(-dt / 325); b.scrollTop = at; gliding = Math.abs(v) > .02 && at > 0 && at < b.scrollHeight - b.clientHeight ? requestAnimationFrame(step) : 0 };
		gliding = requestAnimationFrame(step);
	};
	// Touched while highlighting (🖍; only then): it, and the words you drag over, in your colour
	// (or, if it was that colour already, or with the eraser, not highlighted any more)
	const paint = () => {
		const a = Math.min(hold.from, hold.to), z = Math.max(hold.from, hold.to);
		hold.tr.querySelectorAll('[data-w]').forEach(w => { const i = +w.dataset.w, c = i >= a && i <= z ? hold.c : hold.had.get(i); if (c) w.dataset.hl = c; else delete w.dataset.hl });
	};
	const startHold = (w, id) => {
		const tr = w.closest('.tr'), i = +w.dataset.w, had = new Map([...tr.querySelectorAll('[data-w][data-hl]')].map(x => [+x.dataset.w, x.dataset.hl]));
		hold = {tr, from: i, to: i, c: S.hlColor === 'x' || had.get(i) === S.hlColor ? null : S.hlColor, had}; axis = 'hold';
		deck.setPointerCapture(id); navigator.vibrate?.(12); paint();
	};
	const keep = async ({tr}) => {
		const card = current, k = editKey(tr.dataset.p, card.b, card.c, +tr.closest('.verse').dataset.v);
		const by = {};
		tr.querySelectorAll('[data-w][data-hl]:not([data-hl=bad])').forEach(w => (by[w.dataset.hl] ||= []).push(+w.dataset.w));
		for (const c in by) by[c] = ranges(by[c]);
		Object.keys(by).length ? S.hl[k] = by : delete S.hl[k];
		const v = +tr.closest('.verse').dataset.v, x = {b: card.b, c: card.c, v1: v, v2: v};
		if (S.hl[k]) deed('hl', '', card.b, card.c, v);
		if (S.track !== 'tag') setLike(x, !!S.liked[likeKey(x)]).then(() => { if (current === card) fillCounts(deck.querySelector('.card:last-child'), card) }); // (highlighted: liked)
		persist(); palaceSoon();
		const tx = tr.querySelector('.tx'), t = texts.get(tr.dataset.p);
		if (tx) return void (tx.outerHTML = wordsHtml(t.path, verseIn(t, await t.chapter(card.b, card.c), card.b, card.c, v), card.b, card.c, v, tr.matches('.t0') ? card.bad : []));
		const body = deck.querySelector('.card:last-child .card-body'); // (drawn again: the spaces between highlighted words too)
		if (body && current === card) body.innerHTML = (await verseBlocks(card.b, card.c, card.v1, card.v2, card.tr)).html;
	};
	deck.addEventListener('contextmenu', e => { if (e.target.closest('.card-body')) e.preventDefault() });
	const stamps = o => { el?.querySelectorAll('.stamp').forEach(s => s.style.opacity = s.classList.contains('yes') ? Math.max(0, Math.min(1, o / 110)) : Math.max(0, Math.min(1, -o / 110))) };
	deck.addEventListener('pointerdown', e => {
		const btn = e.target.closest('button, a');
		if (busy || e.button > 0 || (btn && !btn.closest('.card-body')) || e.target.closest('textarea')) return; // (a button in the text, a Hebrew or Greek word: a tap's a tap, a swipe swipes)
		el = deck.querySelector('.card:last-child'); if (!el) return;
		x0 = e.clientX; y0 = ys = yl = e.clientY; t0 = ts = tl = performance.now(); dx = dy = vel = 0; axis = null; hold = null;
		cancelAnimationFrame(gliding); gliding = 0; sc = e.target.closest('.scroll');
		const w = e.target.closest('.tr[data-p] :is([data-w], [data-o]), .tg-verse [data-w]');
		clearTimeout(holdT);
		pend = null;
		// (held on a word: let go, its Strong's entry; not let go but dragged over more, they're highlighted)
		if (w) { if (hlMode && current?.kind === 'passage' && w.closest('.tr')) startHold(w, e.pointerId); else holdT = setTimeout(() => { pend = {w}; deck.setPointerCapture(e.pointerId); navigator.vibrate?.(12) }, 450) }
	});
	deck.addEventListener('pointermove', e => {
		if (x0 == null || busy) return;
		if (pend) {
			const w = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-w]'), tr = pend.w.closest('.tr');
			if (!w || w === pend.w || !pend.w.dataset.w || !tr?.contains(w)) return;
			startHold(pend.w, e.pointerId); pend = null; // (and on, below)
		}
		if (hold) { const w = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-w]'); if (w && hold.tr.contains(w)) { hold.to = +w.dataset.w; paint() } return }
		const ddx = e.clientX - x0, ddy = e.clientY - y0, my = e.clientY - yl; // (my: since the last move: what scrolls)
		yl = e.clientY;
		if (!axis && Math.hypot(ddx, ddy) > 10) {
			clearTimeout(holdT);
			axis = Math.abs(ddx) > Math.abs(ddy) ? 'x' : 'y';
			if (axis === 'y' && sc && (ddy < 0 ? sc.scrollTop + sc.clientHeight < sc.scrollHeight - 2 : sc.scrollTop > 2)) { axis = 'scroll'; deck.setPointerCapture(e.pointerId); return } // (captured: no tap on what's under it when it's let go)
			el.classList.remove('in-up', 'in-down', 'in-book', 'in-save', 'in-left', 'in-right');
			deck.setPointerCapture(e.pointerId);
		}
		if (axis === 'x') { dx = ddx; el.style.transform = `translateX(${dx}px) rotate(${dx / 24}deg)`; stamps(dx) }
		else if (axis === 'y') { dy = ddy; el.style.transform = `translateY(${dy * .6}px)`; el.style.opacity = 1 - Math.min(.5, Math.abs(dy) / 600) }
		if (axis === 'scroll') { // (only scrolled, till it's let go: from its end, the next drag swipes)
			const now = performance.now(), dt = Math.max(1, now - tl); tl = now;
			sc.scrollTop -= my; vel = vel * .3 + my / dt * .7;
		}
	});
	const end = e => {
		if (x0 == null) return;
		clearTimeout(holdT);
		const ms = Math.max(1, performance.now() - t0), tap = !axis;
		x0 = null;
		if (pend) { // (held, let go: its Strong's entry)
			const w = pend.w; pend = null;
			if (e?.type === 'pointerup') { eatClick(); lookUp(w).catch(err => toast(err.message)) }
			return;
		}
		if (hold) { keep(hold); hold = null; return }
		if (axis === 'x' && (Math.abs(dx) > Math.min(110, innerWidth / 4) || (Math.abs(dx) / ms > .6 && Math.abs(dx) > 40))) return sideways(dx > 0);
		if (axis === 'y' && (Math.abs(dy) > 70 || (Math.abs(dy) / ms > .5 && Math.abs(dy) > 30))) return dy < 0 ? go('up') : goBack();
		if (axis === 'scroll') {
			const fy = (e?.clientY ?? ys) - ys;
			if (sc.matches('.card-body') && current?.kind === 'passage' && Math.abs(fy) > 40 && Math.abs(fy) / Math.max(1, performance.now() - ts) > .7) return fy < 0 ? go('up') : goBack(); // (reading, a flick: the next verse, scrolled or not)
			if (performance.now() - tl < 80 && Math.abs(vel) > .05) glide(sc, vel);
			return;
		}
		if (axis === 'x' || axis === 'y') { el.classList.add('snap'); el.style.transform = ''; el.style.opacity = ''; stamps(0); setTimeout(() => el?.classList.remove('snap'), 260) }
		if (tap && e?.type === 'pointerup' && current?.kind === 'passage' && S.view !== 'tag') { // Double tap: save it, here (not while tagging: taps are words)
			const now = performance.now(), w = e.target.closest('.tr [data-w]');
			if (now - lastTap < 320) { lastTap = 0; saveHere() }
			else { // (one tap on a word: the audio Bible from it, if it's playing; else only it)
				lastTap = now;
				if (w) { bibleAudio.unlock(); wordTapped = true; speech.word(w).catch(err => console.warn(err)) }
			}
		}
	};
	deck.addEventListener('pointerup', end);
	deck.addEventListener('pointercancel', end);
	let wheel = 0, wheelAt = 0;
	deck.addEventListener('wheel', e => {
		const b = e.target.closest('.scroll'); if (b && b.scrollHeight > b.clientHeight + 2) return;
		e.preventDefault();
		if (performance.now() - wheelAt < 700) return;
		wheel += e.deltaY;
		if (Math.abs(wheel) > 60) { wheelAt = performance.now(); wheel > 0 ? go('up') : goBack(); wheel = 0 }
	}, {passive: false});
})();
// Away with this card (up; left: another book; in a list, right too: yes), then what comes next
async function go(how) {
	if (notYet()) return;
	if (busy || !current || current.kind === 'empty') return;
	if (how === 'up' && fixing()) return fixMove(0, 1);
	busy = true;
	const card = current, el = deck.querySelector('.card:last-child');
	learn(card, how);
	if (el) {
		el.classList.remove('snap', 'in-up', 'in-down', 'in-book', 'in-save', 'in-left', 'in-right');
		el.classList.add('go');
		if (how !== 'up') { const s = el.querySelector(how === 'save' ? '.stamp.yes' : '.stamp.no'); if (fixing()) { s.classList.remove('back'); s.removeAttribute('translate'); s.textContent = card.kind === 'proof' ? 'Good' : how === 'save' ? 'Approve' : 'Reject' } s.style.opacity = 1 }
		el.style.transform = how === 'up' ? 'translateY(-70%)' : `translateX(${how === 'save' ? 130 : -130}%) rotate(${how === 'save' ? 18 : -18}deg)`;
		el.style.opacity = 0;
	}
	try {
		const [next] = await Promise.all([nextCard(card, how), wait(150)]);
		await show(next, next.b !== card.b || how === 'away' ? 'in-book' : how === 'save' ? 'in-save' : 'in-up',
			how === 'up' && next.b === card.b && (next.c - card.c || next.v1 - card.v1) > 0); // (read on: not a jump)
	} catch (e) { console.error(e); toast('Something went wrong: ' + e.message) }
	busy = false;
}
// Down: the card before (or the passage before this one)
async function goBack() {
	if (notYet()) return;
	if (busy || !current) return;
	if (fixing()) return current.kind === 'empty' ? fixMove(-1, 0) : fixMove(0, -1);
	const p = current.kind === 'write' && !current.ri && before(current.b, current.c, current.v1); // (a commentary: the verse before, written or not)
	if (p) proofs.unshift([current.b, ...p]);
	const prev = p ? proofCard(0) : inList() ? (current.ri > 0 ? LISTS[S.view](current.ri - 1) : null) : previousCard(current);
	if (!prev) { toast(inList() ? 'The first one' : `The start of ${bookName(current.b)}`); const el = deck.querySelector('.card:last-child'); if (el) { el.classList.add('snap'); el.style.transform = ''; el.style.opacity = '' } return }
	busy = true;
	learn(current, 'down');
	const el = deck.querySelector('.card:last-child');
	if (el) { el.classList.add('go'); el.style.transform = 'translateY(70%)'; el.style.opacity = 0 }
	await wait(140);
	try { await show(prev, 'in-down', true) } catch (e) { console.error(e) }
	busy = false;
}
// Saved without moving on (double tap)
function saveHere() {
	const card = current;
	if (card?.kind !== 'passage') return;
	burst();
	if (card.review) return;
	learn(card, 'save'); remember(card); persist(); savedToast(card);
	setLike(card, true).then(() => fillCounts(deck.querySelector('.card:last-child'), card));
}
// Unliked (the heart again): not saved any more either; a like and a save are one thing
function unsave(card) {
	forget(likeKey(card)); persist();
	setLike(card, false).then(() => fillCounts(deck.querySelector('.card:last-child'), card));
}
// The shared like: on or off (one at a time: highlighting sends them quickly). A verse you've highlighted is liked, saved or not
const marked = (b, c, v) => Object.keys(S.hl).some(k => k.endsWith(` ${b} ${c}:${v}`));
let liking = Promise.resolve();
const setLike = (card, on) => liking = liking.then(() => likeNow(card, on || (card.v1 === card.v2 && marked(card.b, card.c, card.v1))));
async function likeNow(card, on) {
	try {
		const s = await social.of(card);
		if (s.liked === on) return;
		await social.post('like', {b: card.b, c: card.c, v1: card.v1, v2: card.v2, on});
		await social.chapter(card.b, card.c, true);
	} catch (e) { /* offline: it's still saved here */ }
}
// (what you'd highlighted before highlights counted: liked, once)
async function likeMarked() {
	if (S.hlLiked || !server()) return;
	try {
		for (const k of new Set(Object.keys(S.hl).map(k => k.slice(k.indexOf(' ') + 1)))) { const m = /^(\S+) (\d+):(\d+)$/.exec(k); if (m) await social.send('like', {b: m[1], c: +m[2], v1: +m[3], v2: +m[3], on: true}) }
		S.hlLiked = 1; persist(); social.cache.clear();
	} catch (e) { /* no connection: next time */ }
}
function burst() {
	const h = document.createElement('div');
	h.className = 'heart-burst'; h.innerHTML = ICON.heart;
	document.body.append(h); setTimeout(() => h.remove(), 850);
}

// ---- An audio Bible: someone reading every chapter (english/bible/audio/en-bsb-souer-gen-deu.slab: the BSB read by Bob
// Souer, Genesis to Deuteronomy), in tnefar, the app's speech codec (/tnefar.wasm makes the sound: utils/tnefar), a chapter
// a file with its read-along timing ("gen 1 en-bsb.times": tools' times.py), so a card's verses are played from their
// first word to their last and each word is marked as it's said. A slab is named for its text and its first and last
// books, so only the one with the chapter is downloaded. It's coded with the general codebook and played through its
// neural decoder, every language's (tnefar/aux/tnefar-codebook.slab, tnefar-decoder.slab) ----
// The same reading in better sound (Opus at 10 kbps: 1.3 KB a second), heard as it downloads; what's on the phone is for where
// there's no connection, or too little. A chapter's a WebM, in 4 second pieces (clusters), its index first (cues), so that a
// verse far in is asked for from where it is.
// Pieces are decoded as they come, each after the one before it (Opus needs its past), as a little file of their own.
// HQ: where they are (Cloudflare R2, the bucket peakslab-audio: en-bsb-souer/gen-1.webm ...), and which readings there are
const HQ = {at: 'https://audio.peakslab.org/', readings: ['en-bsb-souer']};
const readingOf = path => /([^/]+)-[0-9a-z]{3}-[0-9a-z]{3}\.slab$/.exec(path || '')?.[1]; // ("en-bsb-souer")
const startsFile = path => `/${path.replace(/[^/]+$/, '')}${readingOf(path)}-2.starts`; // (a new name when it's made again: phones keep the one they have)
const betterOf = (path, b, c) => { const n = readingOf(path); return !smallSound() && navigator.onLine && HQ.readings.includes(n) ? `${HQ.at}${n}/${b}-${c}` : null };
const SR = 16000, betters = new Map();
function better(url) {
	if (betters.has(url)) return betters.get(url);
	const parts = [], waiting = new Set(); // (parts: [{a, x}]: sound x from sample a, as far as it's here, in order)
	let head = null, cues = null, end = Infinity, job = null, failed = 0, want = 0, kick = () => {}; // (want: what was last asked for, ms)
	const num = (b, p, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p + i]; return v };
	// An EBML element at p: {s: p, id, d: where its data begins, n: how long it is}; null: its beginning isn't all here
	function el(b, p) {
		const il = Math.clz32(b[p]) - 23, sl = Math.clz32(b[p + il]) - 23;
		if (!(p + il + sl <= b.length)) return null;
		let n = b[p + il] & (255 >> sl); for (let i = 1; i < sl; i++) n = n * 256 + b[p + il + i];
		return {s: p, id: num(b, p, il), d: p + il + sl, n};
	}
	function* within(b, p, z) { for (let e; p < z && (e = el(b, p)); p = e.d + e.n) yield e }
	const CLUSTER = 0x1F43B675, CUES = 0x1C53BB6B;
	// The file's beginning: what every little file begins with (head: its kind, a segment of no said length, its tracks) and where
	// each piece is (cues: [[ms, byte]]). Where its first piece begins, or 0 if that isn't here yet
	function top(b) {
		const kind = el(b, 0), seg = kind && el(b, kind.d + kind.n); if (!seg) return 0;
		const h = [b.slice(0, kind.d + kind.n), new Uint8Array([0x18, 0x53, 0x80, 0x67, 1, 255, 255, 255, 255, 255, 255, 255])], cs = [];
		for (const e of within(b, seg.d, b.length)) {
			if (e.id === CLUSTER) { head = h; cues = cs.length ? cs : [[0, e.s]]; return e.s }
			if (e.d + e.n > b.length) return 0;
			if (e.id === 0x1549A966 || e.id === 0x1654AE6B) h.push(b.slice(e.s, e.d + e.n));
			if (e.id === CUES) for (const c of within(b, e.d, e.d + e.n)) {
				let t = 0, o = 0;
				for (const x of within(b, c.d, c.d + c.n)) if (x.id === 0xB3) t = num(b, x.d, x.n); else if (x.id === 0xB7) for (const y of within(b, x.d, x.d + x.n)) if (y.id === 0xF1) o = num(b, y.d, y.n);
				cs.push([t, seg.d + o]);
			}
		}
		return 0;
	}
	const store = (a, x) => { let i = parts.length; while (i && parts[i - 1].a > a) i--; parts.splice(i, 0, {a, x}); wake() };
	const wake = () => { waiting.forEach(f => f()); waiting.clear() };
	// The sound from sample a, n of it, or null if it isn't all here (at its end: what there is)
	function read(a, n) {
		want = a / 16; kick();
		n = Math.min(n, end - a); if (n <= 0) return new Float32Array(0);
		const out = new Float32Array(n); let at = 0;
		for (let i = Math.max(0, parts.findLastIndex(p => p.a <= a)); i < parts.length && at < n; i++) {
			const {a: pa, x} = parts[i], o = a + at - pa; if (o < 0) return null; if (o >= x.length) continue;
			const s = x.subarray(o, o + n - at); out.set(s, at); at += s.length;
		}
		return at === n ? out : null;
	}
	// Downloaded from a byte on (a piece's first, or the file's), a minute (128 KB) at a time, the next when what's heard is within
	// half a minute of it: till its end, or another place is asked for. Nothing's kept but the last few chapters' while the app's open
	async function get(from, ms) {
		const me = job = {ctl: new AbortController(), at: ms}, here = () => job === me;
		try {
			let b = new Uint8Array(0), p = 0, prev = null, inside = from > 0;
			while (here()) {
				const r = await fetch(url + '.webm', {headers: {Range: `bytes=${from}-${from + 131071}`}, signal: me.ctl.signal});
				if (!r.ok) throw new Error(r.status);
				if (r.status !== 206 && from) throw new Error('no ranges');
				let got = 0;
				for (const rd = r.body.getReader(); here();) {
					const x = await rd.read(); if (x.done) break;
					got += x.value.length;
					const n = new Uint8Array(b.length - p + x.value.length); n.set(b.subarray(p)); n.set(x.value, b.length - p); b = n; p = 0;
					if (!inside) { if (!(p = top(b))) continue; inside = true }
					for (let e; here() && (e = el(b, p)) && e.d + e.n <= b.length; p = e.d + e.n) if (e.id === CLUSTER) { const c = b.slice(e.s, e.d + e.n); await piece(c, prev, me); prev = c }
				}
				from += got; if (r.status !== 206 || got < 131072) break; // (the last of it)
				while (here() && me.at > want + 30e3) await new Promise(f => { kick = f });
			}
			if (here() && parts.length) { const l = parts.at(-1); end = l.a + l.x.length }
		} catch (e) { if (here()) { failed = Date.now(); console.warn('Better sound:', e.message) } }
		if (here()) { job = null; wake() }
	}
	const clock = c => { for (const e of within(c, el(c, 0).d, c.length)) if (e.id === 0xE7) return {...e, t: num(c, e.d, e.n)} };
	// One more piece c (after prev): decoded, and kept but for its last 20 ms (the next one's has them better, and begins 40 ms back)
	async function piece(c, prev, me) {
		const {t} = clock(c), t0 = prev ? clock(prev).t : t, a = prev ? t * 16 - 640 : t ? t * 16 + 1600 : 0; // (the first after a jump: not its first 100 ms, still finding its way)
		if (!parts.some(p => Math.abs(p.a - a) < 50)) {
			const both = (prev ? [prev, c] : [c]).map(x => { const y = x.slice(), e = clock(y); for (let k = e.n, w = e.t - t0; k--; w = Math.floor(w / 256)) y[e.d + k] = w % 256; return y }); // (their times: from 0)
			const pcm = (await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, SR).decodeAudioData(await new Blob([...head, ...both]).arrayBuffer())).getChannelData(0);
			// (a WebM's times are in whole ms: laid, by a few samples either way, where it's the same as the end of the one before)
			const l = prev && parts.findLast(p => p.a < a && p.a + p.x.length > a); let shift = me.shift || 0;
			if (l) { const o = l.a + l.x.length - 320; let least = Infinity; for (let d = -40; d <= 40; d++) { let e = 1e-9 * Math.abs(d - shift); for (let i = 0; i < 300; i++) e += Math.abs(l.x[o + i - l.a] - (pcm[o + i - d - t0 * 16] || 0)); if (e < least) { least = e; shift = d } } }
			me.shift = shift;
			store(a + shift, pcm.slice(a - t0 * 16, pcm.length - 320));
		}
		me.at = t;
	}
	// Sample a on its way: what's downloading goes on if it'll soon be there, else it's asked for from the piece before its own
	async function ensure(a) {
		if (read(a, 800) || Date.now() - failed < 3000 || job && !job.ctl) return;
		const t = a / 16;
		if (job && (job.at <= t && t - job.at < 15e3)) return;
		if (t > 15e3 && !cues) { // (its index first)
			const me = job = {};
			try { const r = await fetch(url + '.webm', {headers: {Range: 'bytes=0-8191'}}); if (r.status !== 206 || !top(new Uint8Array(await r.arrayBuffer()))) cues = [[0, 0]] } catch (e) { failed = Date.now() }
			job = null; if (!cues) return wake();
		}
		job?.ctl.abort();
		const i = cues ? Math.max(0, cues.findLastIndex(c => c[0] <= t) - 1) : 0;
		get(head && i ? cues[i][1] : 0, cues?.[i][0] || 0);
	}
	const me = {read, ensure, get end() { return end }, get down() { return Date.now() - failed < 5000 }, more: ms => Promise.race([new Promise(f => waiting.add(f)), wait(ms)])};
	betters.set(url, me); for (const k of betters.keys()) { if (betters.size <= 3) break; betters.delete(k) }
	return me;
}
const bibleAudio = (() => {
	let x = null, ac = null, out = null, job = 0, srcs = [], held = null, marked = [];
	const wasm = () => x ??= (async () => {
		const m = await WebAssembly.compileStreaming(fetch(`/tnefar.wasm?v=${await engine.ts('tnefar.wasm')}`)), imports = {};
		for (const {module, name} of WebAssembly.Module.imports(m)) (imports[module] ??= {})[name] = /exit|abort|assert/.test(name) ? () => { throw new Error('tnefar.wasm: ' + name) } : () => 0;
		const e = (await WebAssembly.instantiate(m, imports)).exports;
		e._initialize?.();
		return e;
	})().catch(err => { x = null; throw err });
	const toWasm = (e, b) => { const p = e.malloc(b.length); if (!p) throw new Error('out of memory'); new Uint8Array(e.memory.buffer, p, b.length).set(b); return p };
	// The slab with book b's chapter c, read in text t (one that hasn't all of its book says so in its description: "Audio Bible, Genesis 1–11: ..."; its language's, named for the text: en-bsb-souer-gen-deu for en-bsb)
	async function slabOf(t, b, c) {
		const lang = t.path.split('/')[0], name = noteKey(t.path), i = CANON.indexOf(b);
		for (const [p, , about] of (await engine.files).dicts) {
			const m = /^([^/]+)\/bible\/audio\/(.+)-([0-9a-z]{3})-([0-9a-z]{3})\.slab$/.exec(p);
			if (m && m[1] === lang && m[2].startsWith(name + '-') && CANON.indexOf(m[3]) <= i && i <= CANON.indexOf(m[4])) {
				const cs = m[3] === m[4] && /^Audio Bible, [^:]*? (\d+)[–-](\d+):/.exec(about);
				if (!cs || c >= +cs[1] && c <= +cs[2]) return p;
			}
		}
		return null;
	}
	// The general voice in the wasm's memory ([where, length]): its codebook, then its neural decoder (every language's,
	// any speaker's): the audio Bibles' and the recordings', for decoding them and (the codebook) encoding a take
	let voice = null;
	const part = async path => { const d = await engine.open(path); return d != null ? (await engine.media(d, ['general']))[0]?.[1] : null };
	const voiceOf = e => voice ??= (async () => {
		const [cb, nd] = await Promise.all([part('tnefar/aux/tnefar-codebook.slab'), part('tnefar/aux/tnefar-decoder.slab').catch(() => null)]);
		if (!cb) throw new Error('no codebook');
		if (!nd) toast('Couldn’t get the audio’s decoder: it’ll sound rough');
		const all = new Uint8Array(4 + cb.length + (nd?.length ?? 0));
		new DataView(all.buffer).setUint32(0, cb.length, true);
		all.set(cb, 4);
		if (nd) all.set(nd, 4 + cb.length);
		return [toWasm(e, all), all.length];
	})().catch(err => { voice = null; throw err });
	// A chapter's timing (as app.js readTimes): for each verse its first word (first[v - 1]), each word's start and
	// end (0: it runs on to the next) in 10 ms frames
	function readTimes(bytes) {
		const first = [], starts = [], ends = [];
		let at = 0, t = 0;
		const num = () => { let n = 0, s = 0, c; do { c = bytes[at++]; n |= (c & 127) << s; s += 7 } while (c > 127); return n };
		while (at < bytes.length) {
			first.push(starts.length);
			for (let n = num(); n--;) { starts.push(t += num() * 2); ends.push(bytes[at] ? 0 : (at++, t + num() * 2)) }
		}
		first.push(starts.length);
		return {first, starts, ends};
	}
	// Every word's start in reading n ("en-bsb-souer"), in one file (english/bible/audio/en-bsb-souer-2.starts: utils/wordstarts.mjs): its
	// timing, whichever sound's heard (so it begins before the slab's here). {"gen-1": () => as readTimes()}; a word ends where the next begins (a verse's
	// last a little before: the next verse begins with a breath of its own)
	const begun = {};
	const startsOf = (path, n) => begun[n] ||= (async () => {
		const res = await fetch(startsFile(path), {signal: AbortSignal.timeout(15e3)}); if (!res.ok) throw new Error(res.status);
		const x = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
		let at = x.indexOf(10) + 1; const books = new TextDecoder().decode(x.subarray(0, at)).trim().split(' '), all = {};
		const num = () => { let n = 0, s = 0, c; do { c = x[at++]; n |= (c & 127) << s; s += 7 } while (c > 127); return n };
		for (let i = 0; i < books.length; i += 2) for (let c = 1; c <= +books[i + 1]; c++) all[`${books[i]}-${c}`] = Array.from({length: num()}, num);
		for (const k in all) { // (read when it's asked for)
			const ns = all[k], from = at; for (let z = ns.reduce((a, n) => a + n, 0); z--;) num();
			all[k] = () => {
				const first = [0], starts = [], ends = []; let t = 0; at = from;
				for (let n of ns) { while (n--) { starts.push(t += num() * 2); ends.push(0) } first.push(starts.length) }
				for (const z of first) if (z && z < starts.length) ends[z - 1] = Math.max(starts[z - 1] + 2, starts[z] - 8);
				return {first, starts, ends};
			};
		}
		return all;
	})().catch(err => { delete begun[n]; throw err });
	const wordEnd = (r, i) => (r.ends[i] || r.starts[i + 1] || r.starts[i] + 100) + 3;
	// A verse's line's words as the timing counts them (whitespace-separated, with a letter or digit): each one's spans
	// (the card's words, which the browser split), or null if they don't come to n
	function wordSpans(line, n) {
		let text = '';
		const pos = [], walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT, {acceptNode: t => t.parentElement.closest('.vn, .tl') ? 2 : 1});
		for (let t; t = walk.nextNode();) { const s = t.parentElement.closest('[data-w]'); if (s && pos.at(-1)?.[1] !== s) pos.push([text.length, s]); text += t.data }
		const toks = [...text.matchAll(/[^\s​]+/g)].filter(m => /[\p{L}\p{N}]/u.test(m[0]));
		if (toks.length !== n) return null;
		const out = toks.map(() => []);
		for (const [at, s] of pos) { const k = toks.findIndex(m => at >= m.index && at < m.index + m[0].length); if (k >= 0) out[k].push(s) }
		return out;
	}
	const unmark = () => { marked.forEach(s => s.classList.remove('said')); marked = [] };
	// The word being heard, marked on the card (or its verse, if the card's words don't count up as the timing's)
	// (lo: a word tapped: it's the one marked until the next begins, never the one before it)
	function follow(me, el, t, r, frame, lo = -1) {
		const lines = new Map();
		let was = -2;
		const go = () => {
			if (me !== job) return;
			const f = frame() + 3; // (30 ms ahead: it's a moment before it's on the screen)
			let a = 0, z = r.starts.length;
			while (a < z) { const m = a + z >> 1; r.starts[m] <= f ? a = m + 1 : z = m }
			let i = a && (!r.ends[a - 1] || f < r.ends[a - 1]) ? a - 1 : -1;
			if (lo >= 0 && f < (r.starts[lo + 1] ?? Infinity)) i = lo;
			if (i !== was) {
				was = i;
				unmark();
				if (i >= 0) {
					let v = 1;
					while (r.first[v] <= i) v++;
					if (!lines.has(v)) { const line = el.querySelector(`.verse[data-v="${v}"] .tr[data-p="${CSS.escape(t.path)}"]`); lines.set(v, line && [line, wordSpans(line, r.first[v] - r.first[v - 1])]) }
					const [line, ws] = lines.get(v) || [];
					marked = ws ? ws[i - r.first[v - 1]] : line ? [line] : [];
					marked.forEach(s => s.classList.add('said'));
				}
			}
			requestAnimationFrame(go);
		};
		requestAnimationFrame(go);
	}
	function stop() {
		++job;
		srcs.forEach(s => { s.onended = null; try { s.stop() } catch (e) { /* not started */ } });
		srcs = [];
		unmark();
	}
	// Sound starts only in a tap on phones: the audio's started there (Listen), the sound comes after
	function unlock() {
		if (!ac) {
			try { navigator.audioSession.type = 'playback' } catch (e) { /* (iOS: heard with the ringer off) */ }
			const AC = window.AudioContext || window.webkitAudioContext;
			try { ac = new AC({sampleRate: 16000, latencyHint: 'playback'}) } catch (e) { ac = new AC({latencyHint: 'playback'}) }
			out = new GainNode(ac); out.connect(ac.destination);
		}
		ac.resume();
	}
	// Card's verses played, from text t's audio Bible (el: the card on the screen); then() at the end. False if there's
	// no recording of them (or no timing, when it's only some of the chapter). from_: from a word on the card ({span, line}:
	// a word tapped), only it ({..., only: true}), or from a frame ({frame}: where it was, at a new speed)
	let now = () => -1; // (the frame being heard)
	// Text t's chapter b c: {path, did, rec (its tnefar), r (its timing, or null)}, or null if it has none; the last few kept
	const chs = new Map();
	function chapterOf(t, b, c) {
		const k = `${t.path} ${b} ${c}`;
		if (!chs.has(k)) {
			chs.set(k, (async () => {
				const path = await slabOf(t, b, c); if (!path) return null;
				const ch = {path};
				ch.small = () => ch.got ||= (async () => {
					const did = await engine.open(path); if (did == null) return null;
					const [rec, tm] = await engine.media(did, [`${b} ${c}`, `${b} ${c} ${noteKey(t.path)}`]);
					return rec?.[1] && /tnefar/i.test(rec[0]) ? {rec: rec[1], r: tm?.[1] ? readTimes(tm[1]) : null} : null;
				})().catch(err => { ch.got = null; throw err });
				// (its timing: the reading's one file, if it has one; else, or if that can't be had, what's in the slab)
				const n = readingOf(path), all = HQ.readings.includes(n) && await startsOf(path, n).catch(() => null);
				ch.r = all?.[`${b}-${c}`]?.(); if (!ch.r) { const s = await ch.small(); if (!s) return null; ch.r = s.r }
				return ch;
			})().catch(err => { chs.delete(k); throw err }));
			for (const x of chs.keys()) { if (chs.size <= 4) break; chs.delete(x) }
		}
		return chs.get(k);
	}
	// The open stream of a chapter (one kept: the next card's verses are likely in it)
	async function streamOf(e, ch, b, c) {
		const key = `${ch.path} ${b} ${c}`;
		if (held?.key !== key) {
			const [vp, vn] = await voiceOf(e);
			if (held?.key === key) return held.h;
			const s = await ch.small(); if (!s) throw new Error('not here');
			if (held?.key === key) return held.h;
			const p = toWasm(e, s.rec), h = e.tnefar_open(p, s.rec.length, vp, vn);
			e.free(p);
			if (h < 0) throw new Error(`can't decode it (${h})`);
			if (held) e.tnefar_close(held.h);
			held = {key, h};
		}
		return held.h;
	}
	// Ready to play card's verses at once (a word tapped there): its chapter open, the neural decoder's window for its
	// first verse done; while nothing's playing
	async function warm(t, card) {
		if (srcs.length || card.kind !== 'passage') return;
		const ch = await chapterOf(t, card.b, card.c).catch(() => null);
		if (!ch?.r || srcs.length) return;
		const at = ch.r.starts[ch.r.first[Math.min(card.v1, ch.r.first.length - 1) - 1]] || 0, url = betterOf(ch.path, card.b, card.c);
		if (url) better(url).ensure(at * 160);
		const e = await wasm(), h = await streamOf(e, ch, card.b, card.c);
		if (!srcs.length) e.tnefar_seek(h, at);
	}
	async function play(t, card, el, then, from_) {
		stop();
		const me = job, {b, c, v1, v2} = card, ch = await chapterOf(t, b, c);
		if (me !== job) return true;
		if (!ch) return false;
		const r = ch.r, n = r ? r.first.length - 1 : 0;
		let from = 0, to = 0, lo = -1;
		if (r) { // (from just before its first word, not into the word before it, to just after its last)
			const a = r.first[Math.min(v1, n + 1) - 1], z = r.first[Math.min(v2, n)] - 1;
			if (a > z) return false;
			from = Math.min(r.starts[a], Math.max(a ? r.ends[a - 1] || r.starts[a] : 0, r.starts[a] - 15));
			to = wordEnd(r, z);
		} else if (v1 > 1 || v2 < versesOf(b, c).at(-1)) return false;
		if (from_?.span) {
			if (!r) return false;
			const v = +from_.line.closest('.verse').dataset.v, ws = wordSpans(from_.line, r.first[v] - r.first[v - 1]), k = ws ? ws.findIndex(x => x.includes(from_.span)) : -1;
			if (k < 0) return false;
			const i = r.first[v - 1] + k;
			// (from up to 120 ms before it, the aligner's starts are often late too, but at most 40 ms back into the word before)
			const pe = i ? Math.min(r.ends[i - 1] || r.starts[i], r.starts[i]) : 0;
			from = Math.max(0, r.starts[i] - 12, pe - 4); lo = i;
			// (on its own: up to 120 ms past its end, the aligner's often early, but never into the next word)
			if (from_.only) { const e = r.ends[i] || r.starts[i + 1] || r.starts[i] + 100, nx = r.starts[i + 1] ?? Infinity; to = nx > e ? Math.min(e + 12, nx) : e }
		} else if (from_?.frame >= 0 && from_.frame >= from && (!to || from_.frame < to)) from = Math.round(from_.frame);
		const rate = S.ttsRate || 1, url = r && betterOf(ch.path, b, c), small = (async () => { const e = await wasm(); return [e, await streamOf(e, ch, b, c)] })();
		let pull;
		if (url) { small.catch(() => {}); pull = bestOf(better(url), small, from, rate, () => me === job);
			if (v2 > n - 3) { const nx = betterOf(await slabOf(t, b, c + 1), b, c + 1); if (nx && chaptersOf(b).includes(c + 1)) better(nx).ensure(0) } } // (the chapter's end: the next one's on its way)
		else { const [e, h] = await small; if (me !== job) return true; e.tnefar_seek(h, from); e.tnefar_speed(h, rate); pull = smallOf(e, h); setMode('small') }
		if (me !== job) return true;
		if (r) follow(me, el, t, r, () => now(), lo);
		// (a word on its own: it stays marked a moment after it's said)
		await run(me, pull, from, to ? Math.round((to - from) * 160 / rate) : Infinity, rate, () => { if (from_?.only) { const j = ++job; srcs = []; setTimeout(() => { if (j === job) unmark() }, 900) } else stop(); then() }, from_?.begun);
		return true;
	}
	// What's heard comes from a pull: asked for the next of it (ahead(): how many seconds are ready to be heard yet), samples; null at its end
	const smallOf = (e, h) => () => { const k = e.tnefar_run(h, 16); return k > 0 ? new Float32Array(e.memory.buffer, e.tnefar_pcm(h), k).slice() : null };
	// The better sound B from frame from, as it comes; the small one (small: its decoder and stream, on their way) from the same place
	// if it doesn't: 1.2 s of it not here in 1.2 s (at once, if it's just run dry), or under .4 s ahead
	let dry = 0, mode = '', onmode = () => {};
	const setMode = m => { if (m !== mode) { mode = m; onmode() } };
	function bestOf(B, small, from, rate, live) {
		let at = from * 160, lo = null, made = 0, tail = null, sm = null;
		const t0 = performance.now(), H = 240, SEEK = 120;
		small.then(x => { sm = x }, () => { sm = false });
		// 200 ms of it (at a speed: windows of 30 ms laid over each other where they fit best, so its pitch stays)
		function next() {
			if (rate === 1) { const x = B.read(at, 3200); if (x) at += x.length; return x }
			const hops = 13, from_ = Math.max(0, Math.floor(at) - SEEK), x = B.read(from_, Math.ceil(hops * H * rate) + 2 * (SEEK + 2 * H)); if (!x) return null;
			const out = new Float32Array(hops * H); let n = 0;
			for (let i = 0; i < hops; i++) {
				const o = Math.floor(at) - from_; if (o + 2 * H > x.length) break;
				let best = o, top = -Infinity;
				if (tail) for (let d = Math.max(0, o - SEEK); d <= Math.min(o + SEEK, x.length - 2 * H); d += 2) { let c = 0, q = 1e-6; for (let j = 0; j < H; j += 2) { c += tail[j] * x[d + j]; q += x[d + j] * x[d + j] } c /= Math.sqrt(q); if (c > top) { top = c; best = d } }
				for (let j = 0; j < H; j++) { const w = tail ? j / H : 1; out[n + j] = x[best + j] * w + (tail ? tail[j] * (1 - w) : 0) }
				tail = x.slice(best + H, best + 2 * H); n += H; at += H * rate;
			}
			return out.subarray(0, n);
		}
		return async ahead => {
			for (let first = !made; live();) {
				if (lo) return lo();
				const x = first && !B.read(Math.floor(at), Math.round(19200 * rate)) ? null : next(); if (x) { if (!x.length) return null; made += x.length; setMode('best'); return x }
				B.ensure(Math.floor(at));
				if (sm && (first ? performance.now() - t0 > (B.down || Date.now() - dry < 20e3 ? 0 : 1200) : ahead() < .4)) {
					const [e, h] = sm; e.tnefar_seek(h, Math.round(from + made * rate / 160)); e.tnefar_speed(h, rate); lo = smallOf(e, h); dry = Date.now(); setMode('small');
					const y = lo(); if (y) for (let i = 0; i < 160 && i < y.length; i++) y[i] *= i / 160; return y;
				}
				if (sm === false && performance.now() - t0 > 20e3 && ahead() <= 0) throw new Error('are you offline?');
				await B.more(100);
			}
			return null;
		};
	}
	// That heard, from frame from, left samples of it at most; then ended()
	async function run(me, pull, from, left, rate, ended, begun) {
		unlock(); out.gain.value = 1;
		let at = 0, first = null;
		now = () => me !== job || first == null ? -1 : from + Math.max(0, ac.currentTime - (ac.outputLatency || 0) - first) * 100 * rate;
		for (let pcm; left > 0 && me === job && (pcm = await pull(() => at - ac.currentTime)) && me === job;) {
			if (pcm.length > left) pcm = pcm.slice(0, left);
			left -= pcm.length;
			if (!left) for (let i = 0, m = Math.min(480, pcm.length); i < m; i++) pcm[pcm.length - 1 - i] *= i / m; // (30 ms: no click)
			const buf = ac.createBuffer(1, pcm.length, 16000), s = ac.createBufferSource();
			buf.copyToChannel(pcm, 0);
			s.buffer = buf;
			s.connect(out);
			const late = Math.max(at, ac.currentTime + .05); // (behind: from now, and the words with it)
			if (first == null) begun?.();
			first = first == null ? late : first + late - at;
			s.start(late);
			at = late + buf.duration;
			srcs.push(s);
			while (me === job && at - ac.currentTime > 5) await wait(300); // (made a few seconds ahead of what's heard)
			await wait(0);
		}
		if (me !== job) return;
		const last = srcs.at(-1);
		if (last) last.onended = () => { if (me === job) ended() }; else ended();
	}
	// A recording's tnefar, in the general voice (frame: from there on)
	async function clip(bytes, then, {rate, frame = 0, begun}) {
		stop();
		const me = job, e = await wasm(), [vp, vn] = await voiceOf(e);
		if (me !== job) return;
		const p = toWasm(e, bytes), h = e.tnefar_open(p, bytes.length, vp, vn);
		e.free(p);
		if (h < 0) throw new Error(`can’t decode it (${h})`);
		try { if (frame > 0) e.tnefar_seek(h, Math.round(frame)); e.tnefar_speed(h, rate); await run(me, smallOf(e, h), Math.max(0, frame), Infinity, rate, () => { stop(); then() }, begun) }
		finally { e.tnefar_close(h) }
	}
	// The decoder and its voice here before they're needed; how loud (as you walk away from the cassette player)
	const ready = async () => { await voiceOf(await wasm()) }, volume = v => { if (out) out.gain.value = v };
	// A take (any audio the browser reads) as a .tnefar Blob at 1000 bps: 16 kHz, its speech brought to about -16 dBFS
	// (its loudest tenth of 10 ms frames; peaks under -1 dBFS), then the wasm's encoder
	async function encode(blob) {
		const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
		const ab = await new OAC(1, 1, 16000).decodeAudioData(await blob.arrayBuffer()), x = Float32Array.from(ab.getChannelData(0));
		const db = [];
		let peak = 1e-6;
		for (let i = 0; i + 160 <= x.length; i += 160) { let s = 0; for (let j = i; j < i + 160; j++) { s += x[j] * x[j]; peak = Math.max(peak, Math.abs(x[j])) } db.push(10 * Math.log10(s / 160 + 1e-12)) }
		db.sort((a, b) => a - b);
		const loud = db[Math.floor(db.length * .9)] ?? -16, g = Math.min(10 ** ((-16 - loud) / 20), .89 / peak, 30);
		for (let i = 0; i < x.length; i++) x[i] *= g;
		const e = await wasm(), [vp, vn] = await voiceOf(e), h = e.tnefar_enc_open();
		if (h < 0) throw new Error('can’t start the encoder');
		try {
			for (let i = 0; i < x.length; i += 16000) { const c = x.subarray(i, i + 16000), p = e.malloc(c.length * 4); new Float32Array(e.memory.buffer, p, c.length).set(c); e.tnefar_enc_push(h, p, c.length); e.free(p); await wait(0) }
			const n = e.tnefar_enc_finish(h, vp, vn, 1000);
			if (n < 0) throw new Error(`couldn’t encode it (${n})`);
			return new Blob([new Uint8Array(e.memory.buffer, e.tnefar_enc_out(h), n).slice()], {type: TNEFAR_TYPE});
		} finally { e.tnefar_enc_close(h) }
	}
	// Text t's audio Bible for book b's chapter c: {path, name} (who reads it, from its description: "... read by Bob Souer (...")
	async function of(t, b, c) {
		if (t.full) t = t.base; // (an open translation that began as another: its)
		const path = await slabOf(t, b, c);
		if (!path) return null;
		const d = (await engine.files).dicts.find(d => d[0] === path), m = /read by ([^(<,.;:]+)/i.exec(stripTags(d?.[2] || ''));
		return {path, name: m ? m[1].trim() : 'Audio Bible'};
	}
	return {play, clip, stop, unlock, of, encode, ready, volume, warm, frame: () => now(), get best() { return mode === 'best' }, set onmode(f) { onmode = f }};
})();

// ---- Whose voice Listen plays: an order (Settings, or holding Listen), and a voice you picked, kept to where it reads ----
const LISTEN_BY = {
	friends: ['👥', 'Friends first', 'Yours and your friends’ recordings, then the audio Bible, then everyone else’s'],
	complete: ['📖', 'Most complete', 'The audio Bible (one reader all the way through), then recordings'],
	anyone: ['🎙', 'Anyone’s recordings', 'Yours, your friends’, then the newest of anyone’s; then the audio Bible'],
	phone: ['📱', 'The phone’s voice', 'Always the speech your phone has'],
};
const listenBy = () => LISTEN_BY[S.listenBy] ? S.listenBy : 'friends';
// A passage's voices, in the order they're tried: [{key, kind (rec, bible, phone), label, rec}]
async function voicesOf(c, t) {
	const [rs, bible] = await Promise.all([recordingsOf(c, t.path).catch(() => []), bibleAudio.of(t, c.b, c.c).catch(() => null)]);
	const R = r => ({key: 'r:' + r.id, kind: 'rec', rec: r, who: r.mine ? '' : r.name || 'Anonymous', label: r.mine ? 'You' : (r.name || 'Anonymous') + (r.friend ? ' · friend' : '')});
	const mine = rs.filter(r => r.mine).map(R), fr = rs.filter(r => !r.mine && r.friend).map(R), oth = rs.filter(r => !r.mine && !r.friend).map(R);
	const B = bible ? [{key: 'bible', kind: 'bible', label: bible.name, who: 'bible'}] : [], P = [{key: 'phone', kind: 'phone', label: 'The phone’s voice', who: 'phone'}];
	const order = {friends: [...mine, ...fr, ...B, ...oth, ...P], complete: [...B, ...mine, ...fr, ...oth, ...P], anyone: [...mine, ...fr, ...oth, ...B, ...P], phone: P}[listenBy()];
	const all = [...mine, ...fr, ...oth, ...B, ...P];
	// (the voice you picked first, where it has this passage: a person by their name, the audio Bible, the phone)
	const pick = c.voice ? all.find(v => v.key === c.voice) : S.voice != null ? all.find(v => v.who === S.voice) : null;
	return {all, order: pick ? [pick, ...order.filter(v => v !== pick)] : order};
}
// Passage c heard once, away from its card (the palace's walls), in the first of its voices that plays; false if none does
async function playPassage(c, a, begun, live) {
	const t = activeTexts().find(t => t.books.has(c.b));
	if (!t) return false;
	for (const v of (await voicesOf(c, t)).order) {
		if (!live()) return false;
		try {
			if (v.kind === 'rec') { const x = await soundOf(v.rec.audio); if (!live()) return false; await new Promise((ok, no) => { a.onerror = no; playSound(x, a, ok, {begun}).catch(no) }); return true }
			if (v.kind === 'bible') { if (await new Promise((ok, no) => bibleAudio.play(t, c, document.createElement('div'), () => ok(true), {begun}).then(did => did || ok(false), no))) return true; continue }
			const ch = await t.chapter(c.b, c.c), s = spoken(versesOf(c.b, c.c).filter(v => v >= c.v1 && v <= c.v2).map(v => verseIn(t, ch, c.b, c.c, v)?.text || '').join(' '));
			if (live() && window.speechSynthesis) { await speech.aloud(t, c, 'p', s, begun); return true }
		} catch (e) { console.warn('Its voice:', e) }
	}
	return false;
}
// Holding Listen: its options (speed, repeat, stop after, a sleep timer), the order, and this passage's voices (one
// tapped plays now, and is kept to on the cards after)
const RATES = [.6, .8, 1, 1.2, 1.5, 2], SLEEP = [5, 15, 30, 60], sleepMin = () => SLEEP.includes(S.sleep) ? S.sleep : 30; // (the sleep timer, minutes: there always is one)
async function openListen(card) {
	const s = sheet('Listening', '<div class="empty">Loading…</div>'), body = s.querySelector('.sheet-body');
	const chip = (cls, v, on, l) => `<button class="chip ${cls}${on ? ' on' : ''}" data-v="${v}">${l}</button>`;
	const draw = async () => {
		const t = primary(card.b);
		const {all, order} = await voicesOf(card, t), left = speech.sleepAt ? Math.max(1, Math.round((speech.sleepAt - Date.now()) / 6e4)) : 0;
		body.innerHTML = `<div class="set"><h4>Speed</h4>
			<div class="chips">${RATES.map(r => chip('l-rate', r, r === (S.ttsRate || 1), r + '×')).join('')}</div>
			<h4>Sound quality</h4><div class="chips">${chip('l-q', '', !S.small, 'Best the connection allows')}${chip('l-q', '1', S.small, 'Always small (saves data)')}</div>
			<h4>When it’s read</h4>
			<div class="chips">${chip('l-end', 'next', !S.loop && !S.listenStop, '⏭ On to the next')}${chip('l-end', 'loop', S.loop, '🔁 Repeat this')}${chip('l-end', 'stop', !S.loop && S.listenStop, '⏹ Stop')}</div>
			<h4>Sleep timer${left ? ` · stops in ${left} min` : ''}</h4>
			<div class="chips">${SLEEP.map(m => chip('l-sleep', m, m === sleepMin(), m + ' min')).join('')}</div>
			<p class="legend">Tap a word to hear it; while it reads, to go on from there (not in a recording).</p>
			<p class="legend">The phone’s voice: Khmer needs a Khmer voice (on Android: Settings → Text-to-speech → Google → install Khmer).</p>
			<h4>Play first</h4>
			${Object.entries(LISTEN_BY).map(([k, [ic, l, d]]) => `<button class="lby${k === listenBy() ? ' on' : ''}" data-k="${k}"><span>${ic}</span><b>${l}</b><small>${d}</small></button>`).join('')}
			<h4>This passage (${esc(label(t.path))})</h4>
			${all.map(v => `<button class="lvoice${v === order[0] ? ' on' : ''}" data-k="${esc(v.key)}"><span>${v.kind === 'rec' ? '🎙' : v.kind === 'bible' ? '📖' : '📱'}</span><b>${esc(v.label)}</b>${v.kind === 'rec' && v.rec.dur ? `<small>${v.rec.dur}s</small>` : ''}</button>`).join('')}
			${S.voice != null ? `<p class="legend">Keeping to ${esc(S.voice === 'bible' ? 'the audio Bible' : S.voice === 'phone' ? 'the phone’s voice' : S.voice || 'your recordings')} where there’s one · <a href="#" class="unpick">stop</a></p>` : '<p class="legend">Tap a voice to hear it; it’s kept to on the next cards, where it has them.</p>'}</div>`;
		body.querySelectorAll('.l-rate').forEach(b => b.onclick = () => { S.ttsRate = +b.dataset.v; persist(); speech.rate(); draw() });
		body.querySelectorAll('.l-q').forEach(b => b.onclick = () => { S.small = !!b.dataset.v; persist(); speech.rate(); draw() });
		body.querySelectorAll('.l-end').forEach(b => b.onclick = () => { S.loop = b.dataset.v === 'loop'; S.listenStop = b.dataset.v === 'stop'; persist(); draw() });
		body.querySelectorAll('.l-sleep').forEach(b => b.onclick = () => { const m = +b.dataset.v; speech.sleep(m); toast(`Stops in ${m} minutes`); if (!speech.on) speech.toggle(); draw() });
		body.querySelectorAll('.lby').forEach(b => b.onclick = () => { S.listenBy = b.dataset.k; S.voice = null; persist(); draw(); if (speech.on) speech.say(current) });
		body.querySelectorAll('.lvoice').forEach(b => b.onclick = () => {
			const v = all.find(v => v.key === b.dataset.k);
			S.voice = v.who; persist(); card.voice = v.key;
			s.close();
			speech.on ? speech.say(card) : speech.toggle();
		});
		body.querySelector('.unpick')?.addEventListener('click', e => { e.preventDefault(); S.voice = null; card.voice = null; persist(); draw() });
	};
	draw();
}

// ---- Listening: the verse read aloud (the speech the phone has), then on to the next by itself ----
// In your first translation; its language from its file's name
// (km-ulb: Khmer). Long verses in sentences (some speech stops after a while otherwise). The screen
// stays on while it reads. It reads on for half an hour at most, then asks if you're still there: what it reads
// counts as read, so someone has to be listening.
const ALONE = 3 * 60e3; // (ALONE: listening so long with nothing touched, what's read counts less: purse())
const speech = (() => {
	const syn = window.speechSynthesis, rec = new Audio();
	let on = false, stopped = 0, card = null, recX = null, lock = null, voices = [], who = '', kind = '', begun = 0, touched = Date.now(), idled = '', toldNoVoice = false; // (who: whose voice is playing, under Listen; kind: rec, bible, phone)
	for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { touched = Date.now() }, {capture: true, passive: true});
	const loadVoices = () => { voices = syn?.getVoices() || [] };
	loadVoices(); syn?.addEventListener?.('voiceschanged', loadVoices);
	const lang = p => p.split('/').pop().split('-')[0];
	bibleAudio.onmode = () => on && button();
	const voice = l => voices.find(v => v.lang.toLowerCase().replace('_', '-').startsWith(l + '-') && v.localService) || voices.find(v => v.lang.toLowerCase().replace('_', '-').split('-')[0] === l);
	// The headphones' buttons (and the lock screen's): play and pause, the next verse, the one before. They go to a page only
	// while it has a sound of its own, over 5 seconds long: the phone's voice and Web Audio aren't one, so silence plays under them
	const ms = navigator.mediaSession, under = new Audio();
	function hold() {
		if (!ms) return;
		if (!under.src) {
			under.src = silence(32e4, true); under.loop = true;
			const inPalace = () => document.querySelector('#palace');
			for (const [k, f] of Object.entries({
				play() { if (on || inPalace()) return; const b = document.querySelector('.sheet .resume'); b ? b.click() : current?.kind === 'passage' && speech.toggle() },
				pause() { if (on) stop(); else { player.stop(); if (inPalace()) Palace.quiet() } },
				nexttrack() { if (!inPalace()) go('up') }, previoustrack() { if (!inPalace()) goBack() },
			})) try { ms.setActionHandler(k, () => { touched = Date.now(); f() }) } catch (e) { /* (not one it knows) */ }
		}
		under.play().catch(() => {});
	}
	function button() {
		if (ms && under.src) {
			ms.playbackState = on ? 'playing' : 'paused';
			if (on && card?.kind === 'passage') ms.metadata = new MediaMetadata({title: `${bookName(card.b)} ${refText(card.b, card.c, card.v1, card.v2)}`, artist: who || label(primary(card.b).path), album: 'PeakSlab Swipe', artwork: [{src: '/peak512x512.png', sizes: '512x512', type: 'image/png'}]});
		}
		const b = deck.querySelector('.card:last-child .tts');
		if (b) { b.classList.toggle('on', on); b.innerHTML = (on ? ICON.pause : ICON.play) + `<span>${on ? 'Pause' : 'Listen'}</span>` + (on && who ? `<small class="nb">${kind === 'bible' && bibleAudio.best ? 'HQ · ' : ''}${esc(who)}</small>` : '') }
	}
	// Its voices in the order you chose (voicesOf: recordings, the audio Bible, the phone's speech), the first that plays
	// (fromWord: a word on the card tapped while the phone's voice read it: from it on, in the phone's voice)
	async function say(c, fromWord) {
		card = c; who = ''; kind = '';
		syn?.cancel(); rec.pause(); bibleAudio.stop(); button();
		if (!on || c?.kind !== 'passage') return;
		const t = primary(c.b), ch = await t.chapter(c.b, c.c);
		const {order} = await voicesOf(c, t);
		if (card !== c || !on) return;
		const next = nextOf(c), el = deck.querySelector('.card:last-child');
		for (const v of fromWord ? [] : order) {
			if (card !== c || !on) return;
			if (v.kind === 'rec') {
				who = v.label; kind = 'rec'; button();
				try { const x = await soundOf(v.rec.audio); if (card === c && on) await playSound(recX = x, rec, next, {rate: S.ttsRate || 1}) } catch (e) { toast('Couldn’t play the recording: ' + e.message); stop() }
				return;
			}
			if (v.kind === 'bible') {
				try { if (await bibleAudio.play(t, c, el, next, {begun() { if (card === c) { who = v.label; kind = 'bible'; button() } }})) return } catch (e) { console.warn(e); toast('Couldn’t play the audio Bible: ' + e.message) }
				continue;
			}
			break; // (the phone's)
		}
		if (card !== c || !on) return;
		who = ''; kind = 'phone'; button();
		if (!syn) { toast('This browser can’t read aloud'); return stop() }
		let text = spoken(versesOf(c.b, c.c).filter(v => v >= c.v1 && v <= c.v2).map(v => verseIn(t, ch, c.b, c.c, v)?.text || '').join(' '));
		if (fromWord) { // (its verse from the word, then the verses after it)
			const line = fromWord.closest('.tr'), vw = +line.closest('.verse').dataset.v, rg = document.createRange();
			rg.setStartBefore(fromWord); rg.setEndAfter(line.lastChild);
			text = spoken(rg.toString() + ' ' + versesOf(c.b, c.c).filter(v => v > vw && v <= c.v2).map(v => verseIn(t, ch, c.b, c.c, v)?.text || '').join(' '));
		}
		const l = lang(t.path), v = voice(l);
		if (!v && voices.length) toast(`This phone has no voice for ${label(t.path)}: trying anyway`);
		const parts = text.match(/[^.!?។៕;:]+[.!?។៕;:]*\s*/g) || [text || ' '];
		parts.forEach((p, i) => {
			const u = new SpeechSynthesisUtterance(p);
			u.lang = v?.lang || l; if (v) u.voice = v;
			u.rate = S.ttsRate || 1;
			if (i === parts.length - 1) u.onend = next;
			u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') { toast("Couldn't read it aloud: " + e.error); stop() } };
			syn.speak(u);
		});
	}
	// The sleep timer's up: paused at the next passage, till you say you're there
	function still() {
		if (on) return;
		const s = sheet('Still listening?', `<div class="empty">It pauses after ${sleepMin()} minutes.</div><div class="row" style="justify-content:center"><button class="btn resume">Resume</button></div>`);
		s.querySelector('.resume').onclick = () => { s.close(); if (!on) speech.toggle() };
	}
	// At the end of card c's: again (Repeat), stop (Stop after this), or on to the next card
	const nextOf = c => () => {
		if (!on || card !== c || current !== c) return;
		stock(c.b, c.c, c.v1, c.v2, {rec: 'r', bible: 'b'}[kind] || 'p'); persist(); // (heard)
		idled = Date.now() - touched > ALONE ? `${c.b} ${c.c} ${c.v1}` : '';
		const over = Date.now() - begun >= sleepMin() * 6e4; // (looked at as each passage ends: the phone may be asleep, and its timers late)
		if (over) { stop(); setTimeout(still, 700) }
		if (S.loop) return setTimeout(() => { if (on && card === c && current === c) say(c) }, 600);
		if (S.listenStop) return stop();
		setTimeout(() => { if ((on || over) && current === c && !busy && !document.querySelector('.sheet-bg')) go('up') }, 350);
	};
	function stop() { if (!on) return; on = false; stopped = Date.now(); syn?.cancel(); rec.pause(); under.pause(); bibleAudio.stop(); lock?.release?.().catch(() => {}); lock = null; button() }
	return {
		get on() { return on },
		get held() { return on || Date.now() - stopped < 30 * 60e3 }, // (the headphones' buttons are its own)
		idle: (b, c, v1) => on && idled === `${b} ${c} ${v1}`, // (that passage: only listened to)
		get sleepAt() { return on ? begun + sleepMin() * 6e4 : 0 },
		sleep(min) { S.sleep = min; persist(); begun = Date.now() }, // (min minutes from now, and whenever it's begun again)
		// The speed changed: what's playing goes on at it (the audio Bible from where it was; the phone's from the start)
		rate() {
			if (!on) return;
			if (kind === 'rec' && recX?.tn) playSound(recX, rec, nextOf(card), {rate: S.ttsRate || 1, frame: bibleAudio.frame()}).catch(e => console.warn(e));
			else if (kind === 'rec') rec.playbackRate = S.ttsRate || 1;
			else if (kind === 'bible') { const f = bibleAudio.frame(), c = card, t = primary(c.b); bibleAudio.play(t, c, deck.querySelector('.card:last-child'), nextOf(c), {frame: f}).catch(e => console.warn(e)) }
			else say(card);
		},
		// A word tapped (span, in its line). Listening: from it on (the audio Bible, or the phone's voice; a recording has
		// no timing to go by). Paused: only it, from the audio Bible, else in the phone's voice
		async word(span) {
			const line = span.closest('.tr'), c = current;
			if (!line || c?.kind !== 'passage') return false;
			const t = primary(c.b), el = deck.querySelector('.card:last-child'), ours = line.dataset.p === t.path;
			if (on) {
				if (card !== c || !ours) return false;
				if (kind === 'bible') return bibleAudio.play(t, c, el, nextOf(c), {span, line});
				if (kind === 'phone') { say(c, span); return true }
				return false;
			}
			player.stop(); rec.pause();
			if (ours && await bibleAudio.play(t, c, el, () => {}, {span, line, only: true})) return true;
			if (!syn) return false;
			const l = lang(line.dataset.p), v = voice(l), u = new SpeechSynthesisUtterance(spoken(span.textContent));
			u.lang = v?.lang || l; if (v) u.voice = v;
			u.rate = S.ttsRate || 1;
			syn.cancel(); syn.speak(u);
			if (!v && voices.length && !toldNoVoice) { toldNoVoice = true; toast(`This phone has no voice for ${label(line.dataset.p)}: trying anyway`) }
			return true;
		},
		async toggle() {
			if (on) return stop();
			player.stop();
			bibleAudio.unlock(); bless(rec); hold(); // (in the tap: phones play sound only from one)
			on = true; begun = Date.now(); button();
			try { lock = await navigator.wakeLock?.request('screen') } catch (e) { /* not here */ }
			say(current);
		},
		say: c => { if (on) say(c) }, stop,
		// Verses c of text t (s: as the phone would say them) in a voice (b: the audio Bible's, p: the phone's), for the palace's pet; begun(): it's heard. Done at its end
		async aloud(t, c, k, s, begun) {
			if (on) return;
			if (k === 'b') { begun(); return new Promise((ok, no) => bibleAudio.play(t, c, document.createElement('div'), ok).then(did => did || setTimeout(ok, 2500), no)) }
			if (!syn) return begun();
			const l = lang(t.path), v = voice(l), u = new SpeechSynthesisUtterance(s); u.lang = v?.lang || l; if (v) u.voice = v; u.rate = S.ttsRate || 1;
			syn.cancel(); syn.speak(u); begun();
			return new Promise(ok => { u.onend = u.onerror = ok; setTimeout(ok, 4000 + s.length * 150) });
		},
		quiet() { if (!on) { syn?.cancel(); bibleAudio.stop() } },
	};
})();
document.addEventListener('visibilitychange', () => { if (!document.hidden && speech.on) navigator.wakeLock?.request('screen').catch(() => {}) });

// ---- Comments: people's, then the commentaries' (each a comment, its other paragraphs replies) ----
// A commentary's notes in paragraphs: [{ref, html}]; a heading goes with what follows it
function paragraphs(notes) {
	const out = [];
	for (const n of notes) {
		const box = document.createElement('div');
		box.innerHTML = clean(n.html);
		let head = '', inline = '';
		const push = h => { h = h.trim(); if (stripTags(h).trim()) { for (const part of h.split(/(?:<br\s*\/?>\s*){2,}/i)) if (stripTags(part).trim()) out.push({ref: n.ref, html: head + part}); head = '' } };
		for (const node of [...box.childNodes]) {
			if (node.nodeType === 1 && /^H\d$/.test(node.tagName)) { push(inline); inline = ''; head += `<h4>${node.innerHTML}</h4>` }
			else if (node.nodeType === 1 && /^(P|DIV|UL|OL|BLOCKQUOTE|TABLE)$/.test(node.tagName)) { push(inline); inline = ''; push(node.outerHTML) }
			else inline += node.nodeType === 1 ? node.outerHTML : esc(node.textContent);
		}
		push(inline);
		if (head) out.push({ref: n.ref, html: head});
	}
	// A paragraph that's only a reference (a verse range, "Verses 1-2", "by ...") goes with the one after it
	const bare = h => { const t = stripTags(h).replace(/\s+/g, ' ').trim(); return t.length < 28 || /^(verses?|vv?\.|ch(apter)?\.?|ខ)?\s*[\d០-៩:.,\-–—\s]+$/i.test(t) };
	for (let i = out.length - 2; i >= 0; i--) if (bare(out[i].html)) { out[i + 1].html = out[i].html + ' ' + out[i + 1].html; out[i + 1].ref = out[i].ref; out.splice(i, 1) }
	return out;
}
async function openComments(card) {
	if (card?.kind !== 'passage') return;
	learn(card, 'comments');
	const name = `${esc(bookName(card.b))} ${refText(card.b, card.c, card.v1, card.v2)}`;
	const hint = `Add a comment${myName() ? ` as ${esc(myName())}` : ''}…`;
	const trs = activeTexts().filter(t => t.books.has(card.b));
	let ctr = sentKey(primary(card.b).path); // (the translation your comment's about)
	const foot = `<div class="trp-row"><span>About</span>${trs.map(t => `<button class="chip ctr" data-t="${sentKey(t.path)}">${esc(label(t.path))}</button>`).join('')}<span class="mdrow"></span><button class="chip who-sees" title="Who sees your comment"></button></div><div class="compose"><button class="mic" title="Speak a comment">${ICON.mic}</button><span class="take"></span><textarea maxlength="4000" placeholder="${hint}" rows="1"></textarea><button class="post">Post</button></div>`;
	let take = null, cancel = null, only = false;
	const s = sheet(name, '<div class="empty">Loading…</div>', {tabs: '<div class="sheet-tabs"><button class="on">Comments</button><button>Cross references</button></div>', foot: `<div class="sheet-body" hidden></div>${foot}`, onclose: () => cancel?.()});
	// (its two sides: what's been said, with the box to write in; and the cross references, there once they're looked at)
	const [said, refs] = s.querySelectorAll('.sheet-body'), tabs = s.querySelectorAll('.sheet-tabs button');
	tabs.forEach((t, i) => t.onclick = () => {
		tabs.forEach(x => x.classList.toggle('on', x === t));
		said.hidden = !!i; refs.hidden = !i; s.querySelectorAll('.trp-row, .compose').forEach(x => x.hidden = !!i);
		if (i && !refs.firstChild) refsIn(refs, s, card);
	});
	const body = s.querySelector('.sheet-body'), ta = s.querySelector('textarea'), btn = s.querySelector('.post'), tk = s.querySelector('.take');
	mdBar(ta, s.querySelector('.mdrow'));
	// A spoken comment: the take, to hear or drop, posted with the words (if any)
	const setTake = t => {
		take = t; ta.placeholder = t ? 'Add words too, or just post it' : hint; sees.hidden = !!t; // (a spoken one: for everyone)
		tk.innerHTML = t ? `${audBtn(t.url, t.dur)}<button class="drop" title="Drop it">×</button>` : '';
		bindAud(tk);
		tk.querySelector('.drop')?.addEventListener('click', () => setTake(null));
	};
	const sees = s.querySelector('.who-sees'), setOnly = x => { only = x; sees.textContent = x ? '🔒 Only me' : '👥 Everyone'; sees.classList.toggle('on', x); ta.placeholder = x ? 'A note only you see…' : hint; btn.textContent = x ? 'Save' : 'Post'; s.querySelector('.mic').hidden = x };
	sees.onclick = () => setOnly(!only);
	setOnly(false);
	ta.onfocus = async () => { if (only || S.auth || !(await social.config()).google) return; ta.blur(); if (await signIn()) ta.focus() };
	const pick = () => s.querySelectorAll('.ctr').forEach(c => c.classList.toggle('on', c.dataset.t === ctr));
	s.querySelectorAll('.ctr').forEach(c => c.onclick = () => { ctr = c.dataset.t; pick() });
	pick();
	cancel = recButton(s.querySelector('.mic'), t => { ta.placeholder = `Recording ${t}… tap ■ to stop` }, setTake);
	const draw = async (fresh, reopen) => {
		if (fresh) await social.chapter(card.b, card.c, true);
		const [x, ns] = await Promise.all([social.of(card), notesFor(card)]);
		const banner = !social.shared() ? '<div class="banner">People’s comments stay on this device until the app has a comments server (Settings → Comments server).</div>'
			: x.offline ? "<div class=\"banner\">Can't reach the comments server right now.</div>" : '';
		const person = m => `
			<div class="comment"><div class="av" style="background:hsl(${hue(m.name)} 55% 48%)">${esc((m.name || '?')[0].toUpperCase())}</div>
			<div class="c-main"><div class="c-name">${esc(m.name || 'Anonymous')}<span class="c-tr">${esc((m.tr || '').toUpperCase())}</span><small>${m.topic ? '<span>On the translation</span> · ' : ''}${m.v1 !== card.v1 || m.v2 !== card.v2 ? `${m.v1}${m.v2 > m.v1 ? '–' + m.v2 : ''} · ` : ''}${ago(m.ts)}${m.edited ? ' · <span>edited</span>' : ''}${m.only ? ' · <span>🔒 only you</span>' : ''}</small></div>${m.audio ? `<div>${audBtn(m.audio, m.dur)}</div>` : ''}${m.text ? `${mdText(m.text)}` : ''}${replyBtn('c' + m.id, m)}${acts('comment', m)}${m.mine && !m.audio && !m.replies.length ? ` <button class="c-act" data-sees="${esc(m.id)}">${m.only ? 'Post it for everyone' : 'Make it private'}</button>` : ''}</div>
			<button${m.only ? ' hidden' : ''} class="c-like${m.liked ? ' on' : ''}" data-id="${esc(m.id)}">${ICON.heart}${m.likes || ''}</button></div>${threadHtml('c' + m.id, m.replies)}`;
		const book = (n, i) => {
			const ps = paragraphs(n.notes), av = `<div class="av book" style="background:hsl(${hue(n.name)} 45% 40%)">${esc(n.name.replace(/[^\p{L}]/gu, '')[0] || '?')}</div>`;
			const who = (p, prev) => `<div class="c-name">${esc(n.name)}<span class="ok" title="Commentary">✓</span><small>${p.ref !== prev ? esc(p.ref) : ''}</small></div>`;
			const like = k => { if (isMine(n.path)) return ''; const id = `${noteKey(n.path)}:${card.b}.${card.c}.${card.v1}:${k}`, l = x.notes?.[id]; return `<button class="c-like" data-note="${esc(id)}"${l?.mine ? ' data-on="1"' : ''}>${ICON.heart}${l?.n || ''}</button>` };
			return `<div class="comment">${av}<div class="c-main">${who(ps[0] || {}, '')}<div class="c-text">${ps[0]?.html || ''}</div>
				${ps.length > 1 ? `<button class="replies-btn" data-i="${i}">View ${ps.length - 1} more repl${ps.length === 2 ? 'y' : 'ies'}</button><div class="replies" data-i="${i}" hidden>${ps.slice(1).map((p, k) => `<div class="comment">${av}<div class="c-main">${who(p, ps[k].ref)}<div class="c-text">${p.html}</div></div>${like(k + 1)}</div>`).join('')}</div>` : ''}
			</div>${like(0)}</div>`;
		};
		// Each language you read: its comments, then its commentaries
		const ab = (await engine.files).abbr || {}, dir = l => Object.keys(ab).find(k => ab[k][0] === l);
		const langName = l => dir(l) ? `${ab[dir(l)][3] || ''} ${dir(l)[0].toUpperCase()}${dir(l).slice(1)}` : l.toUpperCase();
		body.innerHTML = banner + [...new Set([...myLangs(), ...ns.map(n => langOf(n.path)), ...x.comments.map(m => langOf(m.tr))])].map(l => {
			const cs = x.comments.filter(m => langOf(m.tr) === l), bs = ns.map((n, i) => [n, i]).filter(([n]) => langOf(n.path) === l);
			return !cs.length && !bs.length ? '' : `<div class="lang-h">${esc(langName(l))}</div>${cs.length ? `<div class="sec">Comments · ${cs.reduce((n, m) => n + 1 + m.replies.length, 0)}</div>${cs.map(person).join('')}` : ''}
				${bs.length ? `<div class="sec">Commentaries · ${bs.length}</div>${bs.map(([n, i]) => book(n, i)).join('')}` : ''}`;
		}).join('');
		body.querySelectorAll('.replies-btn').forEach(b => b.onclick = () => {
			const r = body.querySelector(`.replies[data-i="${b.dataset.i}"]`);
			r.hidden = !r.hidden;
			b.textContent = r.hidden ? b.dataset.label : 'Hide replies';
		});
		body.querySelectorAll('.replies-btn').forEach(b => b.dataset.label = b.textContent);
		bindAud(body);
		bindActs(body, async () => { await draw(true); if (current === card) fillCounts(deck.querySelector('.card:last-child'), card) }, {b: card.b, c: card.c, v1: card.v1, v2: card.v2, tr: ctr});
		// Private, or for everyone after all
		body.querySelectorAll('[data-sees]').forEach(bt => bt.onclick = async () => {
			const m = x.comments.find(m => m.id === bt.dataset.sees), it = {b: m.b || card.b, c: m.c || card.c, v1: m.v1, v2: m.v2, tr: m.tr, text: m.text, ...(m.topic && {topic: m.topic})};
			if (m.only ? !confirm('Post it, for everyone to see?') : !confirm('Make it private? It’s taken down, with its likes, and only you see it.')) return;
			if (!await ready()) return;
			bt.disabled = true;
			const id = m.only ? m.id.slice(3) : newId();
			try {
				if (m.only) { await social.post('comment', {...it, name: myName()}); jot(id, {text: ''}) }
				else { jot(id, {...it, at: m.ts}); try { await social.post('delete', {comment: m.id}) } catch (e) { jot(id, {text: ''}); throw e } }
				await draw(true); if (current === card) fillCounts(deck.querySelector('.card:last-child'), card);
			} catch (e) { bt.disabled = false; toast(`Couldn’t change it: ${e.message}`) }
		});
		body.querySelectorAll('.c-like[data-on]').forEach(bt => bt.classList.add('on'));
		body.querySelectorAll('.c-like').forEach(bt => bt.onclick = async () => {
			const keep = [...body.querySelectorAll('.replies:not([hidden])')].map(r => r.dataset.i), top = body.scrollTop;
			try {
				await social.post('like', bt.dataset.note ? {note: bt.dataset.note, b: card.b, c: card.c} : {comment: bt.dataset.id});
				await draw(true, keep); body.scrollTop = top;
			} catch (e) { toast("Couldn't like it: " + e.message) }
		});
		for (const i of reopen || []) body.querySelector(`.replies-btn[data-i="${i}"]`)?.click();
		body.querySelectorAll('[data-xref]').forEach(el => el.onclick = () => {
			const [, bk, c, v] = /^(\S+) (\d+)\.(\d+)$/.exec(el.dataset.xref), b = bk.toLowerCase();
			if (!has(b)) return toast(`${el.dataset.xref} isn’t in these translations`);
			s.close();
			show(passageCard(b, `From ${bookName(card.b)} ${refText(card.b, card.c, card.v1, card.v2)}`, [+c, +v], {side: true}), 'in-book');
		});
	};
	draw();
	ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px' };
	btn.onclick = async () => {
		const text = ta.value.trim();
		if ((!text && !take) || !only && !await ready()) return;
		btn.disabled = true;
		try {
			if (only) jot(newId(), {b: card.b, c: card.c, v1: card.v1, v2: card.v2, tr: ctr, text, at: Date.now()});
			else await social.post('comment', {b: card.b, c: card.c, v1: card.v1, v2: card.v2, tr: ctr, name: myName(), text, ...(take && {...await takeFiles(take), dur: Math.round(take.dur)})});
			ta.value = ''; ta.style.height = ''; setTake(null);
			await draw(!only);
			body.scrollTop = 0;
			if (current === card) fillCounts(deck.querySelector('.card:last-child'), card);
		} catch (e) { toast("Couldn't post it: " + e.message) }
		btn.disabled = false;
	};
}
// A record button: tap to record, tap again to stop; then onTake(the take: {blob, dur, url}), or null if it
// was too short. Returns how to stop it (the sheet closed).
// A take's files to post: audio (its tnefar) and master (the Opus it was made from, played where it can be); only the Opus if
// the tnefar couldn't be made
async function takeFiles(take) {
	const t = await take.tnefar;
	if (!t) toast('Couldn’t make its tnefar: saving the recording as it is');
	return t ? {audio: t, master: take.blob} : {audio: take.blob};
}
function recButton(bt, status, onTake) {
	let r = null;
	bt.onclick = async () => {
		if (r) return r.stop();
		if (!await ready()) return; // (signed in before you record, not after)
		try { r = await record(s => status(mmss(s))) } catch (e) { return toast('Can’t record: ' + e.message) }
		bt.classList.add('on'); bt.innerHTML = ICON.stop; status('0:00');
		const take = await r.done;
		r = null; bt.classList.remove('on'); bt.innerHTML = ICON.mic;
		if (take.dur < .6 || !take.blob.size) return onTake(null);
		take.url = URL.createObjectURL(take.blob);
		take.tnefar = bibleAudio.encode(take.blob).catch(e => { console.warn(e); return null }); // (made while you listen back)
		onTake(take);
	};
	return () => r?.stop();
}

// ---- Recording a verse: read aloud, filed under a translation (the active one, unless you pick another).
// Listen plays it (yours, else the newest) in place of the phone's speech. Yours again replaces yours. ----
async function openRecord(card, want) {
	if (card?.kind !== 'passage') return;
	const {b, c} = card, ts = recordable(b);
	if (!ts.length) return toast('Recordings are shared, and this Bible is private');
	speech.stop();
	let tr = (ts.find(t => t.path === want) || ts[0]).path, take = null;
	const s = sheet(`Record · ${esc(bookName(b))} ${refText(b, c, card.v1, card.v2)}`, '<div class="empty">Loading…</div>', {
		foot: '<div class="recbar"><button class="mic-btn" title="Record">' + ICON.mic + '</button><span class="rec-t">Tap to record, then read it aloud</span><span class="take"></span><button class="post" hidden>Save</button></div>',
		onclose: () => cancel(),
	});
	const body = s.querySelector('.sheet-body'), st = s.querySelector('.rec-t'), tk = s.querySelector('.take'), save = s.querySelector('.post');
	const draw = async fresh => {
		if (fresh) await social.chapter(b, c, true);
		const t = texts.get(tr), ch = await t.chapter(b, c), rs = await recordingsOf(card, tr).catch(() => []), bible = await bibleAudio.of(t, b, c).catch(() => null);
		body.innerHTML = `${ts.length > 1 ? `<div class="chips">${ts.map(x => `<button class="chip trp${x.path === tr ? ' on' : ''}" data-p="${x.path}">${esc(label(x.path))}</button>`).join('')}</div>` : ''}
			<div class="read-me">${versesOf(b, c).filter(v => v >= card.v1 && v <= card.v2).map(v => verseIn(t, ch, b, c, v)?.html || '').join(' ')}</div>
			<p class="legend">Filed under ${esc(label(tr))}. Listen plays it in place of the phone’s voice. ${social.shared() ? 'Everyone hears it.' : 'Only on this device until the app has a comments server.'}</p>
			<div class="sec">Recordings · ${rs.length + !!bible}</div>
			${bible ? `<div class="comment"><div class="av book" style="background:hsl(${hue(bible.name)} 45% 40%)">${esc(bible.name[0])}</div><div class="c-main"><div class="c-name">${esc(bible.name)}<small>the audio Bible</small></div>${audBtn(bibleKey(tr, card))}</div></div>` : ''}
			${rs.map(r => `<div class="comment"><div class="av" style="background:hsl(${hue(r.name)} 55% 48%)">${esc((r.name || '?')[0].toUpperCase())}</div>
				<div class="c-main"><div class="c-name">${esc(r.name || 'Anonymous')}<small>${r.mine ? 'you · ' : ''}${ago(r.ts)}</small></div>${audBtn(r.audio, r.dur)}${acts('recording', r)}</div></div>`).join('') || (bible ? '' : '<div class="empty">Nobody has recorded it yet.</div>')}`;
		body.querySelectorAll('.trp').forEach(x => x.onclick = () => { tr = x.dataset.p; draw() });
		bindAud(body);
		bindActs(body, async () => { await draw(true); if (current === card) fillCounts(deck.querySelector('.card:last-child'), card) });
	};
	const setTake = t => {
		take = t; save.hidden = !t;
		st.textContent = t ? '' : 'Tap to record, then read it aloud';
		tk.innerHTML = t ? audBtn(t.url, t.dur) : '';
		bindAud(tk);
	};
	const cancel = recButton(s.querySelector('.mic-btn'), t => { st.textContent = `Recording ${t}… tap ■ to stop`; tk.innerHTML = ''; save.hidden = true }, setTake);
	save.onclick = async () => {
		if (!take || !await ready()) return;
		save.disabled = true;
		try {
			await social.post('recording', {b, c, v1: card.v1, v2: card.v2, tr: noteKey(tr), name: myName(), dur: Math.round(take.dur), ...await takeFiles(take)});
			setTake(null); st.textContent = 'Saved. Record again to replace yours.';
			await draw(true);
			if (current === card) fillCounts(deck.querySelector('.card:last-child'), card);
		} catch (e) { toast('Couldn’t save it: ' + e.message) }
		save.disabled = false;
	};
	draw();
}

// ---- Corrections: a verse as it should read, in each translation. Yours shows here in its place (marked ✎);
// with a comments server it goes there too, with everyone's, for the translators (/v1/edits?tr=…) ----
async function openEdit(card, want, done) { // (done: once something's changed)
	if (card?.kind !== 'passage') return;
	const {b, c} = card, ts = activeTexts().filter(t => t.books.has(b) && (mayEdit(t.path) || t.path === want)), vs = versesOf(b, c).filter(v => v >= card.v1 && v <= card.v2); // (want: one that's closed, too: its flags)
	if (!ts.length) return;
	let tr = (ts.find(t => t.path === (want || card.tr)) || ts[0]).path;
	const s = sheet(`${mayEdit(tr) ? 'Edit · ' : ''}${esc(bookName(b))} ${refText(b, c, card.v1, card.v2)}`, '<div class="empty">Loading…</div>');
	const body = s.querySelector('.sheet-body');
	let d = await social.chapter(b, c, true);
	// Under each verse: who's said it needs correcting, and a button to say so (what's typed above stays)
	const flags = x => {
		const v = +x.dataset.v, k = noteKey(tr), t = talkOf(d, b, c, v, k), xs = t.needs, el = x.querySelector('.needs'), text = x.querySelector('textarea').defaultValue;
		const redraw = async () => {
			d = await social.chapter(b, c, true); if (el.isConnected) flags(x);
			if (current?.kind === 'passage' && !current.rec && S.view !== 'tag') fillCounts(deck.querySelector('.card:last-child'), current);
		};
		const post = async (o, said) => {
			try {
				if (!isMine(tr) && !await ready()) return;
				await need({tr: k, b, c, v, ...o}); await redraw(); toast(said);
			} catch (e) { toast('Couldn’t send it: ' + e.message) }
		};
		el.innerHTML = talkHtml(t) + (xs.some(n => n.mine) ? '' : `<button class="flagit">${ICON.flag}<span>Needs correction</span></button>
			<form class="flagform" hidden>${flagForm(text)}</form>`) + '<button class="c-act remark">💬 <span>Comment on the translation</span></button>';
		const f = el.querySelector('form'), bt = el.querySelector('.flagit');
		if (f) { bt.onclick = () => { bt.hidden = true; f.hidden = false }; bindFlag(f, text, langOf(tr), o => post(o, isMine(tr) || !social.shared() ? 'Flagged, on this device' : 'Flagged, for others to correct')) }
		bindTalk(el, {b, c, v, tr: k, path: tr}, text, xs, redraw, async () => { await redraw(); toast('Taken back') });
		el.querySelector('.remark').onclick = () => remark({b, c, v, tr: k}, redraw);
	};
	// Others' corrections, voted up (approved, as in Review) or down; your vote tapped again: taken back
	const votes = el => {
		const v = +el.closest('.edit').dataset.v, e = versOf(v).find(x => x.id === el.dataset.id);
		if (e.mine || !mayEdit(tr)) return el.innerHTML = `<span title="Approved">▲ <b>${e.up || 0}</b></span><span title="Rejected">▼ <b>${e.down || 0}</b></span>`; // (your own, or one you can't edit: just the count)
		el.innerHTML = [[1, 'Approve', '▲', e.up], [0, 'Reject', '▼', e.down]].map(([ok, l, s, n]) => `<button class="${ok ? 'up' : 'down'}${e.vote === ok ? ' on' : ''}" title="${l}" aria-pressed="${e.vote === ok}">${s}<b>${n || ''}</b></button>`).join('');
		[...el.children].forEach((bt, i) => bt.onclick = async () => {
			if (!await ready()) return;
			const was = {...e}, ok = 1 - i, next = e.vote === ok ? null : ok;
			if (e.vote != null) e[e.vote ? 'up' : 'down']--;
			if (next != null) e[next ? 'up' : 'down']++;
			e.vote = next; votes(el); mark(el.closest('.edit'));
			if (next != null) { deed('review', noteKey(tr), b, c, e.v); deed('recheck', noteKey(tr), b, c, e.v) }
			try { await social.post('review', {...(e.id === 'orig' ? {tr: noteKey(tr), b, c, v} : {edit: e.id}), ok: next == null ? null : !!next}) } catch (x) { Object.assign(e, was); votes(el); mark(el.closest('.edit')); toast('Couldn’t send it: ' + x.message) }
		});
	};
	// A verse's versions, the most approved first: everyone's edits of it (yours too, sent or not), and its original, if the
	// translation began as another's text (never deleted)
	const origs = new Map(), texts0 = new Map(), versOf = v => {
		const es = (d.edits || []).filter(e => e.tr === noteKey(tr) && e.v === v && e.text), own = S.edits[editKey(tr, b, c, v)];
		if (own != null && !es.some(e => e.mine)) es.push({id: 'own', v, text: own, mine: true, ts: Date.now(), up: 0, down: 0});
		return [...es, ...(origs.has(v) ? [origs.get(v)] : [])].sort(byVotes);
	};
	const mark = el => { const on = versOf(+el.dataset.v)[0]; el.querySelectorAll('.comment[data-e]').forEach(x => x.classList.toggle('shown', x.dataset.e === on.id)) }; // (which one's shown now)
	const draw = async () => {
		const t = texts.get(tr), ch = await t.chapter(b, c), base = await originalOf(t, b, c), k = noteKey(tr), may = mayEdit(tr), x = S.collabs?.[tr], refs = new Map(S.collabs?.[tr] ? await Promise.all(vs.map(async v => [v, await othersOf(b, c, v, tr)])) : []);
		body.innerHTML = (ts.length > 1 ? `<div class="chips">${ts.map(x => `<button class="chip trp${x.path === tr ? ' on' : ''}" data-p="${esc(x.path)}">${esc(label(x.path))}</button>`).join('')}</div>` : '') + (may || !x ? '' : `<p class="legend">${esc(whoText(x))}</p>`) + TNOTES + vs.map(v => {
			const o = base.get(v)?.text || '';
			texts0.set(v, o); origs.delete(v); if (o && (t.full || isMine(tr) && S.edits[editKey(tr, b, c, v)] != null)) origs.set(v, firstText(d, k, v, o));
			const xs = versOf(v), n = xs.filter(e => e.id !== 'orig').length, now = xs.find(e => e.mine)?.text ?? (ch.get(v)?.text || '');
			const ver = e => { const O = e.id === 'orig', name = O ? '' : e.mine ? 'You' : e.name || 'Anonymous'; return `<div class="comment" data-e="${esc(e.id)}"><div class="av" style="background:${O ? '#777' : `hsl(${hue(name)} 55% 48%)`}">${O ? ICON.book : esc(name[0].toUpperCase())}</div>
				<div class="c-main"><div class="c-name">${O ? '<span>Original</span>' : `<span${e.mine ? '' : ' translate="no"'}>${esc(name)}</span>`}<small>${O ? t.base ? `<span translate="no">${esc(label(t.base.path))}</span>` : '' : e.id === 'own' ? 'on this device' : ago(e.ts)}</small><em>Shown now</em></div><div class="c-text plain diff" translate="no">${O ? esc(e.text) : diffWords(o, e.text, langOf(tr))}</div>${!may ? '' : e.mine ? '<button class="use del">Delete</button>' : `<button class="use" data-t="${esc(e.text)}">Use this</button>`}</div>${e.id === 'own' || isMine(tr) ? '' : `<div class="votes" data-id="${esc(e.id)}"></div>`}</div>` };
			return `<div class="edit" data-v="${v}"><div class="sec">${esc(label(tr))}${vs.length > 1 ? ` · ${v}` : ''}</div>
				<div class="needs"></div>
				${(refs.get(v) || []).map(([r, s]) => `<div class="orig" translate="no">${esc(label(r.path))}: ${esc(spoken(s))}</div>`).join('')}
				<textarea rows="3" data-was="${esc(now)}"${may ? '' : ' readonly'}${now ? '' : ' placeholder="Your translation"'}>${esc(now)}</textarea>
				${may ? '<div class="put"><span class="legend">{Braces}: words the translators added</span><button class="post">Save</button></div>' : ''}
				${n ? `<div class="sec">Edits · ${n}</div>` : ''}${xs.map(ver).join('')}
			</div>`;
		}).join('');
		body.querySelector('.tn').onclick = () => openTnotes(card); body.querySelectorAll('.post').forEach(x => x.onclick = save); body.querySelectorAll('textarea').forEach(inView);
		body.querySelectorAll('.votes').forEach(votes); body.querySelectorAll('.edit').forEach(mark);
		body.querySelectorAll('.trp').forEach(x => x.onclick = () => { tr = x.dataset.p; draw() });
		body.querySelectorAll('.edit').forEach(x => {
			const ta = x.querySelector('textarea');
			flags(x);
			x.querySelectorAll('.use:not(.del)').forEach(u => u.onclick = () => { ta.value = u.dataset.t; ta.focus() });
			x.querySelector('.del')?.addEventListener('click', async () => {
				if (!confirm(i18n.tr('Delete your edit?'))) return;
				const v = +x.dataset.v, key = editKey(tr, b, c, v), was = S.edits[key];
				delete S.edits[key]; persist();
				try { if (!isMine(tr)) await social.post('edit', {b, c, v, tr: noteKey(tr), text: '', name: myName()}); d = await social.chapter(b, c, true); await draw() } catch (e) { if (was != null) S.edits[key] = was; persist(); toast('Couldn’t send it: ' + e.message) }
			});
		});
	};
	const save = async () => {
		const changed = [...body.querySelectorAll('.edit')].map(x => {
			// (as it was: nothing to do; the same as the original, or as another's edit, or empty: yours is taken back, and theirs approved)
			const ta = x.querySelector('textarea'), v = +x.dataset.v, clean = t => t.replace(/\s+/g, ' ').trim(), text = clean(ta.value), es = versOf(v), same = es.find(e => !e.mine && e.id !== 'orig' && clean(e.text) === text);
			if (text === clean(ta.dataset.was)) return null;
			const next = text && !same && text !== clean(texts0.get(v)) ? text : null;
			return next == null && !same && !es.some(e => e.mine) ? null : {k: editKey(tr, b, c, v), next, v, same: same?.vote === 1 ? null : same, had: es.some(e => e.mine)};
		}).filter(Boolean);
		if (!changed.length) return s.close();
		if (!isMine(tr) && !await ready()) return;
		for (const x of changed) x.next == null ? delete S.edits[x.k] : S.edits[x.k] = x.next;
		persist(); s.close();
		if (current === card) show(card, 'in-book');
		try {
			for (const x of changed) if (x.next) local.need({tr: noteKey(tr), b, c, v: x.v, off: true}); // (corrected: a flag kept on this device is answered)
			if (isMine(tr)) return toast('Saved on this device');
			for (const x of changed) if (x.same) await social.post('review', {edit: x.same.id, ok: true});
			for (const x of changed) if (x.next || x.had) await social.post('edit', {b, c, v: x.v, tr: noteKey(tr), text: x.next || '', name: myName()});
			toast(social.shared() ? 'Saved, and sent for the translators' : 'Saved on this device');
		} catch (e) { toast('Saved here; couldn’t send it: ' + e.message) } finally { done?.() }
	};
	await draw();
}
// A box written in, its Save under it: both seen above the keyboard, once that's up
const inView = ta => ta.addEventListener('focus', () => setTimeout(() => { if (document.activeElement === ta) ta.closest('.edit').querySelector('.put')?.scrollIntoView({block: 'nearest', behavior: 'smooth'}) }, 400));
async function share(card) {
	learn(card, 'share');
	const t = primary(card.b), vs = await t.chapter(card.b, card.c);
	const text = `${bookName(card.b)} ${refText(card.b, card.c, card.v1, card.v2)}\n` + spoken(versesOf(card.b, card.c).filter(v => v >= card.v1 && v <= card.v2).map(v => verseIn(t, vs, card.b, card.c, v)?.text || '').join(' '));
	try { if (navigator.share) await navigator.share({text}); else { await navigator.clipboard.writeText(text); toast('Copied') } } catch (e) { /* cancelled */ }
}
// Confetti on a canvas over the screen, for ms, then done() (none with reduced motion: just the wait)
function confetti(cv, cols, ms, done) {
	const g = cv.getContext('2d'), d = Math.min(devicePixelRatio || 1, 2);
	cv.width = innerWidth * d; cv.height = innerHeight * d; g.scale(d, d);
	const bits = Array.from({length: 160}, (_, i) => ({x: innerWidth / 2, y: innerHeight * .42, vx: (Math.random() - .5) * 14, vy: -6 - Math.random() * 11, r: Math.random() * 7, vr: (Math.random() - .5) * .3, s: 4 + Math.random() * 6, c: cols[i % cols.length], t: Math.random() * 600}));
	const t0 = performance.now();
	const frame = now => {
		const t = now - t0;
		if (t >= ms || !cv.isConnected) return done();
		g.clearRect(0, 0, innerWidth, innerHeight);
		for (const q of bits) {
			if (t < q.t) continue;
			q.vy += .22; q.vx *= .99; q.x += q.vx; q.y += q.vy; q.r += q.vr;
			if (q.y > innerHeight + 20 && t < ms - 1500) Object.assign(q, {x: Math.random() * innerWidth, y: -20, vy: Math.random() * 3, vx: (Math.random() - .5) * 3});
			g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.fillStyle = q.c; g.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2); g.restore();
		}
		requestAnimationFrame(frame);
	};
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) setTimeout(done, ms); else requestAnimationFrame(frame);
}
// A book finished: "It's a match!"
function celebrate(b, nb) {
	persist();
	return new Promise(res => {
		const m = document.createElement('div');
		m.id = 'match';
		const verses = totalVerses(b), chs = chaptersOf(b).length;
		m.innerHTML = `<canvas></canvas><div class="msg">${avatar(b, 'done')}<h2>You finished<br><span class="bk">${esc(bookName(b))}</span>!</h2>
			<p>${chs} chapter${chs === 1 ? '' : 's'} · ${verses.toLocaleString()} verses · ${bibleTotal().toFixed(3)}% of the Bible</p>
			<div class="next">${nb && nb !== b ? `${avatar(nb)}<span>Next: <b>${esc(bookName(nb))}</b></span>` : ''}<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16"/></svg></div>
			<p class="tap">Tap to go on now</p></div>`;
		document.body.append(m);
		// Five seconds of confetti (in the book's colors), then on by itself; a tap goes now
		const h = hueOf(b);
		let done = false;
		const end = () => { if (done) return; done = true; m.classList.add('out'); setTimeout(() => { m.remove(); res() }, 250) };
		confetti(m.querySelector('canvas'), [`hsl(${h} 85% 60%)`, `hsl(${h + 40} 90% 65%)`, '#fff', '#ffd166', '#ff3d6e'], 5000, end);
		m.onclick = end;
	});
}
// Saved passages (tap one to read it again)
function openSaved(cat = null) {
	const all = Object.values(S.liked).sort((x, y) => y.at - x.at), cs = cats();
	const s = sheet(`Saved · ${all.length}`, all.length ? '<div class="list"></div>' : '<div class="empty">Double tap a passage to save it.</div>'), box = s.querySelector('.list');
	const draw = () => {
		const xs = cat ? all.filter(x => inCat(cat, x)) : all;
		box.innerHTML = (cs.length ? `<div class="chips"><button class="chip${cat ? '' : ' on'}" data-c="">All</button>${cs.map(c => `<button class="chip${cat === c.id ? ' on' : ''}" data-c="${c.id}" translate="no">${esc(c.name)}</button>`).join('')}</div>` : '')
			+ `<p class="legend">Go through them in Saved (at the top): the due ones first. Swipe right on one and it comes back later than last time; left and it’s forgotten.</p>`
			+ xs.map((x, i) => `<button class="saved-item" data-i="${i}"><b>${esc(bookName(x.b))} ${refText(x.b, x.c, x.v1, x.v2)}</b><small>Saved ${since(x.at)} · due ${x.due <= Date.now() ? 'soon' : 'in ' + Math.ceil((x.due - Date.now()) / DAY) + ' days'}</small>${cs.some(c => inCat(c.id, x)) ? `<small translate="no"> · ${cs.filter(c => inCat(c.id, x)).map(c => esc(c.name)).join(', ')}</small>` : ''}</button>`).join('');
		box.querySelectorAll('.chip').forEach(b => b.onclick = () => { cat = b.dataset.c || null; draw() });
		box.querySelectorAll('.saved-item').forEach(bt => bt.onclick = () => { s.close(); const x = xs[+bt.dataset.i]; S.view = 'read'; tabs(); show({kind: 'passage', b: x.b, c: x.c, v1: x.v1, v2: x.v2, fixed: true, reason: 'Saved'}, 'in-book') });
	};
	if (box) draw();
}
// Go to a book, a chapter, a verse: one sheet, a step at a time (Books › Genesis › 3), each filled as far as
// you've read it; or type a reference (john 3:16, 1 co 13, rev), the books narrowing as you type
const norm = x => String(x).toLowerCase().replace(/[\s.]/g, '');
// A reference typed (john 3:16-17, 1 co 13, rev): {b, c, v, v2}, as much of it as there is; null: no such book
// (a book's usual short forms, beyond its name's first letters: phi 2.3, 1 cor 13, jn 3:16)
const SHORT = Object.fromEntries(('gen gn,exo ex,lev lv,num nm nb,deu dt,jos jsh,jdg jg jdgs,rut rt ru,1sa 1sm,2sa 2sm,1ki 1kgs 1kg,2ki 2kgs 2kg,1ch 1chr,2ch 2chr,job jb,psa ps pss psalm,pro pr prv,ecc ec qoh,sol sos sg ss song canticles,isa is,jer jr,lam la,eze ezk,dan dn,hos ho,joe jl,amo am,oba ob,jon jnh,mic mi,nah na,hab hb,zep zp,hag hg,zec zc zch,mal ml,' +
	'mat mt,mar mk mrk,luk lk,joh jn jhn,act ac,rom rm ro,1co 1cor,2co 2cor,gal ga,phi php phil pp,col cl,1th 1thess,2th 2thess,1ti 1tm,2ti 2tm,tit ti,phm phlm pm philem,jam jas jm,1pe 1pt 1pet,2pe 2pt 2pet,1jo 1jn 1jhn,2jo 2jn 2jhn,3jo 3jn 3jhn,jud jd jde,rev rv re apocalypse').split(',').flatMap(l => { const [b, ...xs] = l.split(' '); return [b, ...xs].map(x => [x, b]) }));
function refOf(q, bs) {
	q = q.replace(/^\s*(i{1,3})\s+(?=\p{L})/iu, (_, n) => n.length + ' '); // (II Tim)
	const m = /^\s*(.*?)\s*(?:(\d+)(?:\s*[:.,\s]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?)?\s*$/.exec(q), name = m[1] || '', xs = name ? bookMatch(name, bs.filter(has)) : [], s = SHORT[norm(name)], b = xs.find(x => norm(bookName(x)) === norm(name)) || (bs.includes(s) && has(s) ? s : xs[0]);
	if (!b) return null;
	if (m[2] > 1 && !m[3] && chaptersOf(b).length === 1) [m[2], m[3]] = [1, m[2]]; // (Jude 3)
	const c = m[2] && chaptersOf(b).includes(+m[2]) ? +m[2] : null, vs = c ? versesOf(b, c) : [], v = vs.includes(+m[3]) ? +m[3] : null;
	return {b, c, v, v2: v && +m[4] > v && vs.includes(+m[4]) ? +m[4] : v};
}
// ---- Searching the Bible: PeakSlab's own search (peak.c), in each translation you read. Words in a row are found in a
// row (none like that: all of them, anywhere in a verse); its symbols work too: love*world or +love +world (both), !word
// (without it), ^joh (only that book) ----
const FIND_MAX = 5000;
const low = s => s.toLowerCase().replace(/[\u200b\u2060\u00ad\ufeff]/g, '');
async function findVerses(typed) {
	const q = low(typed).replace(/\s+/g, ' ').replace(/[\s!+*^@]+$/, '').trim();
	if ([...q].length < 2) return [];
	const curly = q.replace(/'/g, '’'), ws = /[!+*^@]/.test(q) ? [] : [...new Set(curly.split(' ').map(w => w.replace(/^\p{P}+|\p{P}+$/gu, '')).filter(Boolean))].sort((a, b) => b.length - a.length).slice(0, 9);
	const tries = [...new Set([q, curly, ...(ws.length > 1 ? ['+' + ws.join(' +')] : [])])];
	return (await Promise.all(activeTexts().map(async t => {
		const parts = t.parts || (t.did == null ? [] : [t]);
		for (const x of tries) {
			// (its title and its reference are searched too: a verse is found by its words, not by its book's name)
			const terms = [...x.matchAll(/([!+*^@]*)([^!+*^@]+)/g)].filter(m => !/[!^@]/.test(m[1])).map(m => m[2].trim()).filter(Boolean);
			const hits = (await Promise.all(parts.map(p => engine.find(p.did, x, FIND_MAX)))).flat(), xs = [];
			for (const [h, body] of hits) {
				const m = REF.exec(h), raw = body?.split('\t').pop(); if (!m || !raw) continue;
				const words = plain(raw), l = low(words);
				if (terms.every(w => l.includes(w))) xs.push({b: m[1], c: +m[2], v1: +m[3], v2: +m[3], text: /<p-il\b/.test(raw) ? parseVerse(raw).text : words});
			}
			if (xs.length) return {t, xs, terms, more: hits.length >= FIND_MAX, apart: x === tries[2] || (ws.length > 1 && x[0] === '+')};
		}
	}))).filter(Boolean);
}
// As you type in q: what's found, in out (a translation's at a time); tapped: tap(it)
function finder(q, out, tap) {
	let run = 0, timer = 0;
	const draw = (found, at = 0, n = 50) => {
		const f = found[at];
		if (!f) return out.innerHTML = '<div class="empty">No verse has that.</div>';
		const re = f.terms.length && new RegExp(`(${f.terms.map(w => [...w].map(c => c.replace(/[\\^$.*+?()[\]{}|/-]/, '\\$&')).join('[\\u200b\\u2060]*')).join('|')})`, 'giu');
		out.innerHTML = (found.length > 1 ? `<div class="chips" translate="no">${found.map((x, i) => `<button class="chip${i === at ? ' on' : ''}" data-i="${i}">${esc(label(x.t.path))} · ${x.xs.length.toLocaleString()}${x.more ? '+' : ''}</button>`).join('')}</div>` : '')
			+ `<p class="legend"><span>${f.xs.length.toLocaleString()}${f.more ? '+' : ''} verse${f.xs.length === 1 ? '' : 's'}</span>${f.apart ? ' · <span>not in a row, but with all those words</span>' : ''}</p>`
			+ f.xs.slice(0, n).map((x, i) => `<button class="saved-item hit" data-j="${i}" translate="no"><b>${esc(bookName(x.b))} ${refText(x.b, x.c, x.v1, x.v2)}</b><small lang="${langOf(f.t.path)}">${re ? x.text.split(re).map((s, k) => k % 2 ? `<mark>${esc(s)}</mark>` : esc(s)).join('') : esc(x.text)}</small></button>`).join('')
			+ (f.xs.length > n ? '<div class="row"><button class="btn more">Show more</button></div>' : '')
			+ '<p class="legend tips"><code translate="no">love*world</code> <span>both words</span><br><code translate="no">+love !world</code> <span>the first without the second</span><br><code translate="no">^joh +love</code> <span>only in that book (its first letters: gen, psa, 1co)</span></p>';
		out.querySelectorAll('.chip').forEach(b => b.onclick = () => draw(found, +b.dataset.i));
		out.querySelectorAll('.hit').forEach(b => b.onclick = () => { finder.last = q.value.trim(); const {b: bk, c, v1, v2} = f.xs[+b.dataset.j]; tap({b: bk, c, v1, v2}) });
		const m = out.querySelector('.more'); if (m) m.onclick = () => draw(found, at, n + 200);
	};
	// A reference (phi 2.3, 1 cor 13): its verse, or the chapter's, to tap
	const refs = async ({b, c, v, v2}, me) => {
		const xs = v ? [[v, v2]] : versesOf(b, c).map(x => [x, x]), t = activeTexts().find(t => t.books.has(b));
		out.innerHTML = xs.map(([v1, v2], i) => `<button class="saved-item hit" data-j="${i}" translate="no"><b>${esc(bookName(b))} ${refText(b, c, v1, v2)}</b><small lang="${langOf(t.path)}"></small></button>`).join('');
		const bs = out.querySelectorAll('.hit');
		bs.forEach((x, i) => x.onclick = () => { finder.last = q.value.trim(); tap({b, c, v1: xs[i][0], v2: xs[i][1]}) });
		const ch = await t.chapter(b, c); if (me === run) bs.forEach((x, i) => x.lastElementChild.textContent = spoken(verseIn(t, ch, b, c, xs[i][0])?.text));
	};
	const go = wait => {
		const me = ++run, r = refOf(q.value, CANON); clearTimeout(timer);
		if (r?.c) return refs(r, me).catch(e => console.warn(e));
		if ([...q.value.trim()].length < 2) { // (nothing typed: the last one, to go back to)
			out.innerHTML = !q.value && finder.last ? `<div class="chips"><button class="chip" translate="no">🔍 ${esc(finder.last)}</button></div>` : '';
			const b = out.querySelector('.chip'); if (b) b.onclick = () => { q.value = finder.last; q.dispatchEvent(new Event('input')) };
			return;
		}
		timer = setTimeout(async () => { try { const found = await findVerses(q.value); if (me === run) draw(found) }
			catch (e) { console.warn('Search:', e); if (me === run) { out.innerHTML = '<div class="empty">The search needs the newest version of the app.</div><div class="row"><button class="btn">Reload</button></div>'; out.querySelector('.btn').onclick = () => { persist(); location.reload() } } }
		}, wait);
	};
	go(0);
	return () => go(200);
}
const bookMatch = (q, bs) => { q = norm(q); return q ? bs.filter(b => [bookName(b), BOOK[b].en, b].some(n => norm(n).startsWith(q))) : bs };
function openChapters(b, here) { openGoto(b, null, here) }
function openGoto(b0 = null, c0 = null, here = null) {
	const T = tally(), R = !!T.tr, jb = R ? null : journeyBook(), [r, t] = T.books.reduce(([r, t], b) => [r + T.count(b), t + totalVerses(b)], [0, 0]);
	const s = sheet('', `<input class="goto-q" type="search" placeholder="John 3:16, or words to find" autocomplete="off" enterkeyhint="search"><div class="hits"></div><div class="goto"></div>`);
	const h = s.querySelector('h3'), box = s.querySelector('.goto'), q = s.querySelector('.goto-q');
	let b = b0, c = c0;
	const crumb = () => `<a href="#" data-to="books">Books</a>${b ? ` › <a href="#" data-to="book">${esc(bookName(b))}</a>` : ''}${c ? ` › ${c}` : ''}`;
	function draw() {
		h.innerHTML = crumb();
		if (!b) { // The books
			const bs = refOf(q.value, T.books)?.c ? [] : bookMatch(q.value, T.books);
			if (q.value.trim() && !bs.length) return box.innerHTML = ''; // (words, not a book)
			box.innerHTML = `<p class="legend"><a href="#" class="to-prog">${(t ? r * 100 / t : 0).toFixed(1)}% ${T.word}</a> · ${R ? `${T.doing} ${esc(label(T.tr))}, in Bible order.` : S.order === 'canon' ? 'In Bible order.' : 'In about the order things happened (and the letters were written).'} ${together() ? `The ring is how much everyone has ${T.word}.` : `The ring is how much you’ve ${T.word}.`}</p>
				<div class="shelf">${bs.map(x => `<button data-b="${x}" class="${x === jb ? 'here' : ''} ${T.count(x) >= totalVerses(x) ? 'done' : ''}">${avatar(x)}${esc(bookName(x))}${x === jb ? '<small class="now">Your journey</small>' : ''}</button>`).join('')}</div>`;
			box.querySelectorAll('.shelf button').forEach(bt => bt.onclick = () => { b = bt.dataset.b; q.value = ''; find(); draw() });
			box.querySelector('.to-prog').onclick = e => { e.preventDefault(); s.close(); openProgress() };
		} else if (!c) { // Its chapters
			const pc = R ? null : posOf(b)[0], n = T.count(b), all = totalVerses(b);
			box.innerHTML = `<p class="legend">${bookName(b) !== BOOK[b].en ? `${esc(BOOK[b].en)} · ` : ''}${all ? Math.floor(n * 100 / all) : 0}% ${T.word} · ${n.toLocaleString()} of ${all.toLocaleString()} verses · <a href="#" class="go">Read on where you were</a></p>
				<div class="chapters" style="${themeVars(b)}">${chaptersOf(b).map(x => { const f = T.chap(b, x); return `<button data-c="${x}" class="${x === here ? 'here' : ''} ${x === pc && n < all ? 'at' : ''} ${f >= 1 ? 'done' : ''}" style="--f:${f * 100}%">${x}</button>` }).join('')}</div>
				<p class="legend">Filled: how much of each chapter ${together() ? 'everyone has' : 'you’ve'} ${T.word}.${pc ? ' Outlined: where you were.' : ''} Tap one for its verses.</p>`;
			box.querySelectorAll('.chapters button').forEach(bt => bt.onclick = () => { c = +bt.dataset.c; draw() });
			box.querySelector('.go').onclick = e => { e.preventDefault(); s.close(); pick(b) };
		} else { // Its verses
			const how = T.of?.(b, c), read = new Set(versesOf(b, c).filter(v => how ? how[v] : T.has(b, c, v)));
			box.innerHTML = `<p class="legend"><a href="#" class="go">Read from the start of chapter ${c}</a></p>
				<div class="chapters" style="${themeVars(b)}">${versesOf(b, c).map(v => `<button data-v="${v}" class="${read.has(v) ? 'done' : ''} ${how?.[v] || ''}" style="--f:0%">${v}</button>`).join('')}</div>
				<p class="legend${how ? ' hows' : ''}">${how ? '<span class="good">Good</span><span class="flag">Flagged</span><span class="fix">Corrected</span>' : `Filled: the verses ${together() ? 'everyone has' : 'you’ve'} ${T.word}.`}</p>`;
			box.querySelectorAll('.chapters button').forEach(bt => bt.onclick = () => { s.close(); pick(b, c, +bt.dataset.v) });
			box.querySelector('.go').onclick = e => { e.preventDefault(); s.close(); pick(b, c) };
		}
	}
	h.onclick = e => { const to = e.target.closest('a')?.dataset.to; if (!to) return; e.preventDefault(); if (to === 'books') b = null; c = null; draw() };
	const find = finder(q, s.querySelector('.hits'), x => { s.close(); pick(x.b, x.c, x.v1) });
	q.oninput = () => { b = c = null; q.after(q.value.trim() ? box : s.querySelector('.hits')); draw(); find() }; // (a book by that name before the verses)
	// Enter: a book alone, its chapters; with a chapter (and a verse), read there
	q.onkeydown = e => {
		if (e.key !== 'Enter') return;
		const r = refOf(q.value, T.books);
		if (!r) return q.blur(); // (words: what's found, without the keyboard over it)
		if (!r.c) { b = r.b; c = null; q.value = ''; q.blur(); find(); return draw() }
		s.close(); pick(r.b, r.c, r.v);
	};
	draw();
	if (!b && matchMedia('(pointer: fine)').matches) q.focus();
}
// Progress: the whole Bible, each Testament, every book (tap one to read it)
function openProgress() {
	const T = tally(), R = !!T.tr, seq = T.books, jb = R ? null : journeyBook();
	const sum = bs => bs.reduce(([r, t], b) => [r + T.count(b), t + totalVerses(b)], [0, 0]);
	const [r, t] = sum(seq), all = t ? r * 100 / t : 0;
	const nt = new Set(CANON.slice(CANON.indexOf('mat'))), part = bs => { const [a, z] = sum(bs); return z ? (a * 100 / z).toFixed(1) : '0.0' };
	const fin = b => T.count(b) >= totalVerses(b), done = seq.filter(fin).length, saved = Object.keys(S.liked).length;
	const row = b => { const [c, v] = posOf(b), n = T.count(b), p = Math.floor(n * 100 / (totalVerses(b) || 1));
		return `<button class="prow ${b === jb ? 'here' : ''}" data-b="${b}" style="${themeVars(b)}">${avatar(b)}<span>${esc(bookName(b))}${bookName(b) !== BOOK[b].en ? ` <small>${esc(BOOK[b].en)}</small>` : ''}</span>
			<small>${fin(b) ? `✓ ${T.word}` : n ? (R ? `${p}%` : `${p}% · at ${c}:${v}`) : b === jb ? 'up next' : ''}</small><span class="strip">${chaptersOf(b).map(c => `<i style="--f:${T.chap(b, c)}" title="${c}"></i>`).join('')}</span></button>` };
	const s = sheet(together() ? `Everyone’s progress · ${esc(label(T.tr || work()))}` : R ? `${T.yours} · ${esc(label(T.tr))}` : 'Your progress', `
		<div class="prog-top"><svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r="36" fill="none" stroke="var(--line)" stroke-width="9"/><circle cx="42" cy="42" r="36" fill="none" stroke="var(--accent)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${all * 2.262} 226.2" transform="rotate(-90 42 42)"/></svg>
			<div><div class="big">${all.toFixed(1)}%</div><div class="sm">of the Bible ${T.word}: ${r.toLocaleString()} of ${t.toLocaleString()} verses<br>${done} of ${seq.length} books finished${R ? '' : ` · ${saved} passage${saved === 1 ? '' : 's'} saved`}</div></div></div>
		<div class="split"><div><b>${part(seq.filter(b => !nt.has(b)))}%</b><small>Old Testament</small></div><div><b>${part(seq.filter(b => nt.has(b)))}%</b><small>New Testament</small></div></div>
		<p class="legend">${R ? 'Bible order' : S.order === 'canon' ? 'Bible order' : 'Your journey, in chronological order'}. Each book’s strip is its chapters, brighter as you ${T.verb || 'read'} them. Tap a book for its chapters.</p>
		${seq.map(row).join('')}`);
	s.querySelectorAll('.prow').forEach(bt => bt.onclick = () => { document.querySelectorAll('.sheet-bg').forEach(x => x.close?.()); openChapters(bt.dataset.b) });
}
// A book picked: read it now (where you were in it); the journey keeps its place
async function pick(b, c, v) {
	if (S.view === 'record') {
		const i = rec.list.findIndex(([x, y, z]) => x === b && (!c || y === c) && (!v || z >= v));
		return i < 0 ? toast(`Nothing left to record there${solo('record') ? '' : ': others have'}`) : show(recordCard(i), 'in-book');
	}
	if (S.view === 'edits' || S.view === 'comment') { // (proofreading, or writing: on from there)
		const x = v ? [b, c, v] : nextProof([b, c || 1, 1]); if (!x) return toast('You’ve been through all of it');
		if (S.view === 'edits') S.stage = 1;
		proofs = [x]; return show(proofCard(0), 'in-book');
	}
	if (isDone(b) && !c) restart(b); // (again, from the start)
	S.mode = b === journeyBook() ? 'journey' : 'detour'; S.detour = S.mode === 'detour' ? b : null; S.streak = S.bored = 0; S.patience = 10;
	show(passageCard(b, b === journeyBook() ? 'Your journey' : 'You picked it', c ? [c, v || versesOf(b, c)[0] || 1] : undefined), 'in-book');
}
// Your Bible palace (palace.js, loaded when it's wanted): the hall, or a book's room
const palace = () => loadScript('/swipe/palace.js').then(() => { window.palaceHere = true; return Palace });
// Yours sent again for your friends, if you've one here and it's changed (what you've saved or highlighted since): a little
// after the app's opened, and after you save or highlight something
const palaceSoon = (ms = 60e3) => { palaceSoon.t ||= setTimeout(() => { palaceSoon.t = 0; const L = load('swipe-palace', {}); if (S.auth && server() && navigator.onLine && (L.told || Object.keys(L.seen || {}).length || Object.keys(S.pal || {}).length)) palace().then(p => p.publish()).catch(e => console.warn('Palace:', e)) }, ms) };
const openPalace = (b, opts) => (speech.stop(), player.stop(), palace()).then(p => p.open(b, opts)).catch(e => toast('Couldn’t open your palace: ' + e.message));
// A chapter finished: anything earned for the palace since the last is given now, not in the middle of reading (a moment
// later: the swipe first); or something posted, counted for it
const earn = x => setTimeout(() => palace().then(p => p.news(x)).catch(e => console.warn('Palace:', e)), 600);
// It has: the palace's button lit until you've gone in, and confetti
function unlocked(names) {
	$('#palaceBtn').classList.add('lit');
	toast(`🏛 ${names[0]}${names.length > 1 ? ` and ${names.length - 1} more` : ''}: for your palace`);
	const cv = document.createElement('canvas'); cv.className = 'confetti'; document.body.append(cv);
	confetti(cv, ['#ffd166', '#ff3d6e', '#4cc9f0', '#80ed99', '#fff'], 2600, () => cv.remove());
}
if (load('swipe-palace', {}).queue?.length) $('#palaceBtn').classList.add('lit');
function help() {
	const h = document.createElement('div');
	h.id = 'help';
	h.innerHTML = `<div><h2>The Bible, a verse at a time</h2><div class="g">
		<b>↑</b><span>Swipe up: the next verse</span><b>↓</b><span>Swipe down: the verse before</span>
		<b>→</b><span>Swipe right: back to where you were</span><b>←</b><span>Swipe left: another book</span></div>
		<p class="hint">Double tap a verse to save it. Tap the reference to go anywhere. Hold a word to look it up; hold and drag to highlight.</p><button>Start reading</button></div>`;
	h.querySelector('button').onclick = () => { h.remove(); S.helped = true; persist(); askNotes() };
	document.body.append(h);
}
function sheet(title, html, opts = {}) {
	const bg = document.createElement('div');
	bg.className = 'sheet-bg';
	bg.innerHTML = `<div class="sheet${opts.peek ? ' peek' : ''}"><div class="grip"></div><div class="sheet-head"><h3>${title}</h3><button class="icon-btn x" title="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${opts.tabs || ''}<div class="sheet-body">${html}</div>${opts.foot || ''}</div>`;
	const close = () => { bg.remove(); document.removeEventListener('keydown', key); player.stop(); opts.onclose?.() };
	const key = e => { if (e.key === 'Escape') close() };
	bg.onclick = e => { if (e.target === bg) close() };
	bg.querySelector('.x').onclick = close;
	document.addEventListener('keydown', key);
	document.body.append(bg);
	bg.close = close;
	dragDown(bg);
	if (opts.peek) bg.querySelector('.sheet-head').addEventListener('click', e => { if (!e.target.closest('button')) bg.querySelector('.sheet').classList.remove('peek') });
	return bg;
}
// A button with two actions: a tap, and holding it (half a second; or a right click)
function holdable(b, tap, held) {
	let t = null, was = false;
	b.addEventListener('pointerdown', () => { was = false; clearTimeout(t); t = setTimeout(() => { was = true; navigator.vibrate?.(15); held() }, 500) });
	['pointerup', 'pointercancel', 'pointerleave'].forEach(e => b.addEventListener(e, () => clearTimeout(t)));
	b.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(t); if (!was) held(); was = true });
	b.onclick = () => { if (was) { was = false; return } tap() };
}
// A sheet dragged down far enough closes; less, it springs back
function dragDown(bg) {
	const sh = bg.querySelector('.sheet');
	let y0 = null, dy = 0, on = false, t0 = 0;
	const start = (y, t) => { if (t.closest('.compose, .pick, input, textarea') || t.closest('.sheet-body')?.scrollTop > 0) return; y0 = y; dy = 0; on = false; t0 = performance.now() };
	const move = (y, e) => {
		if (y0 == null) return;
		dy = y - y0;
		if (!on) { if (dy > 8) on = true; else { if (dy < -4) { y0 = null; sh.classList.remove('peek') } return } } // (up: a half sheet, all of it)
		if (e.cancelable) e.preventDefault();
		sh.style.transition = 'none'; sh.style.transform = `translateY(${Math.max(0, dy)}px)`;
	};
	const end = () => {
		if (y0 == null) return;
		y0 = null;
		if (!on) return;
		sh.style.transition = 'transform .16s ease-out';
		if (dy > 100 || dy / (performance.now() - t0) > .5) { sh.style.transform = 'translateY(100%)'; setTimeout(() => bg.close?.(), 150) }
		else sh.style.transform = '';
	};
	sh.addEventListener('touchstart', e => start(e.touches[0].clientY, e.target), {passive: true});
	sh.addEventListener('touchmove', e => move(e.touches[0].clientY, e), {passive: false});
	sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
	sh.querySelector('.sheet-head').addEventListener('mousedown', e => { if (e.target.closest('button')) return; start(e.clientY, e.target); const mm = ev => move(ev.clientY, ev), mu = () => { end(); removeEventListener('mousemove', mm); removeEventListener('mouseup', mu) }; addEventListener('mousemove', mm); addEventListener('mouseup', mu) });
}
// A Strong's number's entries, from below: the translation's language's Strong's dictionary (the words it's
// translated with there), your language's, Strong's own, and the Hebrew or Greek lexicon
const lexHeads = new Map();
async function lexEntry(path, sn) {
	const did = await engine.open(path); if (did == null) return null;
	if (!lexHeads.has(did)) lexHeads.set(did, engine.heads(did).then(hs => new Map(hs.map((h, i) => [h, i]))));
	const i = (await lexHeads.get(did)).get(sn.toLowerCase().replace(/^([gh])0*(\d+).*$/, '$1$2'));
	return i == null ? null : (await engine.render(did, [i]))[0];
}
// (a hold's lift: its click isn't one, on the word or on the sheet it opened)
function eatClick() {
	const eat = e => { e.stopPropagation(); e.preventDefault() };
	document.addEventListener('click', eat, {capture: true, once: true}); setTimeout(() => document.removeEventListener('click', eat, {capture: true}), 400);
}
const snOf = o => (/\{([GH]\d+)/.exec(o.s)?.[1] || /[GH]\d+/.exec(o.s)?.[0])?.replace(/^([GH])0*/, '$1');
// A word held in a verse, on any card (Read's or Create's), its entry: by its translation's own Strong's numbers; else by how
// it's been tagged (yours first); else the verse's Hebrew or Greek words, to pick from
async function lookUp(el) {
	const {b, c, v1} = current, tr = el.closest('.tr'), path = tr?.dataset.p || current.path, v = +(el.closest('.verse')?.dataset.v || v1), t = texts.get(path) || await openText(path), lang = langOf(path), ch = t.books.has(b) ? await t.chapter(b, c) : new Map();
	const x = ch.get(v), word = el.textContent, text = el.dataset.o ? current.text : tr ? el.dataset.o ? x?.text || '' : verseIn(t, ch, b, c, v)?.text || '' : x?.text || '';
	let at = +el.dataset.o || 0;
	if (!el.dataset.o) for (const w of (tr || el.closest('.tg-verse')).querySelectorAll('[data-w]')) { at = text.indexOf(w.textContent, at); if (w === el) break; at += w.textContent.length }
	const to = at + word.length;
	if (el.dataset.s) return openStrongs(el.dataset.s, word, lang, el.dataset.m);
	const ow = await origWords(b, c, v).catch(() => []);
	if (text && text === x?.text) {
		const own = x.strongs?.find(([a, z, sn]) => sn && a < to && z > at);
		if (own) return openStrongs(own[2], word, lang);
		const ts = (await tagsOf(path, b, c).catch(() => [])).filter(t => t.v === v).sort((p, q) => !!q.mine - !!p.mine);
		if (!tr && current.links) ts.unshift({links: packTag(current)}); // (tagging it now)
		for (const {links: l} of ts) {
			const {links, cut} = unpackTag(l), ws = new Set(wordsOf(text, lang, cut).filter(w => w.word && w.at < to && w.at + w.s.length > at).map(w => w.w));
			const o = ow[Object.keys(links).find(i => links[i].some(w => ws.has(w)))], sn = o && snOf(o);
			if (sn) return openStrongs(sn, `${word} · ${o.w}`, lang, o.m);
		}
	}
	if (!ow.length) return toast('The Hebrew and Greek aren’t on this device yet: try again with a connection');
	const s = sheet(`<span class="lex-w">${esc(word)}</span>`, `<p class="legend">This word isn’t tagged yet. Which one is it from?</p><div class="ows" translate="no"${origOf(b) === ORIG.ot ? ' dir="rtl"' : ''}>${ow.map((o, i) => `<button data-i="${i}"><b>${esc(o.w)}</b><small>${esc(o.g)}</small></button>`).join('')}</div>`);
	s.querySelectorAll('.ows button').forEach(k => k.onclick = () => { const o = ow[+k.dataset.i], sn = snOf(o); if (sn) openStrongs(sn, o.w, lang, o.m) });
}
async function openStrongs(sn, word, lang, gram) { // (gram: its grammar code, explained in the lexicon; two words run together, κἀγώ: two)
	const f = await engine.files, lex = sn[0].toUpperCase() === 'H' ? 'biblical-hebrew/bible/dict/hbo-tbesh.peak.m77' : 'ancient-greek/bible/dict/grc-tbesg.peak.m77';
	const own = l => f.dicts.find(d => d[0].endsWith(`/bible/dict/${l}-strongs.peak.m77`))?.[0];
	const paths = [...new Set([own(lang), own(S.ui), own('en'), lex].filter(Boolean))];
	const s = sheet(`<span class="lex-w">${esc(word)}</span> · ${esc(sn)}`, '<div class="empty">Loading…</div>', {peek: true}), body = s.querySelector('.sheet-body');
	const [gs, ...es] = await Promise.all([Promise.all((gram ? gram.split(/ \+ G\d+=/) : []).map(m => lexEntry(lex, m).catch(() => null))), ...paths.map(p => lexEntry(p, sn).catch(() => null))]);
	body.innerHTML = (gram ? `<div class="lex"><div class="sec"><span>Grammar</span> · <span translate="no">${esc(gram)}</span></div>${gs.map(g => g ? `<div class="lex-body">${clean(g.body.replace(/\t/g, '<br>'))}</div>` : '').join('')}</div>` : '') + es.map((e, i) => e && `<div class="lex"><div class="sec">${esc(label(paths[i]))}</div><div class="lex-body">${clean(e.body.replace(/\t/g, '<br>'))}</div></div>`).filter(Boolean).join('') || '<div class="empty">Nothing on it here</div>';
	body.querySelectorAll('[data-xref]').forEach(x => x.replaceWith(x.textContent)); // (its references: just text here)
}
// Notes' HTML, but only the harmless parts: tags we know, http(s) links
function clean(html) {
	html = String(html).replace(/<p-a>([^<]*)<\/p-a>/g, (m, r) => `<span data-xref="${esc(r)}">${r}</span>`); // A cross reference: tap it to read it
	const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
	const OK = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'B', 'I', 'EM', 'STRONG', 'BR', 'UL', 'OL', 'LI', 'A', 'SPAN', 'DIV', 'BLOCKQUOTE', 'SUP', 'SUB', 'SMALL', 'TABLE', 'TR', 'TD', 'TH', 'TBODY', 'THEAD']);
	const walk = n => {
		for (const ch of [...n.children]) {
			walk(ch);
			if (!OK.has(ch.tagName)) { ch.replaceWith(...ch.childNodes); continue }
			for (const a of [...ch.attributes]) if (!(ch.tagName === 'A' && a.name === 'href' && /^https?:/i.test(a.value)) && !(ch.tagName === 'SPAN' && a.name === 'data-xref' && /^[1-3]?[A-Z][a-z]{2} \d+\.\d+$/.test(a.value))) ch.removeAttribute(a.name);
			if (ch.tagName === 'A') { if (!ch.hasAttribute('href')) ch.replaceWith(...ch.childNodes); else { ch.target = '_blank'; ch.rel = 'noopener' } }
		}
	};
	walk(doc.body.firstChild);
	return doc.body.firstChild.innerHTML;
}
const hue = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) % 360; return h };
const since = t => { const a = ago(t); return a === 'now' ? 'just now' : /\d$/.test(a) ? 'on ' + a : a + ' ago' };
const ago = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'now' : s < 3600 ? `${s / 60 | 0}m` : s < 86400 ? `${s / 3600 | 0}h` : s < 604800 ? `${s / 86400 | 0}d` : new Date(t).toLocaleDateString() };
function toast(msg, act) { // (act: what a tap on it does)
	const t = $('#toast');
	t.onclick = act ? () => { t.hidden = true; act() } : null; t.style.pointerEvents = act ? 'auto' : '';
	t.textContent = msg; t.hidden = false; t.style.opacity = 1;
	clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.opacity = 0; setTimeout(() => t.hidden = true, 300) }, act ? 4500 : 2600);
}
// A book finished: "It's a match!"
// ---- Open translations, made together: S.collabs, {id: what's known of it (collabKept)}; S.refs, {id: your own references for it} ----
const collabKept = ({name, abbr, en, about, lang, base, full, refs, who, by, mine, can, people}) => ({name, abbr, en, about, lang, base, full, refs, who, by, mine, can, people});
const bibleShort = d => stripTags(d[2]).split(/\s*[(:;–—]|\s+from\s|\s+by\s/)[0].trim().slice(0, 60) || label(d[0]);
// As the server has them now: whether any you have changed (it's opened again, from the verses it's now made from)
function keepCollabs(cs) {
	let any = false;
	for (const x of cs) if (S.collabs?.[x.id]) { const now = collabKept(x); if (JSON.stringify(now) !== JSON.stringify(collabKept(S.collabs[x.id]))) { if (now.base !== S.collabs[x.id].base) texts.delete(x.id); S.collabs[x.id] = now; any = true } }
	if (any) persist();
	return any;
}
async function freshCollabs() { if (keepCollabs(await social.collabs())) { await loadTexts(); redraw() } }
const whoText = x => x.who === 'friends' ? `Only ${x.by || 'its owner'}’s friends can edit it` : x.who === 'invite' ? 'Only people who’ve been invited can edit it' : 'Anyone can edit it';
let langNames = {}; // {km: 'Khmer'}
// Another translation to work on: from Create's menu (done: once it's picked)
async function pickWork(done) {
	const ds = (await engine.files).dicts.filter(d => d[0].includes('/bible/text/')), now = work();
	let cs = Object.entries(S.collabs || {}).map(([id, x]) => ({id, ...x}));
	const s = sheet('What you’re working on', '<div class="set"><input type="search" class="trq" placeholder="Another: a language, a name" autocomplete="off"><div class="rows"></div><p class="legend">Only for what’s under Create. The Bibles you read stay as they are (Settings).</p></div>'), q = s.querySelector('input'), box = s.querySelector('.rows');
	const info = p => { const x = cs.find(x => x.id === p), d = ds.find(d => d[0] === p), l = langNames[langOf(p)] || langOf(p).toUpperCase(); return [x ? x.name : d ? isMine(p) ? d[2] : bibleShort(d) : label(p), x?.en ? `${x.en} · ${l}` : l, x ? x.mine ? 'Yours' : `By ${x.by || 'Anonymous'}` : d && isMine(p) ? 'Yours, on this device' : label(p)] };
	const draw = () => {
		const w = norm(q.value), mine = [now, ...S.trs].filter(p => p && p !== ORIGINAL), all = [...new Set([...mine, ...cs.map(x => x.id), ...(w ? ds.map(d => d[0]) : [])])];
		box.innerHTML = all.filter(p => !w || norm(`${info(p).join(' ')} ${label(p)} ${cs.find(x => x.id === p)?.abbr || ''} ${p}`).includes(w)).slice(0, 40).map(p => { const [n, l, by] = info(p); return `<div class="trrow" data-p="${esc(p)}"><span class="nm"><b translate="no">${esc(n)}</b><small><span>${esc(l)}</span> · <span>${esc(by)}</span></small></span>${p === now ? '<span class="add">✓</span>' : ''}</div>` }).join('') || '<p class="legend">None found</p>';
	};
	q.oninput = draw; draw();
	box.onclick = async e => {
		const p = e.target.closest('.trrow')?.dataset.p; if (!p) return;
		s.close(); if (p === now) return;
		const x = cs.find(x => x.id === p); if (x) S.collabs = {...S.collabs, [p]: collabKept(x)};
		const was = S.work; S.work = p;
		try { await loadTexts(); if (!texts.get(p)) throw 0 } catch (e) { S.work = was; toast('Couldn’t open it: are you offline?') }
		if (CREATE[S.view]) await apply(true); else { linkTag(); persist(); keepOffline().catch(() => {}); done?.() }
	};
	if (server()) social.collabs().then(xs => { cs = [...xs, ...cs.filter(x => !xs.some(y => y.id === x.id))]; if (s.isConnected) draw() }).catch(() => {});
}
// (on Translate's and Tag's cards: which one this is, and whose)
const nameTag = path => { const x = S.collabs?.[path]; return `<small><span translate="no">${esc(x?.name || label(path))}</span>${x && !x.mine ? ` · <span>By ${esc(x.by || 'Anonymous')}</span>` : ''}</small>` };
// Bibles picked, in order (list: changed as they are): yours offered first, any found by its name; own: your private ones too
async function pickBibles(el, list, {own, one, changed = () => {}} = {}) { // (one: only one)
	const ds = (await engine.files).dicts.filter(d => d[0].includes('/bible/text/') && (own || !isMine(d[0]))), all = [ORIGINAL, ...ds.map(d => d[0])];
	const info = p => { const d = ds.find(d => d[0] === p); return p === ORIGINAL ? [label(p), 'Hebrew and Greek, word by word'] : d ? [isMine(p) ? d[2] : bibleShort(d), `${p.split('/')[0].replace(/-/g, ' ')} · ${label(p)}`] : [label(p), ''] };
	const row = (p, end) => { const [n, sub] = info(p); return `<div class="trrow" data-p="${esc(p)}"><span class="nm"><b translate="no">${esc(n)}</b><small>${esc(sub)}</small></span>${end}</div>` };
	el.innerHTML = '<div class="rows on_"></div><input type="search" class="trq" placeholder="Add a Bible: a language, a name" autocomplete="off"><div class="rows more_"></div>';
	const q = el.querySelector('input'), a = el.querySelector('.on_'), z = el.querySelector('.more_');
	const draw = () => {
		const w = norm(q.value), left = all.filter(p => !list.includes(p));
		a.innerHTML = list.map((p, i) => row(p, `${i ? '<button class="up" title="Move up">↑</button>' : ''}<button class="rm" title="Remove">×</button>`)).join('');
		z.innerHTML = left.filter(p => w ? norm(`${info(p).join(' ')} ${p}`).includes(w) : S.trs.includes(p)).slice(0, 40).map(p => row(p, '<span class="add">+</span>')).join('') || (w ? '<p class="legend">None found</p>' : '');
	};
	q.oninput = draw;
	a.onclick = e => { const p = e.target.closest('.trrow')?.dataset.p, i = list.indexOf(p); if (e.target.closest('.rm')) list.splice(i, 1); else if (e.target.closest('.up')) list.splice(i - 1, 0, ...list.splice(i, 1)); else return; draw(); changed() };
	z.onclick = e => { const p = e.target.closest('.trrow')?.dataset.p; if (!p) return; if (one) list.length = 0; list.push(p); q.value = ''; draw(); changed() };
	draw();
}
// Its form, for its owner: its name, (a new one's) language, its references, who can edit it. go(what's in it) when it's sent
function collabForm(title, x, langs, go, onclose) {
	const base = x.base ? [x.base] : []; let full = !!x.full, guess = '';
	const refs = [...(x.refs || [])], people = new Set(x.people || []); let who = x.who || 'anyone';
	const s = sheet(title, `<div class="set">
		${langs ? '<p class="legend">Translated verse by verse (Create: Translate), each other’s approved there; the most approved show.</p>' : ''}
		<h4>The translation’s name</h4><div class="flds">
			<label><span>In its own language</span><input type="text" id="cn" name="translation-title" autocomplete="off" maxlength="60" value="${esc(x.name || '')}"></label>
			<label><span>In English</span><input type="text" id="cen" autocomplete="off" maxlength="60" value="${esc(x.en || '')}"></label>
			<label><span>Abbreviation, shown beside its verses</span><input type="text" id="cab" autocomplete="off" maxlength="12" value="${esc(x.abbr || '')}"></label>
			<label><span>A short description</span><textarea id="cds" rows="2" maxlength="300">${esc(x.about || '')}</textarea></label></div>
		${langs ? `<h4>The language it’s in</h4><div class="row"><input type="text" id="cl" list="cls" autocomplete="off" placeholder="A language, or its code (km, en, tpu)"><datalist id="cls">${langs.map(([c, n]) => `<option value="${esc(c)}">${esc(n)}</option>`).join('')}</datalist></div>` : ''}
		${langs ? '<h4>Start</h4><div class="chips"><button class="chip fl" data-v="">From scratch</button><button class="chip fl" data-v="1">From a Bible’s text</button></div><div id="base"></div>' : ''}
		<h4>Reference translations</h4><p class="legend">Shown under each verse, to translate from. Anyone can choose others for themselves.</p><div id="refs"></div>
		<h4>Who can edit it</h4><div class="chips">${[['anyone', 'Anyone'], ['friends', 'My friends'], ['invite', 'Only who I invite']].map(([k, l]) => `<button class="chip wh" data-k="${k}">${l}</button>`).join('')}</div><div class="rows" id="ppl"></div>
		<p class="legend">Everyone can still read it, flag verses and comment.</p>
		<div class="row" style="margin-top:14px"><button class="btn" id="cgo">${langs ? 'Start it' : 'Save'}</button></div></div>`, {onclose});
	pickBibles(s.querySelector('#refs'), refs);
	const based = () => { const cl = s.querySelector('#cl'); if (full && base[0] && (!cl.value || cl.value === guess)) cl.value = guess = langOf(base[0]) }; // (the text it starts as: its language, too)
	const start = () => { s.querySelectorAll('.fl').forEach(c => c.classList.toggle('on', !!c.dataset.v === full)); const el = s.querySelector('#base'); if (full) pickBibles(el, base, {one: true, changed: based}); else el.innerHTML = ''; based() };
	s.querySelectorAll('.fl').forEach(c => c.onclick = () => { full = !!c.dataset.v; start() });
	if (langs) start();
	let fs = friendsKept()?.friends;
	const draw = () => {
		s.querySelectorAll('.wh').forEach(c => c.classList.toggle('on', c.dataset.k === who));
		s.querySelector('#ppl').innerHTML = who !== 'invite' ? '' : fs?.length ? fs.map(f => `<div class="trrow nt${people.has(f.code) ? ' on' : ''}" data-f="${esc(f.code)}"><span class="nm"><b translate="no">${esc(f.name)}</b></span><span class="tog"></span></div>`).join('') : '<p class="legend">Add friends first, then invite them here.</p>';
	};
	s.querySelectorAll('.wh').forEach(c => c.onclick = () => { who = c.dataset.k; draw() });
	s.querySelector('#ppl').onclick = e => { const f = e.target.closest('.trrow')?.dataset.f; if (!f) return; people.has(f) ? people.delete(f) : people.add(f); draw() };
	if (S.auth) net(`${server()}/v1/friends?suggest=0`, {headers: authed()}).then(r => r.ok && r.json()).then(j => { if (j) { const {suggested, sugAt} = friendsKept() || {}; fs = friendsKept({suggested, sugAt, ...j}).friends; draw() } }).catch(() => {});
	draw();
	s.querySelector('#cgo').onclick = async e => {
		const b = e.target, [name, en, abbr, about] = ['#cn', '#cen', '#cab', '#cds'].map(q => s.querySelector(q).value.replace(/\s+/g, ' ').trim()), typed = s.querySelector('#cl')?.value.trim().toLowerCase();
		const lang = langs ? langs.find(([c, n]) => c === typed || typed && n.toLowerCase().includes(typed))?.[0] || typed : x.lang;
		if (!name || !/^[a-z]{2,4}$/.test(lang) || (full ? !base.length : !refs.length)) return toast(!name ? 'Give it a name' : full && !base.length ? 'Pick the Bible to start from' : !full && !refs.length ? 'Pick a Bible to translate from' : 'Which language? Its 2–4 letter code (km, en, tpu)');
		b.disabled = true;
		try {
			const from = full ? base[0] : refs[0], r = await net(`${server()}/v1/collab`, {method: 'POST', headers: {'Content-Type': 'application/json', ...authed()}, body: JSON.stringify({id: x.id, title: name, abbr, en, about, lang, refs, base: from, full, who, people: [...people]})}), j = await r.json();
			if (!r.ok) throw new Error(j.error || r.status);
			go({id: j.id, name, abbr, en, about, lang, base: from, full, refs, who, people: [...people], by: S.auth.name, mine: true, can: true}); s.close();
		} catch (e) { b.disabled = false; toast('Couldn’t save it: ' + (e.offline ? 'no connection' : e.message)) }
	};
}
// One started: -> it, or null
async function startCollab() {
	if (!server()) { toast('Translating together needs the comments server'); return null }
	if (!S.auth && !await ready()) return null;
	const ab = (await engine.files).abbr || {}, langs = Object.keys(ab).map(l => [ab[l][0], l[0].toUpperCase() + l.slice(1).replace(/-/g, ' ')]).filter(([c]) => c);
	let done = null;
	return new Promise(res => collabForm('Start an open translation', {}, langs, x => { done = x; S.collabs = {...S.collabs, [x.id]: collabKept(x)}; persist() }, () => res(done)));
}
// One's page: its owner's to change; for anyone else, whose it is, who can edit it, and their own references
function openCollab(id, done) {
	const x = S.collabs[id], after = async () => { texts.delete(id); if (allTexts().includes(id)) await apply(true); else persist(); done?.() };
	if (x.mine) return collabForm('Your translation', {id, ...x, refs: theirRefs(id)}, null, y => { S.collabs[id] = collabKept(y); if (S.refs) delete S.refs[id]; after() });
	const refs = [...refsOf(id)], was = refs.join();
	const s = sheet(`<span translate="no">${esc(x.name)}</span>`, `<div class="set">${x.en || x.abbr ? `<p translate="no"><b>${esc([x.en, x.abbr].filter(Boolean).join(' · '))}</b></p>` : ''}${x.about ? `<p translate="no">${esc(x.about)}</p>` : ''}<p class="legend"><span>By ${esc(x.by || 'Anonymous')}</span> · <span>${esc(whoText(x))}</span></p>
		<h4>Reference translations</h4><p class="legend">Shown under each verse, to translate from. What you choose here is only for you.</p><div id="refs"></div>
		<div class="row"><button class="btn" id="theirs">Use the owner’s choice</button></div></div>`, {onclose: () => {
		if (refs.join() === was || !refs.length) return;
		S.refs = {...S.refs, [id]: refs}; if (refs.join() === theirRefs(id).join()) delete S.refs[id];
		after();
	}});
	const draw = () => pickBibles(s.querySelector('#refs'), refs, {own: true}); draw();
	s.querySelector('#theirs').onclick = () => { refs.splice(0, refs.length, ...theirRefs(id)); draw() };
}
// When the app's files were last changed, as this device has them
const appVersion = f => new Date(Math.max(...f.core.filter(c => /^\/?(swipe\/|peakworker|sw\.js)/.test(c[0])).map(c => c[1])) * 1000).toLocaleString([], {day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'});
// The newest app, now: the service worker's own new version first, if there's one, then its files, all downloaded again
async function updateApp() {
	if (!navigator.onLine) throw new Error('Are you offline?');
	const reg = await navigator.serviceWorker?.getRegistration();
	if (!reg) return; // (nothing's kept: a reload has it)
	const wait = (ms, go) => new Promise((res, rej) => { setTimeout(() => rej(new Error('Couldn’t download it all: try again in a few minutes')), ms); go(res) });
	await Promise.race([reg.update().catch(() => {}), new Promise(r => setTimeout(r, 6e3))]); // (it can wait on what the worker's busy with: not for ever)
	const w = reg.installing || reg.waiting;
	if (w) await wait(90e3, res => { const on = () => ['activated', 'redundant'].includes(w.state) && res(); w.addEventListener('statechange', on); on() });
	const r = await wait(90e3, res => { const c = new MessageChannel(); c.port1.onmessage = e => res(e.data); reg.active.postMessage({type: 'update'}, [c.port2]) });
	if (r.error) throw new Error(r.error);
}
// A file of your own, picked: its name, its language, which kind; opened, to see that it has verses; then kept. Its entry
// in the list (mineEntry), or null
async function openMine(lang, langs) {
	const file = await new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.onchange = () => res(i.files[0]); i.oncancel = () => res(null); i.click() }); // (any file: phones grey out kinds they don't know)
	if (!file) return null;
	const buf = await file.arrayBuffer(), magic = (a, z) => String.fromCharCode(...new Uint8Array(buf.slice(a, z)));
	const m77 = magic(0, 4) === 'MSA7'; if (!m77 && magic(4, 8) !== 'Peak') { toast('That’s not a PeakSlab file (.peak or .peak.m77)'); return null }
	const base = file.name.replace(/\.peak.*$/i, ''), l0 = /^(?!my-)([a-z]{2,3})-/i.exec(base)?.[1].toLowerCase();
	let done = null, kind = /note|comment/i.test(base) ? 'notes' : 'text';
	return new Promise(res => {
		const s = sheet('A file of your own', `<div class="set">
			<h4>Its name</h4><div class="row"><input type="text" id="mn" maxlength="30" value="${esc(base.slice(0, 30))}"></div>
			<h4>Its language</h4><div class="row"><input type="text" id="ml" list="mls" value="${esc(l0 || lang)}"><datalist id="mls">${langs.map(([c, n]) => `<option value="${esc(c)}">${esc(n)}</option>`).join('')}</datalist></div>
			<h4>What it is</h4><div class="chips"><button class="chip mk" data-k="text">A Bible</button><button class="chip mk" data-k="notes">A commentary</button></div>
			<div class="row" style="margin-top:14px"><button class="btn" id="mgo">Add it</button></div>
			<p class="legend">It stays on this device: nobody else sees it, and it isn’t on your other devices. Keep the file: clearing the browser’s data removes it from here.</p></div>`, {onclose: () => res(done)});
		const pick = () => s.querySelectorAll('.mk').forEach(c => c.classList.toggle('on', c.dataset.k === kind)); pick();
		s.querySelectorAll('.mk').forEach(c => c.onclick = () => { kind = c.dataset.k; pick() });
		s.querySelector('#mgo').onclick = async e => {
			const name = s.querySelector('#mn').value.trim(), typed = s.querySelector('#ml').value.trim().toLowerCase(), l = langs.find(([c]) => c === typed)?.[0] || langs.find(([, n]) => typed && n.toLowerCase().includes(typed) && typed.length > 3)?.[0] || typed;
			if (!name || !/^[a-z]{2,4}$/.test(l)) return toast(name ? 'Which language? Its 2–4 letter code (km, en, tpu)' : 'Give it a name');
			// (numbered by its name: the same file on another device, or a newer one, has the same highlights)
			const n = [...name.toLowerCase()].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261).toString(36), p = `mine/bible/${kind}/${l}-my_${n}.peak${m77 ? '.m77' : ''}`;
			if (Object.keys(S.mine || {}).some(x => noteKey(x) === noteKey(p))) return toast('You have one by that name: delete it first, or give this another name');
			const b = e.target; b.disabled = true;
			try {
				await blobs.put(p, buf);
				const x = {name, ts: Date.now(), size: buf.byteLength}, d = mineEntry(p, x); (await engine.files).dicts.push(d);
				// (a damaged one may never answer)
				const heads = await Promise.race([engine.open(p).then(did => did == null ? null : engine.heads(did)), new Promise(r => setTimeout(r, 15e3))]);
				if (!heads) throw new Error('it couldn’t be read');
				if (!heads.some(h => REF.test(h) && CANON.includes(h.slice(0, 3)))) throw new Error('it has no verses (its entries should be named like gen 1.1)');
				(S.mine ||= {})[p] = x; persist(); navigator.storage?.persist?.().catch(() => {}); // (asked not to clear it when the phone's full)
				done = d; s.close();
			} catch (x) { console.warn(x); await dropMine(p); b.disabled = false; toast('Couldn’t add it: ' + x.message) }
		};
	});
}
async function dropMine(p) {
	engine.forget(p); texts.delete(p); notes.delete(p); await blobs.del(p).catch(() => {});
	const ds = (await engine.files).dicts, i = ds.findIndex(d => d[0] === p); if (i >= 0) ds.splice(i, 1);
	delete S.mine?.[p]; persist();
}
async function openSettings() {
	const f = await engine.files, ab = f.abbr || {};
	const bibles = f.dicts.filter(d => d[0].includes('/bible/text/'));
	const nps = await allNotes(), dir = p => p.split('/')[0];
	const langs = [...new Set([...bibles, ...nps].map(d => dir(d[0])))].filter(l => l !== 'mine');
	let trs = [...S.trs], nts = [...await notePaths()];
	const title = l => `${ab[l]?.[3] || ''} ${l[0].toUpperCase() + l.slice(1).replace(/-/g, ' ')}`;
	const UI_NAME = {en: 'English', km: 'ខ្មែរ (Khmer)'}, uis = ['en', ...uiLangs(f)];
	const s = sheet('Settings', `<div class="set">
		<h4>The app’s language</h4>
		<div class="chips">${uis.map(l => { const d = Object.keys(ab).find(k => ab[k][0] === l); return `<button class="chip ui-l${(S.ui || 'en') === l ? ' on' : ''}" data-l="${l}" translate="no">${UI_NAME[l] || (d ? d[0].toUpperCase() + d.slice(1) : l)}</button>` }).join('')}</div>
		<h4>Bibles</h4>
		<div class="rows" id="mine"></div>
		<p class="legend">Shown together, in this order: the first is the one you read and listen to. What you work on under Create is chosen there.</p>
		<input type="search" class="trq" id="trq" placeholder="Add a Bible: a language, a name" autocomplete="off">
		<div class="rows" id="found"></div>
		<details class="lang"><summary>Credits and licenses</summary><div id="creds" translate="no"></div></details>
		<button class="btn" id="mineNew">+ Open a file of your own</button>
		<p class="legend"><span>A Bible or a commentary made for PeakSlab (.peak or .peak.m77). It stays on this device: nobody else sees it.</span> <a href="/peakgen.html" target="_blank">Make one</a></p>
		<button class="btn" id="collabNew">+ Start an open translation</button>
		<p class="legend">One you and others can edit, from scratch or from a Bible that’s here already. The rest are closed.</p>
		<h4>Commentaries</h4>
		<div class="rows" id="ntlist"></div>
		<p class="legend">In each verse’s comments. Downloaded once, then offline.</p>
		<h4>Reading</h4>
		<div class="chips"><button class="chip lay" data-v="stack">Verse by verse</button><button class="chip lay" data-v="cols">Side by side</button></div>
		<div class="chips" style="margin-top:6px"><button class="chip gl-c" title="Each Hebrew and Greek word’s meaning in English, under it">Glosses under the Hebrew and Greek</button><button class="chip gm-c" title="Each Hebrew and Greek word’s grammar, under it. Hold a word for what it means">Grammar under the Hebrew and Greek</button></div>
		<div class="chips" style="margin-top:6px"><button class="chip ord-c" data-v="canon">Bible order</button><button class="chip ord-c" data-v="chrono">Chronological</button></div>
		<div class="row"><button class="btn" id="szm">A−</button><span id="szv">${S.size}px</span><button class="btn" id="szp">A+</button></div>
		<p class="legend">Listening (its speed, whose voice, a sleep timer): hold Listen on a card.</p>
		<h4>Picture quality</h4>
		<div class="chips"><button class="chip qu" data-v="low">Low</button><button class="chip qu" data-v="mid">Medium</button><button class="chip qu" data-v="high">High</button></div>
		<p class="legend">The moving background and the Bible palace: lower is easier on the battery, higher is sharper and smoother.</p>
		<h4>You</h4>
		<div class="row" id="acct"></div>
		<div class="row" id="nmRow"><input type="text" id="nm" maxlength="40" value="${esc(S.name)}" placeholder="Your name (on comments): Anonymous"></div>
		<div class="row"><button class="btn" id="prog">Progress</button><button class="btn" id="savedList">Saved verses <small translate="no">(${Object.keys(S.liked).length})</small></button></div>
		<h4>The app</h4>
		<div class="row"><button class="btn" id="upd">Update now</button><span class="legend"><span>Version</span> <span translate="no" id="ver">${appVersion(f)}</span></span></div>
		<details class="lang"><summary>More</summary>
			<div class="sub">Comments server</div>
			<div class="row"><input type="url" id="srv" value="${esc(S.server)}" placeholder="${esc(COMMENTS_SERVER || 'None: comments stay on this device')}"></div>
			<p class="legend">${COMMENTS_SERVER ? 'Leave it empty for the app’s own server.' : 'Set up one with utils/swipe-server (a free Cloudflare Worker) and everyone using the app shares comments and likes.'}</p>
			<div class="sub">Start over</div>
			<div class="row"><button class="btn warn" id="reset">Choose what to forget…</button></div>
		</details>
	</div>`);
	// Bibles: yours (in order: up, remove), then the others to add (your languages' until you search), and the
	// translations made together; commentaries: your languages'
	const langName = l => l === 'mine' ? 'Yours, on this device' : title(l).trim(), short = bibleShort;
	let collabs = Object.entries(S.collabs || {}).map(([id, x]) => ({id, ...x}));
	social.collabs().then(cs => { const had = new Set(collabs.map(x => x.id)); keepCollabs(cs); collabs = [...collabs.map(x => cs.find(y => y.id === x.id) || x), ...cs.filter(x => !had.has(x.id))]; drawChips() }).catch(() => {});
	const info = p => { // [its name, under it]
		const d = bibles.find(d => d[0] === p), x = collabs.find(x => x.id === p);
		if (p === ORIGINAL) return [label(p), 'Hebrew and Greek, word by word'];
		if (x) return [x.name, `${[x.abbr, x.en].filter(Boolean).map(s => s + ' · ').join('')}${x.mine ? 'Yours' : x.by ? `By ${x.by}` : 'Made together'} · ${langName(Object.keys(ab).find(k => ab[k][0] === x.lang) || x.lang)}${x.verses != null ? ` · ${x.verses.toLocaleString()} verses` : ''}`];
		return d ? isMine(p) ? [d[2], `${langName('mine')} · ${langOf(p).toUpperCase()}`] : [short(d), `${langName(dir(p))} · ${label(p)}`] : [label(p), ''];
	};
	const row = (p, end, cls = '') => { const [n, sub] = info(p); return `<div class="trrow${cls}" data-p="${esc(p)}"><span class="nm"><b>${esc(n)}</b><small>${esc(sub)}</small></span>${end}</div>` };
	const myLangs = () => [...new Set(trs.map(langOf))];
	const DEL = '<button class="del" title="Delete it from this device">🗑</button>';
	const drawChips = () => {
		s.querySelector('#mine').innerHTML = trs.map((p, i) => row(p, `${collabs.some(x => x.id === p) ? '<button class="co" title="Its name, references, who can edit it">⚙</button>' : ''}${i ? '<button class="up" title="Move up">↑</button>' : ''}<button class="rm" title="Remove">×</button>`, ' on').replace('<span class="nm">', `<span class="ord">${i + 1}</span><span class="nm">`)).join('') || '<p class="legend">Pick at least one</p>';
		// (whose each is, its license and what's changed: its description; an open translation's, the Bible it began as)
		s.querySelector('#creds').innerHTML = [...new Set(trs.map(p => { const x = collabs.find(x => x.id === p); return x?.full ? x.base : p }))].map(p => bibles.find(d => d[0] === p && !isMine(p))).filter(Boolean).map(d => `<p class="legend">${d[2]}</p>`).join('');
		const q = norm(s.querySelector('#trq').value), mineL = myLangs();
		const all = [...bibles.map(d => d[0]).filter(isMine), ORIGINAL, ...bibles.map(d => d[0]).filter(p => !isMine(p)), ...collabs.map(x => x.id)].filter(p => !trs.includes(p));
		const hit = p => { const [n, sub] = info(p); return norm(`${n} ${sub} ${p}`).includes(q) };
		const shown = q ? all.filter(hit) : all.filter(p => p === ORIGINAL || isMine(p) || mineL.includes(langOf(p)) || collabs.some(x => x.id === p && x.mine));
		s.querySelector('#found').innerHTML = shown.slice(0, 80).map(p => row(p, (isMine(p) ? DEL : '') + '<span class="add">+</span>')).join('')
			+ (q && !shown.length ? '<p class="legend">None found</p>' : '') + (!q ? `<p class="legend">Search for another language’s (${langs.length} languages).</p>` : '');
		s.querySelector('#ntlist').innerHTML = nps.filter(d => mineL.includes(langOf(d[0])) || isMine(d[0]) || nts.includes(d[0])).map(d => `<div class="trrow nt${nts.includes(d[0]) ? ' on' : ''}" data-p="${esc(d[0])}"><span class="nm"><b>${esc(NOTE_NAMES[noteKey(d[0])] || short(d))}</b><small>${esc(langName(dir(d[0])))} · ${(d[7] / 1e6).toFixed(1)} MB</small></span>${isMine(d[0]) && !nts.includes(d[0]) ? DEL : ''}<span class="tog"></span></div>`).join('') || '<p class="legend">None in your Bibles’ languages</p>';
		s.querySelectorAll('.lay').forEach(c => c.classList.toggle('on', c.dataset.v === S.layout));
		s.querySelector('.gl-c').classList.toggle('on', !!S.gloss); s.querySelector('.gm-c').classList.toggle('on', !!S.gram);
		s.querySelectorAll('.ord-c').forEach(c => c.classList.toggle('on', c.dataset.v === S.order));
	};
	s.querySelector('#trq').oninput = drawChips;
	s.querySelector('#mine').onclick = e => {
		const p = e.target.closest('.trrow')?.dataset.p, i = trs.indexOf(p);
		if (e.target.closest('.co')) return openCollab(p, () => { collabs = collabs.map(x => x.id === p ? {...x, ...S.collabs[p]} : x); drawChips() });
		if (e.target.closest('.rm')) trs.splice(i, 1);
		else if (e.target.closest('.up')) trs.splice(i - 1, 0, ...trs.splice(i, 1));
		else return;
		drawChips();
	};
	const drop = async p => {
		if (!confirm(`Delete “${label(p)}” from this device?`)) return;
		await dropMine(p); for (const xs of [bibles, nps]) { const i = xs.findIndex(d => d[0] === p); if (i >= 0) xs.splice(i, 1) }
		drawChips();
	};
	s.querySelector('#mineNew').onclick = async () => {
		const d = await openMine(langOf(trs[0] || S.trs[0]), Object.keys(ab).map(l => [ab[l][0], langName(l)]).filter(([c]) => c)); if (!d) return;
		if (d[0].includes('/notes/')) { nps.push(d); nts.push(d[0]) } else { bibles.push(d); trs.push(d[0]) }
		drawChips(); toast('Added');
	};
	s.querySelector('#found').onclick = e => {
		const p = e.target.closest('.trrow')?.dataset.p; if (!p) return;
		if (e.target.closest('.del')) return drop(p);
		const x = collabs.find(x => x.id === p);
		if (x) S.collabs = {...S.collabs, [p]: collabKept(x)};
		trs.push(p); s.querySelector('#trq').value = ''; drawChips();
	};
	s.querySelector('#ntlist').onclick = e => {
		const p = e.target.closest('.trrow')?.dataset.p; if (!p) return;
		if (e.target.closest('.del')) return drop(p);
		const i = nts.indexOf(p); i >= 0 ? nts.splice(i, 1) : nts.push(p); drawChips();
	};
	s.querySelector('#collabNew').onclick = async () => {
		const x = await startCollab();
		if (!x) return;
		collabs = [{...x, mine: true, verses: 0}, ...collabs]; drawChips();
		S.work = x.id; await apply(true); toast('It’s what Create works on now');
	};
	s.querySelectorAll('.lay').forEach(c => c.onclick = () => { S.layout = c.dataset.v; drawChips() });
	s.querySelectorAll('.qu').forEach(c => { c.classList.toggle('on', c.dataset.v === (S.quality || 'mid')); c.onclick = () => { S.quality = c.dataset.v; persist(); s.querySelectorAll('.qu').forEach(x => x.classList.toggle('on', x === c)); backdrop.run() } });
	s.querySelector('.gl-c').onclick = () => { S.gloss = !S.gloss; glosses(); drawChips() };
	s.querySelector('.gm-c').onclick = () => { S.gram = !S.gram; glosses(); drawChips() };
	s.querySelectorAll('.ord-c').forEach(c => c.onclick = () => { S.order = c.dataset.v; drawChips() });
	const size = d => { S.size = Math.max(13, Math.min(28, S.size + d)); s.querySelector('#szv').textContent = S.size + 'px'; document.documentElement.style.setProperty('--size', S.size + 'px') };
	s.querySelector('#szm').onclick = () => size(-1);
	s.querySelector('#szp').onclick = () => size(1);
	s.querySelector('#prog').onclick = openProgress;
	s.querySelectorAll('.ui-l').forEach(c => c.onclick = async () => { // (its words first, so that they're here)
		try { if (c.dataset.l !== 'en') await fetch(langFile(c.dataset.l)).then(r => { if (!r.ok) throw new Error(r.status) }) } catch (e) { return toast(`Couldn’t load it: ${e.message}`) }
		S.ui = c.dataset.l; persist(); location.reload();
	});
	s.querySelector('#upd').onclick = async e => {
		const b = e.target; b.disabled = true; b.textContent = 'Updating…';
		try { await updateApp(); s.close(); location.reload() } catch (x) { toast(x.message); b.disabled = false; b.textContent = 'Update now' }
	};
	s.querySelector('#savedList').onclick = () => { s.close(); openSaved() };
	s.querySelector('#reset').onclick = () => { s.close(); openStartOver(ks => { if (ks.includes('places')) current = null; apply(true) }) };
	drawChips();
	// Signed in (with a picture, and a way out), or a button to, if the server has Google; else your name, typed
	const drawAcct = async () => {
		const {google: g, names} = await social.config(), a = s.querySelector('#acct');
		s.querySelector('#nmRow').hidden = !!(g || S.auth);
		a.innerHTML = S.auth ? `${S.auth.picture ? `<img class="me" src="${esc(S.auth.picture)}" alt="" referrerpolicy="no-referrer">` : ''}<span>Signed in as <b>${esc(S.auth.name)}</b></span><button class="btn" id="out">Sign out</button>${names ? '<button class="btn" id="pw">Name and password</button>' : ''}`
			: g ? '<button class="btn" id="in">Sign in</button><span class="legend">to comment, record and correct</span>' : '';
		a.insertAdjacentHTML('afterend', s.querySelector('#pd') ? '' : `<p class="legend" id="pd">${PUBLIC}</p>`);
		a.querySelector('#out')?.addEventListener('click', () => { signOut(); drawAcct() });
		a.querySelector('#pw')?.addEventListener('click', setPassword);
		a.querySelector('#in')?.addEventListener('click', async () => { await signIn(); drawAcct() });
	};
	drawAcct();
	const close = s.close, was = () => JSON.stringify([S.layout, S.size, S.order, S.notes, S.server, S.gloss, S.gram]), before = was();
	s.close = () => {
		close();
		S.name = s.querySelector('#nm').value.trim().slice(0, 40);
		const srv = s.querySelector('#srv').value.trim();
		if (srv !== S.server) { S.server = srv; if (S.auth) signOut(); social.reset() }
		const trChanged = trs.length && trs.join() !== S.trs.join();
		if (trs.length) S.trs = trs;
		if (nts.join() !== (S.notes || []).join()) S.notes = nts;
		S.notesAsked = [...new Set([...(S.notesAsked || []), ...nts.map(langOf)])]; // (picked here: asked)
		if (trChanged || was() !== before) apply(trChanged).then(askNotes); else persist();
	};
	s.onclick = e => { if (e.target === s) s.close() };
	s.querySelector('.x').onclick = s.close;
}
// Everything the app needs, kept on this device (the service worker downloads what it hasn't got, and keeps it up to
// date): the app, your translations and commentaries, the Hebrew and Greek with their lexicons and Strong's, and
// your translations' audio Bibles with the voice that plays them
async function keepOffline() {
	navigator.storage?.persisted?.().then(p => p || navigator.storage.persist()).catch(() => {}); // (asked not to clear it all when the phone's short of room)
	const f = await engine.files, ds = f.dicts.map(d => d[0]), langs = [...new Set([...S.trs.map(langOf), S.ui || 'en', 'en'])], trs = allTexts().flatMap(filesOf);
	// (in this order, once a Bible's here to read; what you ask for meanwhile goes before all of it)
	const voice = p => /^(tnefar|codec2)\.wasm$/.test(p), core = f.core.map(c => c[0]).filter(p => !p.startsWith('swipe/lang/') || p === langFile(S.ui).slice(1)); // (of the languages: yours)
	const paths = [...core.filter(p => !voice(p)),
		...trs, ...(S.notes || []), TSK, ORIG.ot, ORIG.nt, 'biblical-hebrew/bible/dict/hbo-tbesh.peak.m77', 'ancient-greek/bible/dict/grc-tbesg.peak.m77',
		...ds.filter(p => langs.some(l => p.endsWith(`/bible/dict/${l}-strongs.peak.m77`))),
		...core.filter(voice), ...ds.filter(p => trs.some(t => p.startsWith(`${t.split('/')[0]}/bible/audio/${noteKey(t)}-`))), ...ds.filter(p => p.startsWith('tnefar/aux/tnefar-'))];
	if ('serviceWorker' in navigator) (await navigator.serviceWorker.ready).active?.postMessage({type: 'keep', paths: [...new Set(paths)].filter(p => !isMine(p))});
	for (const p of paths) if (HQ.readings.includes(readingOf(p))) { await fetch(startsFile(p), {priority: 'low'}).then(r => r.arrayBuffer()).catch(() => {}); break } // (its words' timing: the service worker keeps it as it passes)
}
addEventListener('online', () => keepOffline().catch(() => {}));
// Till a Bible's here: the page isn't held up. On a first visit there's a verse to read meanwhile, Settings and Friends
// open, and whatever needs the Bible says that it's still coming (starting: true, then false; or 'failed')
let starting = true;
const STARTER = {'english/bible/text/en-bsb.peak.m77': ['Genesis 1:1', 'In the beginning God created the heavens and the earth.'],
	'khmer/bible/text/km-ulb.peak.m77': ['លោកុប្បត្តិ 1:1', 'កាល\u200bដំបូង\u200bឡើយ ព្រះជាម្ចាស់\u200bបាន\u200bបង្កើត\u200bស្ថានសួគ៌ និង\u200bផែនដី។']};
function notYet() {
	if (starting) { toast(starting === 'failed' ? 'The Bible couldn’t be downloaded: check your connection and reload' : 'The Bible is still downloading: wait for it to finish'); $('#loading')?.classList.add('nudge'); setTimeout(() => $('#loading')?.classList.remove('nudge'), 400) }
	return !!starting;
}
document.addEventListener('click', e => { if (starting && e.target.closest('#palaceBtn, #modes button, .friend:not(.ask), #prog, #savedList, #reset, #mineNew, #collabNew, .co') && notYet()) { e.stopPropagation(); e.preventDefault() } }, true);
function starter() {
	const l = $('#loading'), x = STARTER[S.trs[0]]; if (!l || !x) return;
	l.classList.add('first');
	l.insertAdjacentHTML('afterbegin', `<div translate="no"><p>${x[1]}</p><b>${x[0]}</b></div>`);
	let at = null;
	l.onpointerdown = e => { at = e };
	l.onpointerup = e => { if (at && Math.hypot(e.clientX - at.clientX, e.clientY - at.clientY) > 30) notYet(); at = null };
	l.onwheel = notYet;
	backdrop.set(themeOf('gen', 1));
}
function status(msg) { const m = $('#loadMsg'); if (m) m.textContent = msg }
// Your Bibles, opened. Those on this device are waited for, and no others: one that still has to be downloaded shows when
// it's here (the card drawn again), unless there's nothing else to read, or it's the one worked on. (booting: the app's start)
let loaded = Promise.resolve(); // (all of them, or not to be had)
const onDevice = async p => p === ORIGINAL ? (await Promise.all([ORIG.ot, ORIG.nt].map(onDevice))).every(Boolean) : S.collabs?.[p] ? onDevice(S.collabs[p].base) : isMine(p) || !!await caches.match('/' + p).catch(() => null);
async function loadTexts(booting) {
	langNames = Object.fromEntries(Object.entries((await engine.files.catch(() => null))?.abbr || {}).map(([l, a]) => [a[0], l[0].toUpperCase() + l.slice(1).replace(/-/g, ' ')]));
	const ps = allTexts(), here = await Promise.all(ps.map(onDevice));
	if (booting && !here.includes(true)) starter();
	const opening = ps.map(p => openText(p).catch(e => { console.warn(p, e); return null }));
	await Promise.all(opening.filter((_, i) => here[i] || (ps[i] === work() && (!booting || CREATE[S.view]))));
	if (!activeTexts().length) await Promise.any(opening.map(async o => { if (!await o) throw 0 })).catch(() => {}); // (the first there is)
	if (booting && allTexts().some(p => !ps.includes(p))) return loadTexts(true); // (others picked meanwhile)
	if (!activeTexts().length) for (const p of DEFAULT_TRS) if (await openText(p) && !S.trs.includes(p)) S.trs.push(p); // (yours gone from this device: the app's own)
	if (!activeTexts().length) throw new Error("None of the translations could be opened");
	const late = ps.filter(p => !texts.get(p));
	loaded = Promise.all(opening);
	if (late.length) {
		if (!booting) toast(`Downloading ${label(late[0])}…`);
		loaded.then(() => { if (late.some(p => texts.get(p))) redraw() });
	}
}
async function openWork() { toast(`Downloading ${label(work())}…`); await openText(work()) }
// The card you're reading, as it is now (not while you're doing something with it: the next one then)
function redraw() {
	if (current?.kind === 'passage' && !current.rec && !CREATE[S.view] && !busy && !hlMode && !speech.on && !document.querySelector('.sheet-bg, #palace')) show(current, 'stay').catch(e => console.warn(e));
}

// Settings changed: load what's new, the card drawn again
async function apply(reload) {
	linkTag(); // (your first translation changed: its tagging)
	persist();
	document.documentElement.style.setProperty('--size', S.size + 'px');
	if (starting) return; // (the start opens them)
	if (reload) { await loadTexts() }
	keepOffline().catch(() => {});
	if (reload && CREATE[S.view]) return setView(S.view, true); // (what's been done in the translation that's first now)
	const c = current && has(current.b) ? current : passageCard(journeyBook(), 'Your journey');
	show(c, 'in-book');
}

// ---- Your language: /swipe/khmer (or /swipe/km) is Swipe in Khmer: its interface, and a new reader's Bible ----
// (/swipe/khmer: GitHub Pages has no such page, so the site's own sends it to /swipe/?at=/swipe/khmer: put the address back)
{ const q = new URLSearchParams(location.search), at = q.get('at'); q.delete('at'); if (at?.startsWith('/swipe/')) history.replaceState(null, '', at + (q.size ? '?' + q : '') + location.hash) }
const pathLang = decodeURIComponent(location.pathname).replace(/^\/swipe\/?/, '').split('/')[0].toLowerCase();
const firstTime = localStorage.getItem(KEY) == null;
async function langOfPath() {
	if (!pathLang) return;
	const f = await engine.files, ab = f.abbr || {}, dir = Object.keys(ab).find(d => d === pathLang || ab[d][0] === pathLang);
	if (!dir) return;
	S.ui = ab[dir][0];
	const b = firstTime && [...DEFAULT_TRS, ...f.dicts.map(d => d[0])].find(p => p.startsWith(dir + '/bible/text/')); // (the default, if it's in that language)
	if (b) S.trs = [b];
	persist();
}
// The interface in your language (S.ui): what the page draws in English, put in its words as it's drawn, from
// its own file, swipe/lang/<language>.js, the only one downloaded. A text is looked up whole, else each part between " · "; "{n} verses" stands for any
// number of verses ({n}, {m}: numbers; any other {name}: any words). The Bible, names and what people wrote
// are left as they are. What isn't there yet is collected (i18n.missing()), to translate; all of it with S.ui 'xx'.
const langFile = l => `/swipe/lang/${l}.js`, uiLangs = f => f.core.map(c => /^swipe\/lang\/(\w+)\.js$/.exec(c[0])?.[1]).filter(Boolean); // (those there are, in files.json)
const i18n = (() => {
	let dict = null, pats = [];
	const missing = new Set(), done = new WeakMap();
	const SKIP = '[translate="no"], .mdbar, .verse, .tr, .tg-verse, .og, .lex-body, .lex-w, .tg-name, .cutter, .c-text, .c-name b, .read-me, .diff, .ed-who b, .refbtn b, .who b, .voice small, .lang-h, textarea, script, style, .saved-item b';
	const match = t => {
		if (!/[A-Za-z]/.test(t)) return t;
		if (dict[t] != null) return dict[t];
		for (const [re, names, out] of pats) { const m = re.exec(t); if (m) return names.reduce((o, n, i) => o.replace(`{${n}}`, dict[m[i + 1]] ?? m[i + 1]), out) } // (what it holds: in the language too, if it's there)
		return null;
	};
	const part = t => { const x = match(t); if (x == null) missing.add(t); return x ?? t };
	const tr = s => {
		if (!dict || !s) return s;
		const [, a, t, z] = /^(\s*(?:· )?)([\s\S]*?)(\s*)$/.exec(s);
		if (!t) return s;
		return a + (match(t) ?? (t.includes(' · ') ? t.split(' · ').map(x => part(x.trim())).join(' · ') : part(t))) + z;
	};
	const text = n => {
		if (done.get(n) === n.data || n.parentElement?.closest(SKIP)) return;
		const x = tr(n.data);
		if (x !== n.data) n.data = x;
		done.set(n, n.data);
	};
	const attrs = el => { for (const a of ['placeholder', 'title', 'aria-label']) { const v = el.getAttribute?.(a); if (v && !el.closest(SKIP)) { const x = tr(v); if (x !== v) el.setAttribute(a, x) } } };
	const walk = root => {
		if (root.nodeType === 3) return text(root);
		if (root.nodeType !== 1) return;
		attrs(root);
		const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
		for (let n; n = w.nextNode();) n.nodeType === 3 ? text(n) : attrs(n);
	};
	const compile = () => {
		pats = Object.entries(dict).filter(([k]) => /\{\w+\}/.test(k)).map(([k, v]) => {
			const names = [...k.matchAll(/\{(\w+)\}/g)].map(m => m[1]);
			const re = new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (_, n) => /^[nmk]$/.test(n) ? '([\\d.,]+%?)' : '(.+?)') + '$');
			return [re, names, v];
		});
	};
	return {
		tr, missing: () => [...missing].sort(),
		add(words) { dict = words; compile() }, // (its file does this)
		async start(lang) {
			if (lang === 'xx') this.add({}); // (none: to collect all there is to translate)
			else if (lang && lang !== 'en' && uiLangs(await engine.files).includes(lang)) await loadScript(langFile(lang)).catch(e => console.warn('Its words:', e));
			if (!dict) return;
			document.documentElement.lang = lang;
			document.title = tr(document.title);
			walk(document.body);
			new MutationObserver(ms => { for (const m of ms) m.type === 'childList' ? m.addedNodes.forEach(walk) : m.type === 'characterData' ? text(m.target) : attrs(m.target) })
				.observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label']});
			for (const f of ['confirm', 'prompt', 'alert']) { const o = window[f].bind(window); window[f] = (m, ...r) => o(tr(m), ...r) }
		},
	};
})();

// ---- Start ----
$('#setBtn').onclick = openSettings;
$('#friendsBtn').onclick = () => openFriends();
$('#palaceBtn').onclick = () => openPalace();
const invite = new URLSearchParams(location.search).get('friend'); // (an invite: that friend added, once you're signed in)
if (invite) history.replaceState(null, '', location.pathname);
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => b.dataset.m === 'create' ? openCreate(b) : setView(b.dataset.m));
document.addEventListener('keydown', e => {
	if (e.target.closest('input, textarea') || document.querySelector('.sheet-bg, #match, #help, #palace')) return;
	const k = {ArrowDown: 'up', ' ': 'up', j: 'up', ArrowUp: 'back', k: 'back', ArrowRight: 'right', ArrowLeft: 'left'}[e.key];
	if (!k) { if ((e.key === 'c' || e.key === 'C') && !notYet()) openComments(current); return }
	e.preventDefault();
	k === 'back' ? goBack() : k === 'up' ? go(k) : sideways(k === 'right');
});
document.documentElement.style.setProperty('--size', S.size + 'px');
if ('serviceWorker' in navigator) {
	const sw = navigator.serviceWorker;
	sw.register('/sw.js').catch(e => console.warn('Service worker:', e));
	let touched = false, reloading = false;
	['pointerdown', 'keydown'].forEach(t => addEventListener(t, () => { touched = true }, {once: true, capture: true}));
	const status = () => sw.controller?.postMessage({type: 'getstatus'});
	sw.addEventListener('message', ({data}) => {
		if (data?.type === 'filesupdated') status();
		else if (data?.type === 'status' && data.appUpdated > performance.timeOrigin && !reloading) {
			reloading = true; persist();
			// (not while it's listened to, or paused from the headphones or a locked screen: reloaded, their buttons would do nothing)
			touched ? document.addEventListener('visibilitychange', () => document.hidden && !speech.held && location.reload()) : location.reload();
		}
	});
	status();
	sw.addEventListener('controllerchange', status);
	sw.controller?.postMessage({type: 'checkupdate'}); // (the service worker checks files.json, at most every 10 minutes)
	document.addEventListener('visibilitychange', () => { if (!document.hidden) sw.controller?.postMessage({type: 'checkupdate'}) });
}
// A new size (turned, resized): the passage fitted again
let resized;
addEventListener('resize', () => {
	clearTimeout(resized);
	resized = setTimeout(() => {
		const c = current;
		if (busy || c?.kind !== 'passage' || c.fixed || document.querySelector('.sheet-bg')) return;
		show(c, 'in-up');
	}, 300);
});

// (still opening after 25 s, and nothing coming in: what it's waiting on, and a way out)
setTimeout(function slow() {
	const m = $('#loadMsg');
	if (!m) return;
	if (Date.now() - came < 10e3) return setTimeout(slow, 5e3); // (it's coming in)
	m.insertAdjacentHTML('afterend', '<div style="margin-top:14px;font-size:14px">Taking a long time…<br><button class="pill" style="margin-top:10px">Reload</button></div>');
	m.nextElementSibling.querySelector('button').onclick = () => location.reload();
}, 25000);
(async () => {
	try {
		await langOfPath();
		await Promise.all([Promise.race([i18n.start(S.ui), wait(4000)]), loadTexts(true)]); // (its words too slow: in English till they're here)
		starting = false;
		if (allTexts().some(p => S.collabs?.[p])) freshCollabs().catch(() => {});
		setTimeout(likeMarked, 20e3); setTimeout(wipePalace, 3e3);
		migrate();
		// Where you were: on a side trip, the journey card first (with the side trip to go back to)
		const side = S.mode === 'detour' && S.detour && has(S.detour) && !isDone(S.detour);
		tabs();
		if (S.view === 'tag') await loadEveryones('tag').catch(() => {});
		if (inList()) await openList(S.view);
		else {
			const r = S.readAt;
			await show(r && has(r.b) ? {...r, kind: 'passage'} : side ? passageCard(S.detour, 'Your side trip') : passageCard(journeyBook(), 'Your journey'), 'in-book');
		}
		const hi = () => document.querySelector('.sheet-bg') ? setTimeout(hi, 500) : invite ? openInvite(invite) : S.helped ? askNotes() : help(); // (not over what you've opened meanwhile. Invited: how it works, the next time)
		hi();
		here.check();
		const pal = new URLSearchParams(location.search).get('palace'); // (?palace: straight in; =demo: as if everything were read; =animaltest: so, and a pretend pet to try everything with; =shoptest: so, and pretend money)
		if (pal != null) { $('#help')?.remove(); openPalace(CANON.includes(pal) ? pal : /test$/.test(pal) ? 'hall' : undefined, pal === 'demo' ? {demo: 'all'} : pal === 'shoptest' ? {demo: 'all', shop: true} : pal === 'animaltest' ? {demo: 'all', lab: true} : {}) }
		loaded.then(async () => { (await notePaths()).forEach(openNotes); await keepOffline() }).catch(e => console.warn('Keeping it offline:', e)); // (the commentaries, and all the rest: after your Bibles)
		if (server()) { outbox.send(); sync().then(fillViews).catch(() => {}); palaceSoon(12e3) }
	} catch (e) {
		console.error(e); starting &&= 'failed';
		status("Couldn't open the Bible: " + e.message + '. Check your connection and reload.');
	}
})();
