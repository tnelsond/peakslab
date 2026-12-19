"use strict";
// Each book's look: its colors, a scene drawn behind the text and mild particles over it. Every chapter is a
// variation: its colors turned a little, another time of day, the scene laid out again (from the chapter's
// number, so the same chapter always looks the same). Some books change scene with the story (Genesis:
// the stars, the garden, the desert); some scenes are fractals, a shader drawn once (FRACTAL). Drawn on two canvases: #scene (once a chapter, faded in) and #fx (the
// particles, each frame; none with reduced motion).

// book: [hue, scene, particles] or [hue, [[up to chapter, scene, particles], ...]]; a scene list ['a', 'b']: by chapter
const THEMES = {
	gen: [228, [[2, ['stars', 'mandel', 'julia'], 'stars'], [11, 'garden', 'petals'], [50, 'dunes', 'dust']]],
	exo: [24, [[13, 'dunes', 'dust'], [15, 'waves', 'foam'], [40, 'mountains', 'embers']]],
	lev: [40, ['temple', 'kifs'], 'light'], num: [32, 'dunes', 'dust'], deu: [16, 'mountains', 'dust'],
	jos: [14, 'city', 'dust'], jdg: [4, 'hills', 'embers'], rut: [44, 'fields', 'grain'],
	'1sa': [140, 'hills', 'dust'], '2sa': [262, 'city', 'light'], '1ki': [48, ['temple', 'kifs'], 'light'], '2ki': [0, 'city', 'embers'],
	'1ch': [200, ['temple', 'kifs'], 'light'], '2ch': [52, 'temple', 'embers'], ezr: [180, 'city', 'dust'], neh: [26, 'city', 'dust'], est: [300, 'city', 'sparkle'],
	job: [210, ['storm', 'storm', 'warp'], 'rain'], psa: [190, [[150, ['rays', 'stars', 'hills', 'waves', 'clouds', 'aurora', 'julia', 'warp', 'apollo', 'kifs'], 'light']]], pro: [42, ['scroll', 'newton'], 'light'],
	ecc: [220, ['clouds', 'warp'], 'dust'], sol: [332, 'garden', 'petals'],
	isa: [250, ['rays', 'city', 'stars', 'mountains', 'julia', 'mandel'], 'light'], jer: [10, ['city', 'ship'], 'ash'], lam: [0, ['city', 'ship'], 'ash'], eze: [170, ['aurora', 'kifs', 'apollo'], 'sparkle'], dan: [280, ['stars', 'aurora', 'city', 'mandel', 'julia'], 'stars'],
	hos: [340, 'hills', 'petals'], joe: [70, 'fields', 'dust'], amo: [35, 'hills', 'dust'], oba: [15, 'mountains', 'dust'], jon: [195, [[2, 'waves', 'foam'], [4, 'city', 'dust']]],
	mic: [120, 'hills', 'light'], nah: [355, 'fire', 'embers'], hab: [45, 'mountains', 'dust'], zep: [5, 'fire', 'ash'], hag: [55, 'temple', 'dust'],
	zec: [160, ['aurora', 'kifs'], 'sparkle'], mal: [30, 'rays', 'embers'],
	mat: [215, ['hills', 'city', 'rays'], 'light'], mar: [185, ['waves', 'hills'], 'foam'], luk: [35, ['hills', 'rays', 'city'], 'light'], joh: [48, ['rays', 'stars', 'waves', 'mandel'], 'light'],
	act: [195, [[26, ['city', 'hills', 'rays'], 'dust'], [28, 'waves', 'rain']]],
	rom: [232, ['scroll', 'apollo', 'newton'], 'light'], '1co': [280, ['scroll', 'julia'], 'sparkle'], '2co': [300, ['scroll', 'warp'], 'light'], gal: [10, ['scroll', 'newton'], 'embers'], eph: [252, ['scroll', 'stars', 'kifs', 'julia'], 'stars'],
	phi: [40, ['scroll', 'apollo'], 'light'], col: [160, ['scroll', 'mandel'], 'light'], '1th': [200, ['clouds', 'warp'], 'light'], '2th': [222, ['clouds', 'warp'], 'ash'], '1ti': [120, ['scroll', 'newton'], 'dust'],
	'2ti': [30, ['scroll', 'warp'], 'dust'], tit: [180, 'waves', 'foam'], phm: [25, ['scroll', 'apollo'], 'light'],
	heb: [45, ['temple', 'kifs', 'julia'], 'light'], jam: [100, 'fields', 'grain'], '1pe': [200, 'fire', 'embers'], '2pe': [262, ['stars', 'mandel'], 'stars'],
	'1jo': [210, ['rays', 'julia'], 'light'], '2jo': [190, ['scroll', 'apollo'], 'light'], '3jo': [170, ['scroll', 'newton'], 'light'], jud: [10, 'storm', 'rain'],
	rev: [275, ['aurora', 'stars', 'fire', 'rays', 'city', 'kifs', 'apollo', 'julia', 'mandel'], 'sparkle'],
};

// A chapter's random numbers: the same every time
function seeded(s) {
	let h = 2166136261;
	for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
	return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 };
}
const hsl = (h, s, l, a = 1) => `hsla(${(h % 360 + 360) % 360},${s}%,${l}%,${a})`;

// The look of b's chapter c: {key, hue, scene, particles, pal}
function themeOf(b, c) {
	const [hue, spec, parts] = THEMES[b] || [200, 'stars', 'stars'];
	const rnd = seeded(b + c);
	let scene = spec, particles = parts;
	if (Array.isArray(spec) && Array.isArray(spec[0])) [, scene, particles] = spec.find(r => c <= r[0]) || spec.at(-1);
	if (Array.isArray(scene)) scene = scene[Math.floor(rnd() * scene.length)];
	const h = hue + (rnd() - .5) * 36; // this chapter's turn of the colors
	const tod = rnd(); // its time of day: night … dusk … day (all dark enough for white text)
	const l = 9 + tod * 13, s = 30 + rnd() * 30;
	const pal = {
		h, tod, l, s, sky1: hsl(h + 18, s, l * .6), sky2: hsl(h - 10, s + 15, l + 16), mid: hsl(h - 20, s * .8, l * .9), dark: hsl(h - 30, s * .7, l * .45),
		glow: hsl(h + 40 + rnd() * 30, 80, 60 + tod * 10), accent: hsl(h + 180 * (rnd() < .3 ? 1 : 0) + 25, 75, 62),
	};
	return {key: `${b} ${c}`, b, c, hue: h, scene, particles, pal, seed: b + c};
}

// ---- Scenes ----
const SCENES = {};
function base(g, w, h, p, r) {
	const sky = g.createLinearGradient(0, 0, 0, h);
	sky.addColorStop(0, p.sky1); sky.addColorStop(1, p.sky2);
	g.fillStyle = sky; g.fillRect(0, 0, w, h);
	// The sun, the moon or a glow
	const x = w * (.15 + r() * .7), y = h * (.12 + r() * .3), rad = Math.max(w, h) * (.25 + r() * .25);
	const gl = g.createRadialGradient(x, y, 0, x, y, rad);
	gl.addColorStop(0, hsl(p.h + 40, 80, 70, .35 + p.tod * .2)); gl.addColorStop(1, hsl(p.h + 40, 80, 70, 0));
	g.fillStyle = gl; g.fillRect(0, 0, w, h);
	const d = Math.min(w, h) * (.05 + r() * .05);
	const disc = g.createRadialGradient(x, y, d * .7, x, y, d * 2.2);
	disc.addColorStop(0, hsl(p.h + 45, 90, 88, .95)); disc.addColorStop(.4, hsl(p.h + 45, 90, 75, .25)); disc.addColorStop(1, hsl(p.h + 45, 90, 70, 0));
	g.fillStyle = disc; g.beginPath(); g.arc(x, y, d * 2.2, 0, 7); g.fill();
	g.fillStyle = hsl(p.h + 45, 90, 90, .9); g.beginPath(); g.arc(x, y, d * .8, 0, 7); g.fill();
	return {x, y};
}
// A ridge: a line across, the ground below it filled
function ridge(g, w, h, y0, amp, rough, color, r, smooth) {
	g.beginPath(); g.moveTo(0, h);
	const n = smooth ? 6 : 40, ph = r() * 9, ph2 = r() * 9;
	let y = y0;
	for (let i = 0; i <= n; i++) {
		const x = w * i / n;
		y = smooth ? y0 + Math.sin(i / n * 3 + ph) * amp + Math.sin(i / n * 7 + ph2) * amp * .35 : Math.max(y0 - amp, Math.min(y0 + amp, y + (r() - .5) * rough));
		if (smooth && i) { const px = w * (i - .5) / n; g.quadraticCurveTo(px, y, x, y) } else g.lineTo(x, y);
	}
	g.lineTo(w, h); g.closePath(); g.fillStyle = color; g.fill();
}
const layers = (p, n, dh = -15) => Array.from({length: n}, (_, i) => hsl(p.h + dh - i * 6, 30 + i * 3, p.l + 20 - i * (p.l + 14) / n, 1)); // far: lighter, hazier; near: dark
SCENES.stars = (g, w, h, p, r) => {
	const big = Math.max(1, w * h / 300000);
	const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, hsl(p.h + 20, 50, 5)); s.addColorStop(1, hsl(p.h - 10, 50, 13)); g.fillStyle = s; g.fillRect(0, 0, w, h);
	for (let i = 0; i < 4; i++) { // nebulae
		const x = r() * w, y = r() * h, rad = (.2 + r() * .35) * Math.max(w, h), gl = g.createRadialGradient(x, y, 0, x, y, rad);
		gl.addColorStop(0, hsl(p.h + r() * 120 - 60, 70, 50, .28)); gl.addColorStop(1, hsl(p.h, 70, 45, 0)); g.fillStyle = gl; g.fillRect(0, 0, w, h);
	}
	for (let i = 0; i < 260 * big; i++) { g.fillStyle = `rgba(255,255,255,${.2 + r() * .6})`; g.fillRect(r() * w, r() * h, r() < .9 ? 1 : 2, r() < .9 ? 1 : 2) }
};
SCENES.dunes = (g, w, h, p, r) => { base(g, w, h, p, r); for (let i = 0; i < 4; i++) ridge(g, w, h, h * (.56 + i * .1), h * .05, 0, hsl(32 + (p.h - 32) * .15, 50 - i * 6, 42 - i * 9 + p.tod * 8), r, true) };
SCENES.mountains = (g, w, h, p, r) => { base(g, w, h, p, r); layers(p, 4).forEach((c, i) => ridge(g, w, h, h * (.42 + i * .12), h * .12, h * .07, c, r)) };
SCENES.hills = (g, w, h, p, r) => {
	base(g, w, h, p, r);
	for (let i = 0; i < 3; i++) ridge(g, w, h, h * (.6 + i * .1), h * .04, 0, hsl(110 + (p.h - 110) * .25, 35, 30 - i * 8 + p.tod * 8), r, true);
	for (let i = 0; i < 7; i++) { // trees
		const x = r() * w, y = h * (.7 + r() * .2), s = h * (.02 + r() * .03);
		g.fillStyle = hsl(p.h - 70, 30, 8); g.fillRect(x - s * .12, y - s, s * .24, s * 1.4);
		g.beginPath(); g.arc(x, y - s * 1.2, s * .8, 0, 7); g.fill();
	}
};
SCENES.fields = (g, w, h, p, r) => {
	base(g, w, h, p, r);
	ridge(g, w, h, h * .62, h * .03, 0, hsl(45, 55, 30 + p.tod * 12), r, true);
	g.strokeStyle = hsl(45, 70, 55, .45); g.lineWidth = 1;
	for (let i = 0; i < w / 3; i++) { const x = r() * w, y = h * (.66 + r() * .34), l = 8 + r() * 18; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 6, y - l); g.stroke() }
};
SCENES.garden = (g, w, h, p, r) => {
	SCENES.hills(g, w, h, p, r);
	for (let i = 0; i < 60; i++) { g.fillStyle = hsl(p.h + 150 + r() * 80, 60, 55, .5); g.beginPath(); g.arc(r() * w, h * (.68 + r() * .32), 1.5 + r() * 3, 0, 7); g.fill() }
};
SCENES.waves = (g, w, h, p, r) => {
	const m = base(g, w, h, p, r), hor = h * (.5 + r() * .12);
	for (let i = 0; i < 9; i++) {
		const y = hor + (h - hor) * i / 9;
		g.fillStyle = hsl(p.h + 5, 50, 26 - i * 2.2 + p.tod * 8);
		g.beginPath(); g.moveTo(0, h);
		for (let x = 0; x <= w; x += 12) g.lineTo(x, y + Math.sin(x / (40 + i * 12) + i * 1.7 + r()) * (2 + i * 1.5));
		g.lineTo(w, h); g.fill();
	}
	const gl = g.createLinearGradient(0, hor, 0, h); gl.addColorStop(0, hsl(p.h + 45, 90, 80, .5)); gl.addColorStop(1, hsl(p.h + 45, 90, 80, 0));
	g.fillStyle = gl; for (let y = hor; y < h; y += 5) g.fillRect(m.x - w * (.02 + (y - hor) / h * .1) * (.6 + Math.random() * .8), y, w * (.04 + (y - hor) / h * .2) * (.6 + Math.random() * .8), 2); // the moon's path on the water
};
SCENES.city = (g, w, h, p, r) => {
	base(g, w, h, p, r);
	ridge(g, w, h, h * .72, h * .02, 0, hsl(p.h - 20, 25, p.l + 4), r, true);
	const ground = h * .74;
	for (let row = 0; row < 2; row++) {
		let x = -10;
		while (x < w) {
			const bw = 20 + r() * 50, bh = h * (.06 + r() * .14) * (row ? .7 : 1);
			g.fillStyle = hsl(p.h - 20, 25, row ? p.l * .45 : p.l * .8 + 6);
			g.fillRect(x, ground - bh + row * 12, bw, bh + 40);
			if (r() < .25) { g.beginPath(); g.arc(x + bw / 2, ground - bh + row * 12, bw * .35, Math.PI, 0); g.fill() } // a dome
			if (r() < .2) g.fillRect(x + bw * .4, ground - bh - h * .05 + row * 12, bw * .2, h * .05); // a tower
			g.fillStyle = hsl(45, 90, 65, .5);
			for (let k = 0; k < 3; k++) if (r() < .5) g.fillRect(x + r() * bw, ground - bh * r() + row * 12, 2, 3); // lamps
			x += bw + r() * 6;
		}
	}
	g.fillStyle = hsl(p.h - 20, 25, 5); g.fillRect(0, ground + 20, w, h); // the wall
};
SCENES.temple = (g, w, h, p, r) => {
	base(g, w, h, p, r);
	const top = h * (.3 + r() * .1), bottom = h * .8, n = 5 + Math.floor(r() * 4), cw = w / (n * 2.2);
	const gl = g.createRadialGradient(w / 2, h * .55, 0, w / 2, h * .55, w * .6); gl.addColorStop(0, hsl(p.h + 40, 85, 65, .55)); gl.addColorStop(1, hsl(p.h + 40, 80, 60, 0));
	g.fillStyle = gl; g.fillRect(0, 0, w, h);
	g.fillStyle = hsl(p.h - 10, 20, 8 + p.tod * 4);
	g.fillRect(0, top - h * .05, w, h * .05); // the beam
	for (let i = 0; i < n; i++) { const x = (i + .5) * w / n - cw / 2; g.fillRect(x, top, cw, bottom - top); g.fillRect(x - cw * .2, top, cw * 1.4, h * .015); g.fillRect(x - cw * .2, bottom - h * .015, cw * 1.4, h * .015) }
	for (let i = 0; i < 4; i++) g.fillRect(0, bottom + i * h * .02, w, h * .02 - 2); // the steps
	g.fillRect(0, bottom + h * .08, w, h);
};
SCENES.fire = (g, w, h, p, r) => {
	g.fillStyle = hsl(p.h, 50, 5); g.fillRect(0, 0, w, h);
	for (let i = 0; i < 14; i++) {
		const x = r() * w, y = h * (.85 + r() * .25), rad = h * (.15 + r() * .3), gl = g.createRadialGradient(x, y, 0, x, y, rad);
		gl.addColorStop(0, hsl(p.h + 20 + r() * 20, 95, 52, .5)); gl.addColorStop(1, hsl(p.h, 90, 40, 0)); g.fillStyle = gl; g.fillRect(0, 0, w, h);
	}
};
SCENES.scroll = (g, w, h, p, r) => {
	const s = g.createLinearGradient(0, 0, w, h); s.addColorStop(0, hsl(p.h + 10, 35, 18 + p.tod * 6)); s.addColorStop(1, hsl(p.h - 20, 35, 8)); g.fillStyle = s; g.fillRect(0, 0, w, h);
	g.strokeStyle = hsl(p.h + 30, 40, 70, .08); g.lineWidth = 1;
	for (let y = h * .08; y < h; y += 26) { g.beginPath(); g.moveTo(w * .06, y); g.lineTo(w * .94, y + (r() - .5) * 3); g.stroke() }
	g.strokeStyle = hsl(p.h + 30, 60, 70, .16); g.lineWidth = 2 + r() * 2;
	for (let i = 0; i < 5; i++) { g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.bezierCurveTo(x + r() * 300 - 150, y + r() * 300 - 150, x + r() * 300 - 150, y + r() * 300 - 150, x + r() * 400 - 200, y + r() * 400 - 200); g.stroke() } // flourishes
};
SCENES.rays = (g, w, h, p, r) => {
	base(g, w, h, p, r);
	const x = w * (.3 + r() * .4);
	for (let i = 0; i < 9; i++) {
		const a = -Math.PI / 2 + (r() - .5) * 1.6, sp = .04 + r() * .08;
		g.fillStyle = hsl(p.h + 40, 80, 78, .07 + r() * .07);
		g.beginPath(); g.moveTo(x, -20); g.lineTo(x + Math.cos(a - sp + Math.PI) * h * 2, -20 - Math.sin(a - sp + Math.PI) * h * 2); g.lineTo(x + Math.cos(a + sp + Math.PI) * h * 2, -20 - Math.sin(a + sp + Math.PI) * h * 2); g.fill();
	}
	ridge(g, w, h, h * .82, h * .03, 0, hsl(p.h - 20, 25, 8), r, true);
};
function cloud(g, x, y, s, c) { g.fillStyle = c; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x + (i - 3) * s * .5, y + Math.sin(i * 2) * s * .2, s * (.5 + (i % 3) * .2), 0, 7); g.fill() } }
SCENES.clouds = (g, w, h, p, r) => { base(g, w, h, p, r); for (let i = 0; i < 8; i++) cloud(g, r() * w, r() * h * .8, 30 + r() * 60, hsl(p.h + 20, 25, 60 + p.tod * 20, .1 + r() * .1)) };
SCENES.storm = (g, w, h, p, r) => {
	g.fillStyle = hsl(p.h, 25, 7); g.fillRect(0, 0, w, h);
	for (let i = 0; i < 14; i++) cloud(g, r() * w, r() * h * .5, 40 + r() * 80, hsl(p.h, 15, 15 + r() * 10, .5));
	if (r() < .7) { g.strokeStyle = 'rgba(220,230,255,.35)'; g.lineWidth = 2; g.beginPath(); let x = r() * w, y = h * .2; g.moveTo(x, y); while (y < h * .8) { x += (r() - .5) * 50; y += 20 + r() * 30; g.lineTo(x, y) } g.stroke() }
	ridge(g, w, h, h * .85, h * .04, h * .03, hsl(p.h, 20, 4), r);
};
SCENES.aurora = (g, w, h, p, r) => {
	g.fillStyle = hsl(p.h, 50, 5); g.fillRect(0, 0, w, h);
	SCENES.stars(g, w, h, {...p}, r);
	g.globalCompositeOperation = 'lighter';
	for (let k = 0; k < 4; k++) {
		const hue = p.h + (r() - .5) * 140, y0 = h * (.2 + r() * .4);
		for (let x = 0; x < w; x += 3) {
			const y = y0 + Math.sin(x / (90 + k * 30) + k) * h * .06, gl = g.createLinearGradient(0, y - h * .15, 0, y + 10);
			gl.addColorStop(0, hsl(hue, 85, 60, 0)); gl.addColorStop(1, hsl(hue, 85, 60, .08)); g.fillStyle = gl; g.fillRect(x, y - h * .15, 3, h * .15 + 10);
		}
	}
	g.globalCompositeOperation = 'source-over';
};
// ---- Fractal scenes: fragment shaders, moving slowly (WebGL: one canvas on the screen, every frame drawn by the
// GPU alone), in the chapter's colors and dark enough for white text. Each chapter its own spot, zoom and turn, from
// its seed; T (seconds) moves it: a Julia set changes shape, the Mandelbrot breathes, the ship's fire flickers, the
// rose window turns, the noise flows ----
const FRACTAL = (() => {
	const HEAD = `precision highp float;
uniform vec2 R; uniform vec3 P; uniform vec4 A, B; uniform float T;
#define JW .006 /* (how far a Julia set's c wanders toward 0: further, and it breaks up into dust) */
vec3 hsl(float h, float s, float l) { vec3 k = mod(vec3(0., 8., 4.) + fract(h) * 12., 12.); return l - s * min(l, 1. - l) * clamp(min(k - 3., 9. - k), -1., 1.); }
// t: along the chapter's hues (0..1), g: how bright (0 dark .. 1 its brightest, still under white text)
vec3 tone(float t, float g) { return hsl(P.x + (t - .5) * .28, P.z, mix(.025, P.y + .24, clamp(g, 0., 1.))); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec2 pos(float turn) { return rot(B.w + turn) * (gl_FragCoord.xy - .5 * R) / R.y; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// (as shade() does the painted scenes: darker toward the edges and the bottom; and a little noise against banding)
vec4 out4(vec3 c) {
	vec2 f = gl_FragCoord.xy / R;
	float e = .45 * clamp((length((f - vec2(.5, .55)) * R) - .3 * min(R.x, R.y)) / (.75 * max(R.x, R.y) - .3 * min(R.x, R.y)), 0., 1.);
	float b = .5 * clamp((.4 - f.y) / .4, 0., 1.);
	return vec4(c * (1. - e) * (1. - b) * .88 + (hash(gl_FragCoord.xy) - .5) / 160., 1.);
}
`;
	// The escape-time ones: z -> z^2 + c (julia: c fixed, and wandering; mandel/ship: c the point), smooth count, glow at the edge
	const ESCAPE = kind => `void main() {
	float zoom = A.z * ${kind === 'mandel' ? 'exp(sin(T * .05) * .7)' : kind === 'ship' ? '(1. + .08 * sin(T * .07))' : '1.'};
	vec2 p = pos(T * ${kind === 'mandel' ? '.02' : '.006'}) * zoom + A.xy, z = ${kind === 'julia' ? 'p' : 'vec2(0.)'};
	vec2 c = ${kind === 'julia' ? 'B.xy * (1. - JW * (1. - cos(T * .11)))' : 'p'};
	float n = 0., trap = 1e9;
	for (int i = 0; i < 220; i++) {
		${kind === 'ship' ? 'z = abs(z);' : ''}
		z = vec2(z.x * z.x - z.y * z.y, 2. * z.x * z.y) + c;
		trap = min(trap, abs(length(z) - .7));
		if (dot(z, z) > 256.) break;
		n += 1.;
	}
	if (n > 219.) { gl_FragColor = out4(tone(.2 + trap, .18 * exp(-trap * 5.))); return; }
	float sm = n - log2(log2(dot(z, z))) + 4., g = pow(clamp(sm / 70., 0., 1.), 1.6);
	${kind === 'ship' ? 'g *= .8 + .25 * sin(T * 2.3 + sm * .7) * sin(T * 1.7 + gl_FragCoord.x * .01);' : ''}
	gl_FragColor = out4(tone(fract(log(sm + 1.) * .45 + B.z - T * .01), g));
}`;
	const SRC = {
		julia: ESCAPE('julia'), mandel: ESCAPE('mandel'), ship: ESCAPE('ship'),
		// Newton's method on z^3 - 1: which root a point goes to (its hue), how long it takes (bright at the borders)
		newton: `void main() {
	vec2 z = pos(T * .015) * A.z + A.xy; float n = 0.;
	for (int i = 0; i < 40; i++) {
		vec2 z2 = vec2(z.x * z.x - z.y * z.y, 2. * z.x * z.y), z3 = vec2(z2.x * z.x - z2.y * z.y, z2.x * z.y + z2.y * z.x) - vec2(1., 0.);
		vec2 d = 3. * z2; z -= vec2(z3.x * d.x + z3.y * d.y, z3.y * d.x - z3.x * d.y) / dot(d, d);
		if (dot(z3, z3) < 1e-6) break;
		n += 1.;
	}
	float root = atan(z.y, z.x) / 6.2832 + .5;
	gl_FragColor = out4(tone(root * .9 + B.z + T * .008, pow(clamp(n / 22., 0., 1.), 1.3)));
}`,
		// A rose window: n-fold mirror symmetry, then p -> |p| / p.p - c again and again (Kali's set), lit where the
		// orbit passes near the axes and a circle; it turns, and c wanders
		kifs: `void main() {
	vec2 p = pos(T * .02) * A.z;
	float n = A.x, a = atan(p.y, p.x), r = length(p);
	a = abs(mod(a, 6.2832 / n) - 3.1416 / n); p = r * vec2(cos(a), sin(a));
	vec2 c = B.xy + .02 * vec2(sin(T * .09), cos(T * .07));
	float tl = 1e9, tc = 1e9;
	for (int i = 0; i < 9; i++) {
		p = abs(p) / max(dot(p, p), 1e-4) - c;
		tl = min(tl, min(abs(p.x), abs(p.y))); tc = min(tc, abs(length(p) - B.z));
	}
	float g = .35 * exp(-tl * 45.) + .45 * exp(-tc * 7.);
	gl_FragColor = out4(tone(fract(tc * 1.5 + A.y + T * .01), g * smoothstep(0., .25, r)));
}`,
		// An Apollonian gasket (circles in circles: inversion), drifting
		apollo: `void main() {
	vec2 p = pos(T * .01) * A.z + A.xy + T * vec2(.011, .007); float s = 1., orb = 1e9, k0 = B.x + .04 * sin(T * .06);
	for (int i = 0; i < 9; i++) {
		p = -1. + 2. * fract(.5 * p + .5);
		float r2 = dot(p, p); orb = min(orb, r2);
		float k = k0 / r2; p *= k; s *= k;
	}
	float d = .25 * abs(p.y) / s, g = .85 * exp(-d * 260. / A.z) + .25 * (1. - sqrt(orb));
	gl_FragColor = out4(tone(fract(orb * 1.3 + B.z), g));
}`,
		// Fractal noise warped by itself (clouds, smoke, nebulae), flowing
		warp: `float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
	return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = rot(.6) * p * 2.03 + 17.; a *= .5; } return v; }
void main() {
	vec2 p = pos(0.) * A.z + A.xy, t = vec2(T * .025, -T * .018);
	vec2 q = vec2(fbm(p + t), fbm(p + 5.2 - t)), w = vec2(fbm(p + 4. * q + vec2(1.7, 9.2) + t * 1.4), fbm(p + 4. * q + vec2(8.3, 2.8)));
	float f = fbm(p + B.x * w);
	gl_FragColor = out4(tone(fract(length(q) * .8 + B.z), pow(f, 2.2) * 1.5 + .25 * w.x * w.x));
}`,
	};
	// Each chapter's spot in it (from r(): its own random numbers)
	const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
	const PARAMS = {
		julia: r => { const c = pick(r, [[-.8, .156], [.285, .01], [-.75, .11], [-.4, .6], [-.54, .54], [.355, .355], [.37, .1], [-.79, .15]]);
			return [[(r() - .5) * .2, (r() - .5) * .2, 1.4 + r() * .8, 0], [c[0] + (r() - .5) * .01, c[1] + (r() - .5) * .01, r(), r() * 6.3]] },
		mandel: r => { const c = pick(r, [[-.745, .113], [-.7453, .1127], [.2549, .0005], [-1.2507, .0201], [-.1592, 1.0317], [-.7615, -.0848], [.3245, .0449], [-1.7685, .0017]]);
			return [[c[0], c[1], .012 + r() * .05, 0], [0, 0, r(), r() * 6.3]] },
		ship: r => { const c = pick(r, [[-1.755, -.03, .07], [-1.77, -.04, .12], [-1.62, -.01, .2], [-.45, -.55, 1.1], [-1.86, -.003, .03]]);
			return [[c[0], c[1], c[2] * (.8 + r() * .5), 0], [0, 0, r(), Math.PI + (r() - .5) * .4]] },
		newton: r => [[(r() - .5) * .8, (r() - .5) * .8, .5 + r() * 1.2, 0], [0, 0, r(), r() * 6.3]],
		kifs: r => [[5 + Math.floor(r() * 5), r(), .9 + r() * 1.1, 0], [.45 + r() * .4, .35 + r() * .5, .3 + r() * .5, r() * 6.3]],
		apollo: r => [[r() * 2, r() * 2, 1.3 + r() * 1.2, 0], [1.05 + r() * .25, 0, r(), r() * 6.3]],
		warp: r => [[r() * 9, r() * 9, 2 + r() * 2.5, 0], [2.5 + r() * 2.5, 0, r(), r() * 6.3]],
	};
	let cv = null, gl = null, cur = null, U = null;
	const progs = {};
	function prog(kind) {
		if (progs[kind]) return progs[kind];
		const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x };
		const pr = gl.createProgram();
		gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 v; void main() { gl_Position = vec4(v, 0., 1.); }'));
		gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, HEAD + SRC[kind]));
		gl.bindAttribLocation(pr, 0, 'v'); gl.linkProgram(pr);
		if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
		return progs[kind] = pr;
	}
	function context() {
		if (gl && !gl.isContextLost()) return true;
		cv = document.createElement('canvas'); cv.className = 'scene live';
		gl = cv.getContext('webgl', {antialias: false, depth: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power'});
		if (!gl) return false;
		for (const k in progs) delete progs[k];
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		return true;
	}
	return {
		has: kind => kind in SRC,
		get canvas() { return cv },
		// The chapter's shader made ready (false: no WebGL)
		use(t) {
			try {
				if (!context()) return false;
				const pr = prog(t.scene), r = seeded(t.seed + 'scene'), [a, b] = PARAMS[t.scene](r), p = t.pal;
				gl.useProgram(pr); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
				U = n => gl.getUniformLocation(pr, n);
				gl.uniform3f(U('P'), ((p.h % 360) + 360) % 360 / 360, p.l / 100, Math.min(.85, p.s / 100 + .2));
				gl.uniform4fv(U('A'), a); gl.uniform4fv(U('B'), b);
				cur = {t0: r() * 300}; // (where in its motion it starts: its own)
				return true;
			} catch (e) { console.warn('fractal', t.scene, e); return false }
		},
		// A frame at time ms, w x h pixels (CSS) at scale d
		draw(ms, w, h, d) {
			if (!cur || gl.isContextLost()) return;
			const W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d));
			if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
			gl.viewport(0, 0, W, H);
			gl.uniform2f(U('R'), W, H); gl.uniform1f(U('T'), cur.t0 + ms / 1000);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		},
	};
})();

// Over every scene: darker toward the edges and the bottom (white text reads on it)
function shade(g, w, h) {
	const v = g.createRadialGradient(w / 2, h * .45, Math.min(w, h) * .3, w / 2, h * .5, Math.max(w, h) * .75);
	v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
	const b = g.createLinearGradient(0, h * .6, 0, h); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = b; g.fillRect(0, h * .6, w, h * .4);
	g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, w, h);
}

// ---- Particles ----
const PARTS = {
	stars: {n: 40, make: (r, w, h) => ({x: r() * w, y: r() * h, s: .6 + r() * 1.6, ph: r() * 7}), draw: (g, q, t) => { g.globalAlpha = .25 + .75 * Math.abs(Math.sin(t / 900 + q.ph)); g.fillStyle = '#fff'; g.fillRect(q.x, q.y, q.s, q.s) }},
	dust: {n: 34, make: (r, w, h) => ({x: r() * w, y: r() * h, s: .8 + r() * 1.8, vx: .1 + r() * .35, ph: r() * 7}), step: (q, w, h, t) => { q.x += q.vx; q.y += Math.sin(t / 1500 + q.ph) * .15; if (q.x > w + 5) q.x = -5 }, draw: (g, q, t, p) => { g.globalAlpha = .45; g.fillStyle = hsl(p.h + 30, 50, 75); g.fillRect(q.x, q.y, q.s, q.s) }},
	grain: {n: 30, make: (r, w, h) => ({x: r() * w, y: r() * h, s: 1 + r() * 2, vx: .3 + r() * .4, vy: .05 + r() * .2, ph: r() * 7}), step: (q, w, h) => { q.x += q.vx; q.y += q.vy; if (q.x > w + 5) { q.x = -5 } if (q.y > h) q.y = 0 }, draw: (g, q) => { g.globalAlpha = .55; g.fillStyle = '#e8c36a'; g.fillRect(q.x, q.y, q.s * 2, q.s * .8) }},
	embers: {n: 30, make: (r, w, h) => ({x: r() * w, y: r() * h, s: 1 + r() * 2, vy: .25 + r() * .6, ph: r() * 7}), step: (q, w, h, t) => { q.y -= q.vy; q.x += Math.sin(t / 700 + q.ph) * .3; if (q.y < -5) { q.y = h + 5; q.x = Math.random() * w } }, draw: (g, q, t, p, h) => { g.globalAlpha = Math.min(1, q.y / h + .1) * .8; g.fillStyle = hsl(28, 95, 60); g.beginPath(); g.arc(q.x, q.y, q.s, 0, 7); g.fill() }},
	rain: {n: 70, make: (r, w, h) => ({x: r() * w, y: r() * h, l: 8 + r() * 14, v: 5 + r() * 5}), step: (q, w, h) => { q.y += q.v; q.x -= q.v * .2; if (q.y > h) { q.y = -20; q.x = Math.random() * (w + 100) } }, draw: (g, q) => { g.globalAlpha = .3; g.strokeStyle = '#cfe0ff'; g.lineWidth = 1; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.l * .2, q.y + q.l); g.stroke() }},
	foam: {n: 26, make: (r, w, h) => ({x: r() * w, y: h * .5 + r() * h * .5, s: 1 + r() * 3, vy: .15 + r() * .3, ph: r() * 7}), step: (q, w, h, t) => { q.y -= q.vy; q.x += Math.sin(t / 900 + q.ph) * .3; if (q.y < h * .45) { q.y = h + 5 } }, draw: (g, q) => { g.globalAlpha = .35; g.strokeStyle = '#dff'; g.lineWidth = 1; g.beginPath(); g.arc(q.x, q.y, q.s, 0, 7); g.stroke() }},
	petals: {n: 22, make: (r, w, h) => ({x: r() * w, y: r() * h, s: 3 + r() * 4, vy: .3 + r() * .5, a: r() * 7, va: (r() - .5) * .04, ph: r() * 7}), step: (q, w, h, t) => { q.y += q.vy; q.x += Math.sin(t / 1200 + q.ph) * .6; q.a += q.va; if (q.y > h + 10) { q.y = -10; q.x = Math.random() * w } }, draw: (g, q, t, p) => { g.globalAlpha = .6; g.fillStyle = hsl(p.h + 150, 70, 78); g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.beginPath(); g.ellipse(0, 0, q.s, q.s * .55, 0, 0, 7); g.fill(); g.restore() }},
	light: {n: 26, make: (r, w, h) => ({x: r() * w, y: r() * h, s: 1.5 + r() * 3, vy: .1 + r() * .3, ph: r() * 7}), step: (q, w, h, t) => { q.y -= q.vy; q.x += Math.sin(t / 2000 + q.ph) * .2; if (q.y < -10) { q.y = h + 10; q.x = Math.random() * w } }, draw: (g, q, t, p) => { g.globalAlpha = .2 + .25 * Math.sin(t / 800 + q.ph) ** 2; const gr = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.s * 3); gr.addColorStop(0, hsl(p.h + 40, 90, 85)); gr.addColorStop(1, hsl(p.h + 40, 90, 85, 0)); g.fillStyle = gr; g.fillRect(q.x - q.s * 3, q.y - q.s * 3, q.s * 6, q.s * 6) }},
	ash: {n: 34, make: (r, w, h) => ({x: r() * w, y: r() * h, s: 1 + r() * 2.5, vy: .2 + r() * .4, ph: r() * 7}), step: (q, w, h, t) => { q.y += q.vy; q.x += Math.sin(t / 1100 + q.ph) * .4; if (q.y > h + 5) { q.y = -5; q.x = Math.random() * w } }, draw: (g, q) => { g.globalAlpha = .45; g.fillStyle = '#bbb'; g.fillRect(q.x, q.y, q.s, q.s) }},
	sparkle: {n: 26, make: (r, w, h) => ({x: r() * w, y: r() * h, s: 2 + r() * 4, ph: r() * 7}), step: (q, w, h, t) => { if (Math.sin(t / 1300 + q.ph) < -.995) { q.x = Math.random() * w; q.y = Math.random() * h } }, draw: (g, q, t, p) => { const a = Math.max(0, Math.sin(t / 1300 + q.ph)); g.globalAlpha = a * .8; g.strokeStyle = hsl(p.h + 60, 90, 85); g.lineWidth = 1; g.beginPath(); g.moveTo(q.x - q.s * a, q.y); g.lineTo(q.x + q.s * a, q.y); g.moveTo(q.x, q.y - q.s * a); g.lineTo(q.x, q.y + q.s * a); g.stroke() }},
};

// ---- On the screen ----
const backdrop = (() => {
	const wrap = document.getElementById('bg'), fx = document.getElementById('fx');
	const still = matchMedia('(prefers-reduced-motion: reduce)');
	let theme = null, parts = [], kind = null, kindName = '', raf = 0, W = 0, H = 0;
	// A fractal chapter: the shader's canvas on the screen, a frame at most every 33 ms, at a scale that keeps up
	// (budget: pixels a frame, less while frames come slow; still, with reduced motion: one frame, sharp)
	let live = false, lastGL = -1e9, budget = 3.2e5, slow = 0, lastT = 0;
	const dpr = () => Math.min(devicePixelRatio || 1, 2);
	const scale = () => still.matches ? Math.min(dpr(), Math.sqrt(1.6e6 / (W * H))) : Math.min(dpr(), Math.sqrt(budget / (W * H)));
	const fadeIn = c => requestAnimationFrame(() => requestAnimationFrame(() => c.classList.add('on')));
	const clear = () => setTimeout(() => [...wrap.querySelectorAll('canvas.scene:not(.live)')].filter(x => x !== wrap.lastElementChild).forEach(x => x.remove()), 900);
	const colors = t => {
		document.documentElement.style.setProperty('--theme', t.pal.accent);
		document.documentElement.style.setProperty('--theme-glow', t.pal.glow);
		document.querySelector('meta[name=theme-color]')?.setAttribute('content', hsl(t.hue + 18, 40, 8));
	};
	// The scene on a new canvas, faded in over the old one
	function paint(t) {
		const c = document.createElement('canvas'), d = dpr();
		W = innerWidth; H = innerHeight;
		c.width = W * d; c.height = H * d;
		const g = c.getContext('2d');
		g.scale(d, d);
		(SCENES[t.scene] || SCENES.stars)(g, W, H, t.pal, seeded(t.seed + 'scene'));
		shade(g, W, H);
		c.className = 'scene';
		wrap.append(c);
		fadeIn(c);
		clear();
		if (live) { live = false; setTimeout(() => { if (!live) FRACTAL.canvas?.classList.remove('on') }, 900) }
	}
	// A fractal chapter: its shader on the live canvas, faded in over what was there (a fractal before it: a still of
	// its last frame under it, so it fades from that)
	function shader(t) {
		W = innerWidth; H = innerHeight;
		const lc = FRACTAL.canvas;
		if (live && lc?.width) {
			const c = document.createElement('canvas'); c.width = lc.width; c.height = lc.height;
			c.getContext('2d').drawImage(lc, 0, 0); c.className = 'scene on';
			wrap.append(c);
		}
		if (!FRACTAL.use(t)) return false;
		const cv = FRACTAL.canvas;
		cv.style.transition = 'none'; cv.classList.remove('on'); wrap.append(cv); cv.offsetWidth; cv.style.transition = ''; // (hidden at once, then faded in)
		FRACTAL.draw(performance.now(), W, H, scale());
		lastGL = performance.now();
		live = true;
		fadeIn(cv);
		clear();
		return true;
	}
	function sprinkle(t) {
		const k = PARTS[t.particles] || PARTS.dust, r = seeded(t.seed + 'fx');
		const n = Math.round(k.n * Math.min(1.6, W * H / 400000));
		parts = Array.from({length: n}, () => k.make(r, W, H));
		kind = k; kindName = t.particles;
	}
	function frame(time) {
		raf = 0;
		const d = dpr();
		if (fx.width !== W * d || fx.height !== H * d) { fx.width = W * d; fx.height = H * d }
		const g = fx.getContext('2d');
		g.setTransform(d, 0, 0, d, 0, 0);
		g.clearRect(0, 0, W, H);
		if (!kind || !theme) return;
		for (const q of parts) { kind.step?.(q, W, H, time); kind.draw(g, q, time, theme.pal, H) }
		g.globalAlpha = 1;
		if (live && !still.matches && time - lastGL >= 33) {
			// (frames coming more than 50 ms apart, several in a row: fewer pixels; quick again: back up, slowly)
			const gap = time - lastT;
			if (lastT && gap < 1000) { slow = gap > 50 ? slow + 1 : Math.max(0, slow - 1); if (slow > 8) { budget = Math.max(6e4, budget * .7); slow = 0 } else if (gap < 36 && budget < 3.2e5) budget *= 1.01 }
			FRACTAL.draw(time, W, H, scale()); lastGL = time;
		}
		lastT = time;
		if (!still.matches && !document.hidden) raf = requestAnimationFrame(frame);
	}
	const run = () => { lastT = 0; if (!raf) raf = requestAnimationFrame(frame) };
	document.addEventListener('visibilitychange', run);
	let resized;
	addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(() => { if (theme) { if (live) { W = innerWidth; H = innerHeight; FRACTAL.draw(performance.now(), W, H, scale()) } else paint(theme); sprinkle(theme); run() } }, 250) });
	return {
		set(t) {
			if (theme?.key === t.key) return;
			const book = theme?.b !== t.b;
			theme = t;
			if (!(FRACTAL.has(t.scene) && shader(t))) paint(t);
			colors(t);
			if (book || t.particles !== kindName) sprinkle(t);
			run();
		},
		get theme() { return theme },
	};
})();
