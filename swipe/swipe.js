"use strict";
// PeakSlab Swipe: the Bible a passage a card. Swipe right (→, ✓) when you've read it and the next one
// comes; swipe left (←, ✕) when you're bored and it shows you another book. The plan is every book in
// (roughly) chronological order: wherever you wander, it keeps your place in each book and brings you
// back to your journey. Read with the PeakSlab engine (/peakworker.js, the same .peak.m77 files as the
// rest of the site, cached offline by /sw.js). Likes and comments go to the comments server
// (utils/swipe-server/), or stay on this device when there isn't one.

// The shared comments server (utils/swipe-server/README.md). Empty: comments and likes stay on this device.
const COMMENTS_SERVER = '';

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
const GENRES = {
	law: ['Law', '#c0703a', '#e0a24a'], history: ['History', '#8a5a2b', '#c58b4a'], wisdom: ['Poetry & Wisdom', '#7c4dbd', '#c47ad9'],
	prophets: ['Prophets', '#1f6f8b', '#3fa7c4'], minor: ['Minor Prophets', '#2c7a6b', '#58b39a'], gospels: ['Gospels', '#c2334f', '#f07a5a'],
	acts: ['Acts', '#d0662b', '#f2b03d'], paul: ["Paul's Letters", '#2f5bb7', '#6b8fe6'], letters: ['Letters', '#3b6e3b', '#7fb35c'],
	apocalypse: ['Revelation', '#5a2a6e', '#b0446b'],
};
// The journey: book by book in about the order things happened (the Old Testament) and were written (the
// letters). Approximate: books overlap, and the order of some is argued about.
const CHRONO = ('gen job exo lev num deu jos jdg rut 1sa 2sa 1ch psa 1ki pro sol ecc 2ch joe jon amo hos 2ki isa mic nah zep hab ' +
	'jer lam oba eze dan ezr hag zec est neh mal mat mar luk joh act jam gal 1th 2th 1co 2co rom eph phi col phm 1ti tit 1pe heb 2ti 2pe jud 1jo 2jo 3jo rev').split(' ');
const CANON = BOOKS.map(b => b[0]);

// Short names for the commentaries (files.json's descriptions are long)
const NOTE_NAMES = {
	'en-tn': 'Translation Notes', 'en-tsk': 'Treasury of Scripture Knowledge', 'en-jfb': 'Jamieson-Fausset-Brown', 'en-mhc': 'Matthew Henry',
	'en-mhcc': 'Matthew Henry (Concise)', 'en-tyndale': 'Tyndale Study Notes', 'en-bc': 'WA Bible Commentary', 'km-tn': 'កំណត់ចំណាំអ្នកបកប្រែ',
	'km-khovstudy': 'ព្រះគម្ពីរសិក្សា', 'lo-biblecommentary': 'ຄູ່ມືອະທິບາຍພຣະຄຳພີ',
};
const DEFAULT_TRS = ['khmer/bible/text/km-ulb.peak.m77', 'english/bible/text/en-ult.peak.m77'];
const HEAVY_NOTES = ['english/bible/notes/en-mhc.peak.m77']; // 10 MB: off until chosen

// ---- What's saved ----
const S = Object.assign({
	trs: DEFAULT_TRS, notes: null, layout: 'stack', size: 17, order: 'chrono', name: '', server: '',
	pos: {}, done: {}, mode: 'journey', detour: null, streak: 0, bored: 0, left: {}, taste: {}, recent: [], device: '',
}, load(KEY, {}));
S.device ||= (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36));
const persist = () => save(KEY, S);
const order = () => S.order === 'canon' ? CANON : CHRONO;

// ---- The engine (peakworker.js): load a file, its headwords, its entries ----
const engine = (() => {
	const worker = new Worker('/peakworker.js', {name: JSON.stringify(S.trs)}); // (its name: what to read from the cache early)
	const files = fetch('/files.json', {cache: 'no-cache'}).then(r => r.json());
	const entry = async path => (await files).dicts.find(d => d[0] === path);
	const ts = async path => { const f = await files; return ((f.dicts.find(d => d[0] === path) || f.core.find(c => c[0] === path)) || [])[1] || 0 };
	const paths = [], ready = [], dids = new Map(), waits = new Map();
	let tag = 0, wasm = null;
	worker.onmessage = async ({data: m}) => {
		if (m.type === 'needwasm') {
			wasm ??= fetch(`/peak.wasm?v=${await ts('peak.wasm')}`).then(r => r.arrayBuffer()).then(b => WebAssembly.compile(b));
			worker.postMessage({type: 'wasm', wasm: await wasm});
		} else if (m.type === 'needbytes') {
			const path = paths[m.did], e = await entry(path);
			status(`Downloading ${label(path)}${e ? ` (${(e[7] / 1e6).toFixed(1)} MB, once)` : ''}…`);
			try {
				const buf = await fetch(`/${path}?v=${e ? e[1] : 0}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer() });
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
	return {
		files, open,
		heads: async did => (await ask({type: 'heads', did})).heads,
		render: async (did, lines) => lines.length ? (await ask({type: 'renderlines', did, lines: lines.map(i => [i, 3])})).entries : [], // (3: the first index)
	};
})();

const label = path => path.split('/').pop().replace(/\.peak(\.m77)?$/, '').toUpperCase();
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
				out.set(vs[i][0], {para: /^\s*¶/.test(stripTags(raw)), html: verseHtml(raw)});
			});
			return out;
		})());
		return this.cache.get(k);
	}
}
// A verse's text: the markup (word tags, Strong's) out, {implied words} in italics
const verseHtml = raw => esc(stripTags(raw).replace(/¶/g, '').replace(/\s+/g, ' ').trim()).replace(/\{([^}]*)\}/g, '<i>$1</i>');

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
	const did = await engine.open(path); if (did == null) return null;
	if (!texts.has(path)) texts.set(path, new Text(path, did, await engine.heads(did)));
	return texts.get(path);
}
async function openNotes(path) {
	if (!notes.has(path)) notes.set(path, (async () => {
		const did = await engine.open(path); if (did == null) return null;
		return new Notes(path, did, await engine.heads(did));
	})());
	return notes.get(path);
}
const activeTexts = () => S.trs.map(p => texts.get(p)).filter(Boolean);
// The text whose verse numbering the cards follow: the first one chosen that has the book
const primary = b => activeTexts().find(t => t.books.has(b));
const has = b => !!primary(b);
const bookName = b => { for (const t of activeTexts()) if (t.names[b]) return t.names[b]; return BOOK[b]?.en || b };
async function notePaths() {
	if (S.notes) return S.notes;
	// By default: every commentary in the languages read, but the heavy ones
	const f = await engine.files, langs = new Set(S.trs.map(p => p.split('/')[0]).concat('english'));
	return f.dicts.map(d => d[0]).filter(p => p.includes('/bible/notes/') && !p.includes('_articles') && langs.has(p.split('/')[0]) && !HEAVY_NOTES.includes(p));
}

// ---- Where you are ----
const chaptersOf = b => primary(b)?.books.get(b) || [];
const versesOf = (b, c) => (primary(b)?.chapters.get(b + ' ' + c) || []).map(v => v[0]);
const totalVerses = b => chaptersOf(b).reduce((n, c) => n + versesOf(b, c).length, 0);
const posOf = b => S.pos[b] || [chaptersOf(b)[0] || 1, 1];
function versesBefore(b) {
	if (S.done[b]) return totalVerses(b);
	const [pc, pv] = posOf(b);
	let n = 0;
	for (const c of chaptersOf(b)) {
		if (c < pc) n += versesOf(b, c).length;
		else if (c === pc) n += versesOf(b, c).filter(v => v < pv).length;
	}
	return n;
}
const pct = b => { const t = totalVerses(b); return t ? Math.round(versesBefore(b) * 100 / t) : 0 };
const bibleTotal = () => { let r = 0, t = 0; for (const b of order()) if (has(b)) { r += versesBefore(b); t += totalVerses(b) } return t ? r * 100 / t : 0 };
// The journey's book: the first unfinished one, in the plan's order
const journeyBook = () => order().find(b => has(b) && !S.done[b]) || order().find(has);
const refText = (b, c, v1, v2) => `${c}:${v1}${v2 > v1 ? '–' + v2 : ''}`;

// The card for b at its saved place (or [c, v])
async function passageCard(b, reason, at) {
	const [c, v] = at || posOf(b);
	const vs = versesOf(b, c);
	const v1 = vs.find(x => x >= v) ?? vs[0] ?? 1;
	return {kind: 'passage', b, c, v1, v2: v1, reason}; // (v2: how many fit, found on the screen)
}
// Read: the place after this passage; true when that was the book's end
function advance(card) {
	const {b, c, v2} = card;
	const next = versesOf(b, c).find(v => v > v2);
	if (next) { S.pos[b] = [c, next]; return false }
	const nc = chaptersOf(b).find(x => x > c);
	if (nc) { S.pos[b] = [nc, versesOf(b, nc)[0] || 1]; return false }
	S.done[b] = true; delete S.pos[b];
	return true;
}

// ---- The algorithm: what to show when you're bored ----
// Each book scored: one you've started (pick up where you left off), a kind you like (your right swipes and
// likes), something different from what bored you, soon on your journey; not one you've just passed on or
// just seen, nor one you've finished. Then a little chance.
function suggest(from) {
	const jb = journeyBook(), seq = order().filter(has), ji = seq.indexOf(jb), fromGenre = BOOK[from]?.genre;
	let best = null;
	for (const b of seq) {
		if (b === from || S.done[b] || b === jb) continue;
		const g = BOOK[b].genre, started = !!S.pos[b], soon = seq.indexOf(b) - ji, recent = S.recent.lastIndexOf(b);
		const why = [];
		let s = Math.random() * 2.2;
		if (started) { s += 3; why.push([3, 'Pick up where you left off']) }
		const taste = S.taste[g] || 0;
		if (taste > 0) { s += Math.min(taste, 4) * .8; why.push([Math.min(taste, 4) * .8, `You've been loving ${GENRES[g][0]}`]) } else s += Math.max(taste, -4) * .5;
		if (g !== fromGenre) { s += 1.2; why.push([1.2, `Something different: ${GENRES[g][0]}`]) }
		if (soon > 0 && soon <= 8) { s += 1.6 - soon * .12; why.push([1.6 - soon * .12, 'Coming up on your journey']) }
		s -= (S.left[b] || 0) * 2.5;
		if (recent >= 0) s -= 3 + (recent - S.recent.length + 6) * .4;
		const short = totalVerses(b) < 120; if (short) { s += .5; why.push([.5, 'A short one: finish it today']) }
		if (!best || s > best.s) best = {b, s, why: (why.sort((x, y) => y[0] - x[0])[0] || [0, 'Something new'])[1]};
	}
	return best;
}
const decay = () => { for (const k in S.left) if ((S.left[k] *= .85) < .05) delete S.left[k] };
const taste = (b, n) => { const g = BOOK[b].genre; S.taste[g] = Math.max(-6, Math.min(8, (S.taste[g] || 0) + n)) };
const seen = b => { S.recent.push(b); S.recent = S.recent.slice(-12) };

async function suggestCard(from) {
	const s = suggest(from);
	if (!s) return journeyCard();
	S.mode = 'detour'; S.detour = s.b; S.patience = 4;
	return passageCard(s.b, s.why);
}
function journeyCard(why, alt) {
	return {kind: 'journey', b: journeyBook(), why, alt: alt && alt !== journeyBook() && !S.done[alt] ? alt : null};
}
// ---- Liked passages come back, spaced out: a day, 3, a week, 2 weeks, 5, 12, 26 ----
const DAY = 864e5, STEPS = [1, 3, 7, 16, 35, 80, 180];
S.liked ||= {};
const likeKey = x => `${x.b} ${x.c}:${x.v1}-${x.v2}`;
function remember(card, on) {
	const k = likeKey(card);
	if (on) S.liked[k] ||= {b: card.b, c: card.c, v1: card.v1, v2: card.v2, at: Date.now(), step: 0, due: Date.now() + DAY};
	else delete S.liked[k];
	persist();
}
// One that's due (the longest overdue), now and then: not more than every 4 cards
function dueReview() {
	if ((S.sinceReview || 0) < 4) return null;
	const now = Date.now(), due = Object.values(S.liked).filter(x => x.due <= now && has(x.b)).sort((x, y) => x.due - y.due)[0];
	if (!due) return null;
	const days = Math.round((now - due.at) / DAY);
	return {kind: 'passage', review: true, fixed: true, b: due.b, c: due.c, v1: due.v1, v2: due.v2,
		reason: `♥ You liked this ${days < 1 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago'}`};
}
// Swiped: right, it comes back later than last time; left, tomorrow
function reviewed(card, dir) {
	const x = S.liked[likeKey(card)];
	S.sinceReview = 0;
	if (!x) return;
	x.step = dir > 0 ? Math.min(x.step + 1, STEPS.length - 1) : Math.max(x.step - 1, 0);
	x.due = Date.now() + (dir > 0 ? STEPS[x.step] : 1) * DAY;
}

// After a swipe: the next card
async function nextCard(card, dir) {
	if (card.review) { // A liked one again: then on with where you were
		reviewed(card, dir);
		const p = S.pending; S.pending = null;
		return p && (p.kind === 'journey' || has(p.b)) ? p : passageCard(journeyBook(), 'Your journey');
	}
	const next = await nextCardAfter(card, dir), r = dueReview();
	if (r) { S.pending = next; return r }
	return next;
}
async function nextCardAfter(card, dir) {
	decay();
	if (card.kind === 'journey') {
		if (dir > 0) { S.mode = 'journey'; S.streak = S.bored = 0; return passageCard(card.b, 'Your journey') }
		S.streak = S.bored = 0;
		if (card.alt) { S.mode = 'detour'; S.detour = card.alt; S.patience = 6; return passageCard(card.alt, 'Your side trip') }
		return suggestCard(card.b);
	}
	if (dir > 0) { // Read it
		taste(card.b, .6); S.bored = 0;
		const finished = advance(card);
		if (finished) await celebrate(card.b);
		if (card.b === journeyBook() || (finished && S.mode === 'journey')) { S.mode = 'journey'; return passageCard(journeyBook(), 'Your journey') }
		if (S.mode === 'detour' || card.b !== journeyBook()) {
			S.mode = 'detour'; S.detour = finished ? null : card.b;
			// A check-in now and then (later for a book you picked; not when it's nearly done)
			const left = totalVerses(card.b) - versesBefore(card.b);
			if (finished || (++S.streak >= (S.patience || 4) && left > 15)) { S.streak = 0; return journeyCard(finished ? 'finished' : 'streak', S.detour) }
			return passageCard(card.b, 'Your side trip');
		}
		return passageCard(journeyBook(), 'Your journey');
	}
	// Bored
	S.left[card.b] = (S.left[card.b] || 0) + 1; taste(card.b, -.4);
	if (S.mode === 'detour' && ++S.bored >= 3) { S.bored = 0; return journeyCard('bored', S.detour) }
	S.streak = 0;
	return suggestCard(card.b);
}

// ---- Likes and comments ----
// The server's API (utils/swipe-server/worker.js), or the same kept in this browser
const server = () => (S.server || COMMENTS_SERVER).replace(/\/+$/, '');
const local = {
	get: () => load('swipe-social', {comments: [], likes: [], clikes: []}),
	put: v => save('swipe-social', v),
	chapter(b, c) {
		const d = this.get();
		const likes = {};
		for (const l of d.likes.filter(l => l.b === b && l.c === c)) (likes[l.v1 + '-' + l.v2] ||= {v1: l.v1, v2: l.v2, n: 0, mine: true}).n++;
		return {comments: d.comments.filter(x => x.b === b && x.c === c).map(x => ({...x, likes: d.clikes.includes(x.id) ? 1 : 0, mine: d.clikes.includes(x.id)})), likes: Object.values(likes)};
	},
	like({b, c, v1, v2, comment}) {
		const d = this.get();
		if (comment) { const i = d.clikes.indexOf(comment); i < 0 ? d.clikes.push(comment) : d.clikes.splice(i, 1) }
		else { const i = d.likes.findIndex(l => l.b === b && l.c === c && l.v1 === v1 && l.v2 === v2); i < 0 ? d.likes.push({b, c, v1, v2}) : d.likes.splice(i, 1) }
		this.put(d);
	},
	comment(x) { const d = this.get(); d.comments.push({...x, id: 'l' + Date.now(), ts: Date.now()}); this.put(d) },
};
const social = {
	cache: new Map(),
	shared: () => !!server(),
	async chapter(b, c, fresh) {
		const k = b + ' ' + c;
		if (fresh || !this.cache.has(k)) this.cache.set(k, (async () => {
			if (!server()) return local.chapter(b, c);
			try {
				const r = await fetch(`${server()}/v1/chapter?b=${b}&c=${c}&d=${encodeURIComponent(S.device)}`);
				if (!r.ok) throw new Error(r.status);
				return await r.json();
			} catch (e) { this.cache.delete(k); return {comments: [], likes: [], offline: true} }
		})());
		return this.cache.get(k);
	},
	async post(path, body) {
		if (!server()) { path === 'like' ? local.like(body) : local.comment(body); return true }
		const r = await fetch(`${server()}/v1/${path}`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...body, d: S.device})});
		if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
		return true;
	},
	// A passage's: its likes, whether one's yours, its comments
	async of(card) {
		const d = await this.chapter(card.b, card.c);
		const over = x => x.v1 <= card.v2 && x.v2 >= card.v1;
		const likes = d.likes.filter(over);
		return {likes: likes.reduce((n, l) => n + l.n, 0), liked: likes.some(l => l.mine && l.v1 === card.v1 && l.v2 === card.v2),
			comments: d.comments.filter(over).sort((x, y) => x.ts - y.ts), offline: d.offline};
	},
};

// ---- Cards on the screen ----
const deck = $('#deck');
let current = null, busy = false;
const genreVars = b => { const g = GENRES[BOOK[b]?.genre] || GENRES.law; return `--g1:${g[1]};--g2:${g[2]};--p:${pct(b)}` };
const avatar = (b, cls = '') => `<div class="avatar ${cls}" style="${genreVars(b)}"><b>${esc(b)}</b></div>`;
const ICON = {
	heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>',
	bubble: '<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 11.5z"/></svg>',
	book: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 7.5h7M9 11h5"/></svg>',
	share: '<svg viewBox="0 0 24 24"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13M7.5 7.5L12 3l4.5 4.5"/></svg>',
};

function cardShell(inner, cls = '') {
	const el = document.createElement('div');
	el.className = 'card ' + cls;
	el.innerHTML = inner + '<div class="stamp yes">Amen ✓</div><div class="stamp no">Not now</div>';
	return el;
}
// A verse's block: each translation's line
function verseBlock(ts, chs, v, cols, para) {
	const multi = ts.length > 1;
	const lines = ts.map((t, i) => {
		const x = chs[i].get(v);
		return `<span class="tr t${i}">${i || cols ? '' : `<span class="vn">${v}</span>`}${multi ? `<span class="tl">${esc(label(t.path))}</span>` : ''}${x ? x.html : '<span class="missing">—</span>'}</span>`;
	});
	const a = `data-v="${v}"${para ? ' data-para="1"' : ''}`;
	return cols ? `<div class="verse" ${a} style="--n:${ts.length}"><div class="vn-row"><span class="vn">${v}</span></div>${lines.join('')}</div>` : `<p class="verse" ${a}>${lines.join('')}</p>`;
}
// The verses from v on (to the chapter's end, at most 40), or v to v2: their blocks
async function verseBlocks(b, c, from, to) {
	const ts = activeTexts().filter(t => t.books.has(b));
	const chs = await Promise.all(ts.map(t => t.chapter(b, c)));
	const cols = ts.length > 1 && S.layout === 'cols', pv = await primary(b).chapter(b, c);
	return {cols, html: versesOf(b, c).filter(v => v >= from && (to ? v <= to : true)).slice(0, 40).map(v => verseBlock(ts, chs, v, cols, pv.get(v)?.para)).join('')};
}
async function passageEl(card) {
	const {b, c, v1} = card;
	const {cols, html} = await verseBlocks(b, c, v1, card.fixed ? card.v2 : 0);
	const name = bookName(b), en = BOOK[b].en, jb = journeyBook();
	const sub = card.reason ? `<span class="reason">${esc(card.reason)}</span>` : '';
	const where = b === jb ? `Journey · book ${order().filter(has).indexOf(b) + 1} of ${order().filter(has).length}` : `${pct(b)}% through ${esc(en)}`;
	const bar = S.bars ? `<div class="pbar" title="${pct(b)}% of ${esc(en)} · ${bibleTotal().toFixed(1)}% of the Bible"><i style="width:${pct(b)}%"></i><i class="all" style="width:${bibleTotal()}%"></i></div>` : '';
	const el = cardShell(`${bar}
		<div class="card-head">${avatar(b)}<div class="who"><div class="name">${esc(name)} <span class="ref"></span>${name !== en ? `<small>${esc(en)}</small>` : ''}</div>
			<div class="sub">${sub} ${where}</div></div></div>
		<div class="card-body ${cols ? 'cols' : ''}">${html}</div>
		<div class="card-foot"><div class="acts">
			<button class="icon-btn like" title="Like">${ICON.heart}<span class="n-like">·</span></button>
			<button class="icon-btn cmt" title="Comments">${ICON.bubble}<span class="n-cmt">·</span></button>
			<button class="icon-btn notes" title="Commentaries">${ICON.book}<span class="n-notes">…</span></button>
			<span class="grow"></span>
			<button class="more-btn" title="The verses after" hidden>More ↓</button>
			<button class="icon-btn share" title="Share">${ICON.share}</button>
		</div><div class="stats"></div></div>`);
	el.querySelector('.like').onclick = () => like(card);
	el.querySelector('.cmt').onclick = () => openComments(card);
	el.querySelector('.notes').onclick = () => openNotesSheet(card);
	el.querySelector('.share').onclick = () => share(card);
	el.querySelector('.more-btn').onclick = () => more(el, card);
	return el;
}
// The passage made to fit the card, no scrolling: as many verses as fit (of 4 or more, ending at a paragraph's end
// when that keeps two thirds of them); one verse too long for the card gets smaller type, then scrolls. (On the screen.)
function fit(el, card) {
	const body = el.querySelector('.card-body');
	const vs = [...body.querySelectorAll('.verse')];
	const shrink = () => { // (not below 13px: then it scrolls)
		let px = S.size;
		while (body.scrollHeight > body.clientHeight + 1 && px > 13) body.style.fontSize = --px + 'px';
		if (body.scrollHeight > body.clientHeight + 1) body.classList.add('scroll');
	};
	if (card.fixed) { shrink(); return done(el, card) }
	const bottom = body.getBoundingClientRect().top + body.clientHeight - parseFloat(getComputedStyle(body).paddingBottom) + 2;
	let last = -1;
	for (let i = 0; i < vs.length && vs[i].getBoundingClientRect().bottom <= bottom; ++i) last = i;
	let cut = Math.max(last, 0);
	if (last >= 3 && last < vs.length - 1) { // A paragraph's end, if that loses little
		for (let i = last; i >= 0 && i + 1 >= Math.ceil((last + 1) * 2 / 3); --i) if (vs[i + 1]?.dataset.para) { cut = i; break }
	}
	vs.slice(cut + 1).forEach(v => v.remove());
	while (cut > 0 && body.scrollHeight > body.clientHeight + 1) vs[cut--].remove(); // (rounding)
	card.v2 = +vs[cut].dataset.v;
	if (cut === 0) shrink();
	done(el, card);
}
// The passage's range known: its reference, More, its counts
function done(el, card) {
	el.querySelector('.ref').textContent = refText(card.b, card.c, card.v1, card.v2);
	const after = versesOf(card.b, card.c).some(v => v > card.v2);
	const m = el.querySelector('.more-btn');
	m.hidden = !after;
	fillCounts(el, card);
}
// More: the verses after, a screenful more (the card scrolls now); read when swiped right
async function more(el, card) {
	const body = el.querySelector('.card-body');
	const from = versesOf(card.b, card.c).find(v => v > card.v2);
	if (!from) return;
	const {html} = await verseBlocks(card.b, card.c, from);
	const at = body.scrollHeight;
	body.insertAdjacentHTML('beforeend', html);
	body.classList.add('scroll');
	const vs = [...body.querySelectorAll('.verse')].filter(v => +v.dataset.v >= from);
	const limit = vs[0].offsetTop + body.clientHeight - 20;
	let last = 0;
	vs.forEach((v, i) => { if (v.offsetTop + v.offsetHeight <= limit) last = i });
	let cut = last;
	if (last >= 3 && last < vs.length - 1) for (let i = last; i >= 0 && i + 1 >= Math.ceil((last + 1) * 2 / 3); --i) if (vs[i + 1]?.dataset.para) { cut = i; break }
	vs.slice(cut + 1).forEach(v => v.remove());
	card.v2 = +vs[cut].dataset.v;
	body.scrollTo({top: at - 30, behavior: 'smooth'});
	done(el, card);
}
async function fillCounts(el, card) {
	social.of(card).then(s => {
		el.querySelector('.n-like').textContent = s.likes;
		el.querySelector('.like').classList.toggle('liked', s.liked);
		$('#likeBtn').classList.toggle('on', s.liked && current === card);
		el.querySelector('.n-cmt').textContent = s.comments.length;
		const st = el.querySelector('.stats');
		st.innerHTML = `<b>${s.likes} like${s.likes === 1 ? '' : 's'}</b>` + (s.comments.length ? ` · <a href="#" class="see">View ${s.comments.length === 1 ? 'the comment' : `all ${s.comments.length} comments`}</a>` : '') +
			(s.comments.length ? `<div class="last"><b>${esc(s.comments.at(-1).name || 'Anonymous')}</b> ${esc(s.comments.at(-1).text.slice(0, 90))}</div>` : '');
		st.querySelector('.see')?.addEventListener('click', e => { e.preventDefault(); openComments(card) });
	});
	notesFor(card).then(ns => {
		const b = el.querySelector('.notes'), n = ns.length;
		b.querySelector('.n-notes').textContent = n;
		b.title = `${n} commentar${n === 1 ? 'y has' : 'ies have'} notes on this passage (${ns.reduce((k, x) => k + x.notes.length, 0)} notes)`;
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
async function journeyEl(card) {
	const b = card.b, at = posOf(b), p = await passageCard(b, '', at);
	const t = primary(b), ch = await t.chapter(b, p.c), first = ch.get(p.v1);
	const name = bookName(b), seq = order().filter(has);
	const head = {streak: 'Nice side trip! Your journey is waiting', bored: "Nothing grabbing you? Here's where you were", finished: 'Book finished! Back to your journey?', welcome: 'Welcome back! Here’s where you were'}[card.why] || 'Your journey';
	const alt = card.alt ? `Swipe left to keep reading ${esc(bookName(card.alt))} (${pct(card.alt)}%)` : 'Swipe left to keep exploring';
	return cardShell(`
		<div class="card-head">${avatar(b)}<div class="who"><div class="name">Your journey</div><div class="sub">${S.order === 'canon' ? 'Bible order' : 'Chronological order'} · ${bibleTotal().toFixed(1)}% of the Bible read</div></div></div>
		<div class="card-body" style="${genreVars(b)}">
			<div class="hint">${esc(head)}</div>
			${avatar(b, 'big')}
			<h2>${esc(name)} ${p.c}:${p.v1}</h2>
			<div class="hint">${pct(b)}% through ${esc(BOOK[b].en)} · book ${seq.indexOf(b) + 1} of ${seq.length}</div>
			${first ? `<blockquote>${first.html}</blockquote>` : ''}
			<div class="hint">→ Swipe right to pick up where you left off<br>← ${alt}</div>
		</div>`, 'journey-card');
}

async function show(card) {
	current = card;
	if (card.kind === 'passage' && !card.review) { seen(card.b); S.sinceReview = (S.sinceReview || 0) + 1 }
	persist();
	const el = card.kind === 'journey' ? await journeyEl(card) : await passageEl(card);
	if (current !== card) return;
	deck.querySelectorAll('.card').forEach(c => c.remove());
	const behind = cardShell('<div class="card-head"><div class="avatar" style="--g1:#bbb;--g2:#ddd;--p:0"><b></b></div></div>', 'behind');
	deck.append(behind, el);
	$('#bar').hidden = false;
	if (card.kind === 'passage') { el.style.visibility = 'hidden'; await document.fonts.ready; fit(el, card); el.style.visibility = '' } // (measured in its font)
	$('#loading')?.remove();
	$('#bar').hidden = false;
	$('#likeBtn').disabled = $('#cmtBtn').disabled = card.kind !== 'passage';
	$('#likeBtn').classList.remove('on');
	gestures(el);
	updateJourney();
}
function updateJourney() {
	const jb = journeyBook(), j = $('#journey');
	if (!jb) return;
	const [c, v] = posOf(jb), onIt = current?.kind === 'journey' || current?.b === jb;
	j.hidden = false;
	j.style.cssText = genreVars(jb);
	j.innerHTML = `<svg class="ring" width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="#fff3" stroke-width="3"/><circle cx="10" cy="10" r="8" fill="none" stroke="var(--g2)" stroke-width="3" stroke-dasharray="${pct(jb) * .503} 50.3" transform="rotate(-90 10 10)"/></svg><span>${onIt ? '' : '↩ '}${esc(bookName(jb))} ${c}:${v}</span>`;
	j.title = onIt ? 'Your journey: you are on it' : 'Back to your journey';
}

// Swiping: a horizontal drag moves the card (vertical scrolls it); far or fast enough, it goes
function gestures(el) {
	let x0, y0, t0, dx = 0, drag = null, lastTap = 0;
	const yes = el.querySelector('.stamp.yes'), no = el.querySelector('.stamp.no');
	el.addEventListener('pointerdown', e => {
		if (busy || e.button > 0 || e.target.closest('button')) return;
		x0 = e.clientX; y0 = e.clientY; t0 = performance.now(); dx = 0; drag = null;
	});
	el.addEventListener('pointermove', e => {
		if (x0 == null || busy) return;
		const ddx = e.clientX - x0, ddy = e.clientY - y0;
		if (drag == null && Math.hypot(ddx, ddy) > 8) { drag = Math.abs(ddx) > Math.abs(ddy) * 1.2; if (drag) el.setPointerCapture(e.pointerId) }
		if (!drag) return;
		dx = ddx;
		el.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`;
		yes.style.opacity = Math.max(0, Math.min(1, dx / 110));
		no.style.opacity = Math.max(0, Math.min(1, -dx / 110));
	});
	const end = () => {
		if (x0 == null) return;
		const fast = Math.abs(dx) / Math.max(1, performance.now() - t0) > .6;
		x0 = null;
		if (drag && (Math.abs(dx) > Math.min(120, el.offsetWidth / 4) || (fast && Math.abs(dx) > 40))) return go(dx > 0 ? 1 : -1);
		if (drag) { el.classList.add('snap'); el.style.transform = ''; yes.style.opacity = no.style.opacity = 0; setTimeout(() => el.classList.remove('snap'), 250) }
	};
	el.addEventListener('pointerup', e => {
		const wasTap = drag == null && x0 != null;
		end();
		if (!wasTap || current?.kind !== 'passage' || e.target.closest('button')) return;
		const now = performance.now();
		if (now - lastTap < 320) { lastTap = 0; like(current, true, el) } else lastTap = now;
	});
	el.addEventListener('pointercancel', end);
}
async function go(dir) {
	if (busy || !current) return;
	busy = true;
	const el = deck.querySelector('.card:not(.behind)'), card = current;
	if (el) {
		el.classList.add('fly');
		el.querySelector(dir > 0 ? '.stamp.yes' : '.stamp.no').style.opacity = 1;
		el.style.transform = `translateX(${dir * 140}%) rotate(${dir * 24}deg)`;
		el.style.opacity = 0;
	}
	try {
		const [next] = await Promise.all([nextCard(card, dir), new Promise(r => setTimeout(r, 260))]);
		await show(next);
	} catch (e) { console.error(e); toast('Something went wrong: ' + e.message) }
	busy = false;
}

// ---- Liking, the sheets ----
async function like(card, onlyOn, el) {
	if (card?.kind !== 'passage') return;
	const s = await social.of(card);
	if (el || onlyOn) burst(el || deck.querySelector('.card:not(.behind)'));
	if (onlyOn && s.liked) return;
	try {
		await social.post('like', {b: card.b, c: card.c, v1: card.v1, v2: card.v2});
		remember(card, !s.liked);
		await social.chapter(card.b, card.c, true);
		if (current === card) fillCounts(deck.querySelector('.card:not(.behind)'), card);
	} catch (e) { toast("Couldn't like it: " + e.message) }
}
function burst(el) {
	if (!el) return;
	const h = document.createElement('div');
	h.className = 'heart-burst'; h.innerHTML = ICON.heart;
	el.append(h); setTimeout(() => h.remove(), 850);
}
function sheet(title, html, opts = {}) {
	const bg = document.createElement('div');
	bg.className = 'sheet-bg';
	bg.innerHTML = `<div class="sheet"><div class="sheet-head"><h3>${title}</h3><button class="icon-btn x" title="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${opts.tabs || ''}<div class="sheet-body">${html}</div>${opts.foot || ''}</div>`;
	const close = () => { bg.remove(); document.removeEventListener('keydown', key) };
	const key = e => { if (e.key === 'Escape') close() };
	bg.onclick = e => { if (e.target === bg) close() };
	bg.querySelector('.x').onclick = close;
	document.addEventListener('keydown', key);
	document.body.append(bg);
	bg.close = close;
	return bg;
}
// Notes' HTML, but only the harmless parts: tags we know, http(s) links
function clean(html) {
	const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
	const OK = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'B', 'I', 'EM', 'STRONG', 'BR', 'UL', 'OL', 'LI', 'A', 'SPAN', 'DIV', 'BLOCKQUOTE', 'SUP', 'SUB', 'SMALL', 'TABLE', 'TR', 'TD', 'TH', 'TBODY', 'THEAD']);
	const walk = n => {
		for (const ch of [...n.children]) {
			walk(ch);
			if (!OK.has(ch.tagName)) { ch.replaceWith(...ch.childNodes); continue }
			for (const a of [...ch.attributes]) if (!(ch.tagName === 'A' && a.name === 'href' && /^https?:/i.test(a.value))) ch.removeAttribute(a.name);
			if (ch.tagName === 'A') { if (!ch.hasAttribute('href')) ch.replaceWith(...ch.childNodes); else { ch.target = '_blank'; ch.rel = 'noopener' } }
		}
	};
	walk(doc.body.firstChild);
	return doc.body.firstChild.innerHTML;
}
async function openNotesSheet(card) {
	const ns = await notesFor(card), all = await notePaths();
	const f = await engine.files;
	const name = `${esc(bookName(card.b))} ${refText(card.b, card.c, card.v1, card.v2)}`;
	if (!ns.length) return sheet(`Commentaries · ${name}`, `<div class="empty">None of the ${all.length} commentaries you have on has a note on this passage.</div>`);
	const tabs = `<div class="tabs">${ns.map((n, i) => `<button class="tab${i ? '' : ' on'}" data-i="${i}">${esc(n.name)}<em>${n.notes.length}</em></button>`).join('')}</div>`;
	const s = sheet(`${ns.length} commentar${ns.length === 1 ? 'y' : 'ies'} · ${name}`, '', {tabs});
	const body = s.querySelector('.sheet-body');
	const showTab = i => {
		s.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', +t.dataset.i === i));
		const n = ns[i], d = f.dicts.find(x => x[0] === n.path);
		body.innerHTML = n.notes.map(x => `<div class="note"><div class="note-ref">${esc(x.ref)}</div>${clean(x.html)}</div>`).join('') +
			(d ? `<div class="about-src">${clean(d[2])}</div>` : '');
		body.scrollTop = 0;
	};
	s.querySelectorAll('.tab').forEach(t => t.onclick = () => showTab(+t.dataset.i));
	showTab(0);
}
const hue = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) % 360; return h };
const ago = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'now' : s < 3600 ? `${s / 60 | 0}m` : s < 86400 ? `${s / 3600 | 0}h` : s < 604800 ? `${s / 86400 | 0}d` : new Date(t).toLocaleDateString() };
async function openComments(card) {
	if (card?.kind !== 'passage') return;
	const name = `${esc(bookName(card.b))} ${refText(card.b, card.c, card.v1, card.v2)}`;
	const foot = `<div class="compose"><textarea maxlength="1000" placeholder="Add a comment${S.name ? ` as ${esc(S.name)}` : ''}…" rows="1"></textarea><button>Post</button></div>`;
	const s = sheet(`Comments · ${name}`, '<div class="empty">Loading…</div>', {foot});
	const body = s.querySelector('.sheet-body'), ta = s.querySelector('textarea'), btn = s.querySelector('.compose button');
	const draw = async fresh => {
		if (fresh) await social.chapter(card.b, card.c, true);
		const x = await social.of(card);
		const banner = !social.shared() ? '<div class="banner">Comments stay on this device until a comments server is set (Settings → Comments server). Then everyone who uses the app sees them.</div>'
			: x.offline ? "<div class=\"banner\">Can't reach the comments server right now.</div>" : '';
		body.innerHTML = banner + (x.comments.length ? x.comments.map(m => `
			<div class="comment"><div class="av" style="background:hsl(${hue(m.name)} 55% 48%)">${esc((m.name || '?')[0].toUpperCase())}</div>
			<div class="c-main"><div class="c-name">${esc(m.name || 'Anonymous')}<small>${m.v1 !== card.v1 || m.v2 !== card.v2 ? `${m.v1}${m.v2 > m.v1 ? '–' + m.v2 : ''} · ` : ''}${ago(m.ts)}</small></div><div class="c-text">${esc(m.text)}</div></div>
			<button class="c-like${m.mine ? ' on' : ''}" data-id="${esc(m.id)}">${ICON.heart}${m.likes || ''}</button></div>`).join('')
			: '<div class="empty">No comments yet. Be the first!</div>');
		body.querySelectorAll('.c-like').forEach(bt => bt.onclick = async () => {
			try { await social.post('like', {comment: bt.dataset.id}); draw(true) } catch (e) { toast("Couldn't like it: " + e.message) }
		});
	};
	draw();
	ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px' };
	btn.onclick = async () => {
		const text = ta.value.trim();
		if (!text) return;
		if (!S.name) {
			const n = prompt('Your name, as others will see it:', '');
			if (n == null) return;
			S.name = n.trim().slice(0, 40) || 'Anonymous'; persist();
		}
		btn.disabled = true;
		try {
			await social.post('comment', {b: card.b, c: card.c, v1: card.v1, v2: card.v2, name: S.name, text});
			ta.value = ''; ta.style.height = '';
			await draw(true);
			body.scrollTop = body.scrollHeight;
			if (current === card) fillCounts(deck.querySelector('.card:not(.behind)'), card);
		} catch (e) { toast("Couldn't post it: " + e.message) }
		btn.disabled = false;
	};
	setTimeout(() => ta.focus(), 250);
}
async function share(card) {
	const vs = await primary(card.b).chapter(card.b, card.c);
	const text = `${bookName(card.b)} ${refText(card.b, card.c, card.v1, card.v2)}\n` + versesOf(card.b, card.c).filter(v => v >= card.v1 && v <= card.v2).map(v => stripTags(vs.get(v)?.html.replace(/<[^>]+>/g, '') || '')).join(' ');
	try { if (navigator.share) await navigator.share({text}); else { await navigator.clipboard.writeText(text); toast('Copied') } } catch (e) { /* cancelled */ }
}
function toast(msg) {
	const t = $('#toast');
	t.textContent = msg; t.hidden = false; t.style.opacity = 1;
	clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.opacity = 0; setTimeout(() => t.hidden = true, 300) }, 2600);
}
// A book finished: "It's a match!"
function celebrate(b) {
	persist();
	const nb = journeyBook();
	return new Promise(res => {
		const m = document.createElement('div');
		m.id = 'match';
		m.innerHTML = `<div><h2>It's a match!</h2><p>You read all of ${esc(bookName(b))}.${nb && nb !== b ? `<br>Next on your journey: ${esc(bookName(nb))}` : ''}</p>
			<div class="pair">${avatar(b)}${nb && nb !== b ? avatar(nb) : ''}</div><button>Keep swiping</button></div>`;
		m.querySelector('button').onclick = () => { m.remove(); res() };
		document.body.append(m);
	});
}
function openShelf() {
	const jb = journeyBook(), seq = order().filter(has);
	const s = sheet(`Books · <a href="#" class="to-prog">${bibleTotal().toFixed(1)}% read</a>`, `<p class="legend">${S.order === 'canon' ? 'In Bible order.' : 'In about the order things happened (and the letters were written).'} The ring is how far you are; tap one to read it now. Your journey keeps its place.</p>
		<div class="shelf">${seq.map(b => `<button data-b="${b}" class="${b === jb ? 'here' : ''} ${S.done[b] ? 'done' : ''}">${avatar(b)}${esc(bookName(b))}</button>`).join('')}</div>`);
	s.querySelectorAll('.shelf button').forEach(bt => bt.onclick = () => { s.close(); pick(bt.dataset.b) });
	s.querySelector('.to-prog').onclick = e => { e.preventDefault(); s.close(); openProgress() };
}
// Progress: the whole Bible, each Testament, every book (tap one to read it)
function openProgress() {
	const seq = order().filter(has), jb = journeyBook();
	const sum = bs => bs.reduce(([r, t], b) => [r + versesBefore(b), t + totalVerses(b)], [0, 0]);
	const [r, t] = sum(seq), all = t ? r * 100 / t : 0;
	const nt = new Set(CANON.slice(CANON.indexOf('mat'))), part = bs => { const [a, z] = sum(bs); return z ? (a * 100 / z).toFixed(1) : '0.0' };
	const done = seq.filter(b => S.done[b]).length;
	const row = b => { const [c, v] = posOf(b), p = pct(b);
		return `<button class="prow ${b === jb ? 'here' : ''}" data-b="${b}" style="${genreVars(b)}">${avatar(b)}<span>${esc(bookName(b))}${bookName(b) !== BOOK[b].en ? ` <small>${esc(BOOK[b].en)}</small>` : ''}</span>
			<small>${S.done[b] ? '✓ read' : p ? `${p}% · at ${c}:${v}` : b === jb ? 'up next' : ''}</small><span class="meter"><i style="width:${p}%"></i></span></button>` };
	const s = sheet('Your progress', `
		<div class="prog-top"><svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r="36" fill="none" stroke="var(--line)" stroke-width="9"/><circle cx="42" cy="42" r="36" fill="none" stroke="var(--accent)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${all * 2.262} 226.2" transform="rotate(-90 42 42)"/></svg>
			<div><div class="big">${all.toFixed(1)}%</div><div class="sm">of the Bible: ${r.toLocaleString()} of ${t.toLocaleString()} verses<br>${done} of ${seq.length} books finished · ${Object.keys(S.liked).length} passage${Object.keys(S.liked).length === 1 ? '' : 's'} liked</div></div></div>
		<div class="split"><div><b>${part(seq.filter(b => !nt.has(b)))}%</b><small>Old Testament</small></div><div><b>${part(seq.filter(b => nt.has(b)))}%</b><small>New Testament</small></div></div>
		<p class="legend">${S.order === 'canon' ? 'Bible order' : 'Your journey, in chronological order'}. Tap a book to read it now.</p>
		${seq.map(row).join('')}`);
	s.querySelectorAll('.prow').forEach(bt => bt.onclick = () => { document.querySelectorAll('.sheet-bg').forEach(x => x.close?.()); pick(bt.dataset.b) });
}
// A book picked (the shelf, progress): read it now; the journey keeps its place
async function pick(b) {
	if (S.done[b]) { delete S.done[b]; S.pos[b] = [chaptersOf(b)[0], 1] } // (again, from the start)
	S.mode = b === journeyBook() ? 'journey' : 'detour'; S.detour = S.mode === 'detour' ? b : null; S.streak = S.bored = 0; S.patience = 8;
	show(await passageCard(b, b === journeyBook() ? 'Your journey' : 'You picked it'));
}
async function openSettings() {
	const f = await engine.files, ab = f.abbr || {};
	const bibles = f.dicts.filter(d => d[0].includes('/bible/text/'));
	const langs = [...new Set(bibles.map(d => d[0].split('/')[0]))];
	const nps = f.dicts.filter(d => d[0].includes('/bible/notes/') && !d[0].includes('_articles'));
	let trs = [...S.trs], nts = [...await notePaths()];
	const title = l => `${ab[l]?.[3] || ''} ${l[0].toUpperCase() + l.slice(1).replace(/-/g, ' ')}`;
	const s = sheet('Settings', `<div class="set">
		<h4>Translations (in parallel, in the order you pick them)</h4>
		<div class="chips" id="picked"></div>
		${langs.map(l => `<details class="lang" ${trs.some(p => p.startsWith(l + '/')) ? 'open' : ''}><summary>${title(l)}</summary><div class="chips">${bibles.filter(d => d[0].startsWith(l + '/')).map(d => `<button class="chip tr-chip" data-p="${d[0]}" title="${esc(stripTags(d[2]))}">${esc(label(d[0]))}</button>`).join('')}</div></details>`).join('')}
		<h4>Parallel layout</h4>
		<div class="chips"><button class="chip lay" data-v="stack">Verse by verse</button><button class="chip lay" data-v="cols">Side by side</button></div>
		<h4>Text size</h4>
		<div class="row"><button class="btn" id="szm">A−</button><span id="szv">${S.size}px</span><button class="btn" id="szp">A+</button></div>
		<h4>Reading plan</h4>
		<div class="chips"><button class="chip ord-c" data-v="chrono">Chronological</button><button class="chip ord-c" data-v="canon">Bible order</button></div>
		<h4>Commentaries counted (downloaded once, then offline)</h4>
		<div class="chips">${nps.map(d => `<button class="chip nt-chip" data-p="${d[0]}" title="${esc(stripTags(d[2]))}">${esc(NOTE_NAMES[noteKey(d[0])] || label(d[0]))} <small>${(d[7] / 1e6).toFixed(1)}MB</small></button>`).join('')}</div>
		<h4>Your name (on comments)</h4>
		<div class="row"><input type="text" id="nm" maxlength="40" value="${esc(S.name)}" placeholder="Anonymous"></div>
		<h4>Comments server</h4>
		<div class="row"><input type="url" id="srv" value="${esc(S.server)}" placeholder="${esc(COMMENTS_SERVER || 'None: comments stay on this device')}"></div>
		<p class="legend">${COMMENTS_SERVER ? 'Leave it empty for the app’s own server.' : 'Set up one with utils/swipe-server (a free Cloudflare Worker) and everyone using the app shares comments and likes.'}</p>
		<h4>Progress</h4>
		<div class="row"><button class="btn" id="prog">See your progress: the Bible and every book</button></div>
		<div class="chips" style="margin-top:8px"><button class="chip" id="bars">Progress bar on every card</button></div>
		<h4>Liked passages</h4>
		<p class="legend">They come back now and then: a day after you like one, then 3 days, a week, 2 weeks, a month… (swipe right to space it out more, left for tomorrow). ${Object.keys(S.liked).length} liked, ${Object.values(S.liked).filter(x => x.due <= Date.now()).length} due.</p>
		<h4>Start over</h4>
		<div class="row"><button class="btn warn" id="reset">Forget my place in every book</button></div>
	</div>`);
	const drawChips = () => {
		s.querySelectorAll('.tr-chip').forEach(c => { const i = trs.indexOf(c.dataset.p); c.classList.toggle('on', i >= 0); c.innerHTML = (i >= 0 ? `<span class="ord">${i + 1}</span>` : '') + esc(label(c.dataset.p)) });
		s.querySelector('#picked').innerHTML = trs.map((p, i) => `<span class="chip on"><span class="ord">${i + 1}</span>${esc(label(p))}</span>`).join('') || '<span class="legend">Pick at least one</span>';
		s.querySelectorAll('.nt-chip').forEach(c => c.classList.toggle('on', nts.includes(c.dataset.p)));
		s.querySelectorAll('.lay').forEach(c => c.classList.toggle('on', c.dataset.v === S.layout));
		s.querySelectorAll('.ord-c').forEach(c => c.classList.toggle('on', c.dataset.v === S.order));
	};
	s.querySelectorAll('.tr-chip').forEach(c => c.onclick = () => { const i = trs.indexOf(c.dataset.p); i >= 0 ? trs.splice(i, 1) : trs.push(c.dataset.p); drawChips() });
	s.querySelectorAll('.nt-chip').forEach(c => c.onclick = () => { const i = nts.indexOf(c.dataset.p); i >= 0 ? nts.splice(i, 1) : nts.push(c.dataset.p); drawChips() });
	s.querySelectorAll('.lay').forEach(c => c.onclick = () => { S.layout = c.dataset.v; drawChips() });
	s.querySelectorAll('.ord-c').forEach(c => c.onclick = () => { S.order = c.dataset.v; drawChips() });
	const size = d => { S.size = Math.max(13, Math.min(28, S.size + d)); s.querySelector('#szv').textContent = S.size + 'px'; document.documentElement.style.setProperty('--size', S.size + 'px') };
	s.querySelector('#szm').onclick = () => size(-1);
	s.querySelector('#szp').onclick = () => size(1);
	s.querySelector('#prog').onclick = openProgress;
	const bars = s.querySelector('#bars');
	bars.classList.toggle('on', !!S.bars);
	bars.onclick = () => { S.bars = !S.bars; bars.classList.toggle('on', S.bars) };
	s.querySelector('#reset').onclick = () => {
		if (!confirm('Start over? Your place in every book is forgotten (your comments stay).')) return;
		Object.assign(S, {pos: {}, done: {}, mode: 'journey', detour: null, streak: 0, bored: 0, left: {}, taste: {}, recent: []});
		trs = [...S.trs]; s.close(); apply(true);
	};
	drawChips();
	const close = s.close, was = () => JSON.stringify([S.layout, S.size, S.order, S.bars, S.notes, S.server]), before = was();
	s.close = () => {
		close();
		S.name = s.querySelector('#nm').value.trim().slice(0, 40);
		const srv = s.querySelector('#srv').value.trim();
		if (srv !== S.server) { S.server = srv; social.cache.clear() }
		const trChanged = trs.length && trs.join() !== S.trs.join();
		if (trs.length) S.trs = trs;
		if (nts.join() !== (S.notes || []).join()) S.notes = nts;
		if (trChanged || was() !== before) apply(trChanged); else persist();
	};
	s.onclick = e => { if (e.target === s) s.close() };
	s.querySelector('.x').onclick = s.close;
}
// Settings changed: load what's new, redraw the card
async function apply(reload) {
	persist();
	if (reload) { status('Opening translations…'); await loadTexts() }
	const c = current?.review ? current : current?.kind === 'passage' && has(current.b) ? await passageCard(current.b, current.reason, [current.c, current.v1]) : current?.kind === 'journey' ? journeyCard(current.why, current.alt) : await passageCard(journeyBook(), 'Your journey');
	show(c);
}
function status(msg) { const m = $('#loadMsg'); if (m) m.textContent = msg }
async function loadTexts() {
	await Promise.all(S.trs.map(p => openText(p).catch(e => { console.warn(p, e); return null })));
	if (!activeTexts().length) throw new Error("None of the translations could be opened");
}

// ---- Start ----
$('#noBtn').onclick = () => go(-1);
$('#yesBtn').onclick = () => go(1);
$('#likeBtn').onclick = () => like(current);
$('#cmtBtn').onclick = () => openComments(current);
$('#shelfBtn').onclick = openShelf;
$('#setBtn').onclick = openSettings;
$('#journey').onclick = async () => {
	const jb = journeyBook();
	if (current?.b === jb && current.kind === 'passage') return toast("You're on your journey");
	const alt = current?.kind === 'passage' ? current.b : null;
	S.mode = 'journey'; S.streak = S.bored = 0;
	if (alt && alt !== jb) toast(`${bookName(alt)} keeps your place`);
	show(await passageCard(jb, 'Your journey'));
};
document.addEventListener('keydown', e => {
	if (e.target.closest('input, textarea') || document.querySelector('.sheet-bg, #match')) return;
	if (e.key === 'ArrowRight') go(1);
	else if (e.key === 'ArrowLeft') go(-1);
	else if (e.key === 'l' || e.key === 'L') like(current, false, deck.querySelector('.card:not(.behind)'));
	else if (e.key === 'c' || e.key === 'C') openComments(current);
});
document.documentElement.style.setProperty('--size', S.size + 'px');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(e => console.warn('Service worker:', e));

(async () => {
	try {
		await loadTexts();
		// Where you were: on a side trip, the journey card first (with the side trip to go back to)
		const start = S.mode === 'detour' && S.detour && has(S.detour) && !S.done[S.detour] ? journeyCard('welcome', S.detour) : await passageCard(journeyBook(), 'Your journey');
		await show(start);
		notePaths().then(ps => ps.forEach(openNotes)); // (the commentaries load meanwhile)
	} catch (e) {
		console.error(e);
		status("Couldn't open the Bible: " + e.message + '. Check your connection and reload.');
	}
})();
// A new size (turned, resized): the passage fitted again
let resized;
addEventListener('resize', () => {
	clearTimeout(resized);
	resized = setTimeout(async () => {
		const c = current;
		if (busy || c?.kind !== 'passage' || c.fixed || document.querySelector('.card-body.scroll')) return;
		show(await passageCard(c.b, c.reason, [c.c, c.v1]));
	}, 300);
});
