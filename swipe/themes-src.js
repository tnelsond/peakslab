"use strict";
// Each book's look: its colors, a scene drawn behind the text and mild particles over it. Every chapter is a
// variation: its colors turned a little, another time of day, the scene laid out again (from the chapter's
// number, so the same chapter always looks the same). Some books change scene with the story (Genesis:
// the stars, the garden, the desert). Most scenes move: a shader on a WebGL canvas (LIVE), till you've not touched it for a while; the others (and every
// one without WebGL) are painted once a chapter on a canvas (#scene, faded in); the particles on #fx (the
// particles, each frame; none with reduced motion).

// book: [hue, scene, particles] or [hue, [[up to chapter, scene, particles], ...]]; a scene list ['a', 'b']: by chapter
const THEMES = {
	gen: [228, [[2, ['stars', 'galaxy'], 'stars'], [11, ['garden', 'tree'], 'petals'], [50, 'dunes', 'dust']]],
	exo: [24, [[13, 'dunes', 'dust'], [15, 'waves', 'foam'], [40, 'mountains', 'embers']]],
	lev: [40, 'temple', 'light'], num: [32, 'dunes', 'dust'], deu: [16, 'mountains', 'dust'],
	jos: [14, 'city', 'dust'], jdg: [4, ['hills', 'tree'], 'embers'], rut: [44, 'fields', 'grain'],
	'1sa': [140, 'hills', 'dust'], '2sa': [262, 'city', 'light'], '1ki': [48, 'temple', 'light'], '2ki': [0, 'city', 'embers'],
	'1ch': [200, 'temple', 'light'], '2ch': [52, 'temple', 'embers'], ezr: [180, 'city', 'dust'], neh: [26, 'city', 'dust'], est: [300, 'city', 'sparkle'],
	job: [210, ['storm', 'storm', 'clouds', 'galaxy'], 'rain'], psa: [190, 'flow', 'light'], pro: [42, 'flow', 'light'],
	ecc: [220, ['clouds', 'smoke'], 'dust'], sol: [332, ['garden', 'tree'], 'petals'],
	isa: [250, ['rays', 'city', 'stars', 'mountains', 'galaxy', 'tree'], 'light'], jer: [10, ['city', 'smoke'], 'ash'], lam: [0, ['city', 'smoke'], 'ash'], eze: [170, ['aurora', 'storm', 'fire'], 'sparkle'], dan: [280, ['stars', 'aurora', 'city', 'galaxy', 'fire'], 'stars'],
	hos: [340, ['hills', 'tree'], 'petals'], joe: [70, 'fields', 'dust'], amo: [35, 'hills', 'dust'], oba: [15, 'mountains', 'dust'], jon: [195, [[2, 'waves', 'foam'], [4, 'city', 'dust']]],
	mic: [120, 'hills', 'light'], nah: [355, 'fire', 'embers'], hab: [45, 'mountains', 'dust'], zep: [5, 'fire', 'ash'], hag: [55, 'temple', 'dust'],
	zec: [160, 'aurora', 'sparkle'], mal: [30, 'rays', 'embers'],
	mat: [215, ['hills', 'city', 'rays'], 'light'], mar: [185, ['waves', 'hills'], 'foam'], luk: [35, ['hills', 'rays', 'city'], 'light'], joh: [48, ['rays', 'stars', 'waves', 'galaxy'], 'light'],
	act: [195, [[26, ['city', 'hills', 'rays'], 'dust'], [28, 'waves', 'rain']]],
	rom: [232, ['scroll', 'rays', 'tree'], 'light'], '1co': [280, ['scroll', 'galaxy'], 'sparkle'], '2co': [300, ['scroll', 'clouds'], 'light'], gal: [10, ['scroll', 'fire'], 'embers'], eph: [252, ['scroll', 'stars', 'galaxy'], 'stars'],
	phi: [40, ['scroll', 'rays'], 'light'], col: [160, ['scroll', 'galaxy'], 'light'], '1th': [200, ['clouds', 'rays'], 'light'], '2th': [222, ['clouds', 'smoke'], 'ash'], '1ti': [120, ['scroll', 'tree'], 'dust'],
	'2ti': [30, ['scroll', 'clouds'], 'dust'], tit: [180, 'waves', 'foam'], phm: [25, ['scroll', 'tree'], 'light'],
	heb: [45, ['temple', 'rays', 'galaxy'], 'light'], jam: [100, 'fields', 'grain'], '1pe': [200, 'fire', 'embers'], '2pe': [262, ['stars', 'galaxy', 'fire'], 'stars'],
	'1jo': [210, ['rays', 'galaxy'], 'light'], '2jo': [190, ['scroll', 'tree'], 'light'], '3jo': [170, ['scroll', 'clouds'], 'light'], jud: [10, 'storm', 'rain'],
	rev: [275, ['aurora', 'stars', 'fire', 'rays', 'city', 'galaxy', 'storm', 'waves'], 'sparkle'],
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
// One tree, near and in some detail: a trunk that forks again and again (a little differently each time), leaves
// in clusters at its twigs, lit on the side toward the sun or moon; on a rise of grass. An oak, an olive, a cedar,
// a tree in blossom or bare, from r()
SCENES.tree = (g, w, h, p, r) => {
	const m = base(g, w, h, p, r);
	const kind = ['oak', 'olive', 'cedar', 'blossom', 'bare', 'oak'][Math.floor(r() * 6)];
	ridge(g, w, h, h * .78, h * .02, 0, hsl(p.h - 40, 25, p.l * .7 + 3), r, true); // the hills behind
	const gy = h * (.84 + r() * .04), x0 = w * (.3 + r() * .4), size = Math.min(h * .52, w * .8) * (.85 + r() * .25);
	const lean = (r() - .5) * .25, bark = hsl(p.h - 40, 20, p.l * .35 + 2), lit = m.x > x0 ? 1 : -1;
	const leafHue = kind === 'olive' ? 95 : kind === 'cedar' ? 140 : kind === 'blossom' ? p.h + 160 : 110 + (p.h - 110) * .3;
	const spread = kind === 'cedar' ? .95 : kind === 'olive' ? .7 : .55, decay = kind === 'cedar' ? .7 : .74, depthMax = kind === 'olive' ? 8 : 9;
	const tips = [];
	// The trunk and the branches: each a tapering, slightly bent stroke, then two (sometimes three) branches
	(function branch(x, y, len, ang, wid, d) {
		const bend = (r() - .5) * .35, x1 = x + Math.sin(ang) * len, y1 = y - Math.cos(ang) * len * (kind === 'cedar' && d > 1 ? .35 : 1);
		g.strokeStyle = bark; g.lineCap = 'round'; g.lineWidth = wid;
		g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.sin(ang + bend) * len * .5, y - Math.cos(ang + bend) * len * .5, x1, y1); g.stroke();
		if (wid > 3) { g.strokeStyle = hsl(p.h - 30, 20, p.l * .55 + 4, .5); g.lineWidth = wid * .25; g.beginPath(); g.moveTo(x + lit * wid * .3, y); g.lineTo(x1 + lit * wid * .2, y1); g.stroke() } // its lit side
		if (d >= depthMax || len < 3) { tips.push([x1, y1, d]); return }
		if (d >= depthMax - 4) tips.push([x1, y1, d]);
		const n = d < 3 && r() < .4 ? 3 : 2; // (three-way only near the trunk: twigs enough)
		for (let i = 0; i < n; i++) {
			const a = ang + (n === 2 ? (i ? 1 : -1) : i - 1) * spread * (.6 + r() * .6) + (r() - .5) * .3;
			branch(x1, y1, len * (decay + (r() - .5) * .15), kind === 'cedar' ? Math.max(-1.45, Math.min(1.45, a * 1.3)) : Math.max(-1.15, Math.min(1.15, a)), wid * .68, d + 1);
		}
	})(x0, gy, size * .32, lean, size * .085, 0);
	// Roots flaring into the ground
	g.fillStyle = bark;
	for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x0 - s * size * .04, gy - size * .06); g.quadraticCurveTo(x0 + s * size * .03, gy - size * .01, x0 + s * size * .13, gy + 2); g.lineTo(x0, gy + 2); g.fill() }
	// The leaves: a clump at the end of each branch (a few round blobs), darker inside the crown, a lighter one
	// toward the light; in five shades, dark first
	if (kind !== 'bare') {
		const shades = [[], [], [], [], []], rad = size * (kind === 'cedar' ? .11 : kind === 'olive' ? .09 : .11);
		const blob = (pa, ...e) => pa.push(e);
		for (const [x, y, d] of tips) {
			if (d !== depthMax - 2 || r() < .12) continue;
			const toLight = Math.max(0, Math.min(1, (x - x0) * lit / size + .5)), flat = kind === 'cedar' ? .45 : .85;
			for (let i = 0; i < 3; i++) {
				const L = Math.min(3, Math.floor(toLight * 2.2 + r() * 1.6)), rr = rad * (.55 + r() * .5);
				blob(shades[L], x + (r() - .5) * rad, y + (r() - .5) * rad * flat, rr, rr * flat);
			}
			if (toLight > .4 && r() < .6) blob(shades[4], x + lit * rad * .35, y - rad * .3 * flat, rad * .4, rad * .4 * flat);
		}
		shades.forEach((pa, i) => {
			g.fillStyle = hsl(leafHue + (i - 2) * 6, kind === 'olive' ? 18 : kind === 'blossom' ? 50 : 34, Math.min(44, p.l * .5 + 3 + i * 4 + (kind === 'blossom' ? 10 : 0)));
			for (const [x, y, rx, ry] of pa) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.2832); g.fill() }
		});
	}
	// The ground: a rise of grass, blades along its edge
	g.fillStyle = hsl(p.h - 50, 25, p.l * .4 + 2);
	g.beginPath(); g.moveTo(0, h); g.lineTo(0, gy + h * .03);
	g.quadraticCurveTo(x0, gy - h * .025, w, gy + h * .04); g.lineTo(w, h); g.fill();
	g.strokeStyle = g.fillStyle; g.lineWidth = 1;
	for (let i = 0; i < w / 2.5; i++) { const x = r() * w, t = x / w, y = (1 - t) * (1 - t) * (gy + h * .03) + 2 * t * (1 - t) * (gy - h * .025) + t * t * (gy + h * .04) + 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 5, y - 3 - r() * 7); g.stroke() }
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
// ---- Living scenes: fragment shaders, moving slowly (WebGL: one canvas on the screen, every frame drawn by the GPU
// alone): the sea, fire, smoke, clouds, a storm, aurora, light through clouds, dunes, mountains, the stars, a
// galaxy, smoke in water. Named as the painted scenes they stand for (SCENES, when there's no WebGL); in the chapter's colors, dark
// enough for white text; each chapter laid out by its own random numbers (A, B), and T (seconds) moves it ----
const LIVE = (() => {
	const HEAD = `precision highp float;
uniform vec2 R; uniform vec3 P; uniform vec4 A, B; uniform float T;
vec3 hsl(float h, float s, float l) { vec3 k = mod(vec3(0., 8., 4.) + fract(h) * 12., 12.); return l - s * min(l, 1. - l) * clamp(min(k - 3., 9. - k), -1., 1.); }
// the chapter's hue turned by dh, at saturation s and lightness l
vec3 col(float dh, float s, float l) { return hsl(P.x + dh, s, l); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
	return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = rot(.5) * p * 2.02 + 7.; a *= .5; } return v; }
// stars: one in some cells of a grid (n across the height), twinkling
float stars(vec2 f, float n, float k) {
	vec2 g = f * n, id = floor(g); float h = hash(id + k);
	if (h < .82) return 0.;
	vec2 o = vec2(hash(id + 3.1), hash(id + 7.7)) * .6 + .2;
	float d = length(fract(g) - o);
	return (smoothstep(.12, 0., d) + .35 * smoothstep(.35, 0., d)) * (.5 + .5 * sin(T * (.7 + h * 2.) + h * 60.)) * (.4 + (h - .82) * 7.);
}
// a sky: dark at the top, lighter toward the horizon at y = hz, with a glow (sun or moon) at s
vec3 sky(vec2 uv, float hz, vec2 s) {
	vec3 c = mix(col(.06, .45, .04 + P.y * .5), col(-.04, .5, .07 + P.y * 1.3), clamp(1. - (uv.y - hz) / (1. - hz), 0., 1.));
	vec2 d = (uv - s) * vec2(R.x / R.y, 1.);
	return c + col(.11, .7, .5) * (.25 * exp(-length(d) * 5.) + .5 * smoothstep(.03, .02, length(d)));
}
// (as shade() does the painted scenes: darker toward the edges and the bottom; and a little noise against banding)
vec4 out4(vec3 c) {
	vec2 f = gl_FragCoord.xy / R;
	float e = .45 * clamp((length((f - vec2(.5, .55)) * R) - .3 * min(R.x, R.y)) / (.75 * max(R.x, R.y) - .3 * min(R.x, R.y)), 0., 1.);
	float b = .5 * clamp((.4 - f.y) / .4, 0., 1.);
	return vec4(min(c, vec3(.62)) * (1. - e) * (1. - b) * .88 + (hash(gl_FragCoord.xy) - .5) / 160., 1.);
}
`;
	const MAIN = 'void main() { vec2 uv = gl_FragCoord.xy / R, q = (gl_FragCoord.xy - .5 * R) / R.y; float asp = R.x / R.y;\n';
	const SRC = {
		// The night sky: stars twinkling, a faint nebula drifting
		stars: MAIN + `vec3 c = mix(col(.05, .5, .02), col(-.04, .5, .07 + P.y * .4), 1. - uv.y);
	float n = fbm(q * 1.6 + A.xy + T * vec2(.006, .002)), m = fbm(q * 3. - A.yx - T * .004);
	c += col(n * .3 - .1, .6, .3) * smoothstep(.35, .8, n * (.6 + m)) * .9;
	c += vec3(stars(q, 70., 1.) + .6 * stars(q, 140., 2.) + .4 * stars(q, 260., 3.));
	gl_FragColor = out4(c); }`,
		// A spiral galaxy, tilted, turning (a turn in about three minutes), its dust drifting through the arms, clusters
		// twinkling along them, the core glowing brighter and dimmer, in a field of stars
		galaxy: MAIN + `vec2 p = rot(B.w) * (q - A.xy * .15); p.y /= B.y; p = rot(T * .035) * p * A.z;
	float r = length(p), a = atan(p.y, p.x);
	float arm = pow(.5 + .5 * cos(B.x * (a - log(r + .001) * 2.4)), 3.);
	float dust = fbm(rot(T * .025) * p * 5. + 3. + T * vec2(.02, -.015)), dens = exp(-r * 2.3) * (.25 + arm * (.5 + dust));
	vec3 c = col(.05, .5, .02) + col(-.08, .65, .42) * dens * (1. - .6 * smoothstep(.6, .8, dust) * arm) + col(.12, .6, .6) * exp(-r * 9.) * (.8 + .2 * sin(T * .6));
	c += col(.15, .5, .75) * stars(p * .6, 40., 7.) * arm * exp(-r * 1.2) * 1.5;
	c += vec3(stars(q, 90., 4.) + .5 * stars(q, 200., 5.));
	gl_FragColor = out4(c); }`,
		// The sea under the moon (or the sun): waves in perspective, a path of light glinting on them
		waves: MAIN + `float hz = A.y; vec2 s = vec2(A.x, hz + .12);
	vec3 c = sky(uv, hz, s);
	if (uv.y < hz) {
		float z = 1. / (hz - uv.y + .02), x = (uv.x - .5) * asp * z;
		float w = fbm(vec2(x * .7, z * 1.6 - T * .35)) + .5 * fbm(vec2(x * 1.9 + T * .1, z * 3.5 - T * .6));
		vec3 deep = col(-.05, .5, .03 + P.y * .5), lit = col(0., .5, .09 + P.y * .8);
		c = mix(deep, lit, smoothstep(.5, 1.2, w) * clamp(z * .15, 0., 1.));
		float path = exp(-abs(uv.x - s.x) * asp * (3. + z * .35));
		c += col(.11, .6, .62) * smoothstep(.95, 1.3, w + .25 * noise(vec2(x * 9., z * 6. - T))) * path * 1.4;
		c = mix(c, sky(uv, hz, s) * .7, exp(-(hz - uv.y) * 40.));
	}
	gl_FragColor = out4(c); }`,
		// Fire: flames rising from the bottom, flickering
		fire: MAIN + `vec2 p = vec2(q.x * 3.5, uv.y * 1.6);
	float n = fbm(p * vec2(1.4, .9) + vec2(0., -T * .28)) + .5 * fbm(p * vec2(3., 2.) + vec2(T * .05, -T * .5));
	float f = clamp((A.x - uv.y) * 1.8 + (n - .75) * 1.6, 0., 1.) * (.75 + .25 * sin(q.x * 9. + n * 4.));
	f = min(1., f * (1.25 + .5 * (1. - uv.y)));
	vec3 c = col(0., .4, .025) + mix(vec3(.25, .02, 0.), mix(vec3(.85, .28, .04), vec3(.7, .4, .07), smoothstep(.6, 1., f)), smoothstep(.15, .7, f)) * smoothstep(.0, .3, f);
	gl_FragColor = out4(mix(c, c * col(.05, .8, .55) * 2., .25)); }`,
		// Smoke rising and curling
		smoke: MAIN + `vec2 p = q * A.z + A.xy; p.y -= T * .07;
	vec2 w = vec2(fbm(p * 1.3 + T * .03), fbm(p * 1.3 + 5. - T * .02));
	float f = fbm(p + w * 1.8), dens = smoothstep(.3, .75, f) * (.6 + .4 * (1. - uv.y));
	vec3 c = mix(col(0., .3, .03), col(.03, .1, .3 + P.y * .5), dens) + col(.03, .12, .12) * smoothstep(.55, .8, f) * .5;
	c += col(.08, .8, .45) * pow(1. - uv.y, 3.) * (.2 + .3 * B.x);
	gl_FragColor = out4(c); }`,
		// Smoke in water: ink curling and folding into itself (a fractal warped by itself, twice), flowing slowly, its
		// edges lit, fine threads where it folds
		flow: MAIN + `vec2 p = q * A.z + A.xy;
	vec2 o = vec2(fbm(p + T * .02), fbm(p + vec2(5.2, 1.3) - T * .017));
	vec2 n = vec2(fbm(p + 3.5 * o + vec2(1.7, 9.2) + T * .035), fbm(p + 3.5 * o + vec2(8.3, 2.8) - T * .03));
	float f = fbm(p + 3.5 * n);
	vec3 c = mix(col(-.06, .55, .025), col(0., .55, .1 + P.y * .5), clamp(f * f * 2.2, 0., 1.));
	c = mix(c, col(B.x * .3 - .15, .6, .2 + P.y * .4), clamp(length(o) * .7 - .2, 0., 1.) * .6);
	c = mix(c, col(.1, .35, .34 + P.y * .4), smoothstep(.55, .9, n.x * f * 1.6) * .7);
	c += col(.12, .5, .5) * smoothstep(.025, 0., abs(f - .5 - .08 * B.y)) * .18;
	gl_FragColor = out4(c); }`,
		// Clouds drifting across the sky
		clouds: MAIN + `vec2 s = vec2(A.x, A.y);
	vec3 c = sky(uv, 0., s);
	for (int k = 0; k < 2; k++) {
		float fk = float(k), sc = 1.5 + fk * 1.2;
		float n = fbm(vec2(q.x * sc + T * (.012 + fk * .01) + fk * 9., q.y * sc * 2.2 + fk * 3.)), cl = smoothstep(.45, .78, n);
		vec3 cc = mix(col(.02, .25, .12 + P.y * .9), col(.08, .35, .28 + P.y), smoothstep(.5, .9, n) * (1. - fk * .3));
		c = mix(c, cc, cl * (.6 + .3 * fk));
	}
	gl_FragColor = out4(c); }`,
		// A storm: low clouds churning, lightning lighting them now and then
		storm: MAIN + `float n = fbm(vec2(q.x * 1.8 + T * .05, q.y * 3. - T * .02)) + .5 * fbm(q * 4. - T * .08);
	float k = floor(T * 1.3), fl = step(.93, hash(vec2(k, A.x))) * exp(-fract(T * 1.3) * 7.) * (.5 + .5 * noise(vec2(T * 40., 0.)));
	vec3 c = mix(col(0., .25, .05), col(.03, .2, .3 + P.y * .6), smoothstep(.4, 1.1, n) * smoothstep(-.1, .45, uv.y));
	c = mix(c, col(-.03, .3, .1), smoothstep(.8, .3, uv.y) * .35);
	c += vec3(.55, .6, .75) * fl * smoothstep(.6, 1.3, n) * smoothstep(0., .7, uv.y);
	gl_FragColor = out4(c); }`,
		// Aurora: curtains of light waving over the stars
		aurora: MAIN + `vec3 c = mix(col(.05, .5, .02), col(-.02, .5, .06), 1. - uv.y) + vec3(.7 * stars(q, 90., 6.));
	for (int k = 0; k < 3; k++) {
		float fk = float(k), y = A.y + fk * .08 + .12 * (fbm(vec2(uv.x * 1.4 + fk * 4., T * .04 + fk)) - .5);
		float ray = noise(vec2(uv.x * 40. * asp + fk * 9. + .3 * T, T * .2 + fk)), a = smoothstep(y - .01, y + .015, uv.y) * exp(-(uv.y - y) * (2.2 + fk)) * (.15 + .85 * ray * ray);
		c += col(.3 + fk * .12 + A.x * .2, .8, .45) * a * (.6 - fk * .12) + col(.32, .8, .5) * exp(-abs(uv.y - y) * 90.) * .25 * ray;
	}
	gl_FragColor = out4(c); }`,
		// Light pouring through clouds: rays from above, slowly turning, motes in them
		rays: MAIN + `vec2 L = vec2((A.x - .5) * asp, .62), d = q - L;
	float ang = atan(d.x, -d.y), dist = length(d);
	float r = pow(noise(vec2(ang * 9. + T * .03, T * .02)) * noise(vec2(ang * 23. - T * .05, 1.)), 1.3);
	vec3 c = mix(col(.04, .45, .03 + P.y * .4), col(-.03, .45, .08 + P.y * .9), 1. - uv.y);
	c += col(.1, .6, .55) * r * exp(-dist * 1.1) * 1.1 + col(.1, .7, .6) * exp(-dist * 4.) * .5;
	c = mix(c, col(.02, .3, .1 + P.y * .5), smoothstep(.55, .8, fbm(vec2(q.x * 2. + T * .01, q.y * 4.) + 2.)) * smoothstep(.45, .9, uv.y) * .7);
	gl_FragColor = out4(c); }`,
		// Desert dunes under a hot sky, the air shimmering, sand blowing over their crests
		dunes: MAIN + `vec2 s = vec2(A.x, .68 + A.y * .15), u = uv;
	u.x += .0025 * sin(uv.y * 90. + T * 3.) * smoothstep(.65, .45, uv.y);
	vec3 c = sky(u, .45, s);
	for (int k = 0; k < 4; k++) {
		float fk = float(k), x = u.x * asp * (1. + fk * .6) + fk * 7. + B.x;
		float top = .5 - fk * .11 + .06 * sin(x * 1.3 + fk * 2.) + .03 * sin(x * 3.1 + fk);
		float slope = cos(x * 1.3 + fk * 2.) * .08 + cos(x * 3.1 + fk) * .09;
		vec3 dc = col(.09 - P.x * 0. + (.08 - P.x) * .0, .45, .1 + P.y * .5 + fk * .03 + slope * .4);
		dc *= .97 + .03 * sin((u.x * 60. + u.y * 160.) / (1. + fk * .5) + noise(u * 9.) * 6.);
		float m = smoothstep(top + .002, top - .002, u.y);
		c = mix(c, dc, m);
		c += col(.1, .5, .4) * .12 * exp(-abs(u.y - top) * 300.) * noise(vec2(x * 30. - T * 2., fk)) * step(u.y, top + .02);
	}
	gl_FragColor = out4(c); }`,
		// Mountains, ridge behind ridge in the haze, mist drifting through the valleys
		mountains: MAIN + `vec3 c = sky(uv, .4, vec2(A.x, .72 + A.y * .12));
	for (int k = 0; k < 4; k++) {
		float fk = float(k), x = uv.x * asp * (1.2 + fk * .7) + fk * 11. + B.x;
		float rn = 1. - abs(noise(vec2(x * 1.3, fk)) * 2. - 1.), rn2 = 1. - abs(noise(vec2(x * 4., fk + 3.)) * 2. - 1.);
		float top = .62 - fk * .12 + .16 * rn * rn + .04 * rn2;
		vec3 mc = col(-.04 - fk * .02, .25, .2 + P.y * .5 - fk * .045);
		c = mix(c, mc, smoothstep(top + .002, top - .002, uv.y));
		float mist = fbm(vec2(x * .8 + T * .02 * (fk + 1.), uv.y * 6.)) * smoothstep(top, top - .12, uv.y) * smoothstep(top - .25, top - .1, uv.y);
		c = mix(c, col(0., .2, .3 + P.y * .5), mist * .35);
	}
	gl_FragColor = out4(c); }`,
	};
	// Each chapter's layout (from r(): its own random numbers)
	const PARAMS = {
		stars: r => [[r() * 9, r() * 9, 0, 0], [0, 0, 0, 0]],
		galaxy: r => [[(r() - .5) * 2, (r() - .5) * 2, 1.4 + r() * 1.2, 0], [2 + Math.floor(r() * 3), .35 + r() * .45, 0, r() * 6.3]],
		waves: r => [[.25 + r() * .5, .45 + r() * .15, 0, 0], [0, 0, 0, 0]],
		fire: r => [[.5 + r() * .15, 0, 0, 0], [0, 0, 0, 0]],
		smoke: r => [[r() * 9, r() * 9, 1.4 + r(), 0], [r(), 0, 0, 0]],
		flow: r => [[r() * 9, r() * 9, 1.1 + r() * .8, 0], [r(), r() - .5, 0, 0]],
		clouds: r => [[.2 + r() * .6, .6 + r() * .3, 0, 0], [0, 0, 0, 0]],
		storm: r => [[r() * 99, 0, 0, 0], [0, 0, 0, 0]],
		aurora: r => [[r(), .45 + r() * .2, 0, 0], [0, 0, 0, 0]],
		rays: r => [[.25 + r() * .5, 0, 0, 0], [0, 0, 0, 0]],
		dunes: r => [[.2 + r() * .6, r(), 0, 0], [r() * 50, 0, 0, 0]],
		mountains: r => [[.2 + r() * .6, r(), 0, 0], [r() * 50, 0, 0, 0]],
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
			} catch (e) { console.warn('shader', t.scene, e); return false }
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

// ---- How well it's drawn (Settings): the battery's or the eye's ----
// px: the background's pixels a frame, every: ms from one frame to the next (20, 30 or 60 a second),
// sharp: the palace's pixels to a CSS pixel, at most
const QUALITY = {low: {px: 1e5, every: 50, sharp: .8}, mid: {px: 2e5, every: 33.3, sharp: 1.15}, high: {px: 4e5, every: 16.6, sharp: 2}};
const quality = () => QUALITY[S.quality] || QUALITY.mid;
// How long to wait before asking for the next frame, ms after the one of time t (asked for a little before it's due, whatever
// the screen's own rate)
const until = (t, ms) => Math.max(0, t + ms - 5 - performance.now());

// ---- On the screen ----
const backdrop = (() => {
	const wrap = document.getElementById('bg'), fx = document.getElementById('fx');
	const still = matchMedia('(prefers-reduced-motion: reduce)');
	let theme = null, parts = [], kind = null, kindName = '', raf = 0, W = 0, H = 0;
	// A live scene: the shader's canvas on the screen, a frame at most every 33 ms, at a scale that keeps up
	// (keep: how much of the quality's pixels a frame, less while frames come slow; still, with reduced motion: one frame, sharp)
	let live = false, keep = 1, slow = 0, lastT = 0;
	const dpr = () => Math.min(devicePixelRatio || 1, 2);
	const scale = () => still.matches ? Math.min(dpr(), Math.sqrt(1.6e6 / (W * H))) : Math.min(dpr(), Math.sqrt(quality().px * keep / (W * H)));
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
		(SCENES[t.scene] || SCENES[{galaxy: 'stars', smoke: 'clouds', flow: 'clouds'}[t.scene]] || SCENES.stars)(g, W, H, t.pal, seeded(t.seed + 'scene'));
		shade(g, W, H);
		c.className = 'scene';
		wrap.append(c);
		fadeIn(c);
		clear();
		if (live) { live = false; setTimeout(() => { if (!live) LIVE.canvas?.classList.remove('on') }, 900) }
	}
	// A live scene: its shader on the live canvas, faded in over what was there (another live scene before it: a still of
	// its last frame under it, so it fades from that)
	function shader(t) {
		W = innerWidth; H = innerHeight;
		const lc = LIVE.canvas;
		if (live && lc?.width) {
			const c = document.createElement('canvas'); c.width = lc.width; c.height = lc.height;
			c.getContext('2d').drawImage(lc, 0, 0); c.className = 'scene on';
			wrap.append(c);
		}
		if (!LIVE.use(t)) return false;
		const cv = LIVE.canvas;
		cv.style.transition = 'none'; cv.classList.remove('on'); wrap.append(cv); cv.offsetWidth; cv.style.transition = ''; // (hidden at once, then faded in)
		LIVE.draw(now, W, H, scale());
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
	// It moves while you do: from a touch, or a new look, for LIVELY ms, then slower and slower till it rests (and nothing's
	// drawn at all: a phone's battery goes on this, not on reading). now: its own clock, which slows with it
	const LIVELY = 8000, EASE = 2500;
	let now = 0, acted = 0, speed = 0, steps = 0;
	function frame(time) {
		if (lastT && time - lastT < quality().every - 5) return void (raf = requestAnimationFrame(frame)); // (not due yet)
		raf = 0;
		const gap = lastT ? time - lastT : 17, dt = Math.min(100, gap), d = 1, fw = Math.round(W * d), fh = Math.round(H * d);
		speed = still.matches ? 0 : Math.min(speed + dt / 500, Math.max(0, 1 - Math.max(0, time - acted - LIVELY) / EASE));
		now += dt * speed;
		if (fx.width !== fw || fx.height !== fh) { fx.width = fw; fx.height = fh }
		const g = fx.getContext('2d');
		g.setTransform(d, 0, 0, d, 0, 0);
		g.clearRect(0, 0, W, H);
		if (!kind || !theme) return;
		for (steps = Math.min(6, steps + dt * speed / 16.7); steps >= 1; steps--) for (const q of parts) kind.step?.(q, W, H, now); // (they step as at 60 a second)
		for (const q of parts) kind.draw(g, q, now, theme.pal, H);
		g.globalAlpha = 1;
		if (live && speed) {
			// (frames coming late, several in a row: fewer pixels; quick again: back up, slowly)
			if (lastT && gap < 1000) { slow = gap > quality().every + 20 ? slow + 1 : Math.max(0, slow - 1); if (slow > 8) { keep = Math.max(.3, keep * .7); slow = 0 } else if (gap < quality().every + 8) keep = Math.min(1, keep * 1.01) }
			LIVE.draw(now, W, H, scale());
		}
		lastT = time;
		if (speed && !document.hidden && !document.getElementById('palace')) raf = setTimeout(() => { raf = requestAnimationFrame(frame) }, until(time, quality().every)); // ( in the palace: nothing's seen of it)
	}
	const run = () => { acted = performance.now(); if (!raf) { lastT = 0; raf = requestAnimationFrame(frame) } };
	for (const e of ['pointerdown', 'pointerup', 'wheel', 'keydown']) addEventListener(e, x => { if (theme && !x.target.closest?.('.sheet-bg, #palace')) run() }, {capture: true, passive: true});
	document.addEventListener('visibilitychange', () => document.hidden || run());
	let resized;
	addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(() => { if (theme) { if (live) { W = innerWidth; H = innerHeight; LIVE.draw(now, W, H, scale()) } else paint(theme); sprinkle(theme); run() } }, 250) });
	return {
		set(t) {
			if (theme?.key === t.key) return;
			const book = theme?.b !== t.b;
			theme = t;
			if (!(LIVE.has(t.scene) && shader(t))) paint(t);
			colors(t);
			if (book || t.particles !== kindName) sprinkle(t);
			run();
		},
		run,
		get theme() { return theme },
	};
})();
