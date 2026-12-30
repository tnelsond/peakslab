// PeakSlab Swipe's comments server: a Cloudflare Worker with a D1 (SQLite) database and an R2 bucket for the
// recordings. Everyone using the app sees the same comments, likes, recordings and corrections. See README.md
// to set it up (the free tiers are plenty).
//   GET  /v1/chapter?b=gen&c=1&d=DEVICE  -> {comments: [{id, v1, v2, name, text, ts, likes, liked, mine, flagged, tr, audio, dur, re, topic}],
//                                           (re: a reply, to a comment "c12" or a flag "nID"; topic 'tr': on the translation itself)
//                                           likes: [{v1, v2, n, mine}], notes: {id: {n, mine}} (the commentaries' comments' likes),
//                                           recordings: [{id, tr, v1, v2, name, audio, dur, ts, mine, friend, flagged}], edits: [{id, tr, v, text, name, ts, mine, up, down, vote}] (vote: yours, 1 approved, 0 not, or null), origs: [{tr, v, up, down, vote}] (the same of originals, where voted on),
//                                           needs: [{id, tr, b, c, v, why, marks, name, ts, mine}] (as /v1/needs)}
//                                           (mine: yours; liked, flagged: by you)
//   GET  /v1/books -> {gen: 120, ...}: likes by book
//   GET  /v1/audio/KEY: a recording (KEY: "km-ulb/gen/1/1/verse-....webm", filed under its translation)
//   GET  /v1/recordings?tr=km-ulb, /v1/edits?tr=km-ulb: a translation's, all of them (to take them out; edits with up, down: approvals)
//   GET  /v1/done?what=edits (or tag, comment)&tr=km-ulb -> [[kind, b, c, "1,2,5"]]: which verses anyone's reviewed (good, flag, fix), tagged (tag), or
//                                     commented on in its language (comment): progress made together
//   GET  /v1/recorded?tr=km-ulb&d= -> [[b, c, v1, v2, mine, n]]: which verses have a recording, yours or not, and how many (for Record mode)
//   GET  /v1/review?tr=km-ulb,en-ult (signed in) -> [{id, tr, b, c, v, text, name, ts, up, down}]: others' corrections you haven't judged yet
//   POST /v1/review  {edit, ok, d} (signed in): a correction approved (ok: true) or not; ok: null: your vote taken back;
//                                     for {tr, b, c, v} in place of edit: the original, in an open translation that started as another's text
//   POST /v1/comment {b, c, v1, v2, tr, name, text, d} (JSON; tr: the translation it's about), or with audio (a file: its tnefar, and master, the Opus it came from): multipart form
//   POST /v1/recomment {comment, text, d}: your comment's words changed (the chapter has it with edited: true)
//   POST /v1/recording (multipart) {b, c, v1, v2, tr, name, dur, d, audio, master}: a verse read aloud (audio: its tnefar, what's
//                                     played; master: the Opus it came from, kept); one per device a verse a translation (again: replaced)
//   POST /v1/edit    {b, c, v, tr, text, name, d}: a correction; one per device a verse a translation (again: replaced; empty: taken back)
//   POST /v1/need    {b, c, v, tr, why, marks, name, d}: a verse flagged, that it needs correcting (why: if they say; marks: the words that are wrong, [[where they start, "the words"], ...]); again: replaced; off: true: taken back
//   POST /v1/check   {b, c, v, tr, off, d}: a verse proofread, and good as it is (off: not after all); flagging it takes that back, and it the flag.
//                                     How many have said so: GET /v1/chapter's checks: [{tr, v, n}]
//   GET  /v1/needs?tr=km-ulb,en-ult&d= -> [{id, tr, b, c, v, why, marks, name, ts, mine}]: the verses flagged and not corrected since, the oldest first
//   POST /v1/like    {b, c, v1, v2, d} (a passage), {comment, d} or {note, b, c, d} (a commentary's paragraph): on, or off again (a passage: on: true or false, that, whatever it was); {off: [[b, c, v1, v2], ...], d}: these passages off
//   POST /v1/delete  {comment, recording or note: id, d}: yours, gone (its recording too); a note, by whose palace it's in too
//   POST /v1/flag    {comment, recording or note: id, reason, d}: reported; FLAGS people reporting one hides it (README: moderation)
//   POST /v1/views   {views: [[b, c], ...], fill, day, d}: chapters looked at, counted once a day a person (day: the app's,
//                                     YYYY-MM-DD); the chapter has how many: seen
//                                     (fill: [[b, c], ...]: chapters you've read in, a view each you aren't counted in yet)
//   POST /v1/progress {progress} (signed in): how far you've read, for your friends (the app's own numbers: pct, week, streak, ...)
//   GET  /v1/state (signed in) -> {data, ts}: what you've read, on every device (the app's own: it merges it with
//                                     its own and sends it back); data null and ts 0, none yet
//   POST /v1/state   {data, base, progress} (signed in; progress: as /v1/progress, the two in one) -> {ts}: it, kept, if what's kept is still base (the ts it was merged
//                                     with); else a 409, and the app merges again
//   POST /v1/follow  {code, off} (signed in): a friend, by their friend code: friends both ways, or not any more
//   POST /v1/ask     {to} (someone suggested: their ref) or {email} (signed in): asked to be your friend, for them to say yes to
//                                     (by email, the answer's the same whether anyone has that email or not)
//   POST /v1/answer  {from, ok} (signed in): someone who asked you (their ref): friends, or not (they aren't told)
//   POST /v1/here    (signed in; the app sends it every 4 minutes it's open) -> {online, requests, note, state (the ts of what's kept: /v1/state)}: how many friends have it
//                                     open now, how many people have asked you, when a friend last left a message in your palace
//   GET  /v1/friends (signed in) -> {me: {code, name, picture, progress, stats}, friends: [{code, name, picture, progress, stats, ts, online}],
//                                     requests: [{ref, name, picture, mutual}], suggested: [{ref, name, picture, mutual, asked}]}
//                                     (?suggest=0: without suggested, which reads the most of the database: the app asks for it once a day)
//                                     (stats: {comments, recordings, tags, since: {comments, recordings, translated}}: how many each has made, here;
//                                     since: each since the times asked for: ?from=today's,the week's,the month's start (ms) -> [n, n, n])
//   GET  /v1/palace?code=CODE&room=hall|gen|my:abc (room: only what's in it; else all) (signed in; a friend's, or yours without a code) -> {name, data, notes: [{id, room, name, text, ts, mine}]}:
//                                     their Bible palace (the app's own JSON; null: none to visit), and the messages left in it
//   POST /v1/palace  {data} (signed in): yours, for your friends to visit; null: not any more
//   POST /v1/note    {code, room, text} (signed in) -> {id}: a message in a friend's palace (or yours, without a code): room
//                                     'guests' (the guestbook: its text can be empty), a book's board, or 'pet' (a chapter fed to theirs)
//   POST /v1/gift    {code, n} (signed in): n of your palace dollars to a friend (1 to 1000; 5000 a day): a note in their palace, in 'gift', only they get.
//                                     Or {code, item}: a thing ({i: "i.harp"}) or a pet ({pet: {k, ...}}) of the app's own making: its text, as JSON
//                                     (The app counts them, and takes these off yours)
//   GET  /v1/activity?code=CODE (signed in; yours or a friend's) -> [{kind, id, tr, b, c, v1, v2, text, audio, dur, ts}]: what they've
//                                     posted, the newest first (kind: comment, recording, tag or edit; at most 300)
//   GET  /v1/deeds (signed in) -> [[kind, tr, b, c, "1-1,3-5"]]: the verses you've commented on (each time), recorded, corrected or
//                                     flagged, a chapter each: what the app counts its palace dollars from
//   GET  /v1/tags?tr=km-ulb&b=gen&c=1&d= -> [{id, v, links, name, ts, mine}]: a chapter's taggings (its words linked to the
//                                     Hebrew or Greek: links {"0": [2, 3]}: the original's word 0 is the translation's words 2 and 3)
//                                     (and cut: [12]: where its words were cut further, in the verse's text: the pieces numbered)
//   POST /v1/tag     {tr, b, c, v, links, base} (signed in): your tagging of a verse (again: changed; no links: taken back);
//                                     with base (another's tagging): your change to it, for them to approve
//   GET  /v1/tagreview?tr=km-ulb,en-ult (signed in) -> [{id, tr, b, c, v, links, name, ts, base, was}]: your friends' taggings you
//                                     haven't judged, and changes to yours (base: yours; was: its links now)
//   POST /v1/tagreview {tag, ok} (signed in): a friend's tagging approved or not; a change to yours taken (yours becomes it) or not
//   GET  /v1/viewers?b=gen&c=1 (signed in) -> [{name, picture, day}]: which of your friends have been in it (day: when
//                                     they last did, theirs; null: read before views were counted)
//   GET  /v1/likers?b=gen&c=1&v1=1&v2=3 (signed in) -> {people: [{name, picture, ts, mine}], others}: who likes any of these
//                                     verses: you and your friends; others: how many more
//   GET  /v1/collabs -> [{id, name, abbr, en, about, lang, base, full, refs, who, by, ts, verses, mine, can, people}]: the translations made together (the newest
//                                     first): each verse anyone's translation of it, as a correction (POST /v1/edit, tr: its id), the
//                                     most approved shown; base: the translation it's made from (its file, the app's)
//                                     (name: in its own language; abbr: short, for its verses' label; en: its name in English; about: a line or two; refs: the translations to go by; full: it starts as base's own text, else from scratch, numbered as base; who: who can edit it: 'anyone', 'friends' or 'invite';
//                                     can: you can; people: who you've invited to yours, their friend codes)
//   POST /v1/collab  {title, abbr, en, about, lang, base, full, refs, who, people} (signed in) -> {id}: one started (id: its language, "-co", and 6 letters: km-co3f9a2b);
//                                     with its id: yours, changed. Only these, open, can be edited (/v1/edit)
//   GET  /v1/config -> {google: the Google client id, or null, names: true if a name and password will do too, reset: true if a forgotten one can be reset by email}
//   POST /v1/login {credential} (Google's ID token, from Sign in with Google) -> {token, user: {id, name, picture}}
//   POST /v1/signup {name, pw, email} -> the same: an account without Google (pw: 32 bytes the app makes of the password, which never leaves it)
//   POST /v1/login {name, pw} -> the same
//   POST /v1/password {name, pw, email} (signed in, with Google too): the name and password to sign in to this account with, from now on
//                                     (email: only to reset the password by; none: as it was, or Google's)
//   POST /v1/forgot {who} (a name or an email): a code emailed to that account's email (the answer's the same if there's none)
//   POST /v1/reset  {name, code, pw}: the new password, with that code -> as /v1/login
// Signed in (the token as "Authorization: Bearer …"), you are your Google account on every device: your name is
// its name, and with GOOGLE_CLIENT_ID set, only those signed in can comment, record and correct.
// d is the app's random id for the device. Who you are (the device column): "g:" and your Google id when signed in ("u:" and a random one without Google),
// else the device: it keeps one like per person, one recording and correction a verse, and counts posts for the limit.

// The pages allowed to use it (the app's address); '*' for any
const ORIGINS = ['https://peakslab.org', 'http://localhost:8000'];
const LIMIT = {comments: 120, recordings: 120, edits: 200, tags: 600, notes: 30, checks: 1200, per: 3600e3}; // At most these an hour from a device (and from an address)
const VOTES = '(SELECT COUNT(*) FROM edit_votes x WHERE x.edit = e.id AND x.ok = 1) AS up, (SELECT COUNT(*) FROM edit_votes x WHERE x.edit = e.id AND x.ok = 0) AS down'; // (an edit's approvals)
// Verses flagged (n), till someone's corrected it since (and more haven't turned that down than approved it)
const NEEDS = `SELECT id, tr, b, c, v, why, marks, name, ts, device = ?1 AS mine FROM needs n WHERE hidden = 0 AND NOT EXISTS (SELECT 1 FROM edits e WHERE e.tr = n.tr AND e.b = n.b AND e.c = n.c AND e.v = n.v
	AND e.hidden = 0 AND e.ts > n.ts AND (SELECT COALESCE(SUM(ok * 2 - 1), 0) FROM edit_votes x WHERE x.edit = e.id) >= 0)`;
const flagOut = x => ({...x, mine: !!x.mine, marks: x.marks ? JSON.parse(x.marks) : []});
const ONLINE = 9 * 60e3; // Online: the app open (/v1/here, every 4 minutes) in the last 9
const TRIES = {n: 20, i: 100, s: 20, r: 10, f: 20, m: 5}; // At most these an hour: passwords tried for a name, from an address; accounts made from
// an address; reset codes tried for a name; codes asked for from an address; emails sent to an account
const CODE = 30 * 60e3; // A reset code's good for 30 minutes
const ASKS = 30; // At most these friend requests a day from a person
const FLAGS = 3; // Reported by this many people: hidden, until a moderator looks (README)
const MAX_AUDIO = 1 << 20; // 1 MB: 5 minutes at 24 kbps
const BOOKS = new Set('gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sol isa jer lam eze dan hos joe amo oba jon mic nah hab zep hag zec mal mat mar luk joh act rom 1co 2co gal eph phi col 1th 2th 1ti 2ti tit phm heb jam 1pe 2pe 1jo 2jo 3jo jud rev'.split(' '));

const cors = req => {
	const o = req.headers.get('Origin') || '';
	const allow = ORIGINS.includes('*') ? '*' : ORIGINS.includes(o) ? o : ORIGINS[0];
	return {'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin'};
};
const json = (req, data, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json', ...cors(req)}});
const bad = (req, error, status = 400) => json(req, {error}, status);
const int = (x, max = 200) => Number.isInteger(x) && x >= 1 && x <= max;
const device = d => typeof d === 'string' && /^[\w-]{8,64}$/.test(d) ? d : null;
// One passage: a known book, a chapter, a range of verses
const passage = p => BOOKS.has(p.b) && int(p.c) && int(p.v1) && int(p.v2) && p.v1 <= p.v2;
// A translation: its file's name ("km-ulb")
// May d change a translation? (one made together: who its owner lets; ?1: the person, x: the collab)
const CAN = "(x.who = 'anyone' OR x.owner = ?1 OR x.who = 'friends' AND EXISTS (SELECT 1 FROM follows WHERE who = x.owner AND whom = ?1) OR x.who = 'invite' AND EXISTS (SELECT 1 FROM collab_people WHERE collab = x.id AND who = ?1))";
const OPEN = /^[a-z]{2,4}-co[a-z0-9]{6}$/;
const mayEdit = async (db, tr, d) => !OPEN.test(tr) || (await db.prepare(`SELECT ${CAN} AS ok FROM collabs x WHERE x.id = ?2`).bind(d, tr).first())?.ok !== 0;
const NOT_YOURS = 'Only who its owner lets can edit this translation';
const trOk = t => typeof t === 'string' && /^[a-z]{2,4}-[\w-]{1,30}$/.test(t);
const KEY = /^[a-z]{2,4}-[\w-]{1,30}\/[0-9a-z]{3}\/\d{1,3}\/[\d-]{1,7}\/(verse|comment)-\d+-[0-9a-f]{8}\.(webm|ogg|m4a|tnefar)$/;
const EXT = {'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'application/x-tnefar': 'tnefar'};
// A recording, into the bucket: filed under its translation, book, chapter, verse. The app posts two: audio, what's
// played (its tnefar, 700 bps), and master, what it was made from (Opus at 16 kbps), kept (the same name, its own
// extension); an older app, only audio (Opus). [audio's key, master's key or null], or null if one isn't right
async function store(env, p, kind, now) {
	const ok = f => EXT[String(f?.type || '').split(';')[0]] && f.size && f.size <= MAX_AUDIO;
	if (!ok(p.audio) || (p.master != null && (!ok(p.master) || /tnefar/.test(p.master.type)))) return null;
	const rnd = [...crypto.getRandomValues(new Uint8Array(4))].map(x => x.toString(16).padStart(2, '0')).join('');
	const base = `${p.tr}/${p.b}/${p.c}/${p.v1}${p.v2 > p.v1 ? '-' + p.v2 : ''}/${kind}-${now}-${rnd}`, keys = [];
	for (const f of [p.audio, p.master]) {
		if (f == null) { keys.push(null); continue }
		const key = `${base}.${EXT[String(f.type).split(';')[0]]}`;
		await env.AUDIO.put(key, f.stream ? f.stream() : f, {httpMetadata: {contentType: f.type}});
		keys.push(key);
	}
	return keys;
}
// ---- Signing in with Google: the app sends Google's ID token once (/v1/login), checked against Google's keys;
// back comes this server's own token (signed with the SESSION_KEY secret), good for 180 days ----
const enc = s => new TextEncoder().encode(s);
const b64u = {
	to: buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
	from: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
};
const unjson = s => JSON.parse(new TextDecoder().decode(b64u.from(s)));
let certs = null; // Google's keys, fetched again after 6 hours (or for a key it hasn't)
async function googleKey(kid) {
	for (const fresh of [false, true]) {
		if (fresh || !certs || Date.now() - certs.at > 6 * 3600e3) certs = {at: Date.now(), keys: (await (await fetch('https://www.googleapis.com/oauth2/v3/certs')).json()).keys};
		const k = certs.keys.find(k => k.kid === kid);
		if (k) return crypto.subtle.importKey('jwk', k, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']);
	}
	return null;
}
// Google's ID token: its claims ({sub, name, email, picture}) if it's genuine, for this app, and not expired
async function google(env, jwt) {
	const [h, p, sig] = String(jwt).split('.'), head = unjson(h), claims = unjson(p), key = head.alg === 'RS256' && await googleKey(head.kid);
	if (!key || !await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u.from(sig), enc(h + '.' + p))) return null;
	return claims.aud === env.GOOGLE_CLIENT_ID && ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) && claims.exp * 1000 > Date.now() ? claims : null;
}
const hmac = env => crypto.subtle.importKey('raw', enc(env.SESSION_KEY), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify']);
async function issue(env, u) {
	const p = b64u.to(enc(JSON.stringify({...u, exp: Date.now() + 180 * 864e5})));
	return p + '.' + b64u.to(await crypto.subtle.sign('HMAC', await hmac(env), enc(p)));
}
// The signed-in person ({id, name}), or null
async function signedIn(env, req) {
	const [p, sig] = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/, '').split('.');
	if (!p || !sig || !env.SESSION_KEY) return null;
	try {
		if (!await crypto.subtle.verify('HMAC', await hmac(env), b64u.from(sig), enc(p))) return null;
		const u = unjson(p);
		return u.exp > Date.now() ? u : null;
	} catch (e) { return null }
}

// ---- Signing in with a name and password: a name whatever its case, spaces and invisible characters. The app stretches
// the password (PBKDF2); kept: that, signed with SESSION_KEY, no use to anyone without it ----
const cleanName = s => String(s || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
const nameKey = s => cleanName(s).replace(/\p{C}/gu, '').toLowerCase();
const locked = async (env, id, pw) => b64u.to(await crypto.subtle.sign('HMAC', await hmac(env), enc(`pw|${id}|${pw}`)));
// One more try by each of these ("n:" a name, "i:" an address, "s:" an account made from it): too many this past hour?
async function tooMany(db, now, ...whos) {
	const rs = await db.batch([db.prepare('DELETE FROM tries WHERE ts < ?').bind(now - 3600e3),
		...whos.map(w => db.prepare('INSERT INTO tries (who, ts) VALUES (?, ?)').bind(w, now)), ...whos.map(w => db.prepare('SELECT COUNT(*) AS n FROM tries WHERE who = ?').bind(w))]);
	return whos.some((w, i) => rs[1 + whos.length + i].results[0].n > TRIES[w[0]]);
}
// A reset code, by email (Resend: RESEND_KEY, a secret; from MAIL_FROM). A name that could be a link isn't put in it
async function mail(env, to, name, code) {
	const who = /[.:\/@]/.test(name) ? '' : ` (${name})`;
	const r = await fetch(env.MAIL_API || 'https://api.resend.com/emails', {method: 'POST', headers: {Authorization: 'Bearer ' + env.RESEND_KEY, 'Content-Type': 'application/json', 'User-Agent': 'swipe-server'},
		body: JSON.stringify({from: env.MAIL_FROM, to: [to], subject: `${code} is your PeakSlab Swipe code`, text: `Your code to choose a new PeakSlab Swipe password${who}:\n\n${code}\n\nIt works for 30 minutes. If you didn't ask for it, ignore this email: your password hasn't changed.\n\n---\n\nលេខកូដរបស់អ្នក ដើម្បីជ្រើសពាក្យសម្ងាត់ថ្មីសម្រាប់ PeakSlab Swipe${who}៖ ${code}\n\nវាប្រើបាន ៣០ នាទី។ បើអ្នកមិនបានស្នើទេ សូមកុំខ្វល់នឹងអ៊ីមែលនេះ៖ ពាក្យសម្ងាត់របស់អ្នកមិនបានផ្លាស់ប្ដូរទេ។\n`})});
	if (!r.ok) console.error('Email not sent:', r.status, (await r.text()).slice(0, 300));
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/, emailOf = s => String(s || '').trim().toLowerCase();
const byMail = env => !!(env.SESSION_KEY && env.RESEND_KEY && env.MAIL_FROM);
async function forgot(req, env, db, ctx) {
	const who = String((await req.json().catch(() => ({}))).who || '').slice(0, 200), now = Date.now(), ip = req.headers.get('CF-Connecting-IP') || '';
	if (!byMail(env)) return bad(req, 'Not found', 404);
	if (await tooMany(db, now, 'f:' + ip)) return bad(req, 'Too many tries: wait an hour', 429);
	const q = "SELECT l.id, l.name, l.email, u.name AS shown FROM logins l JOIN users u ON u.id = l.id WHERE l.email != '' AND ";
	const xs = (await db.prepare(q + (who.includes('@') ? 'l.email = ? LIMIT 3' : 'l.name = ?')).bind(who.includes('@') ? emailOf(who) : nameKey(who)).all()).results;
	ctx.waitUntil((async () => { // (after the answer: how long it takes doesn't tell if there's an account)
		for (const x of xs) {
			if (await tooMany(db, now, 'm:' + x.id)) continue;
			const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e8).padStart(8, '0');
			await db.prepare('UPDATE logins SET code = ?, codeAt = ? WHERE id = ?').bind(await locked(env, 'code|' + x.id, code), now, x.id).run();
			await mail(env, x.email, x.name, code);
		}
	})().catch(e => console.error('Email not sent:', e)));
	return json(req, {ok: true});
}
async function named(req, env, db, path, user) {
	const p = await req.json().catch(() => ({})), name = cleanName(p.name), key = nameKey(name), now = Date.now(), ip = req.headers.get('CF-Connecting-IP') || '';
	if (!env.SESSION_KEY) return bad(req, 'Couldn’t sign you in', 401);
	if (key.length < 2 || name.length > 40) return bad(req, 'A name is 2 to 40 letters');
	if (!/^[\w-]{43}$/.test(p.pw)) return bad(req, 'Which password?');
	const was = await db.prepare('SELECT l.id, l.pw, l.code, l.codeAt, u.name, u.picture FROM logins l JOIN users u ON u.id = l.id WHERE l.name = ?').bind(key).first();
	const email = emailOf(p.email);
	if (email && (!EMAIL.test(email) || email.length > 200)) return bad(req, 'That isn’t an email');
	const login = (id, email) => locked(env, id, p.pw).then(pw => db.prepare('INSERT INTO logins (name, id, pw, ts, email) VALUES (?, ?, ?, ?, ?)').bind(key, id, pw, now, email));
	const give = async u => json(req, {token: await issue(env, {id: u.id, name: u.name}), user: u});
	if (path === '/v1/password') {
		if (!user) return bad(req, 'Sign in first', 401);
		if (was && was.id !== user.id) return bad(req, 'That name is taken', 409);
		const had = email ? null : await db.prepare('SELECT l.email AS a, u.email AS g FROM users u LEFT JOIN logins l ON l.id = u.id WHERE u.id = ?').bind(user.id).first();
		await db.batch([db.prepare('DELETE FROM logins WHERE id = ?').bind(user.id), await login(user.id, email || had?.a || emailOf(had?.g))]);
		return json(req, {ok: true});
	}
	if (path === '/v1/signup') {
		if (was) return bad(req, 'That name is taken', 409);
		if (await tooMany(db, now, 's:' + ip)) return bad(req, 'Too many tries: wait an hour', 429);
		const u = {id: 'u:' + b64u.to(crypto.getRandomValues(new Uint8Array(12))), name, picture: ''};
		await db.batch([await login(u.id, email), db.prepare("INSERT INTO users (id, name, email, picture, ts) VALUES (?, ?, '', '', ?)").bind(u.id, name, now)]);
		return give(u);
	}
	if (path === '/v1/reset') {
		if (await tooMany(db, now, 'r:' + key, 'i:' + ip)) return bad(req, 'Too many tries: wait an hour', 429);
		const code = String(p.code || '').replace(/\D/g, '');
		// (the code's used up in the same statement that checks it)
		const r = was?.code && was.codeAt > now - CODE && await db.prepare('UPDATE logins SET pw = ?, code = NULL, codeAt = NULL WHERE id = ? AND code = ?').bind(await locked(env, was.id, p.pw), was.id, await locked(env, 'code|' + was.id, code)).run();
		if (!r?.meta.changes) return bad(req, 'Wrong code, or too old', 401);
		await db.prepare('DELETE FROM tries WHERE who IN (?, ?)').bind('n:' + key, 'r:' + key).run();
		return give({id: was.id, name: was.name, picture: was.picture});
	}
	if (await tooMany(db, now, 'n:' + key, 'i:' + ip)) return bad(req, 'Too many tries: wait an hour', 429);
	const pw = was && await locked(env, was.id, p.pw);
	if (!was || (was.pw && was.pw !== pw)) return bad(req, 'Wrong name or password', 401);
	if (!was.pw) await db.prepare("UPDATE logins SET pw = ? WHERE name = ? AND pw = ''").bind(pw, key).run(); // (forgotten, and cleared by a moderator: the next one given is it)
	await db.prepare('DELETE FROM tries WHERE who = ?').bind('n:' + key).run();
	return give({id: was.id, name: was.name, picture: was.picture});
}

// How far they've read, for their friends (their friend code made the first time)
const keepProgress = (db, id, data, now) => db.prepare('INSERT INTO progress (id, code, data, ts) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data, ts = excluded.ts WHERE data != excluded.data')
	.bind(id, [...crypto.getRandomValues(new Uint8Array(6))].map(x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join(''), data, now).run();

// Someone as you're shown them before you're friends: a ref good only for you. (Never their friend code, which would
// make you friends without their yes, nor their id.) byRef: which of these people a ref is
const refOf = async (env, me, id) => b64u.to(await crypto.subtle.sign('HMAC', await hmac(env), enc(`ref|${me}|${id}`))).slice(0, 22);
async function byRef(env, me, ref, people) {
	for (const x of people) if (await refOf(env, me, x.id) === ref) return x;
	return null;
}
// People you may know (?1: you): your friends' friends, then those who've posted lately (their names are on it already;
// their pictures aren't). Not your friends, nor anyone who's asked you
const MUTUAL = 'SELECT b.whom AS id, COUNT(*) AS n FROM follows a JOIN follows b ON b.who = a.whom WHERE a.who = ?1 GROUP BY b.whom';
const SUGGESTED = `WITH mut AS (${MUTUAL}),
	pub AS (SELECT device AS id, MAX(ts) AS ts FROM (SELECT * FROM (SELECT device, ts FROM comments WHERE hidden = 0 ORDER BY id DESC LIMIT 300)
		UNION ALL SELECT * FROM (SELECT device, ts FROM recordings WHERE hidden = 0 ORDER BY id DESC LIMIT 300)) GROUP BY device)
	SELECT u.id, u.name, CASE WHEN mut.n THEN u.picture ELSE '' END AS picture, COALESCE(mut.n, 0) AS mutual,
		EXISTS (SELECT 1 FROM friend_requests WHERE who = ?1 AND whom = u.id) AS asked
	FROM users u LEFT JOIN mut ON mut.id = u.id LEFT JOIN pub ON pub.id = u.id
	WHERE u.id IN (SELECT id FROM mut UNION SELECT id FROM pub) AND u.id != ?1 AND u.banned = 0
		AND NOT EXISTS (SELECT 1 FROM follows WHERE who = ?1 AND whom = u.id) AND NOT EXISTS (SELECT 1 FROM friend_requests WHERE who = u.id AND whom = ?1)
	ORDER BY asked, mutual DESC, pub.ts DESC, u.id LIMIT ?2`;
const REQUESTS = `WITH mut AS (${MUTUAL}) SELECT u.id, u.name, u.picture, COALESCE(mut.n, 0) AS mutual FROM friend_requests r JOIN users u ON u.id = r.who
	LEFT JOIN mut ON mut.id = u.id WHERE r.whom = ?1 AND r.status = 'pending' AND u.banned = 0 ORDER BY r.ts DESC LIMIT 50`;
// Friends both ways (off: not any more), and nothing left asked between them
const befriend = (db, a, z, now, off) => db.batch([
	...[[a, z], [z, a]].map(([x, y]) => off ? db.prepare('DELETE FROM follows WHERE who = ? AND whom = ?').bind(x, y) : db.prepare('INSERT OR IGNORE INTO follows (who, whom, ts) VALUES (?, ?, ?)').bind(x, y, now)),
	db.prepare('DELETE FROM friend_requests WHERE (who = ?1 AND whom = ?2) OR (who = ?2 AND whom = ?1)').bind(a, z),
]);

// Whose friend code this is, if they're your friend (or you)
const friend = (db, me, code) => db.prepare('SELECT p.id FROM progress p WHERE p.code = ?1 AND (p.id = ?2 OR EXISTS (SELECT 1 FROM follows WHERE who = ?2 AND whom = p.id))').bind(String(code || ''), me).first('id');

// Too many from this device (or address) this past hour?
// (each by its own index: "device OR ip" read the whole table)
const over = (db, table, d, ip, now, n) => db.prepare(`SELECT (SELECT COUNT(*) FROM ${table} WHERE device = ?1 AND ts > ?3)
	+ (SELECT COUNT(*) FROM ${table} WHERE ?2 != '' AND ip = ?2 AND device != ?1 AND ts > ?3) AS n`).bind(d, ip, now - LIMIT.per).first().then(r => r.n >= n);
// A POST's fields: JSON, or a multipart form (with a recording); its numbers numbers
async function fields(req) {
	const p = (req.headers.get('Content-Type') || '').includes('multipart/form-data') ? Object.fromEntries(await req.formData()) : await req.json();
	for (const k of ['c', 'v', 'v1', 'v2', 'dur']) if (typeof p[k] === 'string') p[k] = +p[k];
	return p;
}

export default {
	async fetch(req, env, ctx) {
		if (req.method === 'OPTIONS') return new Response(null, {headers: cors(req)});
		const url = new URL(req.url), db = env.DB;
		try {
			const user = await signedIn(env, req);
			if (req.method === 'GET' && url.pathname === '/v1/config') return json(req, {google: env.GOOGLE_CLIENT_ID || null, names: !!env.SESSION_KEY, reset: byMail(env)});
			if (req.method === 'POST' && url.pathname === '/v1/login') {
				const {credential} = await req.clone().json().catch(() => ({}));
				if (!credential) return named(req, env, db, url.pathname, user);
				const g = env.GOOGLE_CLIENT_ID && env.SESSION_KEY && await google(env, credential).catch(() => null);
				if (!g) return bad(req, 'Couldn’t sign you in', 401);
				const u = {id: 'g:' + g.sub, name: String(g.name || g.email || 'Anonymous').slice(0, 40), picture: g.picture || ''};
				await db.prepare(`INSERT INTO users (id, name, email, picture, ts) VALUES (?1, ?2, ?3, ?4, ?5)
					ON CONFLICT (id) DO UPDATE SET name = ?2, email = ?3, picture = ?4, seen = ?5`).bind(u.id, u.name, g.email || '', u.picture, Date.now()).run();
				return json(req, {token: await issue(env, {id: u.id, name: u.name}), user: u});
			}
			if (req.method === 'POST' && url.pathname === '/v1/forgot') return forgot(req, env, db, ctx);
			if (req.method === 'POST' && ['/v1/signup', '/v1/password', '/v1/reset'].includes(url.pathname)) return named(req, env, db, url.pathname, user);
			if (req.method === 'GET' && url.pathname === '/v1/chapter') {
				const b = url.searchParams.get('b'), c = +url.searchParams.get('c'), d = user?.id || device(url.searchParams.get('d')) || '';
				if (!BOOKS.has(b) || !int(c)) return bad(req, 'Which chapter?');
				const [cs, ls, ns, rs, es, vs, fs, ks, os] = await db.batch([
					db.prepare(`SELECT id, v1, v2, name, text, ts, tr, audio, dur, re, topic,
						(SELECT COUNT(*) FROM comment_likes WHERE comment = comments.id) AS likes,
						EXISTS (SELECT 1 FROM comment_likes WHERE comment = comments.id AND device = ?3) AS liked, device = ?3 AS mine,
						EXISTS (SELECT 1 FROM comment_edits WHERE comment = comments.id) AS edited,
						EXISTS (SELECT 1 FROM flags WHERE kind = 'comment' AND item = comments.id AND device = ?3) AS flagged
						FROM comments WHERE b = ?1 AND c = ?2 AND hidden = 0 ORDER BY ts LIMIT 500`).bind(b, c, d),
					db.prepare(`SELECT v1, v2, COUNT(*) AS n, MAX(device = ?3) AS mine FROM passage_likes WHERE b = ?1 AND c = ?2 GROUP BY v1, v2`).bind(b, c, d),
					db.prepare(`SELECT note, COUNT(*) AS n, MAX(device = ?3) AS mine FROM note_likes WHERE b = ?1 AND c = ?2 GROUP BY note`).bind(b, c, d),
					db.prepare(`SELECT id, tr, v1, v2, name, audio, dur, ts, device = ?3 AS mine,
						EXISTS (SELECT 1 FROM follows WHERE who = ?3 AND whom = recordings.device) AS friend,
						EXISTS (SELECT 1 FROM flags WHERE kind = 'recording' AND item = recordings.id AND device = ?3) AS flagged FROM recordings WHERE b = ?1 AND c = ?2 AND hidden = 0 ORDER BY ts DESC`).bind(b, c, d),
					db.prepare(`SELECT id, tr, v, text, name, ts, device = ?3 AS mine, ${VOTES}, (SELECT ok FROM edit_votes x WHERE x.edit = e.id AND x.device = ?3) AS vote FROM edits e WHERE b = ?1 AND c = ?2 AND hidden = 0 ORDER BY ts DESC`).bind(b, c, d),
					db.prepare('SELECT n FROM chapter_views WHERE b = ? AND c = ?').bind(b, c),
					db.prepare(`${NEEDS} AND b = ?2 AND c = ?3 ORDER BY ts`).bind(d, b, c),
					db.prepare('SELECT tr, v, COUNT(*) AS n FROM checks WHERE b = ? AND c = ? GROUP BY tr, v').bind(b, c),
					db.prepare('SELECT tr, v, SUM(ok) AS up, SUM(1 - ok) AS down, MAX(CASE WHEN device = ?3 THEN ok END) AS vote FROM orig_votes WHERE b = ?1 AND c = ?2 GROUP BY tr, v').bind(b, c, d),
				]);
				const ids = xs => xs.map(x => ({...x, id: String(x.id), mine: !!x.mine, ...('liked' in x && {liked: !!x.liked}), ...('edited' in x && {edited: !!x.edited}), ...('flagged' in x && {flagged: !!x.flagged}), ...('friend' in x && {friend: !!x.friend})}));
				return json(req, {
					comments: ids(cs.results), recordings: ids(rs.results), edits: ids(es.results), needs: fs.results.map(flagOut),
					likes: ls.results.map(x => ({...x, mine: !!x.mine})),
					notes: Object.fromEntries(ns.results.map(x => [x.note, {n: x.n, mine: !!x.mine}])),
					seen: vs.results[0]?.n || 0, checks: ks.results, origs: os.results,
				});
			}
			if (req.method === 'GET' && url.pathname === '/v1/friends') { // You and the people you follow, how far each has read
				if (!user) return bad(req, 'Sign in first', 401);
				const from = (url.searchParams.get('from') || '').split(',').map(Number), asked = from.length === 3 && from.every(n => Number.isSafeInteger(n) && n > 0), since = Math.min(...from); // (whole numbers: safe in the query)
				const sums = (n = '1') => `json_array(${from.map(t => `COALESCE(SUM(CASE WHEN ts >= ${t} THEN ${n} END), 0)`).join(', ')})`, of = (t, and = '') => `SELECT ts FROM ${t} WHERE device = u.id AND ts >= ${since}${and}`;
				const row = x => ({code: x.code, name: x.name, picture: x.picture, progress: JSON.parse(x.data || '{}'), stats: {comments: x.nc, recordings: x.nr || 0, tags: x.nt, ...(asked && {since: {comments: JSON.parse(x.sc), recordings: JSON.parse(x.sr), translated: JSON.parse(x.st)}})}, ts: x.ts, online: x.seen > Date.now() - ONLINE});
				const q = `SELECT u.name, u.picture, u.seen, p.code, p.data, p.ts, (SELECT COUNT(*) FROM comments WHERE device = u.id AND hidden = 0) AS nc,
					(SELECT SUM(v2 - v1 + 1) FROM recordings WHERE device = u.id AND hidden = 0) AS nr, (SELECT COUNT(*) FROM tags WHERE device = u.id AND base IS NULL) AS nt${asked ? `,
					(SELECT ${sums()} FROM comments WHERE device = u.id AND hidden = 0 AND ts >= ${since}) AS sc,
					(SELECT ${sums('v2 - v1 + 1')} FROM recordings WHERE device = u.id AND hidden = 0 AND ts >= ${since}) AS sr,
					(SELECT ${sums()} FROM (${[of('edits', ' AND hidden = 0'), of('needs', ' AND hidden = 0'), of('checks'), of('edit_votes'), of('tags', ' AND base IS NULL')].join(' UNION ALL ')})) AS st` : ''}
					FROM users u JOIN progress p ON p.id = u.id`;
				const [me, fs, rq, sg] = await db.batch([db.prepare(`${q} WHERE u.id = ?`).bind(user.id), db.prepare(`${q} JOIN follows f ON f.whom = u.id WHERE f.who = ? ORDER BY f.ts`).bind(user.id),
					db.prepare(REQUESTS).bind(user.id), ...(url.searchParams.get('suggest') === '0' ? [] : [db.prepare(SUGGESTED).bind(user.id, 12)])]);
				const people = xs => Promise.all(xs.map(async ({id, asked, ...x}) => ({ref: await refOf(env, user.id, id), ...x, ...(asked != null && {asked: !!asked})})));
				return json(req, {me: me.results[0] ? row(me.results[0]) : null, friends: fs.results.map(row), requests: await people(rq.results), ...(sg && {suggested: await people(sg.results)})});
			}
			if (req.method === 'GET' && url.pathname === '/v1/activity') { // A friend's comments, recordings, taggings and corrections (or yours)
				if (!user) return bad(req, 'Sign in first', 401);
				const who = await friend(db, user.id, url.searchParams.get('code'));
				if (!who) return bad(req, 'Not your friend', 404);
				const r = await db.prepare(`SELECT * FROM (
					SELECT 'comment' AS kind, id, tr, b, c, v1, v2, text, audio, dur, ts, re FROM comments WHERE device = ?1 AND hidden = 0
					UNION ALL SELECT 'recording', id, tr, b, c, v1, v2, NULL, audio, dur, ts, '' FROM recordings WHERE device = ?1 AND hidden = 0
					UNION ALL SELECT 'tag', id, tr, b, c, v, v, NULL, NULL, NULL, ts, '' FROM tags WHERE device = ?1 AND base IS NULL
					UNION ALL SELECT 'edit', id, tr, b, c, v, v, text, NULL, NULL, ts, '' FROM edits WHERE device = ?1 AND hidden = 0
				) ORDER BY ts DESC LIMIT 300`).bind(who).all();
				return json(req, r.results.map(x => ({...x, id: String(x.id)})));
			}
			if (req.method === 'GET' && url.pathname === '/v1/deeds') { // The verses you've commented on, recorded, corrected, flagged
				if (!user) return bad(req, 'Sign in first', 401);
				const of = (kind, tr, vs, table, and = '') => `SELECT '${kind}' AS kind, ${tr} AS tr, b, c, group_concat(${vs}) AS vs FROM ${table} WHERE device = ?1 AND hidden = 0${and} GROUP BY 2, b, c`;
				const r = await db.prepare([of('comment', "''", 'v1', 'comments', " AND re = '' AND topic = ''"), of('remark', "''", 'v1', 'comments', " AND (re <> '' OR topic <> '')"), of('recording', 'tr', "v1 || '-' || v2", 'recordings'), of('edit', 'tr', 'v', 'edits'), of('need', 'tr', 'v', 'needs')].join(' UNION ALL ')).bind(user.id).all();
				return json(req, r.results.map(x => [x.kind, x.tr, x.b, x.c, x.vs]));
			}
			if (req.method === 'GET' && url.pathname === '/v1/palace') { // A friend's palace (or yours), and what's been written in it
				if (!user) return bad(req, 'Sign in first', 401);
				const code = url.searchParams.get('code'), who = code ? await friend(db, user.id, code) : user.id;
				if (!who) return bad(req, 'Not your friend', 404);
				const [u, p, ns] = await db.batch([db.prepare('SELECT name FROM users WHERE id = ?').bind(who), db.prepare('SELECT data FROM palaces WHERE id = ?').bind(who),
					db.prepare("SELECT id, room, name, text, ts, device = ?2 AS mine FROM notes WHERE owner = ?1 AND hidden = 0 AND (room != 'pet' OR ts > ?3) ORDER BY ts DESC LIMIT 700").bind(who, user.id, Date.now() - 30 * 864e5)]);
				const data = p.results[0]?.data ? JSON.parse(p.results[0].data) : null, theirs = who !== user.id, closed = data?.closed || []; // (closed: the rooms only they see: their boards too; no palace: no visitors, no messages)
				// (room: only what's in it, as a visitor walks: its walls (and the verses hung there from others); hall: the palace too, but
				// what's on the other walls. None, or an older app: all of it)
				const room = url.searchParams.get('room'), walls = {}, WALLS = ['verses', 'texts', 'walls'];
				if (room && data) {
					if (theirs && closed.includes(room)) return bad(req, 'This room is private', 403);
					const {verses = {}, texts = {}, walls: ws = {}, ...rest} = data;
					if (room === 'hall') Object.assign(walls, rest, {n: Object.fromEntries((data.cats || []).map(([id]) => ['my:' + id, (verses['my:' + id]?.length || 0) + (texts['my:' + id]?.length || 0)]))});
					const of = new Set([room, ...Object.values(ws[room]?.pin || {}).filter(k => k.includes(' ')).map(k => k.split(' ')[0])]);
					for (const k of WALLS) walls[k] = Object.fromEntries(Object.entries(data[k] || {}).filter(([r]) => k === 'walls' ? r === room : of.has(r)));
				}
				// (what friends have fed their pets, for 30 days: whole for them, among the notes; a visitor's told when each was fed, and what only if it was by them)
				const fed = theirs ? ns.results.filter(x => x.room === 'pet').map(x => { const [, pet, ...what] = x.text.split(' '); return [pet, x.ts, x.mine ? what.join(' ') : ''] }) : undefined;
				if (theirs) ns.results = ns.results.filter(x => x.room !== 'pet' && x.room !== 'gift');
				if (room) ns.results = ns.results.filter(x => x.room === (room === 'hall' ? 'guests' : room));
				return json(req, {name: u.results[0]?.name || '', fed, data: room && data ? walls : data, notes: ns.results.filter(x => !theirs || data && !closed.includes(x.room)).map(x => ({...x, id: String(x.id), mine: !!x.mine}))});
			}
			if (req.method === 'GET' && url.pathname === '/v1/viewers') { // Which of your friends have been in a chapter, the day each last was
				if (!user) return bad(req, 'Sign in first', 401);
				const b = url.searchParams.get('b'), c = +url.searchParams.get('c');
				if (!BOOKS.has(b) || !int(c)) return bad(req, 'Which chapter?');
				// (each friend's row looked up, not everyone's in the chapter)
				const r = await db.prepare(`SELECT u.name, u.picture, x.day FROM follows f CROSS JOIN chapter_viewed x ON x.who = f.whom AND x.b = ?2 AND x.c = ?3 JOIN users u ON u.id = f.whom
					WHERE f.who = ?1 ORDER BY x.day DESC LIMIT 200`).bind(user.id, b, c).all();
				return json(req, r.results);
			}
			if (req.method === 'GET' && url.pathname === '/v1/likers') { // Who likes a passage (or verses of it): you and your friends by name, the rest counted
				if (!user) return bad(req, 'Sign in first', 401);
				const b = url.searchParams.get('b'), [c, v1, v2] = ['c', 'v1', 'v2'].map(k => +url.searchParams.get(k));
				if (!BOOKS.has(b) || ![c, v1, v2].every(x => int(x))) return bad(req, 'Which verses?');
				const r = await db.prepare(`SELECT l.device = ?1 AS mine, u.id IS NOT NULL AS known, u.name, u.picture, MAX(l.ts) AS ts FROM passage_likes l
					LEFT JOIN users u ON u.id = l.device AND (u.id = ?1 OR EXISTS (SELECT 1 FROM follows f WHERE f.who = ?1 AND f.whom = l.device))
					WHERE l.b = ?2 AND l.c = ?3 AND l.v1 <= ?5 AND l.v2 >= ?4 GROUP BY l.device ORDER BY mine DESC, 5 DESC`).bind(user.id, b, c, v1, v2).all();
				const known = r.results.filter(x => x.known);
				return json(req, {people: known.slice(0, 200).map(({name, picture, ts, mine}) => ({name, picture, ts, mine: !!mine})), others: r.results.length - known.length});
			}
			if (req.method === 'GET' && url.pathname === '/v1/collabs') { // The translations made together
				const r = await db.prepare(`SELECT x.id, x.name, x.abbr, x.en, x.about, x.lang, x.base, x.full, x.refs, x.who, x.ts, u.name AS by, x.owner = ?1 AS mine, ${CAN} AS can,
					CASE WHEN x.owner = ?1 THEN (SELECT group_concat(g.code) FROM collab_people y JOIN progress g ON g.id = y.who WHERE y.collab = x.id) END AS people,
					(SELECT COUNT(DISTINCT b || ' ' || c || ':' || v) FROM edits WHERE tr = x.id AND hidden = 0) AS verses
					FROM collabs x LEFT JOIN users u ON u.id = x.owner ORDER BY x.ts DESC LIMIT 300`).bind(user?.id || '').all();
				return json(req, r.results.map(x => ({...x, mine: !!x.mine, can: !!x.can, full: !!x.full, refs: x.refs ? JSON.parse(x.refs) : [x.base], people: x.people ? x.people.split(',') : []})));
			}
			if (req.method === 'GET' && url.pathname === '/v1/books') { // Likes by book: {gen: 120, ...} (what's liked more comes up more)
				const r = await db.prepare('SELECT b, COUNT(*) AS n FROM passage_likes GROUP BY b').all();
				return json(req, Object.fromEntries(r.results.map(x => [x.b, x.n])));
			}
			if (req.method === 'GET' && url.pathname.startsWith('/v1/audio/')) { // A recording (a range of it, as players ask)
				const key = decodeURIComponent(url.pathname.slice(10));
				if (!KEY.test(key)) return bad(req, 'Which recording?', 404);
				const o = await env.AUDIO.get(key, {range: req.headers});
				if (!o) return bad(req, 'No such recording', 404);
				const h = new Headers(cors(req));
				o.writeHttpMetadata(h);
				h.set('ETag', o.httpEtag); h.set('Accept-Ranges', 'bytes'); h.set('Cache-Control', 'public, max-age=31536000, immutable');
				const r = o.range;
				if (!req.headers.has('Range') || !r || !o.body) return new Response(o.body, {headers: h});
				const start = r.suffix != null ? o.size - r.suffix : r.offset ?? 0, len = r.suffix != null ? r.suffix : r.length ?? o.size - start;
				h.set('Content-Range', `bytes ${start}-${start + len - 1}/${o.size}`);
				return new Response(o.body, {status: 206, headers: h});
			}
			if (req.method === 'GET' && (url.pathname === '/v1/recordings' || url.pathname === '/v1/edits')) { // A translation's, all of them
				const tr = url.searchParams.get('tr');
				if (!trOk(tr)) return bad(req, 'Which translation?');
				const r = url.pathname === '/v1/edits'
					? await db.prepare(`SELECT b, c, v, text, name, ts, ${VOTES} FROM edits e WHERE tr = ? AND hidden = 0 ORDER BY b, c, v, ts DESC`).bind(tr).all()
					: await db.prepare('SELECT b, c, v1, v2, name, audio, master, dur, ts FROM recordings WHERE tr = ? AND hidden = 0 ORDER BY b, c, v1, ts DESC').bind(tr).all();
				return json(req, r.results);
			}
			if (req.method === 'GET' && url.pathname === '/v1/done') { // Which verses anyone's done
				const tr = url.searchParams.get('tr'), what = url.searchParams.get('what');
				if (!trOk(tr)) return bad(req, 'Which translation?');
				const q = (k, from, v = 'v') => `SELECT '${k}' AS k, b, c, group_concat(DISTINCT ${v}) AS vs FROM ${from} GROUP BY b, c`;
				const sql = {edits: [q('good', 'checks WHERE tr = ?1'), q('flag', 'needs WHERE tr = ?1 AND hidden = 0'), q('fix', "edits WHERE tr = ?1 AND hidden = 0 AND text <> ''")].join(' UNION ALL '),
					tag: q('tag', "tags WHERE tr = ?1 AND links <> '{}'"), comment: q('comment', "comments WHERE substr(tr, 1, length(?1)) = ?1 AND hidden = 0 AND text <> '' AND re = '' AND topic = ''", 'v1')}[what];
				if (!sql) return bad(req, 'Done what?');
				const r = await db.prepare(sql).bind(what === 'comment' ? tr.split('-')[0] + '-' : tr).all();
				return json(req, r.results.map(x => [x.k, x.b, x.c, String(x.vs)]));
			}
			if (req.method === 'GET' && url.pathname === '/v1/recorded') { // Which verses of a translation have a recording (yours or not)
				const tr = url.searchParams.get('tr');
				if (!trOk(tr)) return bad(req, 'Which translation?');
				const who = user?.id || device(url.searchParams.get('d'));
				const r = await db.prepare('SELECT b, c, v1, v2, MAX(device = ?) AS mine, COUNT(*) AS n FROM recordings WHERE tr = ? AND hidden = 0 GROUP BY b, c, v1, v2').bind(who, tr).all();
				return json(req, r.results.map(x => [x.b, x.c, x.v1, x.v2, !!x.mine, x.n]));
			}
			if (req.method === 'GET' && url.pathname === '/v1/review') { // Others' corrections you haven't judged yet, the oldest first
				if (!user) return bad(req, 'Sign in first', 401);
				const trs = (url.searchParams.get('tr') || '').split(',').filter(trOk).slice(0, 20);
				if (!trs.length) return bad(req, 'Which translation?');
				const r = await db.prepare(`SELECT id, tr, b, c, v, text, name, ts, ${VOTES} FROM edits e WHERE tr IN (${trs.map(() => '?').join(', ')}) AND hidden = 0 AND device != ?
					AND NOT EXISTS (SELECT 1 FROM edit_votes x WHERE x.edit = e.id AND x.device = ?) ORDER BY ts LIMIT 200`).bind(...trs, user.id, user.id).all();
				return json(req, r.results);
			}
			if (req.method === 'GET' && url.pathname === '/v1/needs') { // The verses flagged, in these translations
				const trs = (url.searchParams.get('tr') || '').split(',').filter(trOk).slice(0, 20);
				if (!trs.length) return bad(req, 'Which translation?');
				const r = await db.prepare(`${NEEDS} AND tr IN (${trs.map((_, i) => '?' + (i + 2)).join(', ')}) ORDER BY ts LIMIT 500`).bind(user?.id || device(url.searchParams.get('d')) || '', ...trs).all();
				return json(req, r.results.map(flagOut));
			}
			if (req.method === 'GET' && url.pathname === '/v1/tags') { // A chapter's taggings (everyone's)
				const tr = url.searchParams.get('tr'), b = url.searchParams.get('b'), c = +url.searchParams.get('c');
				if (!trOk(tr) || !BOOKS.has(b) || !int(c)) return bad(req, 'Which chapter?');
				const who = user?.id || device(url.searchParams.get('d'));
				const r = await db.prepare('SELECT id, v, links, name, ts, device = ? AS mine FROM tags WHERE tr = ? AND b = ? AND c = ? AND base IS NULL ORDER BY ts DESC').bind(who, tr, b, c).all();
				return json(req, r.results.map(x => ({...x, id: String(x.id), links: JSON.parse(x.links), mine: !!x.mine})));
			}
			if (req.method === 'GET' && url.pathname === '/v1/tagreview') { // Friends' taggings to judge, and changes to yours
				if (!user) return bad(req, 'Sign in first', 401);
				const trs = (url.searchParams.get('tr') || '').split(',').filter(trOk).slice(0, 20);
				if (!trs.length) return bad(req, 'Which translation?');
				const inTr = `t.tr IN (${trs.map(() => '?').join(', ')})`;
				const r = await db.prepare(`SELECT t.id, t.tr, t.b, t.c, t.v, t.links, t.name, t.ts, t.base, o.links AS was FROM tags t LEFT JOIN tags o ON o.id = t.base
					WHERE ${inTr} AND t.device != ?1 AND ((t.base IS NULL AND t.device IN (SELECT whom FROM follows WHERE who = ?1) AND NOT EXISTS (SELECT 1 FROM tag_votes x WHERE x.tag = t.id AND x.device = ?1))
						OR (t.status = 'pending' AND o.device = ?1)) ORDER BY t.base IS NULL, t.ts LIMIT 200`.replace(/\?1/g, `?${trs.length + 1}`)).bind(...trs, user.id).all();
				return json(req, r.results.map(x => ({...x, id: String(x.id), links: JSON.parse(x.links), was: x.was ? JSON.parse(x.was) : null, base: x.base ? String(x.base) : null})));
			}
			if (url.pathname === '/v1/state') { // What you've read, for your other devices
				if (!user) return bad(req, 'Sign in first', 401);
				if (req.method === 'GET') {
					const r = await db.prepare('SELECT data, ts FROM state WHERE id = ?').bind(user.id).first();
					return json(req, {data: r ? JSON.parse(r.data) : null, ts: r?.ts || 0});
				}
				const p = await req.json().catch(() => ({})), data = JSON.stringify(p.data || {}), base = +p.base || 0, ts = Math.max(Date.now(), base + 1);
				if (data.length > 1 << 20) return bad(req, 'Too much', 413);
				const r = await db.prepare('INSERT INTO state (id, data, ts) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET data = excluded.data, ts = excluded.ts WHERE state.ts = ?4')
					.bind(user.id, data, ts, base).run();
				if (!r.meta.changes) return bad(req, 'Changed since', 409);
				const pr = JSON.stringify(p.progress || null);
				if (p.progress && pr.length <= 2000) await keepProgress(db, user.id, pr, ts);
				return json(req, {ts});
			}
			if (req.method !== 'POST') return bad(req, 'Not found', 404);
			const p = await fields(req).catch(() => ({})), d = user?.id || device(p.d), ip = req.headers.get('CF-Connecting-IP') || '';
			if (!d) return bad(req, 'Which device?');
			if (url.pathname !== '/v1/like' && url.pathname !== '/v1/views' && env.GOOGLE_CLIENT_ID && !user) return bad(req, 'Sign in first', 401);
			if (user && await db.prepare('SELECT 1 FROM users WHERE id = ? AND banned = 1').bind(user.id).first()) return bad(req, 'You can’t post here', 403);
			if (user) p.name = user.name;
			const now = Date.now();
			if (url.pathname === '/v1/views') { // Chapters looked at: counted once a day a person (by chapter: a row a verse was most of what the database wrote)
				const list = x => [...new Map((Array.isArray(x) ? x : []).slice(0, 2000).filter(x => Array.isArray(x) && BOOKS.has(x[0]) && int(x[1])).map(x => [x[0] + x[1], x.slice(0, 2)])).values()]; // (an older app's: [b, c, v])
				const vs = list([...p.views || [], ...p.review || []]), fill = list(p.fill), day = /^\d{4}-\d\d-\d\d$/.test(p.day) ? p.day : new Date().toISOString().slice(0, 10);
				const BC = "json_extract(value, '$[0]'), json_extract(value, '$[1]')";
				const count = (xs, seen, ...more) => db.prepare(`INSERT INTO chapter_views (b, c, n) SELECT ${BC}, 1 FROM json_each(?1)
					WHERE NOT EXISTS (SELECT 1 FROM chapter_viewed x WHERE x.who = ?2 AND (x.b, x.c) = (${BC})${seen}) ON CONFLICT (b, c) DO UPDATE SET n = n + 1`).bind(JSON.stringify(xs), d, ...more);
				const st = [];
				// (seen today already: not again)
				if (vs.length) st.push(count(vs, ' AND x.day >= ?3', day), db.prepare(`INSERT INTO chapter_viewed (who, b, c, day) SELECT ?2, ${BC}, ?3 FROM json_each(?1) WHERE true
					ON CONFLICT (who, b, c) DO UPDATE SET day = excluded.day WHERE day IS NULL OR day < excluded.day`).bind(JSON.stringify(vs), d, day));
				// (read before views were counted: once, no day)
				if (fill.length) st.push(count(fill, ''), db.prepare(`INSERT INTO chapter_viewed (who, b, c) SELECT ?2, ${BC} FROM json_each(?1) WHERE true ON CONFLICT DO NOTHING`).bind(JSON.stringify(fill), d));
				if (st.length) await db.batch(st);
				return json(req, {ok: true, filled: fill.length});
			}
			if (url.pathname === '/v1/progress') {
				const data = JSON.stringify(p.progress || {});
				if (!user || data.length > 2000) return bad(req, 'Which progress?');
				await keepProgress(db, user.id, data, now);
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/palace') { // Your palace, for your friends to visit (null: not any more)
				if (!user) return bad(req, 'Sign in first', 401);
				const data = p.data == null ? null : JSON.stringify(p.data);
				if (data && data.length > 256 << 10) return bad(req, 'Too much', 413);
				if (data) await db.prepare('INSERT INTO palaces (id, data, ts) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data, ts = excluded.ts').bind(user.id, data, now).run();
				else await db.prepare('DELETE FROM palaces WHERE id = ?').bind(user.id).run();
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/note') { // A message in a friend's palace, or yours
				const text = String(p.text || '').trim(), room = String(p.room || '');
				if (!user) return bad(req, 'Sign in first', 401);
				// (pet: a chapter fed to a friend's pet, for their app to give it: "<when> <the pet> gen 1 <colours> <listened, + if they read it early or - at night, v if they've recorded some>", and v if they've recorded some of it)
				if (room === 'pet' && !(p.code && /^\d{13} e\d{1,2} [0-9a-z]{3} \d{1,3} [a-z-]{1,4} [0bpr][+=-]?v?$/.test(text) && BOOKS.has(text.split(' ')[2]))) return bad(req, 'Fed what?');
				if (room !== 'guests' && room !== 'pet' && !BOOKS.has(room)) return bad(req, 'Which room?');
				if (text.length > 500 || (!text && room !== 'guests')) return bad(req, 'A message is 1 to 500 characters');
				const owner = p.code ? await friend(db, user.id, p.code) : user.id;
				if (!owner) return bad(req, 'Not your friend', 404);
				if (owner !== user.id) {
					const p = await db.prepare('SELECT data FROM palaces WHERE id = ?').bind(owner).first();
					if (!p) return bad(req, 'Their palace isn’t open to visit', 404);
					if (JSON.parse(p.data)?.closed?.includes(room)) return bad(req, 'This room is private', 403);
				}
				if (await over(db, 'notes', d, ip, now, LIMIT.notes)) return bad(req, 'Too many messages for now: try again later', 429);
				const r = await db.prepare('INSERT INTO notes (owner, room, name, text, device, ip, ts) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(owner, room, user.name, text, d, ip, now).run();
				return json(req, {ok: true, id: String(r.meta?.last_row_id ?? '')});
			}
			if (url.pathname === '/v1/gift') { // Palace dollars for a friend
				if (!user) return bad(req, 'Sign in first', 401);
				const n = +p.n, to = await friend(db, user.id, String(p.code || ''));
				if (!to || to === user.id) return bad(req, 'Not your friend', 404);
				const x = p.item, item = !x ? '' : typeof x.i === 'string' && /^[ioyha]\.[\w~^.-]{1,60}$/.test(x.i) ? JSON.stringify({i: x.i}) : /^[a-z]{1,20}$/.test(x.pet?.k ?? '') ? JSON.stringify({pet: x.pet}) : null;
				if (item == null || item.length > 6000) return bad(req, 'Give what?');
				if (!item && (!Number.isInteger(n) || n < 1 || n > 1000)) return bad(req, '$1 to $1,000 at a time');
				const had = await db.prepare("SELECT SUM(CAST(text AS INTEGER)) AS n FROM notes WHERE device = ? AND ts > ? AND room = 'gift'").bind(d, now - 864e5).first();
				if (!item && (had.n || 0) + n > 5000) return bad(req, 'Enough for today', 429);
				if (await over(db, 'notes', d, ip, now, LIMIT.notes)) return bad(req, 'Too many messages for now: try again later', 429);
				await db.prepare("INSERT INTO notes (owner, room, name, text, device, ip, ts) VALUES (?, 'gift', ?, ?, ?, ?, ?)").bind(to, user.name, item || String(n), d, ip, now).run();
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/collab') { // A translation made together, started
				const name = String(p.title || p.name || '').replace(/\s+/g, ' ').trim().slice(0, 60), lang = String(p.lang || ''), refs = Array.isArray(p.refs) ? p.refs : [p.base], who = p.who || 'anyone', js = JSON.stringify(refs);
				const [abbr, en, about] = [['abbr', 12], ['en', 60], ['about', 300]].map(([k, n]) => p[k] == null ? null : String(p[k]).replace(/\s+/g, ' ').trim().slice(0, n)); // (null: from an app that hasn't them: left as they are)
				if (!user || !name || !/^[a-z]{2,4}$/.test(lang) || refs.length > 12 || ![p.base, ...refs].every(x => typeof x === 'string' && /^[\w\/.-]{1,120}$/.test(x)) || !['anyone', 'friends', 'invite'].includes(who)) return bad(req, 'Which translation?');
				const invited = [];
				for (const c of (Array.isArray(p.people) ? p.people : []).slice(0, 100)) { const x = await friend(db, user.id, c); if (x && x !== user.id) invited.push(x) }
				const invite = id => [db.prepare('DELETE FROM collab_people WHERE collab = ?').bind(id), ...invited.map(x => db.prepare('INSERT OR IGNORE INTO collab_people (collab, who) VALUES (?, ?)').bind(id, x))];
				// (title: name is always who's sending)
				if (p.id) { // (yours, changed)
					if (!await db.prepare('SELECT 1 FROM collabs WHERE id = ? AND owner = ?').bind(String(p.id), user.id).first()) return bad(req, 'Not yours to change', 403);
					await db.batch([db.prepare('UPDATE collabs SET name = ?, abbr = COALESCE(?, abbr), en = COALESCE(?, en), about = COALESCE(?, about), base = ?, refs = ?, who = ? WHERE id = ?').bind(name, abbr, en, about, p.base, js, who, String(p.id)), ...invite(String(p.id))]);
					return json(req, {id: String(p.id)});
				}
				if ((await db.prepare('SELECT COUNT(*) AS n FROM collabs WHERE owner = ? AND ts > ?').bind(user.id, now - 864e5).first()).n >= 5) return bad(req, 'Enough for today', 429);
				const id = `${lang}-co${[...crypto.getRandomValues(new Uint8Array(6))].map(x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('')}`;
				await db.batch([db.prepare('INSERT INTO collabs (id, name, abbr, en, about, lang, base, full, refs, who, owner, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, name, abbr || '', en || '', about || '', lang, p.base, p.full ? 1 : 0, js, who, user.id, now), ...invite(id)]);
				return json(req, {id});
			}
			if (url.pathname === '/v1/follow') {
				const f = await db.prepare('SELECT id FROM progress WHERE code = ?').bind(String(p.code || '').trim().toUpperCase()).first();
				if (!user || !f) return bad(req, 'No one has that friend code', 404);
				if (f.id === user.id) return bad(req, 'That’s your own code');
				await befriend(db, user.id, f.id, now, p.off); // (added by either, removed by either)
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/here') { // The app's open: you're online; how many friends are, and who's asked you
				if (!user) return bad(req, 'Sign in first', 401);
				const [on, rq, nt, st] = await db.batch([
					db.prepare('SELECT COUNT(*) AS n FROM follows f JOIN users u ON u.id = f.whom WHERE f.who = ? AND u.seen > ?').bind(user.id, now - ONLINE),
					db.prepare("SELECT COUNT(*) AS n FROM friend_requests r JOIN users u ON u.id = r.who WHERE r.whom = ? AND r.status = 'pending' AND u.banned = 0").bind(user.id),
					db.prepare("SELECT MAX(ts) AS ts FROM notes WHERE owner = ?1 AND device != ?1 AND hidden = 0 AND room != 'pet'").bind(user.id),
					db.prepare('SELECT ts FROM state WHERE id = ?').bind(user.id),
					db.prepare('UPDATE users SET seen = ?1 WHERE id = ?2 AND (seen IS NULL OR seen < ?1 - 200000)').bind(now, user.id), // (an older app says so each minute)
				]);
				return json(req, {state: st.results[0]?.ts || 0, online: on.results[0].n, requests: rq.results[0].n, note: nt.results[0].ts || 0});
			}
			if (url.pathname === '/v1/ask') { // Asked to be friends: someone suggested, or by their email
				if (!user) return bad(req, 'Sign in first', 401);
				const email = String(p.email || '').trim().toLowerCase();
				if (email ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200 : !p.to) return bad(req, 'Whose email?');
				if (await db.prepare('SELECT COUNT(*) AS n FROM friend_requests WHERE who = ? AND ts > ?').bind(user.id, now - 864e5).first('n') >= ASKS) return bad(req, 'Too many friend requests for now: try again tomorrow', 429);
				const to = email ? await db.prepare('SELECT id FROM users WHERE lower(email) = ? AND banned = 0').bind(email).first()
					: await byRef(env, user.id, p.to, (await db.prepare(SUGGESTED).bind(user.id, 60).all()).results);
				if (!to) return email ? json(req, {ok: true}) : bad(req, 'They’re not suggested any more', 404);
				if (to.id === user.id) return bad(req, 'That’s your own email');
				if (await db.prepare('SELECT 1 FROM follows WHERE who = ? AND whom = ?').bind(user.id, to.id).first()) return bad(req, 'You’re already friends');
				// They'd asked you: that's both of you. Else theirs to say yes to (asked before: as it was, a no too)
				if (await db.prepare('SELECT 1 FROM friend_requests WHERE who = ? AND whom = ?').bind(to.id, user.id).first()) await befriend(db, user.id, to.id, now);
				else await db.prepare("INSERT OR IGNORE INTO friend_requests (who, whom, status, ts) VALUES (?, ?, 'pending', ?)").bind(user.id, to.id, now).run();
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/answer') { // Someone who asked you: friends, or not
				if (!user) return bad(req, 'Sign in first', 401);
				const from = await byRef(env, user.id, p.from, (await db.prepare(REQUESTS).bind(user.id).all()).results);
				if (!from) return bad(req, 'It’s gone', 404);
				if (p.ok === true) await befriend(db, user.id, from.id, now);
				else await db.prepare("UPDATE friend_requests SET status = 'no' WHERE who = ? AND whom = ?").bind(from.id, user.id).run();
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/comment') {
				const name = String(p.name || '').trim().slice(0, 40) || 'Anonymous', text = String(p.text || '').trim(), voiced = p.audio != null, topic = p.topic === 'tr' ? 'tr' : '';
				let re = String(p.re || '');
				if (re) { // (a reply: where what it's to is; to a reply: beside it)
					const [, k, id] = /^([cn])([\w-]{1,40})$/.exec(re) || [], x = k === 'c' ? await db.prepare('SELECT b, c, v1, v2, tr, re FROM comments WHERE id = ? AND hidden = 0').bind(+id || 0).first()
						: k && await db.prepare("SELECT b, c, v AS v1, v AS v2, tr, '' AS re FROM needs WHERE id = ? AND hidden = 0").bind(id).first();
					if (!x) return bad(req, 'What you’re replying to is gone', 404);
					if (x.re) re = x.re;
					Object.assign(p, {b: x.b, c: x.c, v1: x.v1, v2: x.v2, ...(x.tr && {tr: x.tr})});
				}
				if (!passage(p) || !trOk(p.tr)) return bad(req, 'Which passage, in which translation?');
				if ((!text && !voiced) || text.length > 4000) return bad(req, 'A comment is 1 to 4000 characters');
				if (await over(db, 'comments', d, ip, now, LIMIT.comments)) return bad(req, 'Too many comments for now: try again later', 429);
				const keys = voiced ? await store(env, p, 'comment', now) : [null, null];
				if (!keys) return bad(req, 'A recording is tnefar, webm, ogg or mp4 audio, at most 1 MB');
				const [audio, master] = keys;
				const r = await db.prepare('INSERT INTO comments (b, c, v1, v2, name, text, tr, audio, master, dur, device, ip, ts, re, topic) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
					.bind(p.b, p.c, p.v1, p.v2, name, text, p.tr, audio, master, voiced ? Math.round(+p.dur || 0) : null, d, ip, now, re, re ? '' : topic).run();
				return json(req, {ok: true, id: String(r.meta?.last_row_id ?? '')});
			}
			if (url.pathname === '/v1/recomment') { // Your comment's words changed
				const id = +p.comment, text = String(p.text || '').trim(), x = Number.isInteger(id) && await db.prepare('SELECT device, text, audio FROM comments WHERE id = ? AND hidden = 0').bind(id).first();
				if (!x) return bad(req, 'It’s gone', 404);
				if (x.device !== d) return bad(req, 'Only yours', 403);
				if ((!text && !x.audio) || text.length > 4000) return bad(req, 'A comment is 1 to 4000 characters');
				if (await db.prepare('SELECT COUNT(*) AS n FROM comment_edits WHERE comment = ? AND ts > ?').bind(id, now - LIMIT.per).first('n') >= LIMIT.comments) return bad(req, 'Too many changes for now: try again later', 429);
				if (text !== x.text) await db.batch([db.prepare('INSERT INTO comment_edits (comment, was, ts) VALUES (?, ?, ?)').bind(id, x.text, now), db.prepare('UPDATE comments SET text = ? WHERE id = ?').bind(text, id)]);
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/recording') { // A verse read aloud: yours again replaces yours
				const name = String(p.name || '').trim().slice(0, 40) || 'Anonymous';
				if (!passage(p) || !trOk(p.tr)) return bad(req, 'Which verse?');
				if (await over(db, 'recordings', d, ip, now, LIMIT.recordings)) return bad(req, 'Too many recordings for now: try again later', 429);
				const keys = await store(env, p, 'verse', now);
				if (!keys) return bad(req, 'A recording is tnefar, webm, ogg or mp4 audio, at most 1 MB');
				const [audio, master] = keys;
				const old = await db.prepare('SELECT id, audio, master FROM recordings WHERE tr = ? AND b = ? AND c = ? AND v1 = ? AND v2 = ? AND device = ?').bind(p.tr, p.b, p.c, p.v1, p.v2, d).all();
				for (const o of old.results) { await env.AUDIO.delete([o.audio, o.master].filter(Boolean)); await db.prepare('DELETE FROM recordings WHERE id = ?').bind(o.id).run() }
				const r = await db.prepare('INSERT INTO recordings (tr, b, c, v1, v2, name, audio, master, dur, device, ip, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
					.bind(p.tr, p.b, p.c, p.v1, p.v2, name, audio, master, Math.round(+p.dur || 0), d, ip, now).run();
				return json(req, {ok: true, id: String(r.meta?.last_row_id ?? ''), audio});
			}
			if (url.pathname === '/v1/edit') { // A correction to a verse: yours again replaces yours; empty takes it back
				const name = String(p.name || '').trim().slice(0, 40) || 'Anonymous', text = String(p.text || '').trim();
				if (!BOOKS.has(p.b) || !int(p.c) || !int(p.v) || !trOk(p.tr)) return bad(req, 'Which verse?');
				if (text.length > 3000) return bad(req, 'A verse is at most 3000 characters');
				if (text && !OPEN.test(p.tr)) return bad(req, 'That translation is closed: make an open one from it to edit', 403);
				if (text && !await mayEdit(db, p.tr, d)) return bad(req, NOT_YOURS, 403);
				if (await over(db, 'edits', d, ip, now, LIMIT.edits)) return bad(req, 'Too many corrections for now: try again later', 429);
				await db.prepare('DELETE FROM edits WHERE tr = ? AND b = ? AND c = ? AND v = ? AND device = ?').bind(p.tr, p.b, p.c, p.v, d).run();
				if (text) await db.prepare('INSERT INTO edits (tr, b, c, v, text, name, device, ip, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(p.tr, p.b, p.c, p.v, text, name, d, ip, now).run();
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/need') { // A verse flagged: it needs correcting; yours again changes yours (its replies kept), off takes it back
				const name = String(p.name || '').trim().slice(0, 40) || 'Anonymous', why = String(p.why || '').trim(), marks = p.marks ?? [], key = [p.tr, p.b, p.c, p.v, d];
				if (!BOOKS.has(p.b) || !int(p.c) || !int(p.v) || !trOk(p.tr)) return bad(req, 'Which verse?');
				if (!Array.isArray(marks) || marks.length > 200 || !marks.every(m => Array.isArray(m) && m.length === 2 && Number.isInteger(m[0]) && m[0] >= 0 && m[0] < 3000 && typeof m[1] === 'string' && m[1]) || marks.reduce((n, m) => n + m[1].length, 0) > 3000) return bad(req, 'Which words?');
				if (why.length > 300) return bad(req, 'What’s wrong is at most 300 characters');
				if (p.off) await db.prepare('DELETE FROM needs WHERE tr = ? AND b = ? AND c = ? AND v = ? AND device = ?').bind(...key).run();
				else if (await over(db, 'needs', d, ip, now, LIMIT.edits)) return bad(req, 'Too many for now: try again later', 429);
				else await db.batch([db.prepare(`INSERT INTO needs (tr, b, c, v, device, why, marks, name, ip, ts, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
					ON CONFLICT (tr, b, c, v, device) DO UPDATE SET why = excluded.why, marks = excluded.marks, name = excluded.name, ip = excluded.ip, ts = excluded.ts`).bind(...key, why, marks.length ? JSON.stringify(marks) : '', name, ip, now, crypto.randomUUID().slice(0, 13)), db.prepare('DELETE FROM checks WHERE tr = ? AND b = ? AND c = ? AND v = ? AND device = ?').bind(...key)]);
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/check') { // A verse proofread: good as it is
				const key = [p.tr, p.b, p.c, p.v, d];
				if (!BOOKS.has(p.b) || !int(p.c) || !int(p.v) || !trOk(p.tr)) return bad(req, 'Which verse?');
				const at = t => db.prepare(`DELETE FROM ${t} WHERE tr = ? AND b = ? AND c = ? AND v = ? AND device = ?`).bind(...key);
				if (p.off) await at('checks').run();
				else if ((await db.prepare('SELECT COUNT(*) AS n FROM checks WHERE device = ? AND ts > ?').bind(d, now - LIMIT.per).first()).n >= LIMIT.checks) return bad(req, 'Too many for now: try again later', 429);
				else await db.batch([db.prepare('INSERT OR REPLACE INTO checks (tr, b, c, v, device, ts) VALUES (?, ?, ?, ?, ?, ?)').bind(...key, now), at('needs')]);
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/tag') { // Your tagging of a verse, or your change to another's
				const links = p.links && typeof p.links === 'object' ? p.links : {}, js = JSON.stringify(links);
				if (!BOOKS.has(p.b) || !int(p.c) || !int(p.v) || !trOk(p.tr)) return bad(req, 'Which verse?');
				if (!await mayEdit(db, p.tr, d)) return bad(req, NOT_YOURS, 403);
				if (js.length > 4000 || Object.entries(links).some(([k, ws]) => !/^(\d{1,3}|cut)$/.test(k) || !Array.isArray(ws) || ws.some(w => !Number.isInteger(w) || w < 0 || w > (k === 'cut' ? 9999 : 999)))) return bad(req, 'Which words?');
				if (await over(db, 'tags', d, ip, now, LIMIT.tags)) return bad(req, 'Too many for now: try again later', 429);
				const name = String(p.name || '').trim().slice(0, 40) || 'Anonymous', none = !Object.keys(links).some(k => k !== 'cut');
				if (p.base != null) { // A change to another's: theirs to take, or not (yours again replaces yours)
					const o = await db.prepare('SELECT device, tr, b, c, v FROM tags WHERE id = ? AND base IS NULL').bind(+p.base).first();
					if (!o) return bad(req, 'It’s gone', 404);
					if (o.device === d) return bad(req, 'It’s yours: change it');
					await db.prepare("DELETE FROM tags WHERE base = ? AND device = ? AND status = 'pending'").bind(+p.base, d).run();
					if (!none) await db.prepare("INSERT INTO tags (tr, b, c, v, links, name, device, ip, ts, base, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')").bind(o.tr, o.b, o.c, o.v, js, name, d, ip, now, +p.base).run();
					return json(req, {ok: true});
				}
				const mine = await db.prepare('SELECT id FROM tags WHERE tr = ? AND b = ? AND c = ? AND v = ? AND device = ? AND base IS NULL').bind(p.tr, p.b, p.c, p.v, d).first();
				if (none) { if (mine) await db.batch([db.prepare('DELETE FROM tags WHERE id = ?1 OR base = ?1').bind(mine.id), db.prepare('DELETE FROM tag_votes WHERE tag = ?').bind(mine.id)]) }
				else if (mine) await db.prepare('UPDATE tags SET links = ?, name = ?, ip = ?, ts = ? WHERE id = ?').bind(js, name, ip, now, mine.id).run();
				else await db.prepare('INSERT INTO tags (tr, b, c, v, links, name, device, ip, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(p.tr, p.b, p.c, p.v, js, name, d, ip, now).run();
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/tagreview') { // A friend's tagging judged; a change to yours taken or not
				const t = await db.prepare('SELECT t.id, t.device, t.links, t.base, t.status, o.device AS owner FROM tags t LEFT JOIN tags o ON o.id = t.base WHERE t.id = ?').bind(+p.tag).first();
				if (!t) return bad(req, 'It’s gone', 404);
				if (t.device === d) return bad(req, 'Not your own');
				if (t.base != null) {
					if (t.owner !== d || t.status !== 'pending') return bad(req, 'Not yours to take', 403);
					await db.batch([db.prepare("UPDATE tags SET status = ? WHERE id = ?").bind(p.ok ? 'taken' : 'not', t.id),
						...(p.ok ? [db.prepare('UPDATE tags SET links = ?, ts = ? WHERE id = ?').bind(t.links, now, t.base)] : [])]);
				} else await db.prepare('INSERT OR REPLACE INTO tag_votes (tag, device, ok, ts) VALUES (?, ?, ?, ?)').bind(t.id, d, p.ok ? 1 : 0, now).run();
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/review') { // A correction approved, or not (again: changed)
				if (p.edit == null) { // (the original)
					if (!OPEN.test(p.tr) || !BOOKS.has(p.b) || !int(p.c) || !int(p.v) || !(await db.prepare('SELECT full FROM collabs WHERE id = ?').bind(p.tr).first())?.full) return bad(req, 'Which verse?');
					if (!await mayEdit(db, p.tr, d)) return bad(req, NOT_YOURS, 403);
					if (p.ok === null) await db.prepare('DELETE FROM orig_votes WHERE b = ? AND c = ? AND tr = ? AND v = ? AND device = ?').bind(p.b, p.c, p.tr, p.v, d).run();
					else await db.prepare('INSERT OR REPLACE INTO orig_votes (b, c, tr, v, device, ok, ts) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(p.b, p.c, p.tr, p.v, d, p.ok ? 1 : 0, now).run();
					return json(req, {ok: true});
				}
				const id = +p.edit, x = Number.isInteger(id) && await db.prepare('SELECT device, tr FROM edits WHERE id = ?').bind(id).first();
				if (!x) return bad(req, 'It’s gone', 404);
				if (x.device === d) return bad(req, 'Not your own');
				if (!await mayEdit(db, x.tr, d)) return bad(req, NOT_YOURS, 403);
				if (p.ok === null) await db.prepare('DELETE FROM edit_votes WHERE edit = ? AND device = ?').bind(id, d).run();
				else await db.prepare('INSERT OR REPLACE INTO edit_votes (edit, device, ok, ts) VALUES (?, ?, ?, ?)').bind(id, d, p.ok ? 1 : 0, now).run();
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/delete' || url.pathname === '/v1/flag') { // A comment or recording: yours, deleted; another's, reported
				const kind = p.recording != null ? 'recording' : p.note != null ? 'note' : 'comment', id = +p[kind], table = kind + 's';
				if (!Number.isInteger(id)) return bad(req, 'Which one?');
				const x = await db.prepare(`SELECT device, ${kind === 'note' ? 'owner' : 'audio, master'} FROM ${table} WHERE id = ?`).bind(id).first();
				if (!x) return bad(req, 'It’s gone', 404);
				if (url.pathname === '/v1/delete') {
					if (x.device !== d && x.owner !== d) return bad(req, 'Only yours', 403); // (or in your palace)
					const objs = [x.audio, x.master].filter(Boolean);
					if (objs.length) await env.AUDIO.delete(objs);
					await db.batch([db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id), db.prepare('DELETE FROM flags WHERE kind = ? AND item = ?').bind(kind, id),
						...(kind === 'comment' ? [db.prepare('DELETE FROM comment_likes WHERE comment = ?').bind(id), db.prepare('DELETE FROM comment_edits WHERE comment = ?').bind(id)] : [])]);
					return json(req, {ok: true});
				}
				if (x.device === d) return bad(req, 'Delete it instead');
				if (kind === 'note' && !await db.prepare('SELECT 1 FROM follows WHERE who = ? AND whom = ?').bind(d, x.owner).first() && x.owner !== d) return bad(req, 'It’s gone', 404);
				await db.prepare('INSERT OR IGNORE INTO flags (kind, item, device, reason, ts) VALUES (?, ?, ?, ?, ?)').bind(kind, id, d, String(p.reason || '').slice(0, 200), now).run();
				const n = await db.prepare('SELECT COUNT(*) AS n FROM flags WHERE kind = ? AND item = ?').bind(kind, id).first();
				if (n.n >= FLAGS) await db.prepare(`UPDATE ${table} SET hidden = 1 WHERE id = ?`).bind(id).run();
				return json(req, {ok: true});
			}
			if (url.pathname === '/v1/like') {
				let on;
				if (Array.isArray(p.off)) { // Many of yours taken back at once (you've started over): [[b, c, v1, v2], ...]
					const xs = p.off.slice(0, 1000).filter(x => Array.isArray(x) && passage({b: x[0], c: x[1], v1: x[2], v2: x[3]}));
					if (xs.length) await db.prepare("DELETE FROM passage_likes WHERE device = ?2 AND (b, c, v1, v2) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[3]') FROM json_each(?1))").bind(JSON.stringify(xs), d).run();
					return json(req, {ok: true, on: false});
				}
				if (p.note != null) { // A commentary's paragraph: "en-jfb:gen.1.1:0" (its file, the passage, which paragraph)
					if (typeof p.note !== 'string' || !/^[a-z]{2,4}-[\w-]{1,30}:[0-9a-z]{3}\.\d{1,3}\.\d{1,3}:\d{1,3}$/.test(p.note) || !BOOKS.has(p.b) || !int(p.c) || !p.note.includes(`:${p.b}.${p.c}.`)) return bad(req, 'Which note?');
					const del = await db.prepare('DELETE FROM note_likes WHERE note = ? AND device = ?').bind(p.note, d).run();
					if ((on = !del.meta?.changes)) await db.prepare('INSERT INTO note_likes (b, c, note, device, ts) VALUES (?, ?, ?, ?, ?)').bind(p.b, p.c, p.note, d, now).run();
				} else if (p.comment != null) {
					const id = +p.comment;
					if (!Number.isInteger(id)) return bad(req, 'Which comment?');
					const del = await db.prepare('DELETE FROM comment_likes WHERE comment = ? AND device = ?').bind(id, d).run();
					if (!(on = !del.meta?.changes)) return json(req, {ok: true, on});
					if (!await db.prepare('SELECT 1 FROM comments WHERE id = ? AND hidden = 0').bind(id).first()) return bad(req, 'No such comment', 404);
					await db.prepare('INSERT INTO comment_likes (comment, device, ts) VALUES (?, ?, ?)').bind(id, d, now).run();
				} else {
					if (!passage(p)) return bad(req, 'Which passage?');
					const del = p.on === true ? null : await db.prepare('DELETE FROM passage_likes WHERE b = ? AND c = ? AND v1 = ? AND v2 = ? AND device = ?').bind(p.b, p.c, p.v1, p.v2, d).run();
					if ((on = typeof p.on === 'boolean' ? p.on : !del.meta?.changes)) await db.prepare('INSERT OR IGNORE INTO passage_likes (b, c, v1, v2, device, ts) VALUES (?, ?, ?, ?, ?, ?)').bind(p.b, p.c, p.v1, p.v2, d, now).run();
				}
				return json(req, {ok: true, on});
			}
			return bad(req, 'Not found', 404);
		} catch (e) {
			console.error(e);
			return bad(req, 'Server error', 500);
		}
	},
};
