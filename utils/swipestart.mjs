// node utils/swipestart.mjs <Bible .peak.m77> <chapters> > swipe/start/<name>.json
// The start of a Bible, for Swipe's first visit: its first chapters' verses, every book's name, and which verses it has (where
// each is in the file), so that reading starts before the file itself is here. ts: the file it's of, as files.json has it (of
// another, Swipe doesn't use it: made again whenever files.json changes)
import fs from 'fs';
const [, , path, chapters] = process.argv, root = new URL('..', import.meta.url);
const e = JSON.parse(fs.readFileSync(new URL('files.json', root))).dicts.find(d => d[0] === path);
const x = (await WebAssembly.instantiate(fs.readFileSync(new URL('peak.wasm', root)), {})).instance.exports;
const buf = fs.readFileSync(new URL(path, root)), at = x.malloc(buf.length);
new Uint8Array(x.memory.buffer).set(buf, at);
if (x.load_peak(at, buf.length, path.endsWith('.m77'))) throw new Error('not opened');
const Q = 512, room = e[3] + 1024, q = x.malloc(room), out = q + Q * 2;
x.peak_init(q, Q, q + Q, Q, out, room - Q * 2);
const str = n => new TextDecoder().decode(new Uint8Array(x.memory.buffer, out, n));
const line = i => { const s = str(x.render_match(i, 3)), t = s.indexOf('\t'); return [s.slice(0, t).trim(), s.slice(t + 1)] };
const all = [];
for (let i = 0, n; (n = x.head_at(i)) >= 0; i++) all.push(str(n));
// [[book chapter, its first line, its verses: how many (1 to n, one after another), or [verse, line] each]]
const chaps = new Map();
all.forEach((h, i) => { const m = /^([0-9a-z]{3}) (\d+)\.(\d+)/.exec(h); if (m) { const k = m[1] + ' ' + +m[2]; (chaps.get(k) || chaps.set(k, []).get(k)).push([+m[3], i]) } });
const outline = [...chaps].map(([k, vs]) => vs.every(([v, i], j) => v === j + 1 && i === vs[0][1] + j) ? [k, vs[0][1], vs.length] : [k, vs]);
const names = {};
for (const [k, vs] of chaps) { const b = k.split(' ')[0]; if (names[b] == null) { const f = line(vs[0][1])[1].split('\t'); if (f.length > 1) names[b] = f[0].replace(/<[^>]*>/g, '').replace(/\s*\d+\s*:\s*[\d\-–]+\s*$/, '').trim() } }
const lines = {};
for (const [, vs] of [...chaps].slice(0, +chapters)) for (const [, i] of vs) lines[i] = line(i)[1];
process.stdout.write(JSON.stringify({ts: e[1], names, outline, lines}));
