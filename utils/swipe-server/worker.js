// PeakSlab Swipe's comments server: a Cloudflare Worker with a D1 (SQLite) database. Everyone using the app
// sees the same comments and like counts. See README.md to set it up (free tier is plenty).
//   GET  /v1/chapter?b=gen&c=1&d=DEVICE  -> {comments: [{id, v1, v2, name, text, ts, likes, mine}], likes: [{v1, v2, n, mine}],
//                                           notes: {id: {n, mine}}} (the commentaries' comments' likes)
//   GET  /v1/books -> {gen: 120, ...}: likes by book
//   POST /v1/comment {b, c, v1, v2, name, text, d}
//   POST /v1/like    {b, c, v1, v2, d} (a passage), {comment, d} or {note, b, c, d} (a commentary's paragraph): on, or off again
// d is the app's random id for the device: it keeps one like per device, and counts posts for the limit.

// The pages allowed to use it (the app's address); '*' for any
const ORIGINS = ['https://peakslab.org', 'http://localhost:8000'];
const LIMIT = {comments: 20, per: 3600e3}; // At most 20 comments an hour from a device (and from an address)
const BOOKS = new Set('gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sol isa jer lam eze dan hos joe amo oba jon mic nah hab zep hag zec mal mat mar luk joh act rom 1co 2co gal eph phi col 1th 2th 1ti 2ti tit phm heb jam 1pe 2pe 1jo 2jo 3jo jud rev'.split(' '));

const cors = req => {
	const o = req.headers.get('Origin') || '';
	const allow = ORIGINS.includes('*') ? '*' : ORIGINS.includes(o) ? o : ORIGINS[0];
	return {'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin'};
};
const json = (req, data, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json', ...cors(req)}});
const bad = (req, error, status = 400) => json(req, {error}, status);
const int = (x, max = 200) => Number.isInteger(x) && x >= 1 && x <= max;
const device = d => typeof d === 'string' && /^[\w-]{8,64}$/.test(d) ? d : null;
// One passage: a known book, a chapter, a range of verses
const passage = p => BOOKS.has(p.b) && int(p.c) && int(p.v1) && int(p.v2) && p.v1 <= p.v2;

export default {
	async fetch(req, env) {
		if (req.method === 'OPTIONS') return new Response(null, {headers: cors(req)});
		const url = new URL(req.url), db = env.DB;
		try {
			if (req.method === 'GET' && url.pathname === '/v1/chapter') {
				const b = url.searchParams.get('b'), c = +url.searchParams.get('c'), d = device(url.searchParams.get('d')) || '';
				if (!BOOKS.has(b) || !int(c)) return bad(req, 'Which chapter?');
				const [cs, ls, ns] = await db.batch([
					db.prepare(`SELECT id, v1, v2, name, text, ts,
						(SELECT COUNT(*) FROM comment_likes WHERE comment = comments.id) AS likes,
						EXISTS (SELECT 1 FROM comment_likes WHERE comment = comments.id AND device = ?3) AS mine
						FROM comments WHERE b = ?1 AND c = ?2 AND hidden = 0 ORDER BY ts LIMIT 500`).bind(b, c, d),
					db.prepare(`SELECT v1, v2, COUNT(*) AS n, MAX(device = ?3) AS mine FROM passage_likes WHERE b = ?1 AND c = ?2 GROUP BY v1, v2`).bind(b, c, d),
					db.prepare(`SELECT note, COUNT(*) AS n, MAX(device = ?3) AS mine FROM note_likes WHERE b = ?1 AND c = ?2 GROUP BY note`).bind(b, c, d),
				]);
				return json(req, {
					comments: cs.results.map(x => ({...x, id: String(x.id), mine: !!x.mine})),
					likes: ls.results.map(x => ({...x, mine: !!x.mine})),
					notes: Object.fromEntries(ns.results.map(x => [x.note, {n: x.n, mine: !!x.mine}])),
				});
			}
			if (req.method === 'GET' && url.pathname === '/v1/books') { // Likes by book: {gen: 120, ...} (what's liked more comes up more)
				const r = await db.prepare('SELECT b, COUNT(*) AS n FROM passage_likes GROUP BY b').all();
				return json(req, Object.fromEntries(r.results.map(x => [x.b, x.n])));
			}
			if (req.method !== 'POST') return bad(req, 'Not found', 404);
			const p = await req.json().catch(() => ({})), d = device(p.d), ip = req.headers.get('CF-Connecting-IP') || '';
			if (!d) return bad(req, 'Which device?');
			const now = Date.now();
			if (url.pathname === '/v1/comment') {
				const name = String(p.name || '').trim().slice(0, 40) || 'Anonymous', text = String(p.text || '').trim();
				if (!passage(p)) return bad(req, 'Which passage?');
				if (!text || text.length > 1000) return bad(req, 'A comment is 1 to 1000 characters');
				const recent = await db.prepare(`SELECT COUNT(*) AS n FROM comments WHERE (device = ?1 OR (?2 != '' AND ip = ?2)) AND ts > ?3`).bind(d, ip, now - LIMIT.per).first();
				if (recent.n >= LIMIT.comments) return bad(req, 'Too many comments for now: try again later', 429);
				const r = await db.prepare('INSERT INTO comments (b, c, v1, v2, name, text, device, ip, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
					.bind(p.b, p.c, p.v1, p.v2, name, text, d, ip, now).run();
				return json(req, {ok: true, id: String(r.meta?.last_row_id ?? '')});
			}
			if (url.pathname === '/v1/like') {
				let on;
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
					const del = await db.prepare('DELETE FROM passage_likes WHERE b = ? AND c = ? AND v1 = ? AND v2 = ? AND device = ?').bind(p.b, p.c, p.v1, p.v2, d).run();
					if ((on = !del.meta?.changes)) await db.prepare('INSERT INTO passage_likes (b, c, v1, v2, device, ts) VALUES (?, ?, ?, ?, ?, ?)').bind(p.b, p.c, p.v1, p.v2, d, now).run();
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
