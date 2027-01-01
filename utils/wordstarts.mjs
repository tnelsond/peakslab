#!/usr/bin/env node
// Every word's start in an audio Bible, in one small file: Swipe's timing for it, whichever of its sounds is heard.
//   wordstarts.mjs <folder of gen-1.times ...> <folder of gen-1.webm ...> <out.starts>    (needs ffmpeg)
//
// The aligner's starts (.times, as in the slabs: tnefar/times.py) are often late. So where there's a silence just before a word,
// it starts where the sound does; the rest, said straight on from the one before, are brought forward by EARLY, what those
// with a silence are late by in the middle.
//
// The file, gzipped: a line with each book and how many chapters it has ("gen 50 exo 40 ..."); each chapter's number of verses
// and of words in each; then each word's start, in 20 ms, from the one before it (from 0 at a chapter's beginning). Varints.
import fs from 'fs'; import os from 'os'; import {execFile} from 'child_process'; import {gzipSync} from 'zlib';

const CANON = 'gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sol isa jer lam eze dan hos joe amo oba jon mic nah hab zep hag zec mal mat mar luk joh act rom 1co 2co gal eph phi col 1th 2th 1ti 2ti tit phm heb jam 1pe 2pe 1jo 2jo 3jo jud rev'.split(' ');
const EARLY = 20, FAR = 250, AFTER = 60, QUIET = 60; // (ms: how far before its mark, and after, a word's sound is looked for; the least silence)

// A .times: {counts, starts} (ms)
function read(b) {
	const counts = [], starts = []; let at = 0, t = 0;
	const num = () => { let n = 0, s = 0, c; do { c = b[at++]; n |= (c & 127) << s; s += 7 } while (c > 127); return n };
	while (at < b.length) { const n = num(); counts.push(n); for (let i = n; i--;) { starts.push(t += num() * 20); if (b[at] === 0) { at++; num() } } }
	return {counts, starts};
}
// How loud a recording is, dB, each 5 ms; and what's silence in it: nearer its quietest than its speech
const loud = f => new Promise((ok, no) => execFile('ffmpeg', ['-v', 'error', '-i', f, '-ar', '16000', '-f', 's16le', '-'], {encoding: 'buffer', maxBuffer: 1 << 30}, (err, b) => {
	if (err) return no(err);
	const e = new Float32Array(b.length / 160 | 0);
	for (let i = 0; i < e.length; i++) { let s = 1; for (let j = 0; j < 160; j += 2) s += b.readInt16LE(i * 160 + j) ** 2; e[i] = 10 * Math.log10(s / 80) }
	const so = e.slice().sort(), lo = so[so.length * .05 | 0], mid = so[so.length * .6 | 0];
	ok({e, th: lo + Math.max(6, (mid - lo) * .25)});
}));
function snap(starts, {e, th}, stats) {
	const out = [];
	starts.forEach((s, i) => {
		const from = Math.max(0, (Math.max(s - FAR, i ? starts[i - 1] + 60 : 0)) / 5 | 0), to = Math.min(e.length, (s + AFTER) / 5 | 0);
		let on = null, run = 0;
		for (let k = from; k < to; k++) if (e[k] < th) run++; else { if (run * 5 >= QUIET || (k === from + run && run && !i)) on = k * 5; run = 0 }
		if (on != null) stats.push(s - on);
		out.push(Math.max(out.at(-1) ?? 0, on ?? s - EARLY, 0));
	});
	return out;
}

const [src, sound, to] = process.argv.slice(2), chs = [], books = [];
for (const b of CANON) { let c = 0; while (fs.existsSync(`${src}/${b}-${c + 1}.times`)) chs.push(`${b}-${++c}`); if (c) books.push(`${b} ${c}`) }
const stats = [], done = {}, left = [...chs];
await Promise.all(os.cpus().map(async () => { for (let k; k = left.shift();) { const t = read(fs.readFileSync(`${src}/${k}.times`)); done[k] = {counts: t.counts, starts: snap(t.starts, await loud(`${sound}/${k}.webm`), stats)} } }));
const counts = [], starts = [], put = (n, o) => { while (n > 127) { o.push(n & 127 | 128); n >>= 7 } o.push(n) };
let words = 0;
for (const k of chs) {
	const d = done[k]; put(d.counts.length, counts); for (const n of d.counts) put(n, counts);
	let t = 0; for (const s of d.starts) { const x = Math.max(t, Math.floor(s / 20)); put(x - t, starts); t = x; words++ }
}
const z = gzipSync(Buffer.concat([Buffer.from(books.join(' ') + '\n'), Buffer.from(counts), Buffer.from(starts)]), {level: 9});
fs.writeFileSync(to, z);
stats.sort((a, b) => a - b);
console.log(`${chs.length} chapters, ${words} words, ${stats.length} after a silence: they were late by (ms; 10%, 25%, half, 75%, 90%)`, [.1, .25, .5, .75, .9].map(p => stats[stats.length * p | 0]).join(', '), `\n${z.length} bytes`);
