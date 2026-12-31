"use strict";
// Your Bible palace: a place you walk around in, a room for each book, which fills up as you read. Loaded only
// when you go in (swipe.js: openPalace), or when something's earned (Palace.news). The great hall has a door to each
// wing (the Law, the Prophets ...), a wing has one to each of its books' rooms, and a room to the next book's.
// - A chapter read puts its thing in its book's room (Genesis 7: the ark); until then nothing says so.
// - What you earn you're given to carry in, and put where you like (any of it can be moved later, to any room); the
//   walls, floor, light and furniture of a place are yours to change once you've read there (openDecor).
// - Verses you saved are posted on the walls; what you've recorded is in its cassette player.
// - The more of a book you've read, the lighter its room (nothing yet: dark, a candle by its Bible); finished, its crown's there.
// Light on the phone: only the place you're in is there at all, made when you go in (a few ms) as one list of
// triangles, 16 bytes a corner (where, colour, material), drawn in one call; its stone, wood and water are worked out
// in the shader (no pictures, no models to download), what's written on the walls is one canvas. The picture's
// made smaller if frames come slowly, 30 a second at most, and drawn less often when you stand still.
const Palace = (() => {
	// ---- Materials (the shader's) ----
	const PLAIN = 0, BLOCK = 1, TILE = 2, PLANK = 3, SOFT = 4, WATER = 5, FIRE = 6, SKY = 7, MARBLE = 8, CLOTH = 9, GOLD = 10, DOOR = 11, GLOW = 12, STILL = 13, REED = 14, HERRING = 16, GLASS = 17, STARRY = 18, PAPERED = 19, HEXA = 20, BRICK = 21, CHECKS = 22, COAT = 15, COATED = 1 << 24; // (STILL: water in something, without WATER's waves; COAT: a pet's, whatever is of a colour with COATED in it)
	const VS = `#version 300 es
layout(location=0) in vec3 a; layout(location=1) in vec4 b; uniform mat4 V; uniform vec4 o, mv, pet, nk; out vec3 p, r; out vec3 c; flat out int m;
void main() { r = (a - vec3(0, pet.x, 0)) * pet.y; vec3 h = a; if (nk.x != 0.) { float t = nk.x * smoothstep(nk.y, nk.z, a.z) * smoothstep(nk.w - .12 / pet.y, nk.w, a.y), z = a.z - nk.y; h.x = cos(t) * a.x + sin(t) * z; h.z = nk.y + cos(t) * z - sin(t) * a.x; }
	p = vec3(mv.z * h.x + mv.w * h.z + mv.x, h.y, mv.z * h.z - mv.w * h.x + mv.y); c = b.rgb * b.rgb; m = int(b.a * 255. + .5); vec3 q = p; if (m == 5) q.y += .03 * sin(o.x * 1.3 + a.x * 2. + a.z * 1.7); gl_Position = V * vec4(q, 1); }`; // (mv: what's carried, or a pet: where, and its turn's cos and sin; r: on the pet itself: pet: how far off the ground, 1 over its size, its own number, its pattern; nk: how far its head's turned, from where to where along it its neck is, and above what)
	// (colours squared going in, square rooted going out: near enough to linear light)
	const FS = `#version 300 es
precision highp float;
in vec3 p, r; in vec3 c; flat in int m; out vec4 O;
uniform vec3 eye, sun, sunC, sky0, sky1, amb, lamp; uniform vec4 o; uniform float dk, pb, ph; uniform vec4 pet, pw, pj; uniform vec3 ct[4]; // o: time, stars, fog, light; dk: 1 in a room not read in yet: dark, but for the candle by its Bible
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float w3(vec3 r) { return .5 * (n(r.xy + r.z * .6) + n(r.zy * 1.1 - r.x * .6 + 19.)); }
// A pet's coat: its own colour (c) and up to four others (ct, by how much of each: pw), each strongest where its own field is (pj: a
// number of the colour's own, so that one stays where it was as others come; ph: how sharp its edges are, the more there is of them all the sharper):
// 0 clouds, one into another; 1 marbled; 2 stripes; 3 patches; 4 spots. Where two are as strong, they mix
vec3 coat() {
	vec3 u = r + pet.z, s = u * 5. + 1.5 * (vec3(w3(u * 3.), w3(u * 3. + 31.), w3(u * 3. + 57.)) - .5), sum = vec3(0), cell = fract(s * 1.7) - .5;
	int t = int(pet.w + .5); float z = clamp(dot(c, vec3(1)) / pb, .5, 1.25), all = 0., hard = t == 0 ? 9. : t == 1 ? 17. : t == 2 ? 5. : t == 3 ? 42. : 7.; hard *= ph;
	vec3 g = floor(s * 1.7); float in_ = smoothstep(.5, .36, length(cell));
	for (int i = 0; i < 5; i++) {
		float a = i == 0 ? 1. - pw.x - pw.y - pw.z - pw.w : pw[i - 1], j = i == 0 ? 0. : pj[i - 1], f; if (a < .004) continue;
		if (t == 2) f = .5 + .5 * sin(u.z * (20. + 1.7 * j) + u.y * 9. + 6. * w3(u * 4.) + j * 2.4);
		else if (t == 4) f = i == 0 ? 0. : in_ * h(g.xy + g.z * 7.3 + j * 3.1);
		else if (t == 1) f = w3(s * .7 + 2.6 * w3(s * .9 + j * 7.) + j * 17.);
		else f = w3(s * (t == 3 ? .75 : .5) + j * 17.);
		float e = a * exp(hard * f); all += e; sum += e * (i == 0 ? c : ct[i - 1] * z);
	}
	return sum / all * (.9 + .16 * n(u.zy * 42. + u.x * 20.));
}
float line(vec2 f, vec2 w) { vec2 e = min(f, 1. - f) / w; return 1. - smoothstep(0., 1.5, min(e.x, e.y)); }
void main() {
	vec3 d = p - eye, k = c; float L = length(d); vec3 v = d / L;
	if (m == 7) {
		k = mix(sky1, sky0, pow(clamp(v.y, 0., 1.), .55));
		float s = max(dot(v, sun), 0.);
		k += sunC * (smoothstep(.9985, .9992, s) + .3 * pow(s, 10.));
		if (o.y > 0. && v.y > 0.) { vec2 g = v.xz / (1. + v.y) * 70.; vec2 i = floor(g); float r = h(i); if (r > .93) k += o.y * smoothstep(.35, 0., length(fract(g) - .5)) * (.5 + .5 * sin(o.x * (1. + r) + r * 900.)); }
		O = vec4(sqrt(k * (1. - .93 * dk)), 1); return;
	}
	if (m == 6) { O = vec4(sqrt(k * (1.1 + .35 * n(vec2(p.x * 6. + p.z * 5., p.y * 5. - o.x * 5.)))), 1); return; }
	if (m == 12) { O = vec4(sqrt(k * (1. - .85 * dk)), 1); return; }
	vec3 N = normalize(cross(dFdx(p), dFdy(p))); if (dot(N, v) > 0.) N = -N;
	bool flatt = abs(N.y) > .7;
	vec2 q = flatt ? p.xz : vec2(dot(p.xz, normalize(vec2(-N.z, N.x) + 1e-5)), p.y);
	float far = clamp(1.3 - L * .035, 0., 1.), gl = 0.;
	if (m == 1) { vec2 b = q * vec2(1.05, 2.1); b.x += .5 * mod(floor(b.y), 2.); k *= (.8 + .35 * h(floor(b)) * far) * (1. - .5 * far * line(fract(b), vec2(.022, .045))) * (.88 + .24 * n(q * 9.)); }
	else if (m == 2) { vec2 b = floor(q); k *= (mod(b.x + b.y, 2.) < .5 ? .55 : 1.) * (1. - .4 * far * line(fract(q), vec2(.015))); gl = .25; }
	else if (m == 3) { vec2 b = flatt ? q * vec2(4.5, .45) : q.yx * vec2(4.5, .45); b.y += h(vec2(floor(b.x), 3.)) * 7.; k *= (.72 + .45 * h(floor(b))) * (.85 + .3 * n(b * vec2(6, 22))) * (1. - .55 * far * line(fract(b), vec2(.05, .006))); }
	else if (m == 4) k *= .55 + .5 * n(q * 1.7) + .4 * n(q * 11.) * far;
	else if (m == 5 || m == 13) { float w = n(p.xz * 2.2 + o.x * .5) + n(p.xz * 3.1 - o.x * .4); k = mix(k, sky1, (.25 + .3 * pow(1. + v.y, 3.)) * (m == 13 ? .25 : 1.)) * (.65 + .35 * w) + pow(w * .5, 9.) * 1.5; }
	else if (m == 8) { float w = n(q * 1.3 + n(q * 3.) * 2.); k *= .93 + .1 * n(q * 6.) - .3 * smoothstep(.06, 0., abs(w - .5)); gl = .3; }
	else if (m == 9) { float w = sin(q.x * 14.); k *= (mod(floor(q.x * 1.1), 2.) < .5 ? .7 : 1.) * (.88 + .14 * w); }
	else if (m == 11) { float w = n(vec2(q.x * 3. + sin(p.y * 2. + o.x) * .3, p.y * 2. - o.x * .5)); O = vec4(sqrt(k * (.25 + .9 * w * w + .25 * p.y)), 1); return; }
	else if (m == 14) { // (stalks side by side, round, each its own green or straw, with joints; cords round them all)
		float x = q.x * 13. + .25 * sin(q.y * 1.7 + floor(q.x * 13.)), i = floor(x), s = 2. * fract(x) - 1., r = h(vec2(i, 5.)), y = fract(q.y * (1.1 + r) + r * 9.), b = fract(q.y / .86 + .35);
		vec3 g = mix(vec3(.62, .95, .42), vec3(1.25, 1.05, .72), r) * (.75 + .4 * h(vec2(i, 9.)));
		g *= mix(.62, .3 + .8 * sqrt(max(0., 1. - s * s)), far) * (1. - .45 * far * smoothstep(.035, 0., abs(y - .5)));
		if (b < .085 && !flatt) g = vec3(.62, .42, .24) * (.55 + .5 * abs(sin(q.x * 40. + b * 60.))); else if (b < .12 && !flatt) g *= .6;
		k *= g; }
	else if (m == 15) k = coat();
	else if (m == 16) { // (parquet, in zigzags)
		float x = q.x * 3., i = floor(x), y = q.y * 5. + (mod(i, 2.) < .5 ? fract(x) : 1. - fract(x)) * 1.7; k *= (.68 + .5 * h(vec2(i, floor(y)))) * (.86 + .28 * n(vec2(x * 3. + y * 2., y * 7.))) * (1. - .55 * far * line(vec2(fract(x), fract(y)), vec2(.02, .06))); gl = .12; }
	else if (m == 17) { // (stained glass: lit from behind, leads between)
		vec2 g = q * 2.6, f = fract(g), id; float d1 = 9., d2 = 9.; for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { vec2 o = vec2(a, b), s = floor(g) + o, e = o + vec2(h(s), h(s + 41.)) * .8 + .1 - f; float d = dot(e, e); if (d < d1) { d2 = d1; d1 = d; id = s; } else if (d < d2) d2 = d; }
		float r = h(id + 7.); vec3 g3 = .5 + .5 * cos(6.283 * (r + vec3(0., .33, .67))); k *= mix(vec3(.75, .6, .42), g3 * g3 * 1.15, .62 + .25 * h(id + 3.)) * (.8 + .3 * n(q * 12.)) * smoothstep(.02, .09, sqrt(d2) - sqrt(d1));
		O = vec4(sqrt(k * (1. - .85 * dk)), 1); return; }
	else if (m == 18) { // (gold stars, near and far)
		k *= .75 + .5 * n(q * 1.3); vec2 g = q * 3.4, i = floor(g), f = fract(g) - .5 - (vec2(h(i + 3.), h(i + 9.)) - .5) * .5; float r = h(i), s = abs(f.x) + abs(f.y) + 3.5 * min(abs(f.x), abs(f.y)); float a = smoothstep(.05, 0., s - .1 - .26 * r) * step(.45, r); k = mix(k, vec3(1., .72, .25), a * far); gl = .2 + a; }
	else if (m == 19) { // (wallpaper: leaves in rows, paler)
		vec2 g = q * vec2(1.7, 1.25), f; g.x += .5 * mod(floor(g.y), 2.); f = fract(g) - .5; f.x = abs(f.x); float a = smoothstep(.03, 0., length(f * vec2(1.5, 1.)) - .3 - .07 * cos(6. * atan(f.x, f.y))), b = smoothstep(.02, 0., abs(length(f * vec2(1.7, 1.)) - .17 - .03 * cos(8. * atan(f.x, f.y))) - .018); k *= 1. + far * (.42 * a - .5 * b) + .05 * sin(q.x * 160.) * far; }
	else if (m == 20) { // (six-sided tiles)
		vec2 g = q * 3.6, s = vec2(1., 1.732), a = mod(g, s) - s * .5, b = mod(g - s * .5, s) - s * .5, e = dot(a, a) < dot(b, b) ? a : b, i = g - e, w = abs(e); float d = .5 - max(w.x, dot(w, s * .5)), r = h(floor(i * 2. + .5)); k *= (.62 + .6 * r) * (1. - .55 * far * smoothstep(.05, .02, d)); gl = .3; }
	else if (m == 21) { vec2 b = q * vec2(4.4, 13.); b.x += .5 * mod(floor(b.y), 2.); k = mix(k * (.72 + .5 * h(floor(b))) * (.85 + .3 * n(q * 30.)), vec3(.52, .48, .42), far * line(fract(b), vec2(.03, .09))); }
	else if (m == 22) { vec2 b = floor(q * 4.); k *= mod(b.x + b.y, 2.) < .5 ? mix(.65, .3, far) : 1.; gl = .25; }
	else if (m == 0) k *= .93 + .1 * n(q * 14.) * far;
	vec3 w = lamp - p; float a = dot(w, w);
	vec3 l = (amb * (.72 + .28 * N.y) + sunC * max(dot(N, sun), 0.) * .9) * (1. - .93 * dk) + vec3(1., .78, .5) * max(dot(N, w) / sqrt(a), 0.) * mix(2.2 / (1. + a * .1), (1.5 + .12 * sin(o.x * 9.) * sin(o.x * 5.3)) / (1. + a * .55), dk);
	if (!flatt) l *= .68 + .32 * smoothstep(0., .8, p.y);
	if (m == 10) { gl = 1.; l *= .75; }
	if (gl > 0.) { vec3 r = reflect(v, N); l += gl * (pow(max(dot(r, normalize(w)), 0.), 24.) * (2. - 1.85 * dk) + .5 * smoothstep(-.1, .9, r.y) * sky1 * (1. - .9 * dk) + .3 * (1. - dk) * pow(max(dot(r, sun), 0.), 30.) * sunC); }
	k = mix(sky1 * (1. - .93 * dk), k * l * o.w, exp(-max(L - 6., 0.) * o.z));
	O = vec4(sqrt(k * 1.12 / (1. + .5 * k)), 1);
}`;
	const VT = `#version 300 es
layout(location=0) in vec3 a; layout(location=1) in vec2 b; uniform mat4 V; out vec2 u; void main() { u = b; gl_Position = V * vec4(a, 1); }`;
	const FT = `#version 300 es
precision mediump float; in vec2 u; uniform sampler2D T; uniform float l; out vec4 O; void main() { O = vec4(texture(T, u).rgb * l, 1); }`;

	// ---- Building: triangles into one buffer (kept and used again), through the transform T (at) ----
	let F = new Float32Array(1 << 18), U = new Uint32Array(F.buffer), N = 0;
	let T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; // (columns x, y, z, then where)
	const put = (x, y, z, k) => {
		if (N + 4 > F.length) { const f = new Float32Array(F.length * 2); f.set(F); F = f; U = new Uint32Array(F.buffer) }
		F[N] = T[0] * x + T[3] * y + T[6] * z + T[9]; F[N + 1] = T[1] * x + T[4] * y + T[7] * z + T[10]; F[N + 2] = T[2] * x + T[5] * y + T[8] * z + T[11];
		U[N + 3] = k; N += 4;
	};
	const ink = (c, m = PLAIN) => (c >> 16 & 255 | c & 0xff00 | (c & 255) << 16 | (c & COATED ? COAT : m) << 24) >>> 0;
	const tri = (a, b, c, k) => { put(...a, k); put(...b, k); put(...c, k) };
	const quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k) };
	// Moved, turned (about y, then x, then z) and scaled, for what fn draws
	function at(x, y, z, ry, s, fn, rx = 0, rz = 0) {
		const O = T, cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
		const R = [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz, -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz, sy * cx, -sx, cy * cx].map(v => v * s);
		const mul = (a, b, c) => [0, 1, 2].map(i => O[i] * a + O[3 + i] * b + O[6 + i] * c), w = mul(x, y, z);
		T = [...mul(R[0], R[1], R[2]), ...mul(R[3], R[4], R[5]), ...mul(R[6], R[7], R[8]), O[9] + w[0], O[10] + w[1], O[11] + w[2]];
		fn(); T = O;
	}
	// A box (its middle at x z, standing on y), a cylinder or cone (r at its foot, r2 at its top), a ball
	function box(x, y, z, w, h, d, c, m) {
		const k = ink(c, m), a = x - w / 2, b = x + w / 2, e = y + h, f = z - d / 2, g = z + d / 2;
		quad([a, y, g], [b, y, g], [b, e, g], [a, e, g], k); quad([a, y, f], [b, y, f], [b, e, f], [a, e, f], k);
		quad([a, y, f], [a, y, g], [a, e, g], [a, e, f], k); quad([b, y, f], [b, y, g], [b, e, g], [b, e, f], k);
		quad([a, e, f], [b, e, f], [b, e, g], [a, e, g], k); quad([a, y, f], [b, y, f], [b, y, g], [a, y, g], k);
	}
	// (its foot left out where it can't be seen: standing on the ground)
	let open_ = false; // (rods with no ends: they're inside something)
	let coarse = false; // (far off: six sides will do)
	const sized = r => { if (coarse) return 6; const w = r * Math.hypot(T[0], T[1], T[2]); return w < .045 ? 5 : w < .13 ? 6 : w < 1.5 ? 8 : 10 }; // (how many sides something this big wants)
	function cyl(x, y, z, r, r2, h, c, m, n = Math.min(10, sized(Math.max(r, r2)) + 2), open) {
		const k = ink(c, m), at_ = (i, r, y) => { const a = i * 2 * Math.PI / n; return [x + r * Math.cos(a), y, z + r * Math.sin(a)] };
		for (let i = 0; i < n && h; i++) { const p = at_(i, r, y), s = at_(i + 1, r2, y + h); if (r) tri(p, at_(i + 1, r, y), s, k); if (r2) tri(p, s, at_(i, r2, y + h), k) }
		const cap = (r, y) => { for (let i = 1; i < n - 1; i++) tri(at_(0, r, y), at_(i, r, y), at_(i + 1, r, y), k) };
		if (r2 && !open) cap(r2, y + h);
		if (r && h && (T[4] < .99 * Math.hypot(T[3], T[4], T[5]) || T[1] * x + T[4] * y + T[7] * z + T[10] > .03)) cap(r, y);
	}
	// (each row of points turned half a step from the last)
	function ball(x, y, z, r, c, m, ry = r, rz = r, n = sized(Math.max(r, ry, rz))) {
		const k = ink(c, m), h = Math.max(3, n >> 1), P = (i, j) => { const a = h < 4 ? [0, 1.107, 2.034, Math.PI][i] : i * Math.PI / h, b = (j + i / 2) * 2 * Math.PI / n; return [x + r * Math.sin(a) * Math.cos(b), y + ry * Math.cos(a), z + rz * Math.sin(a) * Math.sin(b)] };
		for (let i = 0; i < h; i++) for (let j = 0; j < n; j++) { if (i) tri(P(i, j), P(i, j + 1), P(i + 1, j), k); if (i < h - 1) tri(P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), k) }
	}
	// A rod from one place to another; along several: rods, one tube, bent where they meet (thinner or thicker along it:
	// r to r2, or r a list; c too). A ring, standing (part of one: from a to z, in turns)
	const rod = (a, b, r, c, m, r2 = r, n) => rods([a, b], r, c, m, r2, n);
	function rods(ps, r, c, m, r2 = r, n) {
		const L = ps.length - 1, R = i => r.map ? r[i] : r + (r2 - r) * i / L, K = i => ink(c.map ? c[i] : c, m), O = [0, 1, 2], shut = L > 2 && Math.hypot(...O.map(i => ps[0][i] - ps[L][i])) < 1e-6;
		const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l) }, sub = (a, b) => O.map(i => a[i] - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
		n ||= Math.min(7, sized(Math.max(R(0), R(L))));
		const seg = ps.slice(1).map((p, i) => unit(sub(p, ps[i])));
		// (a ring of points at each, an odd one downwards, so both sides are alike: square to halfway between the ways in and out, u carried along so it doesn't twist)
		let u = unit(X(seg[0], Math.abs(seg[0][1]) > .9 ? [1, 0, 0] : [0, 1, 0]));
		const rs = ps.map((p, i) => {
			const d = i && i < L ? unit(O.map(k => seg[i - 1][k] + seg[i][k])) : shut ? unit(O.map(k => seg[0][k] + seg[L - 1][k])) : seg[i ? L - 1 : 0];
			u = unit(sub(u, d.map(x => x * dot(u, d))));
			const v = X(d, u), q = i && i < L || shut ? Math.min(1.6, 1 / Math.max(.3, dot(d, seg[i < L ? i : 0]))) : 1, o = X(d, i && i < L ? X(seg[i - 1], seg[i]) : d), ol = Math.hypot(...o);
			return Array.from({length: n}, (_, j) => { const t = (j + n % 2 * n / 4) * 2 * Math.PI / n, w = O.map(k => (u[k] * Math.cos(t) + v[k] * Math.sin(t)) * R(i)), e = ol > 1e-4 ? dot(w, o) / ol / ol * (q - 1) : 0; return O.map(k => p[k] + w[k] + o[k] * e) }); // (wider on the bend's plane, so it's as thick there)
		});
		if (shut) rs[L] = rs[0];
		for (let i = 0; i < L; i++) for (let j = 0; j < n; j++) { const k = K(i), g = (j + 1) % n; if (R(i) > .002) tri(rs[i][j], rs[i][g], rs[i + 1][g], k); if (R(i + 1) > .002) tri(rs[i][j], rs[i + 1][g], rs[i + 1][j], k) }
		if (!shut && !open_) for (const i of [0, L]) if (R(i) > .012) for (let j = 1; j < n - 1; j++) tri(rs[i][0], rs[i][j], rs[i][j + 1], K(Math.min(i, L - 1)));
	}
	const ring = (x, y, z, R, r, c, m, a = 0, e = 1, n = 16) => rods(Array.from({length: n + 1}, (_, i) => { const t = (a + (e - a) * i / n) * 2 * Math.PI; return [x + R * Math.cos(t), y + R * Math.sin(t), z] }), r, c, m);
	// A flat shape cut out (points about its middle), d thick
	function cut(ps, z, d, c, m) {
		const k = ink(c, m), o = [0, 1].map(i => ps.reduce((s, p) => s + p[i], 0) / ps.length);
		ps.forEach((p, i) => { const q = ps[(i + 1) % ps.length]; for (const e of [z, z + d]) tri([...o, e], [...p, e], [...q, e], k); quad([...p, z], [...q, z], [...q, z + d], [...p, z + d], k) });
	}
	const around = (n, r, fn, a = 0) => { for (let i = 0; i < n; i++) { const t = a + i * 2 * Math.PI / n; fn(r * Math.cos(t), r * Math.sin(t), t, i) } };

	// A band lying flat, round something
	const ring_ = (y, r, c, m = GOLD, h = .06) => cyl(0, y, 0, r, r, h, c, m, 12);

	// ---- Things: each about a metre, standing at 0 ----
	const WOOD = 0x8a5a33, DARK = 0x4b3020, AU = 0xf0b840, AG = 0xc9d0d8, STONE = 0xa39c92, CLAY = 0xb8683c, LEAF = 0x4f8a3a, FLAME = 0xffa030, PAPER = 0xf0dfb6, RED = 0xb32a2a, WHITE = 0xf4f0e8, IRON = 0x5a5f68, SEA = 0x2a7fa8, PURPLE = 0x6d3a9c;
	const prop = (h, z = 0, x = 0) => { cyl(x, 0, z, .14, .1, .04, DARK, PLANK, 8); rod([x, .03, z], [x, h, z], .02, DARK, PLANK) }; // (what a thing's held up on)
	const fire = (s = 1, y = 0) => { cyl(0, y, 0, .2 * s, 0, .75 * s, 0xff7a18, FIRE, 6); cyl(.09 * s, y, .06 * s, .13 * s, 0, .5 * s, 0xffc040, FIRE, 5); cyl(-.1 * s, y, .04 * s, .12 * s, 0, .55 * s, 0xff5010, FIRE, 5) };
	const roll = (y = .5) => { box(0, y - .3, 0, .5, .6, .02, PAPER); for (const s of [-1, 1]) { rod([-.32, y + .3 * s, .02], [.32, y + .3 * s, .02], .06, PAPER); rod([-.4, y + .3 * s, .02], [.4, y + .3 * s, .02], .025, WOOD) } for (let i = 0; i < 6; i++) box(0, y - .2 + i * .07, .015, .38, .015, .01, 0x5a4632) };
	const tree = (h = 1, leaf = LEAF, fruit) => { rods([[0, 0, 0], [.04, h * .3, 0], [-.02, h * .6, .02]], .07 * h, DARK, PLANK, .05 * h); around(4, .2 * h, (x, z, t, i) => ball(x, h * (.62 + .1 * (i % 2)), z, .24 * h, leaf, SOFT)); ball(0, h * .88, 0, .25 * h, leaf, SOFT); if (fruit) around(7, .36 * h, (x, z, t, i) => ball(x, h * (.55 + .07 * (i % 4)), z, .045 * h, fruit, PLAIN, undefined, undefined, 5)) };
	const palm = (h = 2.6) => { rods([[0, 0, 0], [.1, h * .4, 0], [.05, h * .75, 0], [.2, h, 0]], .11, 0x8f6a42, PLANK, .07); around(8, 1, (x, z) => { const k = [[.2, h, 0], [.2 + x * .5, h + .15, z * .5], [.2 + x * .95, h - .3, z * .95]]; rods(k, .07, 0x5c8f3c, SOFT, .02) }) };
	const star = (c = AU, m = GLOW, r = .4, n = 5) => cut(Array.from({length: n * 2}, (_, i) => { const a = i * Math.PI / n + Math.PI / 2, q = i % 2 ? r * .42 : r; return [q * Math.cos(a), q * Math.sin(a)] }), -.04, .08, c, m);
	const heart = c => cut(Array.from({length: 24}, (_, i) => { const t = i * Math.PI / 12; return [.026 * 16 * Math.sin(t) ** 3, .026 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))] }), -.08, .16, c);
	const crown = (c = AU, gem = RED) => { cyl(0, 0, 0, .32, .34, .16, c, GOLD, 16, true); around(8, .33, (x, z, t, i) => { cyl(x, .14, z, .07, 0, .26, c, GOLD, 4); ball(x * 1.03, .08, z * 1.03, .035, i % 2 ? gem : 0x3a6ad0, GOLD) }) };
	// Something to hold water, open at the top: what's in it, up to `full` of its height (well below the rim)
	const filled = (y, r, r2, h, c, m, inside, n = 14, full = .8, im = STILL) => { cyl(0, y, 0, r, r2, h, c, m, n, true); const q = (r + (r2 - r) * full) * .98; cyl(0, y + h * full, 0, q, q, 0, inside, im, n) };
	const jar = (c = CLAY, s = 1, w = 0) => at(0, 0, 0, 0, s, () => { cyl(0, 0, 0, .13, .27, .3, c, PLAIN, 12); cyl(0, .3, 0, .27, .12, .28, c, PLAIN, 12); w ? filled(.58, .12, .16, .1, c, PLAIN, w, 12, .5) : filled(.58, .12, .16, .1, c, PLAIN, 0x2a1c12, 12, .3, PLAIN); for (const d of [-1, 1]) ring(d * .19, .5, 0, .1, .025, c, PLAIN, 0, 1, 8) });
	const jars = w => { jar(CLAY, .9, w); at(.4, 0, .12, 1, .7, () => jar(0xa85a34, 1, w)); at(-.38, 0, .15, 2, .6, () => jar(0xc98a5a, 1, w)) };
	const cloud = (c = 0xdfe4ec) => { for (const [x, y, z, r] of [[-.3, .5, 0, .22], [0, .58, .05, .3], [.3, .5, 0, .23], [.08, .44, .15, .22], [-.12, .44, -.14, .22]]) ball(x, y, z, r, c) };
	// The beasts: [colour, height at the shoulder, half its length, how deep in the chest, neck: up, forward, how thick (of
	// its chest); head: how long, how thick; its muzzle's colour, its feet's; ears: how long, how far out, how far up]
	const BEASTS = {
		camel: [0xc79a5c, .8, .34, .17, .34, .26, .6, .27, .08, 0xe0c08a, 0x5a4028, .07, .4, .8], leopard: [0xdca44a, .56, .37, .145, .08, .16, .72, .16, .092, 0xf4e2c0, 0xdca44a, .055, .6, .85], unicorn: [0xf6f2f8, .82, .4, .165, .38, .24, .62, .3, .085, 0xf0d8e0, 0xc8a850, .1, .3, 1], behemoth: [0x6c7078, .76, .52, .3, 0, .2, .85, .3, .16, 0x8a8c92, 0x3a3a40, .08, .9, .3],
		bear: [0x5e4030, .56, .38, .2, .06, .15, .72, .2, .11, 0xa8876a, 0x241a14, .06, .45, .7], lamb: [0xf0ebe0, .46, .24, .15, .1, .1, .5, .17, .062, 0xd9c9b4, 0x4a4038, .1, .9, -.25], ram: [0xe3d6bc, .56, .3, .18, .1, .13, .55, .21, .078, 0xb9a486, 0x4a4038, .08, .9, -.3],
		goat: [0x8d6a4c, .56, .29, .14, .2, .14, .5, .2, .062, 0xd8c6a8, 0x2c241e, .12, .95, -.1], donkey: [0x8b8582, .68, .34, .155, .25, .19, .58, .27, .08, 0xe8e2d8, 0x2c2826, .23, .3, 1],
		horse: [0x9a5a32, .82, .4, .17, .38, .24, .62, .31, .085, 0x4a2c1c, 0x1e1a18, .1, .3, 1], calf: [AU, .58, .32, .17, .13, .17, .62, .21, .085, 0xffd060, 0xd89a28, .11, 1, .05],
		lion: [0xc98f3e, .6, .37, .165, .1, .17, .7, .17, .1, 0xe8cfa0, 0xc98f3e, .06, .6, .8], deer: [0xa8703f, .72, .3, .13, .3, .15, .45, .2, .058, 0x5a3a24, 0x2a1c14, .13, .9, .55], ox: [0x5b4335, .74, .43, .225, .07, .22, .7, .27, .115, 0xc9b49a, 0x241a14, .13, 1, -.05]};
	// (200 to 300 triangles each)
	// (o, a pet's: {p: its own numbers, cs: its colours, step: how far its feet are forward, more: what's added to it})
	function beast(kind, o_ = {}) {
		const [c0, h, l, r, up, fw, nk, hl, hr, muz, foot, el_, ex, ey] = o_.p || BEASTS[kind], [c, c2, c3, c4] = o_.cs || [c0, c0, c0, c0], g_ = o_.step || 0, like = {camel: 'donkey', leopard: 'lion', unicorn: 'horse', behemoth: 'bear'}[kind] || kind, is = (...k) => k.includes(like), m = is('calf') ? GOLD : PLAIN, mane = o_.mane ?? (kind === 'unicorn' ? 0xc9a8e0 : 0x2a1a12), y = h - r, paw = is('lion', 'bear'); open_ = true;
		// Its body, from the rump to the breast (wool: in lumps); its neck; its head, from the back of it to the muzzle
		const hump = is('ox', 'bear') ? .06 : 0, tuck = is('lion', 'deer', 'goat', 'horse') ? .02 : 0;
		if (is('lamb', 'ram')) for (const [u, v, q] of [[-.62, .08, 1.12], [.02, .18, 1.2], [.6, .1, 1.1]]) ball(0, y + v * r, u * l, q * r, [c4, c2, c][u < 0 ? 0 : u < .5 ? 1 : 2], SOFT, undefined, undefined, 6);
		else rods([[0, y + r * .1, -l], [0, y + r * .08, -l * .82], [0, y + tuck, -l * .1], [0, y + hump * .5, l * .55], [0, y - r * .02, l * .95]], [0, r * .9, r * (is('lion', 'deer') ? .82 : 1), r * 1.06 + hump * .4, r * .3], [c, c, c2, c], m, 0, 6);
		const ny = y + r * .25 + up, nz = l * .8 + fw, dn = is('horse', 'donkey', 'deer') ? .62 : is('ox', 'calf') ? .5 : .42, H = t => [0, ny - hl * t * dn, nz + hl * t * .8];
		rods([[0, y - r * .1, l * .6], [0, y + r * .3 + up * .45, l * .75 + fw * .45], H(.05)], [r * (nk + .12), r * nk, hr * .95], c, m, 0, 5);
		rods([H(-.12), H(.14), H(.74), H(.93), H(.97)], [hr * .6, hr * 1.05, hr * .72, hr * .64, 0], [c3, c3, muz, is('lion', 'lamb', 'ram', 'deer') ? 0x2a1a14 : muz], m, 0, 5);
		for (const a of [-1, 1]) {
			const e = H(.34), ez = hr * .16, X = z => a * hr * (.84 - z), Y = e[1] + hr * .3; quad([X(0), Y - ez, e[2] - ez], [X(.1), Y + ez, e[2] - ez], [X(.17), Y + ez, e[2] + ez], [X(.07), Y - ez, e[2] + ez], ink(0x1c120a));
			// Legs: the fore ones straight; the hind ones bent back at the hock; hooves, or paws
			const x = r * .55, k = r * (is('bear') ? .4 : is('lion', 'ox') ? .32 : .22), f = l * .68, b = -l * .74, bz = b - l * .06, cs = [c, c2, foot, foot], st = g_ * a, end = paw ? [1, 1] : [.85, 1.25];
			rods([[a * x * .9, y - r * .1, f], [a * x, h * .4, f - .01 + st * .4], [a * x, .07, f + st], [a * x, 0, f + st]], [r * .42, k, k * end[0], k * end[1]], cs, m, 0, 4);
			rods([[a * x * .8, y, b], [a * x, h * .5, b + l * .13], [a * x, h * .3, b - l * .16 - st * .5], [a * x, .07, bz - st], [a * x, 0, bz - st]], [r * .62, r * .42, k * .95, k * end[0], k * end[1]], [c, ...cs], m, 0, 4);
			if (paw) for (const z of [f + st, bz - st]) box(a * x, 0, z + .025, .095, .05, .15, c);
			// Ears: out, or up
			const o = H(-.02), t = [a * (hr * .7 + el_ * ex), o[1] + hr * .55 + el_ * ey, o[2] - (is('horse', 'donkey') ? .01 : .03)];
			rods([[a * hr * .55, o[1] + hr * .45, o[2]], [(a * hr * .55 + t[0]) / 2, (o[1] + hr * .5 + t[1]) / 2 + .008, o[2] - .005], t], [hr * .2, hr * (paw ? .5 : .38), 0], c, m, 0, 3);
			// Horns
			const horn = (ps, r, c = 0xd8c8a4) => rods(ps.map(([x, y, z]) => [a * x, o[1] + y, o[2] + z]), r, c, m, 0, 3);
			if (is('ram')) horn(Array.from({length: 6}, (_, i) => { const t = 1.9 - i * 1.1, q = .105 - i * .008; return [.05 + i * .016, q * Math.sin(t), q * Math.cos(t) - .045] }), .042, 0x8a7350);
			if (is('goat')) horn([[.025, .05, 0], [.045, .17, -.05], [.075, .21, -.18]], .024, 0x4a4038);
			if (is('calf')) horn([[.05, .06, 0], [.09, .1, .01], [.1, .15, .03]], .024, AU);
			if (is('ox')) horn([[.07, .07, 0], [.2, .11, .01], [.26, .27, .05]], .04);
			if (is('deer')) { horn([[.02, .05, 0], [.07, .17, -.06], [.14, .32, -.06], [.1, .47, .03]], .016, 0x7a5636); for (const p of [[[.05, .14, -.04], [.05, .22, .06]], [[.12, .27, -.07], [.13, .36, .06]], [[.14, .33, -.05], [.21, .42, -.07]]]) horn(p, .011, 0x7a5636) }
		}
		// Tails, manes and beards
		const T0 = [0, y + r * .5, -l * .96], tail = (ps, r, c_ = c4) => rods([T0, ...ps.map(([y, z]) => [0, T0[1] + y, T0[2] + z])], r, c_, m, 0, 3);
		if (is('horse')) tail([[.02, -.07], [-.14, -.13], [-.4, -.12]], [.03, .05, .06, 0], mane);
		else if (is('lamb', 'ram')) tail([[-.02, -.05], [-.13, -.06]], [.05, .045, 0]);
		else if (is('goat', 'deer', 'bear')) tail([[.05, -.08]], [.045, 0], is('deer') ? WHITE : c);
		else { const d = m ? c : paw ? 0x6b3d18 : 0x2a201a; tail(paw ? [[-.12, -.1], [-.29, -.2], [-.32, -.26], [-.35, -.33]] : [[-.03, -.05], [-.3, -.05], [-.36, -.05], [-.44, -.05]], [.024, .02, .018, .036, 0], [c4, c4, d, d]) }
		if (is('horse', 'donkey')) {
			const w = is('horse'), dk = w ? mane : 0x4a4442, C = t => [0, y + r * .7 + (H(-.1)[1] + hr * .7 - y - r * .7) * t - .03 * Math.sin(t * Math.PI), l * .5 + (H(-.1)[2] - l * .5) * t - .01 * Math.sin(t * Math.PI)];
			rods([0, .5, 1.05].map(C), w ? [.03, .07, .02] : [.03, .05, .01], dk, SOFT, 0, 4); if (w) rods([H(-.1), H(.3)].map(([x, y, z]) => [0, y + hr * .85, z + .01]), .03, dk, SOFT, 0, 3);
		}
		if (is('goat')) rods([H(.75), [0, H(.75)[1] - .13, H(.75)[2] - .005]].map(([x, y, z]) => [x, y - .03, z]), .03, 0xe0d2b8, SOFT, 0, 3);
		if (is('ox')) rods([[0, y + r * .1, l * .98], [0, y - r * .55, l * .95], [0, y - r * .75, l * .5]], [.05, .06, .01], c, m, 0, 3);
		// (a lion's: a ruff of points, long and short, round its face, and down its breast)
		if (kind === 'lion') {
			const e = H(0), p = i => { const t = i * Math.PI / 8, q = hr * (i % 2 ? 1.75 : 2.35); return [q * Math.sin(t), e[1] - .02 + q * 1.05 * Math.cos(t), e[2] - (i % 2 ? .02 : .06)] };
			for (let i = 0; i < 16; i++) { tri([0, e[1], e[2] + .07], p(i), p(i + 1), ink(i & 2 ? 0x6b3d18 : 0x7f4a1e, SOFT)); tri([0, e[1] - .02, e[2] - .2], p(i), p(i + 1), ink(0x5a3214, SOFT)) }
			ball(0, y + r * .1, l * .92, r * .8, 0x6b3d18, SOFT, r * 1.1, r * .6, 5);
		}
		open_ = false;
		o_.more?.({y, l, r, hr, head: [0, H(0)[1] + hr * .75, H(0)[2]], face: H(.3), neck: [0, y + r * .4 + up * .4, l * .8 + fw * .4], rump: T0, mouth: H(.95), feet: [-1, 1].flatMap(a => [l * .68 + g_ * a, -l * .74 - l * .06 - g_ * a].map(z => [a * r * .55, z + (paw ? .1 : .03)]))});
	}
	// A horse of a colour (its mane's), and what's on it: a rider (robe; crown, bow; the horse's cloth), or only its bridle
	const HORSE = (c, mane, foot, o = {}) => beast('horse', {mane, p: BEASTS.horse.map((v, i) => i ? i === 9 ? dim(c, .86) : i === 10 ? foot : v : c), more: A => {
		const top = A.y + A.r, H = t => [0, 1, 2].map(k => A.face[k] + (A.mouth[k] - A.face[k]) * (t - .3) / .65), off = (q, x, n) => [q[0] + x, q[1] + n * .79, q[2] + n * .61], strap = o.strap ?? 0x4a2c18;
		const loop = (t, w) => rods(Array.from({length: 7}, (_, i) => off(H(t), w * Math.cos(i * Math.PI / 3), w * Math.sin(i * Math.PI / 3))), .011, strap, PLAIN, .011, 3); loop(.64, A.hr * .86); loop(.12, A.hr * 1.12);
		for (const e of [-1, 1]) { const m = off(H(.86), e * A.hr * .72, -.01), k = o.rider ? [e * .05, top + .13, .14] : [e * A.r * .5, top + .02, .1]; rod(off(H(.12), e * A.hr * 1.05, 0), m, .01, strap, PLAIN, .01, 3); ball(...m, .026, o.bit ?? AG, GOLD, undefined, undefined, 5); rods([m, [e * .13, top + .1, A.neck[2] + .02], k], .009, strap, PLAIN, .009, 3) }
		if (o.bit) rod(off(H(.86), -A.hr, -.01), off(H(.86), A.hr, -.01), .014, o.bit, GOLD);
		if (o.cloth) { box(0, top - .012, -.06, A.r * 1.5, .026, .36, o.cloth, CLOTH); for (const e of [-1, 1]) { box(e * A.r * 1.02, top - .22, -.06, .02, .2, .36, o.cloth, CLOTH); box(e * A.r * 1.02, top - .24, -.06, .026, .03, .37, AU, GOLD) } }
		if (!o.rider) return;
		const z = -.06, skin = 0xb07a52; cyl(0, top, z, .115, .08, .3, o.rider, CLOTH, 7); ball(0, top + .385, z, .068, skin, PLAIN, .08, undefined, 6); ball(0, top + .4, z - .018, .074, 0x33221a, SOFT, .078, undefined, 6);
		for (const e of [-1, 1]) { rods([[e * .05, top + .02, z], [e * A.r * 1.12, top - .06, z + .12], [e * A.r * 1.18, top - .3, z + .06]], [.06, .055, .035], o.rider, CLOTH, 0, 4); box(e * A.r * 1.18, top - .34, z + .09, .05, .04, .12, DARK); if (!(o.bow && e > 0)) rods([[e * .08, top + .27, z], [e * .15, top + .14, z + .05], [e * .05, top + .13, z + .2]], [.035, .03, .022], o.rider, CLOTH, 0, 4) }
		if (o.cape) cut([[-.09, 0], [.09, 0], [.19, -.42], [-.19, -.42]].map(([x, y]) => [x, y + top + .3]), z - .13, .03, o.cape, CLOTH);
		if (o.bow) { rods([[.08, top + .27, z], [.2, top + .27, z + .1], [.3, top + .3, z + .16]], [.035, .03, .02], o.rider, CLOTH, 0, 4); at(.3, top + .3, z + .17, .5, 1, () => { rods([[0, -.26, -.06], [0, -.14, .03], [0, 0, .05], [0, .14, .03], [0, .26, -.06]], .013, WOOD, PLANK, .013, 4); rod([0, -.26, -.06], [0, .26, -.06], .004, WHITE, GLOW, .004, 3) }) }
		if (o.crown) { cyl(0, top + .435, z, .074, .08, .035, AU, GOLD, 8, true); around(6, .076, (x, w) => cyl(x, top + .465, z + w, .022, 0, .055, AU, GOLD, 3)) }
	}});
	const boat = (sail = true) => { for (const [y, w, l] of [[.0, .2, .7], [.1, .32, .95], [.2, .4, 1.1]]) box(0, y, 0, l, .11, w, WOOD, PLANK); for (const s of [-1, 1]) at(s * .55, .1, 0, 0, 1, () => cut([[0, 0], [s * .18, .32], [0, .22]], -.05, .1, WOOD)); if (sail) { rod([0, .3, 0], [0, 1.25, 0], .025, DARK); cut([[.04, .42], [.5, .5], [.04, 1.2]], 0, .02, WHITE); cut([[-.04, .42], [-.38, .5], [-.04, 1.1]], 0, .02, WHITE) } };
	const waves = () => { cyl(0, 0, 0, .5, .5, .06, SEA, WATER, 16) };
	const sword = () => { rod([0, .28, 0], [0, 1.05, 0], .045, AG, GOLD, .008); rod([-.18, .28, 0], [.18, .28, 0], .03, AU, GOLD); rod([0, .08, 0], [0, .28, 0], .03, DARK); ball(0, .06, 0, .05, AU, GOLD) };
	const lampOil = () => { ball(0, .12, 0, .22, CLAY, PLAIN, .1, .16); rod([.15, .12, 0], [.32, .18, 0], .05, CLAY); at(.33, .18, 0, 0, .3, () => fire()); ring(-.24, .14, 0, .08, .02, CLAY) };
	const chain = (cut_) => { for (let i = 0; i < 6; i++) if (!(cut_ && i === 3)) at(-.45 + i * .18 + (cut_ && i > 3 ? .1 : 0), .115, .06 * Math.sin(i * 1.4), 0, 1, () => ring(0, 0, 0, .1, .028, IRON, GOLD, 0, 1, 8), i % 2 ? 1.5 : 0) };
	const city = (gold) => { const c = gold ? AU : 0xd8c39a, m = gold ? GOLD : BLOCK; around(8, .42, (x, z, t, i) => { cyl(x, 0, z, .08, .08, .42, c, m, 6); cyl(x, .42, z, .1, 0, .16, gold ? 0x7fd0d8 : CLAY, PLAIN, 6) }); cyl(0, 0, 0, .42, .42, .26, c, m, 8); for (const [x, z, h] of [[0, 0, .7], [.18, .12, .45], [-.18, .1, .5], [.05, -.22, .52]]) { box(x, .2, z, .16, h, .16, gold ? 0xffdf90 : 0xe6d6b4, m); box(x, .2 + h * .7, z, .17, .05, .06, 0xffe9a0, GLOW) } };
	const temple = () => { box(0, 0, 0, 1, .1, .8, WHITE, MARBLE); box(0, .1, 0, .84, .06, .66, WHITE, MARBLE); for (let i = 0; i < 4; i++) for (const z of [-.26, .26]) cyl(-.33 + i * .22, .16, z, .045, .04, .45, AU, GOLD, 8); box(0, .16, 0, .5, .45, .3, WHITE, MARBLE); box(0, .61, 0, .86, .08, .66, WHITE, MARBLE); cut([[-.43, .69], [.43, .69], [0, .92]], -.33, .66, AU, GOLD) };
	const stones = (n = 12, c = STONE) => { for (let i = 0; i < n; i++) { const l = i < n * .5 ? 0 : i < n * .85 ? 1 : 2, a = i * 2.4, r = [.32, .18, .03][l]; ball(r * Math.cos(a), .11 + l * .165, r * Math.sin(a), .17, c, SOFT, .12, .14, 5) } };
	const letter = () => { prop(.3, -.03); at(0, .25, 0, 0, 1, () => { box(0, 0, 0, .6, .42, .03, PAPER); cut([[-.3, .42], [.3, .42], [0, .16]], .016, .012, 0xdcc894); ball(0, .17, .035, .055, RED, PLAIN, .055, .02) }, -.25); cyl(.4, 0, .1, .07, .05, .1, 0x26303c, GOLD, 8); rod([.4, .06, .1], [.52, .55, -.05], .012, WHITE, PLAIN, .035) };
	const throne = () => { box(0, 0, 0, .9, .1, .9, WHITE, MARBLE); box(0, .1, 0, .62, .32, .55, AU, GOLD); box(0, .42, .03, .5, .05, .45, PURPLE); box(0, .42, -.25, .62, .7, .08, AU, GOLD); box(0, .5, -.2, .46, .5, .03, PURPLE); for (const s of [-1, 1]) { box(s * .28, .42, .02, .07, .2, .48, AU, GOLD); ball(s * .28, 1.16, -.25, .07, AU, GOLD) } };
	const cross = () => { rod([0, 0, 0], [0, 1.25, 0], .055, DARK, PLANK, .055, 4); rod([-.38, .88, 0], [.38, .88, 0], .05, DARK, PLANK, .05, 4); stones(5) };
	const bread = () => { for (const [x, z] of [[-.2, 0], [.12, .12], [.08, -.18]]) ball(x, .1, z, .2, 0xc98d4a, SOFT, .1); ball(-.03, .24, 0, .19, 0xd39a55, SOFT, .09) };
	const fish = (c = 0x6f9fb8, s = 1) => at(0, 0, 0, 0, s, () => { ball(0, .3, 0, .42, c, PLAIN, .2, .13, 10); cut([[.35, .3], [.62, .5], [.56, .3], [.62, .1]], -.02, .04, c); cut([[-.08, .46], [.12, .62], [.16, .46]], -.015, .03, c); for (const z of [-1, 1]) ball(-.27, .36, z * .09, .03, 0x111111) });
	// (wings up and spread, each feather by itself at the tips; an eagle: a pale head, a hooked beak)
	const bird = (c0 = WHITE, o_ = {}) => {
		const eagle = c0 !== WHITE, [c, d, c3, c4] = o_.cs ? [o_.cs[0], o_.cs[1] === o_.cs[0] ? dim(o_.cs[0], .72) : o_.cs[1], o_.cs[2], o_.cs[3]] : [c0, eagle ? 0x4a321e : 0xdfe3ea, eagle ? 0xe8dcc4 : c0, 0], hr = o_.hr || 1, fl = o_.flap == null ? 1 : o_.flap;
		rods([[0, .47, -.22], [0, .49, -.1], [0, .52, .06], [0, .585, .16], [0, .63, .2]], [.03, .095, .12, .075, .06], c, PLAIN, 0, 6);
		ball(0, .645, .225, .07 * hr, c3, PLAIN, undefined, .08 * hr, 5);
		eagle ? rods([[0, .65, .28], [0, .65, .335], [0, .61, .355]], .026, 0xe8b030, PLAIN, .003, 4) : rods([[0, .64, .285], [0, .625, .35]], .02, 0xc98a5a, PLAIN, .003, 4);
		for (const s of [-1, 1]) {
			ball(s * .055 * hr, .665, .255, .013 * hr, 0x111111, PLAIN, undefined, undefined, 3);
			const w = (ps, c, z = 0) => { const k = ink(c, PLAIN); for (let i = 1; i < ps.length - 1; i++) tri(...[0, i, i + 1].map(j => [s * ps[j][0], .56 + (ps[j][1] - .56) * fl + z, ps[j][2]]), k) };
			w([[.06, .56, .1], [.26, .74, .13], [.3, .76, -.06], [.07, .54, -.12]], c); w([[.26, .74, .13], [.46, .84, .04], [.42, .82, -.1], [.3, .76, -.07]], c);
			for (let i = 0; i < 6; i++) { const t = i / 5, a = [.46 - .15 * t, .84 - .075 * t, .04 - .11 * t], q = [.66 - .25 * t, .95 - .18 * t, .0 - .24 * t]; w([[a[0], a[1], a[2]], [q[0], q[1], q[2]], [q[0] - .045, q[1] - .02, q[2] - .03], [a[0] - .05, a[1] - .02, a[2] - .025]], d, -.004) }
			for (let i = 0; i < 4; i++) w([[.1 + i * .055, .57 + i * .05, -.06], [.09 + i * .065, .555 + i * .053, -.2 - .01 * i], [.045 + i * .06, .52 + i * .053, -.19], [.05 + i * .055, .53 + i * .05, -.06]], d, -.004);
			rods([[s * .04, .43, .02], [s * .045, .39, .03], [s * .05, .385, .07]], .012, 0xe0a030, PLAIN, .006, 3);
		}
		{ const k = ink(d, PLAIN); for (let i = -2; i < 3; i++) quad([i * .012 - .014, .465, -.18], [i * .012 + .014, .465, -.18], [i * .055 + .03, .45, -.4 + .012 * i * i], [i * .055 - .025, .45, -.4 + .012 * i * i], k) }
		o_.more?.({y: .5, l: .2, r: .11, hr: .07 * hr, head: [0, .645 + .06 * hr, .215], face: [0, .645, .25], neck: [0, .58, .16], rump: [0, .47, -.2], mouth: [0, .64, .34], feet: []});
	};
	const wheel = (y = .45, r = .42, c = WOOD, m = PLANK) => { ring(0, y, 0, r, .045, c, m); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; rod([-r * Math.cos(a), y - r * Math.sin(a), 0], [r * Math.cos(a), y + r * Math.sin(a), 0], .02, c, m) } ball(0, y, 0, .07, c, m) };
	const swirl = (c = 0x8b93a3) => { const p = Array.from({length: 44}, (_, i) => { const t = i * .5, r = .05 + i * .0095; return [r * Math.cos(t), .06 + i * .024, r * Math.sin(t)] }); rods(p, p.map((_, i) => i < 43 ? .05 + i * .0014 : .01), c, SOFT, 0, 6) };
	// A herald's trumpet: a long tube opening into its bell, a banner under it, on two forked posts
	const trumpet = () => {
		for (const [x, h] of [[-.34, .46], [.3, .68]]) { cyl(x, 0, 0, .1, .07, .05, DARK, PLANK, 8); rod([x, .04, 0], [x, h, 0], .022, DARK, PLANK); for (const s of [-1, 1]) rod([x, h, 0], [x, h + .08, s * .06], .016, DARK, PLANK) }
		at(0, .64, 0, 0, 1, () => {
const tube = [[-.72, .055], [-.68, .024], [-.6, .026], [.34, .034], [.46, .05], [.56, .08], [.63, .125], [.68, .185], [.695, .215]];
			rods(tube.map(p => [p[0], 0, 0]), tube.map(p => p[1]), AU, GOLD, 0, 14); rod([.66, 0, 0], [.697, 0, 0], .15, DARK, PLAIN, .19, 14); // (dark inside)
			for (const [x, r] of [[-.46, .05], [-.1, .055], [.26, .06]]) ball(x, 0, 0, r * .7, 0xfff0b0, GOLD, r, r, 10);
			box(-.28, -.4, 0, .3, .37, .014, PURPLE, CLOTH); box(-.28, -.43, 0, .3, .04, .02, AU, GOLD); box(-.28, -.25, 0, .16, .025, .02, AU, GOLD); box(-.28, -.32, 0, .025, .17, .02, AU, GOLD);
		}, 0, .32);
	};
	// A ram's horn, dark at the tip, curling up to its mouth
	const horn = () => {
		const ps = [[-.58, .5, .028], [-.42, .42, .04], [-.24, .37, .055], [-.05, .36, .07], [.13, .4, .086], [.28, .49, .102], [.38, .62, .118], [.42, .78, .134], [.41, .93, .15]];
		rods(ps.map(p => [p[0], p[1], 0]), ps.map(p => p[2]), ps.map((p, i) => [16, 8, 0].reduce((o, s, j) => o | Math.round([0x4a, 0x34, 0x22][j] * (1 - i / 8) + [0xe2, 0xcf, 0xa4][j] * i / 8) << s, 0)), MARBLE, 0, 12);
		rod([.411, .9, 0], [.409, .945, 0], .156, AU, GOLD, .162, 12); rod([-.6, .51, 0], [-.55, .485, 0], .036, AU, GOLD, .036, 8);
		for (const [x, h] of [[-.34, .33], [.2, .37]]) { cyl(x, 0, 0, .1, .07, .05, DARK, PLANK, 8); rod([x, .04, 0], [x, h, 0], .024, DARK, PLANK) }
	};
	const wreath = (c = LEAF) => { ring(0, .56, 0, .34, .022, c === AU ? AU : 0x4a5a2a, c === AU ? GOLD : PLAIN, -.69, .19, 16); rod([0, 0, 0], [0, .16, 0], .1, WOOD, PLANK, .05); for (let i = 0; i < 22; i++) { const t = -Math.PI / 2 + (i - 10.5) * .25; ball(.34 * Math.cos(t), .56 + .34 * Math.sin(t), (i % 2 - .5) * .06, .08, c, c === AU ? GOLD : SOFT, .05, .05, 6) } };
	const THINGS = {
		light() { ball(0, .55, 0, .24, 0xfff2c0, GLOW, undefined, undefined, 12); around(10, 1, (x, z) => rod([x * .2, .55 + z * .2, 0], [x * .55, .55 + z * .55, 0], .025, 0xffd970, GLOW, .004)) },
		sun() { this.light(); cyl(0, 0, 0, .2, .14, .1, STONE); rod([0, 0, 0], [0, .3, 0], .03, STONE) },
		tree: () => tree(1.2), fruit: () => tree(1.2, LEAF, RED), olive: () => tree(1.1, 0x86985c, 0x3a4022), oak: () => tree(1.5, 0x3f6b2c), fig: () => tree(1.1, 0x5c8f3c, PURPLE), palm: () => at(0, 0, 0, 0, .55, palm), almond: () => { rods([[0, 0, 0], [.05, .4, 0], [-.05, .9, 0]], .04, DARK, PLANK, .02); around(9, .13, (x, z, t, i) => { rod([0, .35 + i * .06, 0], [x, .42 + i * .06, z], .01, DARK); ball(x, .44 + i * .06, z, .05, 0xf6cfd8, PLAIN, undefined, undefined, 5) }) },
		stump() { cyl(0, 0, 0, .3, .25, .3, DARK, PLANK); rods([[.05, .3, 0], [.1, .55, 0], [.04, .8, 0]], .025, LEAF); for (const [x, y] of [[.2, .6], [0, .68], [.12, .84]]) ball(x, y, 0, .09, 0x7cc050, SOFT, .04) },
		lily() { around(5, .16, (x, z, t, i) => { rods([[0, 0, 0], [x * .7, .3, z * .7], [x, .55 + i * .05, z]], .014, LEAF); at(x, .55 + i * .05, z, t, 1, () => { cyl(0, 0, 0, .02, .1, .15, i % 2 ? 0xf08aa5 : WHITE, PLAIN, 6); ball(0, .12, 0, .03, AU) }) }) },
		plant() { rods([[0, 0, 0], [.1, .5, 0], [-.1, .95, 0], [.25, 1.1, 0]], .035, LEAF); for (let i = 0; i < 7; i++) { const y = .45 + i * .11, a = [.3 * Math.cos(i * 2.2), y, .25 * Math.sin(i * 2.2)]; rod([y < .55 ? .09 : y < 1 ? .1 - .44 * (y - .5) : .1, y - .06, 0], a, .016, LEAF); ball(...a, .2, 0x5fa044, SOFT, .05) } ball(.3, .9, 0, .1, 0xc8b45a, PLAIN, .14) },
		thorn() { for (let i = 0; i < 9; i++) { const a = i * 2.4; rods([[0, 0, 0], [.2 * Math.cos(a), .4, .2 * Math.sin(a)], [.35 * Math.cos(a + .6), .6 + i * .04, .35 * Math.sin(a + .6)]], .025, 0x5a4a32, PLAIN, .003) } },
		ark() { waves(); at(0, .08, 0, 0, 1, () => { boat(false); box(0, .3, 0, .8, .28, .3, 0x9a6a3c, PLANK); at(0, .58, 0, Math.PI / 2, 1, () => cut([[-.2, 0], [.2, 0], [0, .18]], -.42, .84, DARK, PLANK)); box(.1, .36, .155, .12, .16, .01, DARK) }) },
		rainbow() { [0xe03a3a, 0xf08a2a, 0xf2d03a, 0x4ab04a, 0x3a7ae0, 0x7a4ac0].forEach((c, i) => ring(0, .05, 0, .62 - i * .055, .03, c, GLOW, 0, .5)); for (const s of [-1, 1]) at(s * .48, -.3, 0, 0, .7, () => cloud()) },
		tower() { for (let i = 0; i < 6; i++) { cyl(0, i * .19, 0, .46 - i * .065, .43 - i * .065, .19, 0xc08a55, BLOCK, 14); around(6, .43 - i * .065, (x, z) => box(x, i * .19 + .05, z, .05, .09, .05, DARK), i) } },
		stars() { [[0, .8, .2], [-.35, .55, .12], [.36, .6, .14], [-.15, .3, .1], [.22, .28, .11], [-.4, .95, .09], [.4, 1, .1]].forEach(([x, y, r]) => at(x, y, 0, 0, 1, () => star(0xfff0b0, GLOW, r))) },
		star() { at(0, .75, 0, 0, 1, () => { star(0xffeeb0, GLOW, .34, 4); at(0, 0, 0, 0, .6, () => star(0xffffff, GLOW, .34, 4), 0, Math.PI / 4) }); rod([0, 0, 0], [0, .42, 0], .02, AU, GOLD) },
		ladder() { for (const s of [-1, 1]) rod([s * .2, 0, .15], [s * .13, 1.5, -.2], .03, AU, GOLD); for (let i = 0; i < 8; i++) { const t = (i + .5) / 8; rod([-.2 + .07 * t, t * 1.5, .15 - .35 * t], [.2 - .07 * t, t * 1.5, .15 - .35 * t], .02, AU, GOLD) } at(0, 1.05, -.2, 0, .8, () => cloud(WHITE)) },
		coat() { rod([0, 0, 0], [0, 1, 0], .03, WOOD); rod([-.4, .9, 0], [.4, .9, 0], .025, WOOD); [0xc0392b, 0xe0a030, 0x3f8f4f, 0x2f6fb0, 0x7a3f9f, 0xd86a2a].forEach((c, i) => box(-.25 + i * .1, .12, 0, .1, .78, .16, c)); for (const s of [-1, 1]) at(s * .38, .62, 0, 0, 1, () => box(0, 0, 0, .15, .28, .14, s > 0 ? 0x2f6fb0 : 0xe0a030), 0, s * .25) },
		basket() { waves(); cyl(0, .06, 0, .22, .32, .2, 0xa88a4a, PLANK, 12); ball(0, .26, 0, .22, WHITE, PLAIN, .06); ball(.1, .32, 0, .08, 0xb87a52); around(5, .42, (x, z) => rod([x, 0, z], [x * 1.05, .8, z], .015, 0x7c9a4a)) },
		bush() { around(6, .18, (x, z, t, i) => ball(x, .4 + .12 * (i % 3), z, .2, LEAF, SOFT)); rod([0, 0, 0], [0, .4, 0], .05, DARK); fire(1.3, .25) },
		staff() { rods([[0, 0, 0], [0, 1.1, 0]], .03, WOOD); ring(.12, 1.1, 0, .12, .028, WOOD, PLAIN, -.1, .5, 8) },
		bud() { this.staff(); around(6, .07, (x, z, t, i) => ball(x, .5 + i * .1, z, .05, i % 2 ? 0xf6cfd8 : 0x7cc050)) },
		lamb: () => beast('lamb'), ram: () => beast('ram'), goat: () => beast('goat'), donkey: () => beast('donkey'), horse: () => beast('horse'), calf: () => beast('calf'), lion: () => beast('lion'), deer: () => beast('deer'), ox: () => beast('ox'),
		// The sea parted: a wall of water either side, higher at the back, its crest curling in; dry ground between, and people going over
		sea() {
			box(0, 0, 0, .5, .035, 1.1, 0xd8b070, SOFT);
			for (const s of [-1, 1]) {
				const cs = Array.from({length: 8}, (_, i) => { const z = .55 - i * .157, h = .62 + i * .055 + .05 * Math.sin(i * 2.1), b = .02 * Math.sin(i * 1.7); return [[.2, 0], [.235 + b, h * .35], [.245 + b, h * .7], [.2 + b, h * .93], [.13 + b, h], [.2 + b, h * 1.09], [.34, h * 1.02], [.48, h * .72], [.56, h * .4], [.6, 0]].map(([x, y]) => [s * x, y, z]) });
				for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) quad(cs[i][j], cs[i][j + 1], cs[i + 1][j + 1], cs[i + 1][j], ink(j === 3 || j === 4 ? 0xe8f6fa : [0x1f6f9c, 0x2a86b4, 0x3a9ac4, 0, 0, 0x4fb0d0, 0x2f8fba, 0x2a7fa8, 0x1f6f9c][j], j > 2 && j < 6 ? SOFT : GOLD));
				for (const e of [cs[0], cs[7]]) for (let j = 1; j < 9; j++) tri([s * .4, 0, e[0][2]], e[j - 1], e[j], ink(0x2a7fa8, GOLD)), j === 8 && tri([s * .4, 0, e[0][2]], e[8], e[9], ink(0x2a7fa8, GOLD));
				for (let i = 0; i < 5; i++) ball(s * (.17 + .03 * (i % 2)), .02, .44 - i * .21, .05, 0xe8f6fa, SOFT, .03);
			}
			[[-.05, .3, 0xb32a2a], [.06, .16, 0x3a5a9a], [-.03, 0, 0xc9a04a], [.05, -.15, 0x5a7a4a], [-.05, -.3, 0x8a5a9a]].forEach(([x, z, c], i) => { cyl(x, .03, z, .035, .014, .11, c, PLAIN, 6); ball(x, .155, z, .02, 0xb07a52); if (!i) rod([x + .05, .03, z + .02], [x + .05, .22, z + .02], .006, DARK) });
		},
		manna() { bread(); around(14, .4, (x, z, t, i) => ball(x * (.7 + .3 * (i % 3)), .02, z, .03, WHITE, PLAIN, undefined, undefined, 5)) }, bread, fishes() { cyl(0, 0, 0, .3, .42, .1, 0xa88a4a, PLANK, 12); for (const [x, z] of [[-.2, -.06], [.2, -.06], [0, -.2], [-.11, .14], [.12, .14]]) ball(x, .14, z, .13, 0xc98d4a, SOFT, .08); for (const s of [-1, 1]) at(.27 * s, 0, .42, s * .35, .42, () => fish()) },
		tablets() { for (const s of [-1, 1]) at(s * .22, 0, 0, -s * .15, 1, () => { box(0, 0, 0, .4, .62, .08, STONE, SOFT); cut(Array.from({length: 9}, (_, i) => [.2 * Math.cos(i * Math.PI / 8), .62 + .2 * Math.sin(i * Math.PI / 8)]), -.04, .08, STONE, SOFT); for (let i = 0; i < 5; i++) box(0, .1 + i * .12, .042, .28, .025, .005, 0x55504a) }) },
		covenant() { for (const x of [-1, 1]) for (const z of [-1, 1]) box(x * .34, 0, z * .18, .08, .17, .08, AU, GOLD); box(0, .16, 0, .8, .38, .46, AU, GOLD); box(0, .54, 0, .86, .05, .52, 0xffcf60, GOLD); for (const s of [-1, 1]) { rod([-.7, .3, s * .26], [.7, .3, s * .26], .025, AU, GOLD); at(s * .28, .59, 0, 0, 1, () => { ball(0, .14, 0, .08, AU, GOLD, .14); ball(0, .32, 0, .06, AU, GOLD); cut([[-s * .02, .2], [-s * .3, .46], [-s * .24, .2]], -.1, .03, 0xffcf60, GOLD); cut([[-s * .02, .2], [-s * .3, .46], [-s * .24, .2]], .07, .03, 0xffcf60, GOLD) }) } },
		altar() { box(0, 0, 0, .8, .5, .8, STONE, BLOCK); for (const x of [-1, 1]) for (const z of [-1, 1]) cyl(x * .34, .5, z * .34, .06, .01, .14, STONE, PLAIN, 4); fire(.8, .5) },
		lampstand() { cyl(0, 0, 0, .22, .08, .12, AU, GOLD); rod([0, .1, 0], [0, .95, 0], .03, AU, GOLD); for (const r of [.15, .28, .41]) ring(0, .95, 0, r, .022, AU, GOLD, .5, 1, 10); for (let i = -3; i < 4; i++) { cyl(i * .137, .95, 0, .025, .05, .05, AU, GOLD, 6); at(i * .137, 1, 0, 0, .2, () => fire()) } },
		candle() { cyl(0, 0, 0, .18, .16, .05, AU, GOLD); cyl(0, .05, 0, .07, .07, .4, 0xf2e6c4, PLAIN); at(0, .45, 0, 0, .35, () => fire()) }, lamp: lampOil,
		trumpet, shofar: () => horn(), grapes() { rod([-.6, .95, 0], [.6, .95, 0], .03, WOOD); for (const s of [-1, 1]) rod([s * .5, 0, 0], [s * .5, .95, 0], .03, WOOD); for (let i = 0; i < 5; i++) around(5 - i, .034 * (5 - i), (x, z) => ball(x, .8 - i * .11, z, .085, 0x5c2a78, GOLD, undefined, undefined, 5), i); ball(.1, .92, 0, .14, LEAF, SOFT, .04); rod([0, .95, 0], [0, .76, 0], .014, DARK) },
		vine() { for (const s of [-1, 1]) rod([s * .4, 0, 0], [s * .4, .9, 0], .03, WOOD); rods([[-.4, 0, 0], [-.3, .6, .05], [0, .9, 0], [.4, .85, 0]], .04, DARK, PLANK); for (let i = 0; i < 6; i++) { ball(-.35 + i * .15, .85 + .06 * (i % 2), .05, .11, LEAF, SOFT, .07); if (i % 2) rod([-.35 + i * .15, .88, .05], [-.35 + i * .15, .6, .05], .012, DARK); if (i % 2) for (let j = 0; j < 3; j++) ball(-.35 + i * .15, .7 - j * .07, .05, .07 - j * .015, 0x5c2a78, GOLD, undefined, undefined, 5) } },
		serpent() { rod([0, 0, 0], [0, 1.2, 0], .035, WOOD); rod([-.25, .95, 0], [.25, .95, 0], .03, WOOD); rods(Array.from({length: 26}, (_, i) => [.11 * Math.cos(i * .8), .2 + i * .037, .11 * Math.sin(i * .8)]), .035, 0xc8803a, GOLD); rods([[.045, 1.125, .1], [.11, 1.15, .11], [.14, 1.22, .13], [.13, 1.25, .2]], .035, 0xc8803a, GOLD); ball(.13, 1.255, .23, .05, 0xc8803a, GOLD, .036, .07); rod([.13, 1.25, .28], [.13, 1.24, .36], .006, RED) },
		viper() { fire(.5); rods([...Array.from({length: 13}, (_, i) => [-.45 + i * .06, .035, .28 + .07 * Math.sin(i * 1.05)]), [.32, .1, .3], [.34, .22, .24], [.33, .32, .21]], .014, 0x5c6b34, PLAIN, .04); ball(.33, .34, .2, .06, 0x5c6b34) },
		door() { box(0, 0, 0, .68, 1.1, .1, 0x8d6238, PLANK); for (const s of [-1, 1]) box(s * .39, 0, 0, .1, 1.2, .16, STONE, BLOCK); box(0, 1.1, 0, .88, .12, .16, STONE, BLOCK); ball(.22, .5, .08, .04, AU, GOLD) },
		gate() { for (const s of [-1, 1]) { box(s * .42, 0, 0, .22, .95, .22, 0xc9ab78, BLOCK); cyl(s * .42, .95, 0, .16, 0, .2, CLAY, PLAIN, 4) } for (let i = 0; i < 6; i++) rod([-.27 + i * .108, 0, 0], [-.27 + i * .108, .75, 0], .018, IRON, GOLD); rod([-.3, .55, 0], [.3, .55, 0], .02, IRON, GOLD) },
		stones: () => stones(), stone() { box(0, 0, 0, .7, .4, .5, 0xcfc4b0, BLOCK); box(-.1, .4, -.05, .4, .06, .3, AU, GOLD) }, rock() { ball(0, .25, 0, .45, STONE, SOFT, .3); at(0, .45, 0, 0, .55, () => { box(0, 0, 0, .7, .5, .55, 0xe6d6b4, BLOCK); at(0, .5, 0, 0, 1, () => cut([[-.42, 0], [.42, 0], [0, .35]], -.3, .6, CLAY)); box(0, 0, .28, .16, .3, .02, DARK) }) },
		mountain() { cyl(0, 0, 0, .55, .12, .75, 0x7d6b58, SOFT, 7); cyl(.02, .74, 0, .125, 0, .16, WHITE, PLAIN, 7); cyl(.32, 0, .18, .28, 0, .42, 0x8d7a64, SOFT, 6); cyl(-.32, 0, .12, .25, 0, .36, 0x75634f, SOFT, 6) },
		rope(c = 0xb3222c) { rods(Array.from({length: 40}, (_, i) => [(.3 - (i / 13 | 0) * .02) * Math.cos(i * .5), .05 + i * .012, (.3 - (i / 13 | 0) * .02) * Math.sin(i * .5)]), .04, c); rods([[.25, .5, 0], [.4, .3, .1], [.45, .02, .2]], .04, c) }, cord() { for (let j = 0; j < 3; j++) { const p = (i, r = .062) => [r * Math.cos(i * .55 + j * 2.094), .02 + i * .042, r * Math.sin(i * .55 + j * 2.094)]; rods([...Array.from({length: 25}, (_, i) => p(i)), p(26, .13), p(27.5, .22)], .056, [0xd8b06a, 0xa8482f, 0xf0dcae][j], PLAIN, .05, 6) } ring_(.09, .125, AU); ring_(.96, .125, AU) },
		fleece() { for (let i = 0; i < 12; i++) ball(.3 * Math.cos(i * 2.4) * (i / 12), .1, .25 * Math.sin(i * 2.4) * (i / 9), .14, 0xf0ebe0, SOFT, .09) },
		torch() { jar(CLAY, .8); at(0, .5, 0, 0, .7, () => fire()) }, jar: () => jar(), jars: () => jars(), waterjars: () => jars(0x7a1f38), treasure() { jar(CLAY, 1); for (let i = 0; i < 6; i++) ball(.08 * Math.cos(i), .68 + .02 * i, .08 * Math.sin(i), .05, AU, GOLD); ball(0, .72, 0, .16, 0xffe08a, GLOW, .02) }, shard() { at(0, 0, 0, 0, 1, () => jar(CLAY), 0, 1.2); for (const [x, z, a, k] of [[.3, .3, .4, 1], [.52, .12, 1.3, .8], [.1, .42, 2.2, .7], [.45, .38, -.6, .6]]) at(x, .012, z, a, k, () => cut([[-.12, -.05], [.02, -.1], [.13, .02], [.03, .11], [-.09, .07]], 0, .025, CLAY), Math.PI / 2) },
		pillars() { for (const s of [-1, 1]) { box(s * .3, 0, 0, .26, .08, .26, WHITE, MARBLE); cyl(s * .3, .08, 0, .09, .08, .85, WHITE, MARBLE); box(s * .3, .93, 0, .26, .08, .26, WHITE, MARBLE) } }, seven() { around(7, .4, (x, z) => { cyl(x, .06, z, .06, .055, .7, WHITE, MARBLE, 8); cyl(x, .76, z, .09, .09, .05, AU, GOLD, 8) }); cyl(0, 0, 0, .52, .52, .06, WHITE, MARBLE, 14); cyl(0, .81, 0, .52, .1, .22, CLAY, PLAIN, 14) }, pillar() { box(0, 0, 0, .44, .1, .44, WHITE, MARBLE); cyl(0, .1, 0, .15, .13, .95, WHITE, MARBLE, 12); box(0, 1.05, 0, .42, .1, .42, AU, GOLD) },
		wheat(c = 0xe0b850) { for (let i = 0; i < 20; i++) { const a = i * 2.4, r = .0155 * i; rod([r * .6 * Math.cos(a), 0, r * .6 * Math.sin(a)], [r * Math.cos(a), .8, r * Math.sin(a)], .009, c); ball(r * Math.cos(a) * 1.05, .86, r * Math.sin(a) * 1.05, .03, c, SOFT, .09, undefined, 5) } cyl(0, .36, 0, .2, .2, .07, WOOD) }, barley() { this.wheat(); at(.42, 0, .1, 0, .5, () => { cyl(0, 0, 0, .4, .5, .4, 0xa88a4a, PLANK); ball(0, .4, 0, .45, 0xe0b850, SOFT, .2) }) },
		sandal() { for (const s of [-1, 1]) at(s * .16, 0, s * .06, s * .12, 1, () => { ball(0, .04, 0, .11, WOOD, PLAIN, .035, .28); for (const z of [-.05, .1]) at(0, .04, z, 0, 1, () => ring(0, 0, 0, .1, .016, DARK, PLAIN, 0, .5, 8)) }) },
		horn() { horn(); ball(.41, .94, 0, .14, 0xffc830, GOLD, .03) },
		sling() { around(5, .16, (x, z) => ball(x + .1, .06, z + .15, .07, STONE, PLAIN, .055)); rods([[-.45, .02, 0], [-.2, .03, .2], [-.1, .1, -.15], [-.3, .04, -.3], [-.5, .02, -.2]], .015, WOOD); ball(-.1, .1, -.15, .08, DARK, PLAIN, .03) },
		harp() { rods([[-.3, 0, 0], [-.35, .6, 0], [-.2, 1, 0], [.1, .92, 0], [.38, 1.02, 0]], .04, AU, GOLD); rods([[-.3, .02, 0], [.1, .3, 0], [.38, 1, 0]], .05, AU, GOLD); for (let i = 0; i < 8; i++) { const x = -.24 + i * .07; rod([x, .08 + Math.max(0, x + .24) * .9, 0], [x + .02, .94, 0], .005, WHITE, GLOW) } },
		spear() { rod([-.15, 0, 0], [.1, 1.25, 0], .02, WOOD); rod([.1, 1.25, 0], [.15, 1.5, 0], .05, AG, GOLD, .004); at(.3, 0, .15, 0, .55, () => jar()) }, sword, twoEdged: sword, plow() { sword(); at(.3, 0, 0, 0, 1, () => { rods([[-.1, .5, 0], [.1, .2, 0], [.35, .05, 0]], .035, WOOD); cut([[.2, .15], [.5, 0], [.2, 0]], -.04, .08, IRON, GOLD) }) },
		crown: () => at(0, .15, 0, 0, 1, () => { ball(0, -.08, 0, .4, PURPLE, CLOTH, .12); crown() }), gems() { this.crown(); for (let i = 0; i < 5; i++) ball(.4 * Math.cos(i * 1.3), .06, .4 * Math.sin(i * 1.3), .06, 0xd01840, GOLD, undefined, undefined, 5) }, thorns() { cyl(0, 0, 0, .3, .28, .1, STONE); for (let j = 0; j < 2; j++) rods(Array.from({length: 19}, (_, i) => [.28 * Math.cos(i / 3), .2 + .06 * Math.sin(i * 1.7 + j * 2), .28 * Math.sin(i / 3)]), .02, 0x5a4a32); around(12, .28, (x, z, t, i) => rod([x, .2, z], [x * 1.35, .22 + .14 * (i % 2), z * 1.35], .012, 0x5a4a32, PLAIN, .001)) }, fallen() { at(.1, .28, 0, 0, 1, crown, 1.2, .3); stones(5) },
		throne, temple, city: () => city(), jerusalem: () => city(true),
		chariot() { for (const s of [-1, 1]) at(0, 0, s * .34, 0, .85, () => wheel()); rod([0, .38, -.36], [0, .38, .36], .03, DARK); box(0, .38, 0, .55, .06, .5, RED); box(-.02, .44, .24, .5, .34, .04, AU, GOLD); box(-.02, .44, -.24, .5, .34, .04, AU, GOLD); box(.25, .44, 0, .04, .44, .5, AU, GOLD); rod([.25, .4, 0], [.85, .34, 0], .03, WOOD) }, firechariot() { this.chariot(); for (const [x, z] of [[-.35, .3], [-.35, -.3], [-.5, 0], [0, .4]]) at(x, .2, z, 0, .8, () => fire()) },
		basin() { cyl(0, 0, 0, .14, .12, .2, 0xc08040, GOLD); filled(.2, .16, .4, .2, 0xc08040, GOLD, 0x5ab0d0) }, towel() { this.basin(); at(0, 0, 0, -.6, 1, () => { box(.41, .4, 0, .16, .02, .26, WHITE, CLOTH); box(.48, .08, 0, .02, .34, .26, WHITE, CLOTH); box(.483, .13, 0, .02, .03, .262, 0x6a8ab0, CLOTH); box(.34, .3, 0, .02, .1, .26, WHITE, CLOTH) }) },
		scroll() { prop(.22); roll() }, flying() { at(0, .45, 0, .4, 1, () => roll(.4), 0, .25); at(0, 0, 0, 0, .7, () => cloud()) }, sealed() { this.scroll(); for (let i = 0; i < 7; i++) ball(-.27 + i * .09, .5, .04, .04, RED, PLAIN, undefined, .02, 6) }, scrolls() { this.scroll(); for (let i = 0; i < 3; i++) rod([-.35, .07 + (i > 1 ? .11 : 0), .2 + (i % 2) * .14], [.35, .07 + (i > 1 ? .11 : 0), .2 + (i % 2) * .14], .065, PAPER) }, letter,
		book() { box(0, 0, 0, .5, .35, .4, WOOD, PLANK); at(0, .5, 0, 0, 1, () => { for (const s of [-1, 1]) at(s * .2, 0, 0, 0, 1, () => { box(0, -.03, 0, .42, .03, .52, 0x7a2a22); box(0, 0, 0, .38, .05, .48, PAPER); for (let i = 0; i < 6; i++) box(0, .05, -.18 + i * .07, .28, .004, .015, 0x4a3a2a) }, 0, s * .12) }, .4) },
		shield() { cyl(0, 0, 0, .2, .16, .08, WOOD); rod([0, .05, -.02], [0, .6, -.02], .035, WOOD); at(0, .6, 0, 0, 1, () => { cyl(0, 0, 0, .42, .36, .08, AU, GOLD, 18); cyl(0, .08, 0, .14, .04, .08, 0xffd878, GOLD) }, Math.PI / 2) }, cornerstone() { box(0, 0, 0, .8, .5, .55, 0xd8ccb4, BLOCK); box(0, .5, 0, .4, .3, .4, AU, GOLD) },
		cup: () => { cyl(0, 0, 0, .2, .05, .08, AU, GOLD, 14); cyl(0, .08, 0, .04, .04, .22, AU, GOLD); filled(.3, .08, .24, .32, AU, GOLD, 0x6a1028) }, cups() { this.cup(); at(.4, 0, .1, 0, .6, () => this.cup()); at(-.38, 0, .1, 0, .7, () => jar(AU)) }, communion() { at(-.2, 0, 0, 0, .9, () => this.cup()); at(.3, 0, .1, 0, .7, bread) }, bowl() { at(-.05, .06, 0, 0, 1, () => { cyl(0, 0, 0, .1, .34, .22, AU, GOLD, 14, true); cyl(0, .01, 0, .1, .1, 0, 0xa8701c, GOLD, 14) }, .35, .3); for (const [x, z, a] of [[.36, .22, .3], [.3, .4, 1.6]]) at(x, .012, z, a, 1, () => cut([[-.09, -.04], [.08, -.06], [.05, .06], [-.04, .05]], 0, .02, AU, GOLD), Math.PI / 2); rods(Array.from({length: 12}, (_, i) => [.24 + .02 * i, .016, -.3 + .07 * Math.sin(i * .9) + .02 * i]), .014, AG, GOLD, .014, 5) },
		wall() { for (let i = 0; i < 4; i++) box(-.375 + i * .25, 0, 0, .25, .6, .26, 0xcbb084, BLOCK); for (let i = 0; i < 4; i++) box(-.42 + i * .28, .6, 0, .15, .14, .26, 0xcbb084, BLOCK) }, broken() { box(-.35, 0, 0, .3, .7, .24, 0xcbb084, BLOCK); box(-.12, 0, 0, .2, .4, .24, 0xcbb084, BLOCK); box(.38, 0, 0, .28, .62, .24, 0xcbb084, BLOCK); at(.05, 0, .3, 0, .5, () => stones(7)) }, watch() { cyl(0, 0, 0, .3, .24, .9, 0xb89a6a, BLOCK); cyl(0, .9, 0, .33, .33, .12, 0xb89a6a, BLOCK); around(6, .28, (x, z) => box(x, 1.02, z, .1, .1, .1, 0xb89a6a, BLOCK)); box(0, .5, .26, .08, .16, .03, 0xffd070, GLOW) },
		sceptre() { ball(0, .08, 0, .36, PURPLE, CLOTH, .1); rod([-.4, .18, .1], [.35, .3, -.1], .03, AU, GOLD); ball(.4, .31, -.11, .08, AU, GOLD); ball(.4, .31, -.11, .05, RED, GLOW, .1) },
		ring() { ball(0, .08, 0, .3, PURPLE, CLOTH, .1); ring(0, .42, 0, .22, .04, AU, GOLD, 0, 1, 20); ball(0, .68, 0, .08, 0xc01830, GOLD, .06) }, scales() { cyl(0, 0, 0, .2, .1, .08, AU, GOLD); rod([0, 0, 0], [0, 1, 0], .025, AU, GOLD); rod([-.42, .95, 0], [.42, .95, 0], .02, AU, GOLD); for (const s of [-1, 1]) { for (const d of [-1, 1]) rod([s * .42, .95, 0], [s * .42 + d * .13, .5, 0], .006, AU, GOLD); cyl(s * .42, .44, 0, .06, .16, .06, AU, GOLD, 12) } },
		whirl: () => swirl(), storm() { cloud(0x5a6070); cut([[.02, .42], [.16, .42], [.06, .24], [.14, .24], [-.06, -.02], [.0, .18], [-.08, .18]], 0, .03, 0xfff0a0, GLOW); for (let i = 0; i < 8; i++) rod([-.35 + i * .1, .3, .1], [-.38 + i * .1, .14, .1], .008, 0x8ac0e0) }, cloud: () => cloud(), glorycloud() { cloud(0xfff0d0); fire(.6, .1) },
		apples() { cyl(0, 0, 0, .15, .38, .14, AG, GOLD, 14); for (let i = 0; i < 6; i++) ball(.18 * Math.cos(i * 1.05), .2, .18 * Math.sin(i * 1.05), .1, AU, GOLD); ball(0, .32, 0, .1, AU, GOLD) }, figs() { cyl(0, 0, 0, .25, .36, .24, 0xa88a4a, PLANK, 12); for (let i = 0; i < 9; i++) ball(.22 * Math.cos(i * 2.4) * (i / 8), .28, .22 * Math.sin(i * 2.4) * (i / 8), .09, 0x5a3560, PLAIN, .11) }, summer() { cyl(0, 0, 0, .25, .36, .24, 0xa88a4a, PLANK, 12);[0xc0392b, 0xe0a030, 0x5a3560, 0x6c9a3a, 0xd86a2a, 0xc0392b, 0xe8c050, 0x5a3560, 0xc85a4a].forEach((c, i) => ball(.24 * Math.cos(i * 2.4) * (i / 8), .29, .24 * Math.sin(i * 2.4) * (i / 8), .1, c)) },
		hourglass() { for (const y of [0, .82]) cyl(0, y, 0, .24, .24, .06, WOOD, PLANK); around(3, .2, (x, z) => rod([x, .06, z], [x, .82, z], .02, WOOD)); cyl(0, .06, 0, .16, .02, .38, 0xe0c890, SOFT); cyl(0, .44, 0, .02, .16, .3, 0xbfd8e0, GOLD) },
		dove() { prop(.44); bird() }, eagle() { prop(.52); at(0, 0, 0, 0, 1.25, () => bird(0x6b4a2c)) }, nest() { cyl(0, 0, 0, .3, .2, .4, 0x7d6b58, SOFT, 7); for (let i = 0; i < 14; i++) { const a = i * .45; rod([.25 * Math.cos(a), .42, .25 * Math.sin(a)], [.25 * Math.cos(a + 1), .48, .25 * Math.sin(a + 1)], .02, WOOD) } at(0, .15, 0, 0, .9, () => bird(0x6b4a2c)) },
		coal() { cyl(0, 0, 0, .3, .34, .22, 0xc08040, GOLD, 12); for (let i = 0; i < 7; i++) ball(.18 * Math.cos(i * 2.4), .24, .18 * Math.sin(i * 2.4), .09, 0xff5a18, FIRE, .06, undefined, 6); for (const s of [-1, 1]) rod([.02 * s, .2, 0], [.25 + .06 * s, .85, 0], .015, IRON, GOLD) },
		child() { this.manger(); at(0, .5, 0, 0, .5, () => crown()) }, manger() { for (const s of [-1, 1]) { rod([-.35, 0, s * .2], [-.35, .5, -s * .2], .03, WOOD); rod([.35, 0, s * .2], [.35, .5, -s * .2], .03, WOOD); at(0, .3, s * .15, 0, 1, () => box(0, 0, 0, .85, .24, .03, WOOD, PLANK), s * .5) } ball(0, .4, 0, .38, 0xe0c060, SOFT, .1, .18); ball(0, .5, 0, .22, WHITE, CLOTH, .08, .1); ball(-.2, .55, 0, .07, 0xc08a62) },
		yoke() { for (const s of [-1, 1]) prop(.32, 0, s * .52); rods([[-.6, .3, 0], [-.3, .42, 0], [0, .34, 0], [.3, .42, 0], [.6, .3, 0]], .06, WOOD, PLANK); for (const s of [-1, 1]) ring(s * .3, .36, 0, .2, .025, DARK, PLAIN, .5, 1, 10) }, freed() { at(-.2, 0, 0, 0, .8, () => this.yoke(), 0, .35); chain(true) }, heart() { at(0, .5, 0, 0, 1, () => heart(0xd8283c)); cyl(0, 0, 0, .15, .08, .12, AU, GOLD) }, heartwritten() { this.heart(); for (let i = 0; i < 4; i++) box(0, .42 + i * .08, .085, .3 + .06 * i, .02, .01, AU, GOLD) }, stoneheart() { prop(.2, 0, -.18); prop(.24, .12, .22); at(-.18, .45, 0, .2, .8, () => heart(0x8d8a86)); at(.22, .5, .12, -.1, .9, () => heart(0xe03048)) },
		well() { filled(0, .4, .4, .4, STONE, BLOCK, 0x245a78, 12, .7); for (const s of [-1, 1]) rod([s * .36, .3, 0], [s * .36, 1, 0], .03, WOOD); at(0, 1, 0, 0, 1, () => cut([[-.48, 0], [.48, 0], [0, .24]], -.28, .56, WOOD, PLANK)); rod([0, 1, 0], [0, .55, 0], .01, 0xc9a05a); cyl(0, .45, 0, .07, .09, .12, WOOD) },
		ruin() { this.gate(); at(.3, 0, .35, 0, .6, () => stones(9)) }, wheelwithin() { wheel(.55, .5, 0x6fd0c0, GOLD); at(0, 0, 0, Math.PI / 2, 1, () => wheel(.55, .42, 0x6fd0c0, GOLD)); around(12, .55, (x, z) => ball(x, .55 + z, 0, .06, WHITE, GLOW, undefined, undefined, 5)) }, bones() { ball(0, .14, .1, .14, 0xece4d0, PLAIN, .13, .16); for (const s of [-1, 1]) ball(s * .05, .15, .24, .035, 0x111111); box(0, .015, .17, .13, .05, .1, 0xddd3bc); box(0, .075, .262, .09, .02, .01, 0x3a322a); for (let i = 0; i < 7; i++) { const a = i * .9 + .3, b = i * 2.1, x = .32 * Math.cos(a), z = .3 * Math.sin(a) - .05, u = .19 * Math.cos(b), v = .19 * Math.sin(b), y = .035 + .012 * (i % 3); rods([[x - u, y, z - v], [x - u * .75, y, z - v * .75], [x + u * .75, y, z + v * .75], [x + u, y, z + v]], [.04, .02, .02, .04], 0xece4d0, PLAIN, 0, 5) } for (let i = 0; i < 4; i++) at(-.02, 0, -.12 - i * .075, 0, 1, () => ring(0, 0, 0, .13, .014, 0xece4d0, PLAIN, .02, .48, 6)) },
		river() { box(0, 0, 0, .4, .04, 1, SEA, WATER); at(0, .04, -.45, 0, .5, () => temple()); for (const s of [-1, 1]) for (const z of [0, .35]) at(s * .36, 0, z, 0, .45, () => tree(1, LEAF, 0xe0a030)) }, stream() { for (let i = 0; i < 5; i++) box(0, .6 - i * .15, -.35 + i * .18, .4, .06, .2, SEA, WATER), box(0, 0, -.35 + i * .18, .5, .58 - i * .14, .2, STONE, SOFT) },
		statue() { for (const s of [-1, 1]) { rod([s * .1, 0, 0], [s * .1, .4, 0], .07, IRON, GOLD); box(s * .1, 0, .03, .12, .07, .2, CLAY) } cyl(0, .4, 0, .16, .2, .22, 0xb87333, GOLD); cyl(0, .62, 0, .2, .24, .24, AG, GOLD); for (const s of [-1, 1]) rod([s * .27, .84, 0], [s * .3, .5, .03], .05, AG, GOLD); ball(0, 1, 0, .12, AU, GOLD, .15) },
		furnace() { cyl(0, 0, 0, .5, .3, .8, 0x7a3a28, BLOCK, 12); cyl(0, .8, 0, .2, .2, .15, 0x7a3a28, BLOCK, 12); box(0, .08, .42, .34, .4, .1, 0xff8020, FIRE); at(0, .9, 0, 0, .7, () => fire()) }, writing() { box(0, 0, -.05, 1, .95, .08, 0xe0d3bb, SOFT); const G = {m: '00 18 5a 98 90 50', n: '10 60 6a 2a', a: '0a a0/9a 74/10 46', t: '00 21 2a 9a 90', q: '2c 25/1a 9a 84 51', l: '2e 2a 9a 85 40', v: '3a 6a 60', p: '10 90 9a 2a 25 55', r: '1a 9a 90', s: '2a 9a 83 50 23 2a', y: '4a 6a 66', N: '4a 6a 6c'}, D = c => c === 'a' ? 1 : c === 'c' ? -.4 : c === 'e' ? 1.5 : +c / 10; // (strokes: across and up, in tenths; a: ten, c: below the line, e: above)
			[['mna mna', .7], ['tql', .5], ['vprsyN', .3]].forEach(([w, y]) => [...w].forEach((l, i) => G[l]?.split('/').forEach(k => rods(k.split(' ').map(([a, b]) => [.4 - (i + 1) * .115 + D(a) * .08, y + D(b) * .11, -.004]), .009, 0x2a1a10, PLAIN, .009, 3)))); at(-.29, .1, .08, 0, 1, () => { ball(0, 0, 0, .07, 0xc98f6a, PLAIN, .09); for (let i = 0; i < 4; i++) rod([-.05 + i * .03, .05, 0], [-.09 + i * .03, .2 - (i ? .08 : 0), 0], .015, 0xc98f6a) }) },
		locust() { ball(0, .3, 0, .1, 0x8f9a3a, PLAIN, .1, .4); ball(0, .36, .38, .1, 0x8f9a3a); for (const s of [-1, 1]) { rods([[s * .08, .3, -.05], [s * .28, .6, -.2], [s * .32, 0, -.4]], .025, 0x6f7a2a); for (const z of [.1, .25]) rods([[s * .07, .28, z], [s * .22, .3, z], [s * .26, 0, z + .04]], .016, 0x6f7a2a); rod([s * .03, .43, .42], [s * .1, .62, .6], .008, 0x6f7a2a); at(s * .04, .4, -.1, 0, 1, () => box(0, 0, -.12, .02, .1, .55, 0xc9d080)) } },
		plumb() { rod([-.35, 1.1, 0], [.2, 1.1, 0], .025, WOOD); rod([-.35, 0, 0], [-.35, 1.1, 0], .03, WOOD); rod([.1, 1.1, 0], [.1, .35, 0], .008, WHITE); at(.1, .35, 0, 0, 1, () => cyl(0, -.22, 0, .004, .08, .22, 0xc08040, GOLD)); box(-.1, 0, -.15, .8, .7, .08, 0xcbb084, BLOCK) },
		tent: () => at(0, 0, 0, 0, .55, () => tentBig()), boat() { waves(); at(0, .05, 0, 0, .9, () => boat()) }, ship() { waves(); at(0, .05, 0, 0, 1, () => { boat(); rod([-.35, .3, 0], [-.35, .95, 0], .02, DARK); cut([[-.6, .4], [-.12, .4], [-.18, .85], [-.54, .85]], .03, .02, WHITE); rod([-.55, .4, .12], [-.75, 0, .16], .025, WOOD) }) }, stormboat() { this.boat(); at(0, .75, -.25, 0, .8, () => cloud(0x5a6070)) }, wreck() { waves(); at(0, .02, 0, .4, .9, () => boat(), 0, .5) }, fish() { waves(); at(0, -.14, 0, 0, 1, () => fish(0x4a7088, 1.3)) }, fishfire() { fire(.45); for (const s of [-1, 1]) rod([s * .36, 0, 0], [s * .36, .55, 0], .018, DARK, PLANK); rod([-.42, .5, 0], [.42, .5, 0], .014, IRON, GOLD); at(0, .32, 0, 0, .6, () => fish()); at(.42, 0, .1, 0, .6, bread) },
		net() { for (let i = 0; i < 8; i++) { rod([-.4 + i * .115, 0, 0], [-.4 + i * .115, .9, 0], .008, 0xc9b890); rod([-.42, .05 + i * .115, 0], [.42, .05 + i * .115, 0], .008, 0xc9b890) } for (const s of [-1, 1]) rod([s * .45, 0, 0], [s * .45, 1, 0], .025, WOOD); at(.05, .1, .1, .3, .4, () => fish()) }, purse() { ball(0, .2, 0, .24, 0x7a4a2a, PLAIN, .2); cyl(0, .36, 0, .1, .15, .1, 0x7a4a2a); around(6, .35, (x, z, t, i) => cyl(x, 0, z, .07, .07, .02 + .015 * i, AU, GOLD, 10)) }, coins() { for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) cyl(.26 * Math.cos(i * 1.05) + .012 * (j % 2), j * .056, .26 * Math.sin(i * 1.05), .1, .1, .05, AG, GOLD, 9) }, mites() { for (const s of [-1, 1]) at(s * .16, .02, 0, 0, 1, () => cyl(0, 0, 0, .12, .12, .03, 0xb87333, GOLD, 12)); at(0, 0, -.25, 0, .8, () => { cyl(0, 0, 0, .25, .12, .4, 0xc08040, GOLD) }) },
		tithe() { box(0, 0, 0, .8, .4, .5, WOOD, PLANK); at(0, .4, -.22, 0, 1, () => box(0, 0, 0, .8, .05, .5, WOOD, PLANK), -1.1); at(0, .32, 0, 0, .55, () => this.wheat()); for (let i = 0; i < 4; i++) ball(-.25 + i * .17, .42, .12, .08, AU, GOLD) }, pearl() { for (const a of [0, -1.1]) at(0, .1, -.12, 0, 1, () => ball(0, 0, .18, .36, 0xb8a8b0, PLAIN, .07, .28, 12), a); ball(0, .22, .08, .11, 0xfff4f0, GOLD, undefined, undefined, 12) }, keys() { cyl(0, 0, -.06, .16, .12, .05, DARK, PLANK, 8); rod([0, .04, -.06], [0, .94, -.06], .025, DARK, PLANK); rod([0, .9, -.07], [0, .9, 0], .016, DARK, PLANK); rod([-.2, .9, 0], [.2, .9, 0], .016, AU, GOLD); for (const s of [-1, 1]) at(s * .1, .08, 0, 0, 1, () => { ring(0, .75, 0, .13, .03, s > 0 ? AU : AG, GOLD); rod([0, .62, 0], [0, .05, 0], .028, s > 0 ? AU : AG, GOLD); for (const y of [.08, .2]) box(.07, y, 0, .12, .05, .04, s > 0 ? AU : AG, GOLD) }, 0, s * .3) },
		tomb() { ball(0, .1, 0, .55, 0x9a8d7c, SOFT, .6, .45); box(0, .05, .38, .32, .42, .12, 0xfff0b0, GLOW); at(.42, .3, .42, 0, 1, () => cyl(0, 0, 0, .27, .27, .1, STONE, SOFT, 14), Math.PI / 2) }, bed() { box(0, .1, 0, 1, .08, .5, WOOD, PLANK); box(0, .18, 0, .94, .08, .46, 0x3f6a9c, CLOTH); box(-.36, .26, 0, .2, .08, .36, WHITE); for (const x of [-1, 1]) for (const z of [-1, 1]) box(x * .45, 0, z * .2, .06, .12, .06, WOOD) }, cross,
		roadlight() { this.light(); for (let i = 0; i < 5; i++) ball(-.1 + .12 * Math.sin(i * 2), .02, -.4 + i * .2, .13, 0xc9ab78, SOFT, .02) }, tongues() { around(6, .32, (x, z, t, i) => at(x, .3 + .1 * (i % 2), z, 0, .4, () => fire())); at(0, .1, 0, 0, .6, () => bird()) }, sheet_() { ball(0, .35, 0, .5, WHITE, CLOTH, .15); at(-.15, .42, 0, 1, .45, () => beast('goat')); at(.2, .42, .05, 2, .4, () => beast('ox')); at(0, .3, -.1, 0, .5, () => bird()); for (const x of [-1, 1]) for (const z of [-1, 1]) rod([x * .34, .36, z * .34], [x * .1, 1, z * .06], .012, 0xe8dcc0); at(0, .75, 0, 0, .6, () => cloud(WHITE)) }, chain: () => chain(true), chains: () => chain(), unknown() { this.altar(); box(0, .18, .41, .5, .14, .02, WHITE); box(0, .23, .425, .38, .03, .005, DARK) },
		mirror() { cyl(0, 0, 0, .2, .1, .06, 0xc08040, GOLD); rod([0, 0, 0], [0, .4, 0], .03, 0xc08040, GOLD); at(0, .72, 0, 0, 1, () => { cyl(0, -.03, 0, .33, .33, .05, 0xc08040, GOLD, 18); cyl(0, .021, 0, .28, .28, .005, 0xb8d4e0, GOLD, 18) }, Math.PI / 2) }, helmet() {
			cyl(0, 0, 0, .16, .07, .08, WOOD, PLANK, 8); cyl(0, .08, 0, .06, .06, .2, WOOD, PLANK, 8); ball(0, .44, 0, .215, 0x1a1614, PLAIN, .24, undefined, 8); cyl(0, .5, 0, .25, .235, .1, AG, GOLD, 12, true); cyl(0, .6, 0, .235, .15, .11, AG, GOLD, 12); cyl(0, .71, 0, .15, .03, .06, AG, GOLD, 12); cyl(0, .485, 0, .262, .262, .035, AU, GOLD, 12, true);
			for (let i = 0; i < 9; i++) { const t = i => (i * 30 + 150) * Math.PI / 180, a = t(i), b = t(i + 1), q = (a, r, y) => [r * Math.cos(a), y, r * Math.sin(a)], lo = i > 2 && i < 6 ? .2 : .25, k = ink(AG, GOLD); quad(q(a, .27, lo), q(b, .27, lo), q(b, .25, .5), q(a, .25, .5), k) } // (its back and sides; open at the face)
			for (const s of [-1, 1]) quad([s * .235, .5, .09], [s * .12, .5, .22], [s * .09, .24, .23], [s * .2, .22, .13], ink(0xb4bcc6, GOLD)); box(0, .34, .235, .035, .18, .025, AG, GOLD); // (cheeks and nose)
			at(0, .5, 0, Math.PI / 2, 1, () => ring(0, 0, 0, .31, .055, RED, SOFT, .02, .56, 10)); rod([0, .7, 0], [0, .78, 0], .03, AU, GOLD)
		}, wreath: () => wreath(), prize: () => wreath(AU), salt() { cyl(0, 0, 0, .24, .3, .24, WOOD, PLANK, 12); cyl(0, .24, 0, .28, .02, .2, WHITE, SOFT, 12) }, clothes(c = WHITE, belt = AU) {
			cyl(0, 0, 0, .16, .12, .04, WOOD, PLANK, 8); rod([0, 0, 0], [0, 1.02, 0], .025, WOOD); rod([-.4, .93, 0], [.4, .93, 0], .022, WOOD); cut([[-.12, .95], [.12, .95], [.2, .88], [.19, .55], [-.19, .55], [-.2, .88]], -.08, .16, c, CLOTH); cut([[-.19, .55], [.19, .55], [.3, .1], [-.3, .1]], -.09, .18, c, CLOTH);
			for (const s of [-1, 1]) { cut([[s * .16, .93], [s * .4, .8], [s * .36, .56], [s * .16, .72]], -.07, .14, c, CLOTH); cut([[s * .398, .81], [s * .425, .795], [s * .385, .55], [s * .355, .56]], -.075, .15, belt, CLOTH); box(s * .09, .11, .092, .012, .42, .006, dim(c, .72), CLOTH) }
			cut([[-.07, .955], [.07, .955], [0, .8]], .078, .006, 0x3a2a22); box(0, .53, 0, .41, .05, .19, belt, CLOTH); box(.07, .3, .1, .045, .24, .012, belt, CLOTH); cut([[-.305, .13], [.305, .13], [.315, .08], [-.315, .08]], -.093, .186, belt, CLOTH)
		}, cloak() { this.clothes(0x7a4a30, 0x3a2418); at(.3, 0, .3, .5, .7, () => this.scrolls()) }, anchor() { rod([0, .1, 0], [0, 1, 0], .04, IRON, GOLD); ring(0, 1.08, 0, .09, .025, IRON, GOLD); rod([-.24, .82, 0], [.24, .82, 0], .03, IRON, GOLD); ring(0, .45, 0, .38, .04, IRON, GOLD, .53, .97); for (const s of [-1, 1]) at(s * .37, .36, 0, 0, 1, () => cyl(0, 0, 0, .09, 0, .16, IRON, GOLD, 4)) }, gold() { for (const [x, y] of [[-.17, 0], [.17, 0], [0, .13]]) box(x, y, 0, .3, .12, .5, AU, GOLD); at(0, .25, 0, 0, .6, () => fire()) }, morning() { this.star(); at(0, 0, 0, 0, .7, () => mountains(.2)) }, wandering() { this.stars(); at(0, -.2, -.1, 0, .9, () => cloud(0x4a4f60)) }, 
		// The great red dragon (Revelation 12:3): seven heads, a crown on each, ten horns among them; its wings up, its tail round it
		dragon() {
			const R1 = 0xb81c22, R2 = 0x8e1219, R3 = 0x5c0a10, BONE = 0xe8dcc0;
			rods([[.3, .05, .34], [.47, .05, .08], [.34, .07, -.3], [.03, .22, -.32], [0, .34, -.08], [0, .5, .13]], [0, .04, .075, .15, .18, .1], [R2, R2, R1, R1, R1], PLAIN, 0, 5);
			cut([[.18, .02], [.27, .18], [.36, .02]], .34, .02, R3);
			for (const [y, z, h] of [[.5, -.12, .11], [.38, -.3, .1], [.2, -.42, .09]]) for (const x of [-.012, .012]) tri([x, y - .06, z + .06], [x, y - .08, z - .06], [0, y + h * .7, z - .06], ink(R3, PLAIN));
			for (const e of [-1, 1]) {
				rods([[e * .1, .3, -.14], [e * .21, .2, -.06], [e * .21, .03, -.1]], [.11, .08, .04], R1, PLAIN, 0, 4); rods([[e * .1, .4, .06], [e * .2, .2, .1], [e * .2, .03, .13]], [.075, .05, .036], R1, PLAIN, 0, 4);
				for (const z of [-.05, .18]) box(e * .2, 0, z, .1, .045, .14, R2);
				// (a wing: its arm, and the skin from its wrist to its tips, drawn in between them)
				const W = [e * .36, .98, -.32], root = [e * .09, .4, -.16], tips = [[.9, 1.12, -.42], [.84, .6, -.44], [.5, .32, -.38]].map(([x, y, z]) => [e * x, y, z]);
				rods([[e * .08, .46, -.1], [e * .2, .72, -.22], W, tips[0]], [.05, .035, .028, 0], R1, PLAIN, 0, 3);
				tips.forEach((t, i) => { const u = tips[i + 1] || root, m = [0, 1, 2].map(k => (t[k] + u[k]) * .4 + W[k] * .2); tri(W, t, m, ink(R3, SOFT)); tri(W, m, u, ink(0x74121a, SOFT)) }); tri(W, root, [e * .2, .72, -.22], ink(R3, SOFT));
			}
			for (let i = -3; i < 4; i++) {
				const x = i * .17, y = 1.13 - .052 * i * i, z = .16 + .03 * Math.abs(i);
				rods([[i * .025, .44, .08], [i * .1, .62 - .018 * i * i, .22], [x, y, z]], [.07, .055, .038], [R1, R2], PLAIN, 0, 4);
				at(x, y, z, i * .22, 1, () => {
					rods([[0, .005, -.05], [0, .02, .03], [0, .004, .17]], [.03, .062, .024], R1, PLAIN, 0, 4); rod([0, -.03, .01], [0, -.055, .13], .034, R2, PLAIN, .01, 3);
					for (const e of [-1, 1]) tri([e * .04, .058, .03], [e * .062, .032, .034], [e * .04, .042, .085], ink(0xffe060, GLOW));
					cyl(0, .058, -.005, .034, .05, .045, AU, GOLD, 5, true); for (const e of Math.abs(i) < 2 ? [-1, 1] : [0]) rod([e * .032, .055, -.04], [e * .055, .18, -.08], .016, BONE, PLAIN, 0, 3);
				});
			}
		},
		whitehorse: () => HORSE(0xf6f3ee, 0xdcd6cc, 0x6a625a, {rider: 0xeae4d6, cape: RED, bow: 1, crown: 1, strap: 0x9a2a2a}), redhorse: () => HORSE(0xa8381e, 0x4a140c, 0x2a1410, {rider: 0xe8dcc0, cape: 0x3a5a7a}), kinghorse: () => HORSE(0x3a3230, 0x141010, 0x141010, {rider: 0x2f5aa8, cape: PURPLE, crown: 1, cloth: PURPLE, strap: AU}), bridled: () => HORSE(0x9a5a32, 0x2a1a12, 0x1e1a18, {bit: AU, strap: 0x3a1c10}),
		// A donkey's colt with a cloak for a saddle, and palm branches on the way
		colt() { beast('donkey', {more: A => { const t = A.y + A.r; box(0, t - .012, -.04, A.r * 1.6, .03, .34, RED, CLOTH); for (const e of [-1, 1]) box(e * A.r * 1.04, t - .2, -.04, .024, .2, .34, RED, CLOTH) }}); for (const [x, z, a] of [[.3, .3, .5], [-.3, .15, -.6], [.28, -.25, 2]]) at(x, .015, z, a, 1, () => { rod([0, 0, -.18], [0, .01, .18], .01, 0x5c8f3c); for (let i = 0; i < 5; i++) for (const e of [-1, 1]) tri([0, .012, -.12 + i * .06], [0, .012, -.08 + i * .06], [e * .1, .02, -.02 + i * .06], ink(0x5c8f3c, SOFT)) }) }, behemoth: () => beast('behemoth'),
		sevenlamps() { cyl(0, 0, 0, .52, .5, .05, WHITE, MARBLE, 14); around(7, .37, (x, z, t, i) => { const h = .62 + .1 * (i % 2); cyl(x, .05, z, .07, .03, .05, AU, GOLD, 6); rod([x, .08, z], [x, h, z], .014, AU, GOLD, .014, 5); ball(x, h * .6, z, .03, AU, GOLD, .02, undefined, 5); cyl(x, h, z, .02, .055, .05, AU, GOLD, 6); at(x, h + .04, z, 0, .24, () => fire()) }, Math.PI / 2) },
		seventrumpets() { cyl(0, 0, 0, .24, .18, .1, DARK, PLANK, 10); cyl(0, .1, 0, .15, .15, .05, AU, GOLD, 10); for (let i = 0; i < 7; i++) { const a = (i - 3) * .27, p = (d, z = .02 * (i % 2)) => [d * Math.sin(a), .1 + d * Math.cos(a), z]; rods([p(0), p(.72), p(.86), p(.97)], [.014, .017, .035, .085], AU, GOLD, 0, 6); rod(p(.94), p(.972), .04, DARK, PLAIN, .07, 6); rod(p(.4), p(.43), .024, 0xfff0b0, GOLD, .024, 4) } },
		// The depths of the sea, and what's cast in going down in it
		deep() { cyl(0, 0, 0, .46, .5, .16, 0x123f5c, WATER, 16); cyl(0, .16, 0, .5, .5, .12, 0x1c6488, WATER, 16); cyl(0, .28, 0, .5, .48, .06, SEA, WATER, 16); for (const [x, z, k] of [[-.2, .1, 1], [.17, .2, .75], [.1, -.2, .9]]) { ball(x, .35, z, .11 * k, 0x4a4540, SOFT, .09 * k, undefined, 6); for (const q of [.15, .22]) at(x, .347, z, 0, 1, () => rods(Array.from({length: 10}, (_, i) => [q * k * Math.cos(i * Math.PI / 4.5), q * k * Math.sin(i * Math.PI / 4.5), 0]), .012, 0xe8f6fa, SOFT, .012, 3), Math.PI / 2) } for (let i = 0; i < 6; i++) { const a = i * 1.05 + .5; rods([[.36 * Math.cos(a) - .08, .34, .36 * Math.sin(a)], [.36 * Math.cos(a), .385, .36 * Math.sin(a)], [.36 * Math.cos(a) + .08, .34, .36 * Math.sin(a)]], [.004, .026, .004], 0x5cb4d4, SOFT, 0, 4) } },
		mat() { box(-.08, 0, 0, .8, .035, .46, 0x3f6a9c, CLOTH); for (const x of [-.4, -.22, -.04]) box(x, .035, 0, .05, .004, .46, 0xe8dcc0, CLOTH); rod([.34, .09, -.25], [.34, .09, .25], .09, 0x365c88, CLOTH, .09, 9); for (const z of [-.14, .14]) at(.34, .09, z, 0, 1, () => ring(0, 0, 0, .093, .012, 0xc9a05a, PLAIN, 0, 1, 9)) },
		burning() { this.scroll(); at(.34, 0, .16, 0, 1, () => { cyl(0, 0, 0, .1, .19, .2, IRON, GOLD, 8); fire(.6, .16) }); for (const [x, y] of [[.28, .62], [.4, .72]]) at(x, y, .16, .4, 1, () => cut([[-.04, 0], [.03, -.03], [.05, .03], [-.01, .05]], 0, .008, 0x5a4632)) },
		fire: () => { stones(6); fire(1.1, .1) }, seed() { around(3, .22, (x, z) => { ball(x, .08, z, .16, 0x6b4a2c, SOFT, .08); rod([x, .1, z], [x, .4, z], .015, LEAF); for (const s of [-1, 1]) ball(x + s * .07, .4, z, .08, 0x7cc050, SOFT, .025) }); at(0, .1, 0, 0, .7, () => this.coins()) }, vase: () => { cyl(0, 0, 0, .34, .34, .06, WOOD, PLANK, 14); cyl(0, .06, 0, .05, .05, .2, WOOD); cyl(0, .26, 0, .34, .34, .05, STONE, PLAIN, 16); at(0, .31, 0, 0, .9, () => jar()) },
		cassette() { box(0, 0, 0, .7, .34, .2, 0x2c2f38); box(0, .34, -.04, .5, .03, .03, AG, GOLD); for (const s of [-1, 1]) { rod([s * .25, .3, -.04], [s * .25, .36, -.04], .015, AG, GOLD); at(s * .24, .15, .1, 0, 1, () => { cyl(0, 0, 0, .1, .1, .015, 0x777c88, GOLD, 14); cyl(0, .015, 0, .075, .02, .01, 0x15161a, PLAIN, 14) }, Math.PI / 2) } box(0, .1, .105, .23, .14, .01, 0xe8dcc0); for (const s of [-1, 1]) at(s * .05, .17, .11, 0, 1, () => cyl(0, 0, 0, .028, .028, .006, 0x222222, PLAIN, 10), Math.PI / 2); for (let i = 0; i < 5; i++) box(-.09 + i * .045, .34, .06, .035, .02, .05, i ? 0xb0b4bc : RED); ball(.12, .28, .1, .012, 0xff3030, GLOW, undefined, undefined, 5) },
	};
	const tentBig = (c = 0x9a5a3a) => { const k = ink(c, CLOTH); for (const s of [-1, 1]) { quad([-1.3, 0, s * 1.1], [1.3, 0, s * 1.1], [1.1, 1.7, 0], [-1.1, 1.7, 0], k); rod([s * 1.1, 0, 0], [s * 1.1, 1.8, 0], .05, WOOD) } tri([-1.3, 0, -1.1], [-1.3, 0, 1.1], [-1.1, 1.7, 0], k); quad([-1.1, .01, -.9], [1.2, .01, -.9], [1.2, .01, .9], [-1.1, .01, .9], ink(0x8c2f35, CLOTH)) };
	const mountains = (s = 1, c = 0x7d6b58) => { cyl(0, 0, 0, 1.6 * s, .2 * s, 1.9 * s, c, SOFT, 7); cyl(1.2 * s, 0, .4 * s, 1.1 * s, 0, 1.2 * s, c, SOFT, 6); cyl(-1.2 * s, 0, .3 * s, s, 0, s, c, SOFT, 6) };
	// ---- The rooms ----
	// Each book's: its name | its walls' number, its size (from the middle to a wall; "4x7": a rectangle), their height |
	// walls | floor | sky (+ a ceiling: flat, beams, dome, tent) | what's past the walls | what's in it whatever you've
	// read (the first in the middle) | its things: thing:where it's from (a chapter, or a verse of it):what it is
	const ROOMS = {
		gen: 'The garden|8 8 2.6|hedge|grass|dawn|trees|bigtree flowers willows|light:1:Let there be light;fruit:3:The tree of the knowledge of good and evil;ark:7:Noah’s ark;rainbow:9:The rainbow of the covenant;tower:11:The tower of Babel;stars:15:As many as the stars;ladder:28:Jacob’s ladder;coat:37:Joseph’s robe',
		exo: 'The foot of Sinai|8 8 2.6|rock#8a5f43|sand|red|mountains|campfire tents rocks|basket:2:The basket in the reeds;bush:3:The burning bush;lamb:12:The Passover lamb;sea:14:The sea parted;manna:16:Bread from heaven;tablets:20:The ten commandments;covenant:25:The ark of the covenant;calf:32:The golden calf',
		lev: 'The tabernacle|4 5x8 4|cloth#6a3f9a|sand|noon+tent||incense goldposts|altar:1:The altar of burnt offering;goat:16:The scapegoat;lampstand:24:The lampstand kept burning;shofar:25:The trumpet of Jubilee',
		num: 'The wilderness camp|6 8 2.6|sand#c9a066|sand|noon|dunes|campfire tents banners|glorycloud:9:The cloud over the tabernacle;grapes:13:The grapes of Eshcol;bud:17:Aaron’s staff in bud;serpent:21:The bronze serpent;donkey:22:Balaam’s donkey;star:24:A star out of Jacob',
		deu: 'The lookout on Nebo|12 7 2.6|rock#9a7a5a|rock|dusk|mountains|cairn rocks|tablets:5:The commandments again;door:6:Words on the doorposts;stones:27:The stones of the law;mountain:34:The land seen from Nebo',
		jos: 'Jericho’s fallen walls|8 7.5 2.7|ruin#c8a46c|sand|noon|palms|rubble pots|rope:2:Rahab’s scarlet cord;stones:4:Twelve stones from the Jordan;shofar:6:The ram’s horn at Jericho;sun:10:The day the sun stood still',
		jdg: 'A threshing floor by night|12 6.5 2.6|rock#5f5a4c|rock#a08d6a|night|hills|torches wheat|palm:4:Deborah’s palm;fleece:6:Gideon’s fleece;torch:7:Torches in jars;pillars:16:Samson’s pillars',
		rut: 'The barley field|4 7x8 2.6|reed|soft#c9a54a|dawn|hills|cart wheat|wheat:2:Gleaning in Boaz’s field;barley:3:Six measures of barley;sandal:4:The sandal of redemption',
		'1sa': 'Shepherd’s hills|6 8 2.6|stone#8f9078|grass|noon|hills|campfire rocks|lamp:3:The lamp where Samuel slept;horn:16:The horn of oil;harp:16.23:David’s harp;sling:17:Five smooth stones;spear:26:Saul’s spear and water jug',
		'2sa': 'David’s hall|4 6x8 5|plaster#c89a72|tile#8c5a3c|dusk+beams||throneback banners|crown:5:King over all Israel;covenant:6:The ark comes to Jerusalem;throne:7:A throne established forever;lamb:12:The poor man’s lamb;oak:18:Absalom’s oak',
		'1ki': 'Solomon’s porch|4 6x9 5.5|cedar|marble#e8d8a8|noon+flat||bronzesea goldcolumns|sword:3:Solomon’s judgment;temple:6:The temple;jar:17:The jar of flour that was not used up;altar:18:Fire on Mount Carmel;cloud:18.44:A cloud like a man’s hand;ox:19:Elisha’s oxen',
		'2ki': 'Beside the Jordan|6 7.5 2.6|reed#8f8a4a|grass#7d8a45|red|sea|pond reeds rocks|firechariot:2:The chariot of fire;jars:4:The widow’s oil;basin:5:Naaman washed clean;scroll:22:The Book of the Law found;broken:25:Jerusalem’s broken wall',
		'1ch': 'The hall of names|4 4.5x9 4.5|stone#b8a58c|tile#6c5a4a|dusk+beams||table shelves|scrolls:1:The names from Adam on;spear:11:David’s mighty men;covenant:15:The ark carried with singing;harp:25:The temple musicians;gold:29:Gifts for the temple',
		'2ch': 'The temple court|8 8 3|marble#dcd0b8|marble|noon|city|altarbig goldcolumns|temple:5:Glory fills the temple;shield:9:Solomon’s gold shields;harp:20:Singers before the army;scroll:34:The book found again;lamb:35:Josiah’s Passover',
		ezr: 'The rebuilding site|4 6x7 2.7|ruin#cdb58a|sand#c2ab84|dawn|city|scaffold rubble|cup:1:The temple’s vessels returned;cornerstone:3:The foundation laid;letter:6:Darius’s decree;book:7:Ezra the scribe',
		neh: 'On the wall of Jerusalem|4 4x9.5 2.6|stone#c4a878|rock#b09a78|dusk|city|brazier torches|cups:2:The king’s cupbearer;gate:3:The gates rebuilt;wall:6:The wall finished;book:8:The Law read aloud',
		est: 'The palace of Susa|8 7 5|cloth#5a2f7a|mosaic#d8c8e0|night+dome||feast goldcolumns drapes|crown:2:Esther’s crown;sceptre:5:The golden sceptre;horse:6:Mordecai on the king’s horse;ring:8:The king’s signet ring',
		job: 'The ash heap|12 7.5 2.6|rock#4a4c55|soft#6b6660|storm|mountains|ashes rocks|shard:2:A broken piece of pottery;rock:19.25:My Redeemer lives;scales:31:Honest scales;whirl:38:The voice from the whirlwind;ox:40:Behemoth;lamb:42:Twice as much as before',
		psa: 'The green pastures|8 9 2.6|hedge#4f7f45|grass|dawn|hills|pond willows flowers|tree:1:A tree by streams of water;staff:23:Your rod and your staff;harp:33:Praise him with the harp;deer:42:As the deer pants;lamp:119.105:A lamp to my feet;mountain:121:I lift my eyes to the hills;dove:55:Wings like a dove;trumpet:150:Praise him with the trumpet',
		pro: 'Wisdom’s house|8 7 4.5|plaster#d8b27a|mosaic#c89a5a|noon+beams||sevenpillars shelves|seven:9:Wisdom’s seven pillars;scales:11:An accurate weight;apples:25:Apples of gold;sword:27:Iron sharpens iron;gems:31:Worth more than rubies',
		ecc: 'The room of evening|12 6 4.5|stone#7a7488|plank#6a5848|dusk+beams||sundial candles|sun:1:The sun rises and sets;hourglass:3:A time for everything;cord:4:A cord of three strands;bread:11:Bread on the waters;bowl:12:The golden bowl',
		sol: 'The locked garden|8 6.5 2.8|hedge#5a7a48|grass#6f9a50|dusk|trees|fountain flowers trellis|lily:2:A lily among thorns;gate:4:A garden locked;dove:5:My dove, my perfect one;ring:8:A seal over your heart',
		isa: 'The throne room, high and lifted up|8 8.5 6.5|marble#c9c4dc|marble#dcd8ea|gold+dome||coalaltar columns smoke|coal:6:The coal from the altar;child:9:Unto us a child is born;stump:11:A shoot from the stump;eagle:40:Wings like eagles;sandal:52:Beautiful feet;lamb:53:Like a lamb to the slaughter;sun:60:Arise, shine',
		jer: 'The potter’s house|4 5.5x6.5 3.6|plaster#b5714a|rock#8f6a50|red+beams||potter pots|almond:1:The almond branch;vase:18:The potter’s wheel;figs:24:Good figs and bad;yoke:27:The yoke;heartwritten:31:The law on their hearts;scroll:36:The scroll read and burned;well:38:The cistern',
		lam: 'The burned city|6 7 2.7|ruin#5f5753|soft#5a5350|red|ruins|rubble deadtrees|ruin:1:How deserted lies the city;sun:3:New every morning;fallen:5:The fallen crown',
		eze: 'By the Kebar canal|8 8 3.2|glazed|sand#b9a06c|aurora|palms|river reeds|wheelwithin:1:A wheel within a wheel;scroll:3:The scroll sweet as honey;stoneheart:36:A heart of flesh for a heart of stone;bones:37:The valley of dry bones;temple:40:The temple measured;river:47:The river from the temple',
		dan: 'Babylon|4 6x9 5.5|glazed|tile#b89a50|night+beams||feast lionstatues torches|statue:2:The statue in the dream;furnace:3:The fiery furnace;writing:5:The writing on the wall;lion:6:The lions’ den;throne:7:The Ancient of Days;ram:8:The ram with two horns',
		hos: 'The vineyard|4 6.5x7.5 2.6|hedge#7a7a3c|soft#8a6a45|dusk|hills|trellis2 vines|ring:2:Betrothed forever;whirl:8:Sow the wind, reap the whirlwind;rope:11:Cords of love;lily:14:Blossoming like a lily',
		joe: 'The stripped field|6 7 2.6|reed#a08a5a|soft#a58250|red|dunes|deadtree deadtrees|locust:1:The locust swarm;tongues:2:I will pour out my Spirit;plow:3:Plowshares into swords',
		amo: 'The orchard at Tekoa|4 7x7 2.6|stone#9c8a66|grass#8f9450|noon|hills|figtree rocks|lion:3:The lion has roared;stream:5:Justice like a river;plumb:7:The plumb line;summer:8:A basket of summer fruit;tent:9:David’s fallen tent',
		oba: 'The cleft of the rock|12 5 4.2|rock#b0593a|rock#a5603f|dusk|mountains|cairn rocks|nest:1.4:A nest among the stars;mountain:1.17:Mount Zion',
		jon: 'Inside the great fish|12 6 3.8|ribs|flesh|deep+ribs||bile seaweed|stormboat:1:The ship in the storm;fish:2:The great fish;city:3:Nineveh;plant:4:The plant and the worm',
		mic: 'Bethlehem’s hills|6 7 2.6|stone#87886f|grass#59734a|night|hills|sheepfold rocks|plow:4:Swords into plowshares;manger:5:Out of Bethlehem;scales:6:Do justice, love mercy;sea:7:Sins cast into the sea',
		nah: 'Nineveh’s flooded gate|4 6x7 4|glazed#7a4a3a|wet|storm|ruins|brokencolumn rubble|storm:1:His way is in the whirlwind;firechariot:2:Chariots flashing;locust:3:Like locusts, flown away',
		hab: 'The watchtower|12 5 2.6|stone#a08c74|plank#8a6a48|dusk|valley|telescope torches|net:1:Caught in the net;watch:2:At my watch;fig:3:Though the fig tree does not bud;deer:3.19:Feet like a deer’s',
		zep: 'Jerusalem by lamplight|4 4x8 4|stone#6d6a78|rock#5d5a66|night|city|brazier lampposts|lamp:1:Searched with lamps;lamb:2:Pastures for flocks;harp:3:He sings over you',
		hag: 'The half-built temple|4 6x7 3|ruin#d4c4a0|marble#cdbf9c|noon|mountains|scaffold timber|purse:1:A purse with holes;temple:2:The greater glory;ring:2.23:Like a signet ring',
		zec: 'The myrtle hollow|8 7 2.6|hedge#35604a|grass#3f6a4c|aurora|trees|lampcentre myrtles|horse:1:The horseman among the myrtles;lampstand:4:Not by might nor by power;flying:5:The flying scroll;crown:6:The crown for the Branch;donkey:9:Your king comes on a donkey;coins:11:Thirty pieces of silver',
		mal: 'The storehouse|4 5x7 4.2|plank#8a6038|plank#6a4a30|gold+beams||refiner barrels|door:1:Someone to shut the doors;tithe:3:The storehouse full;furnace:3.3:The refiner’s fire;sun:4:The sun of righteousness',
		mat: 'The mount by Galilee|8 8.5 2.6|stone#a8a486|grass#7a9a55|noon|sea|teachersseat flowers rocks|star:2:The star over Bethlehem;mountain:5:The sermon on the mount;rock:7:The house on the rock;pearl:13:The pearl of great price;keys:16:The keys of the kingdom;lamp:25:Lamps kept lit;cup:26:The cup;tomb:28:He is not here',
		mar: 'Peter’s house, Capernaum|4 6x6.5 3.4|stone#5a5753|rock#8d7a62|noon+hole||hearth nets pots|dove:1:The Spirit like a dove;bed:2:Take up your mat;stormboat:4:Peace, be still;fishes:6:Five loaves and two fish;mites:12:The widow’s two coins;thorns:15:The crown of thorns;tomb:16:The stone rolled away',
		luk: 'The inn and the stable|4 6x7.5 3.4|plank#7f5a38|straw|night+beams||mangerbig barrels lanterns|manger:2:The manger;donkey:10:The good Samaritan;lamb:15:The lost sheep;ring:15.22:The ring for the son who came home;tree:19:Zacchaeus’s sycamore;cross:23:The cross;bread:24:Known in the breaking of bread',
		joh: 'The upper room|4 6x8 4.2|plaster#e0cda8|plank#8a6a48|gold+beams||longtable candles|light:1:The light shines in the darkness;waterjars:2:Water into wine;well:4:Living water;door:10:The door of the sheep;towel:13:The basin and towel;vine:15:The true vine;cross:19:It is finished;fishfire:21:Breakfast on the shore',
		act: 'The harbour|4 7x8 2.7|stone#c8b896|plank#9a7a55|noon|sea|crane nets barrels|tongues:2:Tongues of fire;chariot:8:The Ethiopian’s chariot;roadlight:9:The road to Damascus;sheet_:10:The sheet let down;chain:12:Peter’s chains fall off;unknown:17:To an unknown god;wreck:27:The shipwreck;viper:28:The viper on Malta',
		rom: 'A court in Rome|8 8 5.5|marble#d8b8a0|tile#a03a30|noon+dome||judgeseat columns busts|scales:3:Justified freely;basin:6:Buried with him in baptism;heart:8:Nothing can separate us;olive:11:The grafted olive tree;altar:12:A living sacrifice',
		'1co': 'The Corinthian theatre|12 7.5 3|marble#d8c8b0|mosaic#c89a78|dusk|city|stage columns|cornerstone:3:No other foundation;wreath:9:Run for the prize;communion:11:The bread and the cup;mirror:13:Through a mirror, dimly;trumpet:15:The last trumpet',
		'2co': 'The tentmaker’s workshop|6 6.5 3.8|linen#c8a878|plank#8c7050|noon+tent||loom cloths|letter:3:A letter written on hearts;treasure:4:Treasure in jars of clay;tent:5:An earthly tent;seed:9:A cheerful giver;thorn:12:A thorn in the flesh',
		gal: 'The opened prison|4 5x6.5 4|stone#6c665e|rock#77706a|gold+hole||brokenbars chainswall|cross:2:Crucified with Christ;scroll:3:The promise to Abraham;freed:5:The broken yoke;summer:5.22:The fruit of the Spirit;wheat:6:You reap what you sow',
		eph: 'The great library of Ephesus|4 6x8 6|marble#cfd3e0|mosaic#5a6ab0|night+dome||armourstand shelves columns|ring:1:Sealed with the Spirit;broken:2:The dividing wall torn down;light:5:Children of light;helmet:6:The armor of God',
		phi: 'The riverside at Philippi|8 7 2.6|hedge#6f8a4a|grass#7fa35a|gold|mountains|pond willows flowers|chain:1:My chains for Christ;cross:2:Even death on a cross;stars:2.15:Shining like stars;prize:3:Press on toward the prize;shield:4:The peace that guards your heart',
		col: 'The colonnade of Colossae|12 7 4.8|marble#a8c4b4|marble#c8dcd0|noon+hole||globe columns|light:1:The image of the invisible God;cross:2:The debt nailed to the cross;clothes:3:Clothed with compassion;salt:4:Seasoned with salt',
		'1th': 'Above the clouds|12 7.5 2.6|cloudwall|cloudfloor|noon|clouds|sundial clouds|letter:1:Faith heard of everywhere;prize:2:Our crown of rejoicing;trumpet:4:The trumpet of God;helmet:5:The hope of salvation as a helmet',
		'2th': 'The shut room|6 5.5 4.4|stone#4c5266|tile#5a607a|storm+flat||brazier chainswall|fire:1:In blazing fire;temple:2:Stand firm;bread:3:Working for bread',
		'1ti': 'The house of faith|4 5.5x7 4|plaster#c8d0b0|plank#94754c|noon+beams||table shelves|wreck:1:The shipwreck of faith;pillar:3:The pillar of the truth;wreath:4:Training for godliness;coins:6:The love of money',
		'2ti': 'The last cell|4 3.8x5 3.2|stone#5c5650|rock#4c4844|dusk+hole||cot chainswall|tongues:1:Fan it into flame;shield:2:A good soldier;book:3:All Scripture;prize:4:The crown of righteousness;cloak:4.13:The cloak and the scrolls',
		tit: 'The coast of Crete|8 6.5 2.6|plaster#f0ece0|rock#e0d6c0|noon|sea|amphora whitepots|ship:1:Left in Crete;sun:2:The blessed hope;basin:3:The washing of rebirth',
		phm: 'Philemon’s guest room|4 4.5x5 3.2|plaster#d0906a|plank#7a5638|dusk+beams||rug pots|chain:1.10:Onesimus, born in my chains;letter:1.19:I, Paul, write this;bed:1.22:Prepare a guest room',
		heb: 'The Most Holy Place|4 5x5 5|gold|marble#e0c890|gold+flat||veil goldcolumns|twoEdged:4:Sharper than any two-edged sword;throne:4.16:The throne of grace;anchor:6:An anchor for the soul;covenant:9:Behind the second veil;stars:11:By faith;wreath:12:The race set before us',
		jam: 'The farmhouse kitchen|4 5x6 3.3|plaster#d8c08a|tile#a8623c|noon+beams||table barrels|mirror:1:Not a forgetful hearer;horse:3:A bit in a horse’s mouth;ship:3.4:A small rudder;cloud:4:A mist that vanishes;wheat:5:Waiting for the harvest',
		'1pe': 'The house of living stones|8 6 4.6|stone#d8ccb0|tile#c8b890|dusk+hole||cornercentre torches|gold:1:Refined by fire;stone:2:Living stones;ark:3:Eight saved through water;lion:5:Like a roaring lion',
		'2pe': 'Before the morning star|12 7 2.6|rock#3f4468|rock#4a4f70|night|mountains|telescope rocks|morning:1:The morning star rises;donkey:2:A donkey spoke;fire:3:The elements melt',
		'1jo': 'The house of light|12 6.5 5|marble#f4ecd8|marble#fff6e0|gold+dome||lightcentre candles|light:1:God is light;horn:2:An anointing;heart:4:God is love;jar:5:The water and the blood',
		'2jo': 'The lady’s doorstep|4 4x4.5 3|plaster#a8b8c8|tile#8090a0|dawn+hole||rug whitepots|heart:1.6:Walk in love;door:1.10:Who to let in;letter:1.12:Paper and ink',
		'3jo': 'Gaius’s hall for travellers|4 4x5.5 3.2|plank#94683c|straw|dusk+beams||hearth barrels|staff:1.6:Sent on their way;scroll:1.13:Pen and ink',
		jud: 'The cliff in the storm|6 6 2.6|rock#3c4250|rock#4a4e58|storm|sea|beacon deadtrees|cloud:1.12:Clouds without rain;wandering:1.13:Wandering stars;fire:1.23:Snatched from the fire;crown:1.25:Glory, majesty, dominion',
		rev: 'The sea of glass|12 9 3.2|jewels|glass|aurora|jerusalem|rainbowthrone crystals|lampstand:1:Seven golden lampstands;door:3:I stand at the door and knock;throne:4:The throne in heaven;sealed:5:The seven seals;horse:6:The white horse;trumpet:8:The seven trumpets;dragon:12:The dragon;jerusalem:21:The new Jerusalem;tree:22:The tree of life',
	};
	// The wings: [name, how many books, their corridor: walls, floor, ceiling; at its end, once all are read]
	const WINGS = [['The Law', 5, 'sand#c8a070', 'sand', 'beams', 'tablets'], ['History', 12, 'stone#a89a88', 'tile#8a6a50', 'beams', 'crown'], ['Wisdom', 5, 'plaster#c8b078', 'mosaic#b08a50', 'flat', 'harp'],
		['Major Prophets', 5, 'marble#a8a0c0', 'marble', 'flat', 'coal'], ['Minor Prophets', 12, 'rock#a8805c', 'rock#a08a70', 'beams', 'scrolls'], ['Gospels & Acts', 5, 'plaster#e0cfa8', 'plank#8a6a48', 'beams', 'cross'],
		['Paul’s letters', 13, 'marble#d0b8a8', 'tile#9a4a40', 'flat', 'letter'], ['Letters & Revelation', 9, 'marble#b0c8c8', 'mosaic#6a8ab0', 'flat', 'jerusalem']];
	// Your own wing: a room for each of your categories (cats(): 'my:' and its id), in one of these looks
	const LOOKS = ['plaster#e6d8bc|plank|noon+beams||x candles', 'hedge|grass|dawn||x flowers', 'marble|mosaic#8aa0b0|gold+dome||x columns', 'cedar|plank#a87850|dusk+beams||x shelves', 'stone#b8b0a4|tile#7a8a6a|noon||x trellis', 'linen|straw|gold+tent||x pots'];
	const myCats = () => guest ? (guest.d.cats || []).map(([id, name]) => ({id, name})) : cats();
	const catOf = key => String(key).startsWith('my:') ? myCats().find(c => c.id === key.slice(3)) : undefined;
	const exists = key => key === 'hall' || key === 'mine' || !!ROOMS[key] || /^w\d$/.test(key) || !!catOf(key);
	// Rooms only you see: S.closed: {room: when it was closed (less than 0: opened)}; a friend's: d.closed, the books' (what's in one is never sent)
	const isShut = key => guest ? !!guest.d.closed?.includes(key) : key in (S.closed || {}) ? S.closed[key] > 0 : !!catOf(key)?.hid;
	const setShut = (key, on) => { (S.closed ||= {})[key] = on ? Date.now() : -Date.now(); persist(); publish(0); toast(on ? 'Only you see this room' : 'Friends who visit see this room') };
	const raw = t => `<span translate="no">${esc(t)}</span>`; // (your own words: not put in the interface's language)
	// The great hall's: [its key, the thing, its name, what's counted (numbers()), what it's for (#: how many), how many for it
	// and then for each better one: bigger, on a finer stand, where it stands already]
	const FEATS = [['read', 'scroll', 'The scrolls', 'verses', '# verses read', 100, 1000, 5000, 15000], ['books', 'book', 'The bookshelf', 'books', '# books finished', 3, 10, 25, 50], ['ot', 'temple', 'The Old Testament', 'ot', 'All 39 books', 1], ['nt', 'cross', 'The New Testament', 'nt', 'All 27 books', 1],
		['again', 'gems', 'Well-worn pages', 'again', '# verses read again', 100, 1000, 5000, 15000], ['long', 'pillar', 'A long sitting', 'day', '# chapters in a day', 10, 20, 40], ['night', 'candle', 'Songs in the night', 'night', '# chapters after midnight', 5, 25, 100], ['sunday', 'dove', 'A day of rest', 'sunday', '# chapters on Sundays', 10, 50, 200],
		['d7', 'torch', 'Seven days’ fire', 'streak', '7 days in a row', 7], ['d30', 'lamp', 'Thirty days’ oil', 'streak', '30 days in a row', 30], ['d100', 'lampstand', 'It never went out', 'streak', '# days in a row', 100, 200, 365],
		['f3', 'cord', 'A cord of three strands', 'friends', '3 friends', 3], ['f7', 'vine', 'The branches', 'friends', '7 friends', 7], ['f12', 'stones', 'Twelve stones', 'friends', '# friends', 12, 40, 70],
		['saved', 'heart', 'Hidden in your heart', 'saved', '# verses saved', 10, 100, 500, 1000], ['marked', 'rainbow', 'Your colours', 'marked', '# verses highlighted', 10, 100, 500, 1000], ['said', 'letter', 'A word in season', 'comments', '# comments', 10, 50, 250],
		['voice', 'cassette', 'Your voice', 'recordings', '# verses recorded', 10, 100, 1000], ['herald', 'trumpet', 'A herald', 'recordings', '# verses recorded', 500, 2000, 7000], ['tags', 'keys', 'The translator’s keys', 'tags', '# verses translated', 10, 100, 1000], ['build', 'cornerstone', 'A master builder', 'tags', '# verses translated', 500, 2000, 7000], ['edits', 'plumb', 'A true line', 'edits', '# verses corrected', 10, 50, 250]];
	const WALLS = {hedge: [0x4a7a3c, SOFT], rock: [0x8a7560, SOFT], sand: [0xc9a066, BLOCK], stone: [0xa39c92, BLOCK], ruin: [0xc8a46c, BLOCK], cloth: [0xa04a3a, CLOTH], linen: [0xe0d0b0, CLOTH], reed: [0xb8a868, REED], plaster: [0xd8c4a0, PLAIN], cedar: [0x9a5a34, PLANK], plank: [0x7d5733, PLANK], marble: [0xe6e0d6, MARBLE], glazed: [0x2f5aa8, BLOCK], gold: [0xe0a840, GOLD], ribs: [0xa04848, SOFT], cloudwall: [0xf0f2fa, SOFT], jewels: [0x70c8c0, GOLD],
		brick: [0xa8523c, BRICK], damask: [0x8a3444, PAPERED], tilework: [0x2a8a92, HEXA], starry: [0x1b2a60, STARRY], glass: [0xf0e4d0, GLASS]}; // (these: the shop's)
	const FLOORS = {grass: [0x6a9a48, SOFT], sand: [0xd8b47a, SOFT], soft: [0x8a6a45, SOFT], rock: [0x9a8a74, SOFT], tile: [0x8a6a50, TILE], mosaic: [0xb08a50, TILE], marble: [0xe6e0d6, MARBLE], plank: [0x8a6a48, PLANK], straw: [0xd0ac58, SOFT], flesh: [0x9a4038, SOFT], wet: [0x4a7088, WATER], cloudfloor: [0xf4f6ff, SOFT], glass: [0x68b8d0, WATER], checks: [0xe6dcc8, CHECKS], parquet: [0xa8723c, HERRING], comb: [0xc88a4a, HEXA], stars: [0x1b2a60, STARRY], lights: [0xe0d4c0, GLASS]};
	// Whatever a room can be made of does for its walls and its floor: [on a wall, on a floor], where its name's not the same
	const BOTH = [['cloudwall', 'cloudfloor'], ['tilework', 'comb'], ['starry', 'stars'], ['glass', 'lights'], ['sand', 'sandstone'], ['ruin', 'sandstone'], ['dunes', 'sand'], ['water', 'glass']];
	const onWall = f => BOTH.find(x => x[1] === f)?.[0] || f, onFloor = w => BOTH.find(x => x[0] === w)?.[1] || w;
	for (const [a, b, to] of [[WALLS, FLOORS, onFloor], [FLOORS, WALLS, onWall]]) for (const k of Object.keys(a)) b[to(k)] ||= a[k];
	// Sky: [overhead, at the horizon, the sun's light, light from all round, the sun's height, its stars, how thick the air is]
	const SKIES = {noon: [0x3f86d8, 0xbcd8ee, 0xfff0d8, 0x9aa8b8, .9, 0, .006], dawn: [0x5a8ad0, 0xffd0a0, 0xffd8a8, 0xa09aa8, .35, 0, .01], dusk: [0x3a3a78, 0xf09060, 0xffb070, 0x88809a, .25, .3, .01], night: [0x070b24, 0x24305c, 0x8aa0d8, 0x59648c, .7, 1, .008], red: [0x5a2a38, 0xe07848, 0xffa070, 0x967a78, .3, 0, .014],
		storm: [0x1c222e, 0x59646f, 0x8a98a8, 0x747d8a, .8, 0, .022], gold: [0xc88a38, 0xffe8b0, 0xffe0a0, 0xb8a080, .6, 0, .008], aurora: [0x0a1238, 0x3a9a88, 0xa0e8d8, 0x6a88a0, .6, 1, .006], deep: [0x1a0a10, 0x6a2a2c, 0xd08070, 0x90686a, .8, 0, .02],
		winter: [0xa8bcd0, 0xeef4fa, 0xe8f0ff, 0xa8b4c4, .35, 0, .016], rose: [0x8a5a98, 0xffb8c8, 0xffc0c8, 0xb094a8, .3, .15, .009], moon: [0x122048, 0x5878b0, 0xc0d4ff, 0x7484a8, .75, .7, .006]};

	// What stands in a room whatever you've read: in the middle (the first), or along its edge (edge: for each corner)
	const lectern = () => {
		cyl(0, 0, 0, .3, .24, .08, DARK, PLANK, 8); cyl(0, .08, 0, .08, .06, .85, WOOD, PLANK, 8);
		at(0, .98, 0, 0, 1, () => {
			box(0, -.05, 0, .84, .05, .58, WOOD, PLANK); box(0, 0, .27, .84, .05, .04, WOOD, PLANK);
			for (const s of [-1, 1]) at(s * .185, .015, -.01, 0, 1, () => { box(0, 0, 0, .39, .02, .5, 0x6a1f1c); box(0, .02, 0, .36, .05, .46, 0xfaf0d8); for (let i = 0; i < 9; i++) box(0, .07, -.18 + i * .042, i % 4 === 3 ? .2 : .28, .003, .012, 0x6a5a48) }, 0, s * .1);
			box(.03, .085, .06, .025, .004, .44, RED);
		}, .5);
	};
	const crate = () => { box(0, 0, 0, .6, .5, .6, WOOD, PLANK) };
	const barrel = () => { cyl(0, 0, 0, .26, .33, .4, WOOD, PLANK, 12); cyl(0, .4, 0, .33, .26, .4, WOOD, PLANK, 12); for (const y of [.2, .58]) cyl(0, y, 0, .33, .33, .04, IRON, GOLD, 12) };
	const column = (h, c = WHITE, m = MARBLE) => { box(0, 0, 0, .7, .15, .7, c, m); cyl(0, .15, 0, .26, .21, h - .4, c, m, 12); cyl(0, h - .4, 0, .22, .36, .25, c === WHITE ? AU : c, c === WHITE ? GOLD : m, 12); box(0, h - .15, 0, .76, .15, .76, c, m) };
	const slab = (w, d, h = .78, c = WOOD) => { box(0, h - .08, 0, w, .08, d, c, PLANK); for (const x of [-1, 1]) for (const z of [-1, 1]) box(x * (w / 2 - .08), 0, z * (d / 2 - .08), .09, h - .08, .09, c, PLANK) };
	const MID = {
		bigtree() { rods([[0, 0, 0], [.15, 1.4, 0], [-.05, 2.6, .05], [0, 3.6, 0]], [.46, .34, .26, .16], DARK, PLANK, 0, 9); around(6, 1.3, (x, z, t, i) => { rods([[.08, 1.75, .02], [x * .55, 2.45, z * .55], [x, 3.1, z]], .15, DARK, PLANK, .06); ball(x, 3.3 + .3 * (i % 2), z, 1.05, i % 2 ? 0x5a9a42 : 0x4a8a3a, SOFT, .8) }); ball(0, 4.1, 0, 1.3, 0x62a548, SOFT, .9); around(6, 1.3, (x, z, t, i) => { for (const d of [-.45, .5]) ball(x + .84 * Math.cos(t + d), 3.3 + .3 * (i % 2) - .5, z + .84 * Math.sin(t + d), .11, 0xe0503a) }) },
		campfire() { around(8, .6, (x, z) => ball(x, .06, z, .16, STONE, SOFT, .12, undefined, 6)); for (let i = 0; i < 3; i++) at(0, .08, 0, i * 1.05, 1, () => rod([-.45, 0, 0], [.45, .1, 0], .07, DARK, PLANK)); fire(1.7, .08) },
		incense() { box(0, 0, 0, .7, 1, .7, AU, GOLD); at(0, 1, 0, 0, .7, () => fire()); swirlUp() },
		cairn() { stones(12); at(0, .35, 0, 1, .8, () => stones(9)); at(0, .7, 0, 2, .6, () => stones(6)) }, rubble() { at(0, 0, 0, 0, 1.8, () => stones(11, 0xc8a46c)); at(.5, 0, .6, 1, 1.2, () => stones(7, 0xb8945c)) },
		torches() { around(4, .5, (x, z) => { rod([x * 1.4, 0, z * 1.4], [0, .9, 0], .04, WOOD) }); cyl(0, .8, 0, .2, .4, .2, IRON, GOLD); at(0, .95, 0, 0, 1.2, () => fire()) }, brazier() { this.torches() }, cart() { box(0, .5, 0, 1.8, .1, 1, WOOD, PLANK); for (const z of [-1, 1]) { box(0, .6, z * .5, 1.8, .35, .06, WOOD, PLANK); at(-.2, .05, z * .62, 0, 1.1, () => wheel()) } ball(0, .7, 0, .8, 0xe0b850, SOFT, .45, .45); rod([.9, .5, 0], [1.9, .1, 0], .05, WOOD) },
		throneback() { at(0, 0, 0, 0, 1.7, throne) }, bronzesea() { around(6, .8, (x, z, t) => at(x, 0, z, Math.PI / 2 - t, 1, () => beast('ox'))); filled(.62, .9, 1.35, .5, 0xc08040, GOLD, 0x3a9ac0, 18) },
		pond() { around(16, 1.5, (x, z, t, i) => ball(x, .03, z, .24, STONE, SOFT, .13, undefined, 6)); cyl(0, .02, 0, 1.45, 1.45, .03, 0x3a8ab0, WATER, 20); around(4, .9, (x, z) => { ball(x, .06, z, .2, LEAF, SOFT, .015); ball(x, .1, z, .07, 0xf6cfd8) }, .4) },
		table() { slab(2, 1); at(-.4, .78, 0, .3, .7, () => roll(.1), -1.4); at(.5, .78, 0, 0, .5, () => THINGS.candle()) }, feast() { slab(2.6, 1.1, .7, DARK); box(0, .7, 0, 2.7, .015, .5, PURPLE, CLOTH); for (const x of [-.9, .9]) at(x, .71, 0, 0, .5, () => THINGS.cup()); at(0, .71, 0, 0, .7, () => THINGS.summer()); at(.45, .71, .1, 0, .6, bread); at(-.45, .71, .1, 0, .5, () => THINGS.candle()) }, longtable() { slab(3, 1); for (let i = 0; i < 5; i++) { at(-1.2 + i * .6, .78, .25, 0, .3, () => THINGS.cup()); at(-1 + i * .5, .78, -.2, 0, .35, bread) } for (const z of [-1, 1]) at(0, 0, z * .85, 0, 1, () => slab(2.8, .3, .42)) },
		altarbig() { box(0, 0, 0, 2.2, .25, 2.2, STONE, BLOCK); at(0, .25, 0, 0, 1.7, () => THINGS.altar()) }, scaffold() { for (const x of [-1, 1]) for (const z of [-1, 1]) rod([x * .9, 0, z * .7], [x * .9, 3, z * .7], .05, WOOD); for (const y of [1.2, 2.4]) box(0, y, 0, 2, .06, 1.5, WOOD, PLANK); rod([-.9, 0, .7], [.9, 1.2, .7], .035, WOOD); rod([.9, 1.2, .7], [-.9, 2.4, .7], .035, WOOD); box(0, 0, 0, 1.2, .9, .8, 0xd8c8a0, BLOCK); for (let i = 0; i < 4; i++) box(-.5 + i * .3, 1.26, 0, .26, .18, .4, 0xd8c8a0, BLOCK) },
		ashes() { ball(0, 0, 0, 1.5, 0x77726c, SOFT, .5); cyl(.2, .4, 0, .12, 0, .4, 0xff6a20, FIRE, 5); at(.7, .15, .5, 0, .6, () => stones(5)) }, sevenpillars() { around(7, 1.35, (x, z) => { cyl(x, .2, z, .12, .1, 2.6, WHITE, MARBLE); cyl(x, 2.8, z, .2, .2, .1, AU, GOLD) }); cyl(0, 0, 0, 1.6, 1.6, .2, WHITE, MARBLE, 14); cyl(0, 2.9, 0, 1.6, .3, .6, CLAY, PLAIN, 14); at(0, .2, 0, 0, 1, () => THINGS.book()) },
		sundial() { cyl(0, 0, 0, .7, .6, .2, STONE, MARBLE, 14); cyl(0, .2, 0, .3, .25, .6, STONE, MARBLE); cyl(0, .8, 0, .6, .6, .08, 0xc08040, GOLD, 18); cut([[0, .88], [.45, .88], [0, 1.3]], -.02, .04, AU, GOLD) }, fountain() { filled(0, 1.4, 1.4, .4, WHITE, MARBLE, 0x4aa0c8, 16, .7); cyl(0, .2, 0, .18, .14, 1.1, WHITE, MARBLE); filled(1.3, .15, .6, .2, WHITE, MARBLE, 0x4aa0c8); around(8, .6, (x, z) => rod([x * .9, 1.48, z * .9], [x * 1.3, .4, z * 1.3], .02, 0x9ad8f0, WATER)) },
		coalaltar() { cyl(0, 0, 0, 1.4, 1.4, .15, WHITE, MARBLE, 16); cyl(0, .15, 0, 1.1, 1.1, .15, WHITE, MARBLE, 16); at(0, .3, 0, 0, 1.4, throne); around(6, 1.25, (x, z) => at(x, .15, z, 0, .45, () => { cyl(0, 0, 0, .1, .05, 1.6, AU, GOLD); at(0, 1.6, 0, 0, .8, () => fire()) }), .5) }, potter() { at(0, 0, 0, 0, 1.4, THINGS.vase); at(.9, 0, .4, 0, 1, () => jar()); ball(-.8, .2, .2, .35, CLAY, SOFT, .25) }, river() { box(0, 0, 0, 1.6, .03, 3.2, 0x3a8a98, WATER); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) ball(s * .85, .03, -1.5 + i * .43, .2, STONE, SOFT, .1, undefined, 6) },
		trellis2() { for (const x of [-1, 0, 1]) for (const z of [-1, 1]) rod([x * 1.2, 0, z * .7], [x * 1.2, 2.3, z * .7], .05, WOOD); for (let i = 0; i < 7; i++) rod([-1.3 + i * .43, 2.3, -.8], [-1.3 + i * .43, 2.3, .8], .03, WOOD); for (let i = 0; i < 16; i++) { ball(-1.2 + (i % 8) * .34, 2.35, i < 8 ? -.5 : .5, .25, LEAF, SOFT, .12, undefined, 6); if (i % 2) cyl(-1.2 + (i % 8) * .34, 1.95, i < 8 ? -.5 : .5, .02, .1, .3, 0x5c2a78, GOLD, 6) } slab(1.4, .5, .45) }, deadtree() { at(0, 0, 0, 0, 1.3, dead) }, figtree() { at(0, 0, 0, 0, 2.4, () => THINGS.fig()) }, bile() { cyl(0, .02, 0, 1.4, 1.4, .02, 0x7a9a3a, WATER, 18); at(.3, .05, 0, .5, .6, () => boat(false)); at(-.6, .04, .5, 2, .7, () => THINGS.bones()) },
		sheepfold() { around(9, 1.4, (x, z, t, i) => { if (i) at(x, 0, z, -t + Math.PI / 2, 1, () => { box(0, 0, 0, .95, .5, .2, STONE, BLOCK) }) }); at(.3, 0, .2, 1, .8, () => beast('lamb')); at(-.4, 0, -.2, 3, .7, () => beast('lamb')); at(.1, 0, -.6, 5, .5, () => beast('lamb')) }, brokencolumn() { at(0, 0, 0, 0, 1.5, () => { box(0, 0, 0, .7, .15, .7, STONE, BLOCK); cyl(0, .15, 0, .26, .22, .8, STONE, BLOCK, 12) }); at(.6, .28, .6, .6, 1, () => rod([-1, 0, 0], [1, 0, 0], .3, STONE, BLOCK, .3, 12)) }, telescope() { cyl(0, 0, 0, 1.1, 1.1, .15, STONE, BLOCK, 12); around(3, .5, (x, z) => rod([x, .15, z], [0, 1.2, 0], .04, WOOD)); rod([-.5, 1, 0], [.6, 1.7, 0], .1, 0xc08040, GOLD, .14, 10) }, lampcentre() { at(0, 0, 0, 0, 2, () => THINGS.lampstand()); for (const s of [-1, 1]) at(s * 1.2, 0, 0, 0, 1.6, () => THINGS.olive()) }, refiner() { at(0, 0, 0, 0, 1.7, () => THINGS.furnace()) },
		teachersseat() { ball(0, 0, 0, 1.3, 0x9a927c, SOFT, .55); at(0, .5, 0, 0, 1, () => { box(0, 0, 0, .7, .35, .6, STONE, SOFT); box(0, .35, -.25, .7, .5, .12, STONE, SOFT) }) }, hearth() { cyl(0, 0, 0, .8, .8, .3, STONE, BLOCK, 12); at(0, .3, 0, 0, 1.2, () => fire()); rods([[-.8, 0, 0], [-.6, 1.5, 0], [.6, 1.5, 0], [.8, 0, 0]], .04, IRON, GOLD); rod([0, 1.5, 0], [0, 1.15, 0], .015, IRON); ball(0, .98, 0, .25, IRON, GOLD, .2) }, mangerbig() { at(0, 0, 0, 0, 1.5, () => THINGS.manger()); at(1.1, 0, .4, -1.2, 1, () => beast('donkey')); at(-1.1, 0, .3, 1.2, .9, () => beast('ox')) }, crane() { box(0, 0, 0, 1.2, .3, 1.2, WOOD, PLANK); rod([0, .3, 0], [0, 3.4, 0], .1, WOOD); rod([0, 2.4, 0], [1.6, 3.6, 0], .07, WOOD); rod([1.6, 3.6, 0], [1.6, 1.5, 0], .015, 0xc9b890); at(1.6, 1, 0, 0, 1, crate) },
		judgeseat() { box(0, 0, 0, 2.8, .2, 2.2, WHITE, MARBLE); box(0, .2, 0, 2.2, .2, 1.6, WHITE, MARBLE); at(0, .4, 0, 0, 1.3, throne) }, stage() { for (let i = 0; i < 4; i++) cyl(0, i * .18, 0, 1.6 - i * .28, 1.6 - i * .28, .18, WHITE, MARBLE, 18) }, loom() { for (const s of [-1, 1]) rod([s * .9, 0, 0], [s * .9, 2, 0], .06, WOOD); for (const y of [.3, 1.9]) rod([-1, y, 0], [1, y, 0], .05, WOOD); box(0, .35, 0, 1.5, 1.05, .03, RED, CLOTH); for (let i = 0; i < 16; i++) rod([-.75 + i * .1, 1.4, 0], [-.75 + i * .1, 1.9, 0], .006, WHITE); at(0, 0, .8, 0, 1, () => slab(1, .35, .45)) }, brokenbars() { for (let i = 0; i < 9; i++) { if (i > 2 && i < 6) continue; rod([-1.2 + i * .3, 0, 0], [-1.2 + i * .3, 2.6, 0], .04, IRON, GOLD) } rod([-1.3, 2.6, 0], [1.3, 2.6, 0], .05, IRON, GOLD); at(.1, .05, .9, .5, 1, () => { for (let i = 0; i < 3; i++) rod([-.3 + i * .3, 0, -.9], [-.3 + i * .25, 0, .9], .04, IRON, GOLD) }) },
		armourstand() { cyl(0, 0, 0, 1, 1, .25, WHITE, MARBLE, 14); rod([0, .25, 0], [0, 1.8, 0], .06, WOOD); cyl(0, .9, 0, .22, .32, .7, AG, GOLD, 12); for (const s of [-1, 1]) ball(s * .38, 1.5, 0, .16, AG, GOLD); at(0, 1.35, 0, 0, 1, () => THINGS.helmet()); at(.75, .25, 0, 0, .9, () => THINGS.shield()); at(-.7, .25, 0, 0, 1.2, sword) }, globe() { cyl(0, 0, 0, .7, .4, .4, WHITE, MARBLE, 14); ball(0, 1.5, 0, .8, 0x2a6aa8, GOLD, undefined, undefined, 16); for (let i = 0; i < 9; i++) ball(.62 * Math.cos(i * 2.4) * Math.sin(i + 1), 1.5 + .62 * Math.cos(i + 1), .62 * Math.sin(i * 2.4) * Math.sin(i + 1), .3, 0x5a9a4a, SOFT); ring(0, 1.5, 0, 1.05, .03, AU, GOLD, 0, 1, 24) }, cot() { at(0, 0, 0, 0, 1.7, () => { for (const x of [-1, 1]) for (const z of [-1, 1]) box(x * .5, 0, z * .2, .06, .14, .06, DARK, PLANK); box(0, .12, 0, 1.1, .06, .5, DARK, PLANK); box(0, .18, 0, 1, .05, .45, 0x8a7a60, CLOTH) }) }, amphora() { around(5, .5, (x, z, t, i) => at(x, 0, z, t, 1.3, () => jar(i % 2 ? 0x3a6a9c : WHITE))); at(0, 0, 0, 0, 1.9, () => jar(0x3a6a9c)) }, rug() { box(0, .005, 0, 2.6, .015, 1.8, 0x9a2f35, CLOTH); slab(.9, .9, .4); at(0, .4, 0, 0, .5, () => THINGS.candle()) },
		veil() { for (let i = 0; i < 4; i++) at(-1.5 + i, 0, 0, 0, .7, () => column(4.2, AU, GOLD)); for (const s of [-1, 1]) box(s * 1.05, 0, 0, .8, 2.7, .05, 0x5a2f9a, CLOTH); rod([-1.6, 2.7, 0], [1.6, 2.7, 0], .04, AU, GOLD) }, cornercentre() { box(0, 0, 0, 1.6, .9, 1.2, 0xf0e4c4, BLOCK); box(0, .9, 0, 1.7, .06, 1.3, AU, GOLD) }, lightcentre() { cyl(0, 0, 0, 1.1, .9, .3, WHITE, MARBLE, 16); at(0, .9, 0, 0, 2.2, () => THINGS.light()) }, beacon() { cyl(0, 0, 0, .9, .6, 1.6, 0x59606e, BLOCK, 12); cyl(0, 1.6, 0, .5, .8, .2, IRON, GOLD, 12); at(0, 1.75, 0, 0, 2, () => fire()) }, rainbowthrone() { cyl(0, 0, 0, 1.6, 1.6, .2, 0x60c0b0, GOLD, 18); cyl(0, .2, 0, 1.25, 1.25, .2, 0x8ad8d0, GOLD, 18); at(0, .4, 0, 0, 1.6, throne); [0x30c060, 0x40d880, 0x80f0b0].forEach((c, i) => ring(0, .5, -.6, 2.1 - i * .1, .05, c, GLOW, 0, .5, 24)) },
	};
	// ---- The shop's: {what: [its name, $, how far out it goes, its shape]}. i.: instruments (each fills a room with music:
	// music); o.: furniture. Then what a room's made of: [its name, $] (w, f, s, edge, mid: as in NAMES), and colours (c.) ----
	const GOODS = {
		'i.box': ['Music box', 150, .5, () => {
			cyl(0, 0, 0, .3, .24, .06, DARK, PLANK, 8); cyl(0, .06, 0, .05, .05, .6, DARK, PLANK, 6); cyl(0, .66, 0, .36, .36, .05, WOOD, PLANK, 12);
			box(0, .71, 0, .5, .2, .34, 0x6a2a24, PLANK); box(0, .73, 0, .515, .02, .355, AU, GOLD); box(0, .885, 0, .515, .02, .355, AU, GOLD);
			rod([-.17, .93, .02], [.17, .93, .02], .05, AU, GOLD); for (let i = 0; i < 9; i++) box(-.15 + i * .037, .97, .02 + .02 * Math.sin(i * 2.1), .01, .02, .01, 0xfff0c0, GOLD); for (let i = 0; i < 10; i++) box(-.16 + i * .036, .915, .11, .022, .01, .1, AG, GOLD);
			at(0, .9, -.17, 0, 1, () => { box(0, 0, -.01, .5, .32, .03, 0x6a2a24, PLANK); box(0, .03, .01, .42, .26, .01, 0x7a3a5a, CLOTH) }, -.3); rods([[.25, .8, 0], [.33, .8, 0], [.33, .72, 0]], .012, AU, GOLD) }],
		'i.flute': ['Flute', 200, .5, () => {
			cyl(0, 0, 0, .26, .2, .05, DARK, PLANK, 10); rod([0, .05, 0], [0, .95, 0], .028, WOOD, PLANK); for (const s of [-1, 1]) rods([[0, .9, 0], [s * .16, .98, 0], [s * .17, 1.07, .02]], .014, AU, GOLD);
			at(0, 1.08, .02, 0, 1, () => { rod([-.46, 0, 0], [.46, 0, 0], .027, AG, GOLD); for (const x of [-.46, -.2, .3]) rod([x - .012, 0, 0], [x + .012, 0, 0], .034, AU, GOLD); for (let i = 0; i < 8; i++) cyl(-.12 + i * .062, .024, 0, .02, .02, .012, i % 3 ? AG : AU, GOLD, 6); box(-.34, .02, 0, .07, .015, .035, AU, GOLD) }, 0, .1) }],
		'i.harp': ['Harp', 300, .7, () => {
			box(0, 0, 0, 1, .1, .5, DARK, PLANK); const s = [[-.42, .1], [-.02, .5], [.4, 1.6]], neck = [[-.42, 1.62], [-.2, 1.74], [.08, 1.58], [.4, 1.6]];
			rods(s.map(([x, y]) => [x, y, 0]), [.075, .1, .06], WOOD, PLANK); rods(neck.map(([x, y]) => [x, y, 0]), .045, AU, GOLD); rod([-.42, .1, 0], [-.42, 1.62, 0], .04, AU, GOLD, .032); ball(-.42, 1.7, 0, .075, AU, GOLD);
			const on = (ps, x) => { for (let i = 1; i < ps.length; i++) if (x <= ps[i][0]) { const [a, b] = [ps[i - 1], ps[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) } };
			for (let i = 0; i < 16; i++) { const x = -.36 + i * .046; rod([x, on(s, x), 0], [x, on(neck, x), 0], .005, i % 7 ? 0xf4ecd8 : RED, GLOW, .005, 3) } }],
		'i.roneat': ['Bamboo xylophone', 300, .8, () => {
			const y = x => .34 + .3 * x * x; box(0, 0, 0, .34, .06, .34, DARK, PLANK); cyl(0, .06, 0, .1, .14, .14, 0x7a3a24, PLANK, 8);
			for (let i = 0; i < 15; i++) { const x = (i - 7) / 7 * .82, a = Math.atan(.6 * x); at(x, y(x), 0, 0, 1, () => { box(0, -.16, 0, .13, .15, .3, i % 2 ? 0x7a3a24 : 0x6a3020, PLANK); box(0, .015, 0, .085, .025, .42 - Math.abs(i - 3) * .008, i % 2 ? 0xd8a860 : 0xc8944c, PLANK) }, 0, a) }
			for (const s of [-1, 1]) { rods([[s * .88, .4, 0], [s * .97, .72, 0], [s * .92, .86, 0]], .035, AU, GOLD, .015); at(s * .16, .46, .14, s * .5, 1, () => { rod([0, 0, 0], [0, .06, .34], .01, WOOD, PLANK); ball(0, 0, 0, .035, RED, CLOTH) }) } }],
		'i.khim': ['Dulcimer', 300, .8, () => {
			for (const [x, z] of [[-.6, .2], [.6, .2], [-.42, -.2], [.42, -.2]]) rod([x, 0, z], [x * .95, .56, z], .028, DARK, PLANK);
			at(0, .56, 0, 0, 1, () => { const p = [[-.72, -.28], [.72, -.28], [.52, .28], [-.52, .28]]; at(0, 0, 0, 0, 1, () => { cut(p, 0, .1, 0x8a4a28, PLANK); cut(p.map(([x, y]) => [x * .93, y * .86]), .1, .012, 0xd8b070, PLANK) }, -Math.PI / 2);
				for (let i = 0; i < 12; i++) { const z = .22 - i * .04, w = .64 - i * .0145; rod([-w, .135, z], [w, .135, z], .003, 0xfff0c0, GOLD, .003, 3) } for (const x of [-.24, .24]) box(x, .11, 0, .02, .026, .46, DARK, PLANK);
				for (const s of [-1, 1]) at(s * .1, .16, .2, s * .4, 1, () => { rod([0, 0, 0], [0, .03, .3], .008, 0xd8b070, PLANK); ball(0, 0, 0, .02, WHITE, PLAIN) }) }) }],
		'i.bells': ['Bells', 350, .9, () => {
			for (const s of [-1, 1]) { box(s * .85, 0, 0, .12, .08, .6, DARK, PLANK); rod([s * .85, .08, 0], [s * .85, 1.75, 0], .05, WOOD, PLANK); ball(s * .85, 1.8, 0, .07, AU, GOLD) } rod([-.9, 1.6, 0], [.9, 1.6, 0], .045, WOOD, PLANK);
			for (let i = 0; i < 7; i++) { const x = -.66 + i * .215, r = .125 - i * .011, y = 1.36 - r * 2.2; rod([x, y + r * 2, 0], [x, 1.6, 0], .008, DARK); cyl(x, y + r * .5, 0, r * .72, r * .5, r * 1.3, AU, GOLD, 10); cyl(x, y, 0, r, r * .72, r * .5, AU, GOLD, 10, true); ball(x, y + r * 1.85, 0, r * .5, AU, GOLD, r * .3); ball(x, y - .01, 0, r * .26, IRON, GOLD) } }],
		'i.organ': ['Pipe organ', 500, 1.1, () => {
			box(0, 0, -.1, 1.9, .95, .6, DARK, PLANK); box(0, .7, .32, 1.3, .06, .34, WOOD, PLANK); box(0, .76, .36, 1.16, .03, .2, 0xf8f0e0, PLAIN); for (let i = 0; i < 15; i++) if (i % 7 !== 2 && i % 7 !== 6) box(-.5 + i * .072, .79, .32, .03, .02, .11, 0x1a1414, PLAIN);
			for (const s of [-1, 1]) { box(s * .92, .95, -.1, .1, 1.5, .5, WOOD, PLANK); ball(s * .92, 2.53, -.1, .09, AU, GOLD) } box(0, .95, -.1, 1.84, .06, .56, AU, GOLD);
			for (let i = -7; i < 8; i++) { const h = .62 + .11 * Math.abs(i), r = .042 + Math.abs(i) * .0015; cyl(i * .115, 1.01, 0, .015, r, .12, AG, GOLD, 8); cyl(i * .115, 1.13, 0, r, r, h, i % 2 ? AG : AU, GOLD, 8); box(i * .115, 1.17, r * .9, r, .035, .01, 0x2a2018) }
			box(0, .36, .85, .9, .05, .3, WOOD, PLANK); for (const s of [-1, 1]) box(s * .38, 0, .85, .06, .36, .26, DARK, PLANK) }],
		'o.bench': ['Marble bench', 60, .9, () => { box(0, .4, 0, 1.5, .09, .5, WHITE, MARBLE); for (const s of [-1, 1]) { box(s * .52, .05, 0, .16, .35, .36, 0xd8d0c4, MARBLE); box(s * .52, 0, 0, .24, .06, .44, WHITE, MARBLE) } }],
		'o.palm': ['Potted palm', 60, .55, () => { cyl(0, 0, 0, .2, .28, .36, 0x2f6a8a, MARBLE, 12); cyl(0, .33, 0, .3, .3, .05, AU, GOLD, 12); disc(.27, .37, 0x4a3524, SOFT, 12); at(0, .36, 0, 0, .62, palm) }],
		'o.urn': ['Urn of flowers', 70, .45, () => { cyl(0, 0, 0, .22, .16, .12, WHITE, MARBLE, 12); cyl(0, .12, 0, .07, .24, .3, WHITE, MARBLE, 12); cyl(0, .42, 0, .24, .2, .16, WHITE, MARBLE, 12); cyl(0, .58, 0, .2, .28, .06, WHITE, MARBLE, 12); for (let i = 0; i < 15; i++) { const a = i * 2.4, r = .06 + .2 * (i / 15) ** .6, y = .98 - r * .9; rod([Math.cos(a) * r * .4, .6, Math.sin(a) * r * .4], [Math.cos(a) * r, y, Math.sin(a) * r], .01, LEAF); ball(Math.cos(a) * r, y, Math.sin(a) * r, .065, [0xe05a7a, 0xf4c0d0, 0xf0c84a, WHITE, 0x9a6ae0][i % 5], SOFT, .05, .065, 6) } ball(0, .66, 0, .22, LEAF, SOFT, .1) }],
		'o.lantern': ['Floor lanterns', 80, .55, () => { for (const [x, z, h] of [[0, 0, .62], [.34, .16, .4], [-.28, .22, .3]]) { box(x, 0, z, .24, .04, .24, IRON, GOLD); box(x, .04, z, .13, h - .1, .13, 0xffc860, GLOW); for (const a of [-1, 1]) for (const b of [-1, 1]) rod([x + a * .1, .04, z + b * .1], [x + a * .1, h, z + b * .1], .012, IRON, GOLD, .012, 4); cyl(x, h, z, .17, .03, .12, IRON, GOLD, 4); ring(x, h + .16, z, .045, .01, IRON, GOLD, 0, 1, 8) } }],
		'o.glass': ['Hourglass', 100, .45, () => { for (const y of [0, 1.02]) cyl(0, y, 0, .34, .34, .07, DARK, PLANK, 12); around(4, .27, (x, z) => rod([x, .07, z], [x, 1.02, z], .022, AU, GOLD), .8); cyl(0, .07, 0, .22, .025, .47, 0xcfe4ec, MARBLE, 12, true); cyl(0, .55, 0, .025, .22, .47, 0xcfe4ec, MARBLE, 12, true); cyl(0, .09, 0, .235, 0, .2, 0xe0b860, SOFT, 12); rod([0, .29, 0], [0, .55, 0], .008, 0xe0b860) }],
		'o.shelf': ['Bookcase', 120, .75, () => EDGE.shelves(1, seeded('shop'))],
		'o.candelabra': ['Tall candelabra', 120, .5, () => { cyl(0, 0, 0, .28, .1, .1, AU, GOLD, 10); rod([0, .1, 0], [0, 1.45, 0], .03, AU, GOLD); ball(0, .7, 0, .06, AU, GOLD); ring(0, 1.45, 0, .38, .02, AU, GOLD, .5, 1, 12); ring(0, 1.45, 0, .2, .02, AU, GOLD, .5, 1, 10); for (const [x, y] of [[-.38, 1.45], [-.2, 1.45], [0, 1.5], [.2, 1.45], [.38, 1.45]]) { cyl(x, y, 0, .03, .06, .04, AU, GOLD, 8); cyl(x, y + .04, 0, .025, .025, .2, 0xf6ecd0, PLAIN, 6); at(x, y + .24, 0, 0, .22, () => fire()) } }],
		'o.tea': ['Low table and cushions', 140, .9, () => { for (const [i, c] of [0xb03a4a, 0x2f6a8a, 0xd0a040, 0x6a4a8a].entries()) { const a = i * Math.PI / 2 + .8; ball(.68 * Math.cos(a), .09, .68 * Math.sin(a), .25, c, CLOTH, .1) } cyl(0, 0, 0, .3, .2, .3, DARK, PLANK, 10); cyl(0, .3, 0, .46, .46, .05, WOOD, PLANK, 16); cyl(0, .35, 0, .3, .3, .01, AU, GOLD, 14); at(-.08, .36, 0, .5, 1, () => { ball(0, .09, 0, .1, 0x2f8f80, PLAIN, .085); rod([.08, .08, 0], [.18, .14, 0], .018, 0x2f8f80, PLAIN, .01); ring(-.1, .09, 0, .05, .012, 0x2f8f80, PLAIN, 0, 1, 8); ball(0, .185, 0, .02, AU, GOLD) }); for (const [x, z] of [[.16, .14], [.14, -.15]]) cyl(x, .36, z, .025, .045, .06, WHITE, PLAIN, 8) }],
		'o.couch': ['Couch', 150, 1.1, () => { box(0, .12, 0, 1.9, .2, .75, 0x7a2f3a, CLOTH); for (const x of [-.46, .46]) box(x, .32, .04, .9, .12, .64, 0x9a4450, CLOTH); box(0, .32, -.32, 1.9, .5, .14, 0x7a2f3a, CLOTH); for (const s of [-1, 1]) { rod([s * .93, .5, -.36], [s * .93, .5, .37], .11, 0x7a2f3a, CLOTH); box(s * .93, .12, 0, .16, .36, .74, 0x7a2f3a, CLOTH); for (const z of [-.3, .3]) cyl(s * .85, 0, z, .025, .045, .12, AU, GOLD, 6) } rod([-.95, .83, -.32], [.95, .83, -.32], .03, AU, GOLD); at(-.66, .44, -.12, .4, 1, () => box(0, 0, 0, .36, .34, .12, 0xe0b048, CLOTH), -.3) }],
		'o.window': ['Stained glass window', 200, .7, () => { const a = Array.from({length: 13}, (_, i) => [.46 * Math.cos(i * Math.PI / 12), 1.5 + .7 * Math.sin(i * Math.PI / 12)]), p = [[-.46, .3], [.46, .3], ...a]; box(0, 0, 0, 1.3, .12, .5, STONE, BLOCK); box(0, .12, 0, 1.1, .16, .3, STONE, BLOCK); cut(p, -.02, .04, 0xd8c8a0, GLASS); rods([...p, p[0]].map(([x, y]) => [x, y, 0]), .055, 0x9a938a, BLOCK); for (const y of [.8, 1.4]) rod([-.46, y, 0], [.46, y, 0], .022, 0x9a938a, BLOCK); rod([0, .3, 0], [0, 2.2, 0], .022, 0x9a938a, BLOCK) }],
		'o.lion': ['Stone lion', 200, .9, () => { box(0, 0, 0, .8, .4, 1.3, 0xd8d0c4, MARBLE); box(0, .4, 0, .7, .06, 1.2, WHITE, MARBLE); at(0, .46, -.1, 0, 1.15, () => beast('lion')) }],
		'o.water': ['Little fountain', 250, .85, () => { filled(0, .8, .8, .3, WHITE, MARBLE, 0x3a9ac8, 16, .8); cyl(0, .1, 0, .12, .09, .7, WHITE, MARBLE, 10); at(0, .75, 0, 0, 1, () => filled(0, .1, .42, .14, WHITE, MARBLE, 0x3a9ac8, 12, .8)); rod([0, .8, 0], [0, 1.15, 0], .02, 0xbfe4f4, STILL); around(6, .14, (x, z) => rods([[0, 1.15, 0], [x, 1.2, z], [x * 2.4, .9, z * 2.4]], .012, 0xbfe4f4, STILL)) }],
		// Pets': toys (y.: wide, and how one plays: r rolls away, j jumps, l lies down by it), hats (h.: on a head as wide as 2, its top at 0), eggs (e.: PETS)
		'y.wool': ['Ball of wool', 50, .3, () => { ball(0, .15, 0, .15, 0xd05a7a, CLOTH, undefined, undefined, 9); for (const a of [0, 1.1, 2.2]) at(0, .15, 0, a, 1, () => ring(0, 0, 0, .15, .012, 0xe88aa4, CLOTH, 0, 1, 12)) }, 'r'],
		'y.ball': ['Ball', 60, .3, () => { ball(0, .17, 0, .17, 0xe8503a, PLAIN, undefined, undefined, 10); for (const a of [0, Math.PI / 2]) at(0, .17, 0, a, 1, () => ring(0, 0, 0, .165, .016, 0xfff2d0, PLAIN, 0, 1, 14)) }, 'r'],
		'y.bed': ['Pet bed', 120, .55, () => { cyl(0, 0, 0, .5, .54, .1, 0x3a6a8a, CLOTH, 14); rods(Array.from({length: 13}, (_, i) => { const a = .5 + i / 12 * 5.3; return [.46 * Math.sin(a), .16, .46 * Math.cos(a)] }), .1, 0x4a80a4, CLOTH); disc(.42, .115, 0xf0e4cc, CLOTH, 14) }, 'l'],
		'y.hoop': ['Hoop to jump through', 150, .5, () => { for (const s of [-1, 1]) { box(s * .46, 0, 0, .16, .05, .4, DARK, PLANK); rod([s * .46, .05, 0], [s * .46, .62, 0], .025, WOOD, PLANK) } ring(0, .62, 0, .46, .035, 0xe0483a, PLAIN, 0, 1, 20); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ball(.46 * Math.cos(a), .62 + .46 * Math.sin(a), 0, .045, AU, GOLD, undefined, undefined, 6) } }, 'j'],
		'y.tub': ['Paddling pool', 200, .75, () => { filled(0, .66, .72, .22, 0x3aa0c8, PLAIN, 0x6ac8e8, 16, .7); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ball(.7 * Math.cos(a), .13, .7 * Math.sin(a), .06, i % 2 ? 0xffd04a : 0xff7a6a, PLAIN, undefined, undefined, 6) } at(.25, .17, .15, .6, 1, () => { ball(0, .04, 0, .09, 0xffd23a, PLAIN, .06, .12, 7); ball(0, .14, .07, .055, 0xffd23a, PLAIN, undefined, undefined, 6); rod([0, .135, .11], [0, .13, .17], .02, 0xff8a2a, PLAIN, .008, 4) }) }, 'j'],
		'h.bow': ['Bow', 50, 0, () => at(.55, -.05, .2, .3, 1, () => { for (const s of [-1, 1]) cut([[0, .05], [s * .55, .4], [s * .62, 0], [s * .5, -.32]], -.06, .12, 0xe8406a, CLOTH); ball(0, .03, 0, .15, 0xf87a9a, CLOTH) })],
		'h.party': ['Party hat', 60, 0, () => { cyl(0, -.12, 0, .62, 0, 1.45, 0x3a8ad0, PLAIN, 12); for (let i = 0; i < 9; i++) { const y = .08 + i * .12, r = .62 * (1 - (y + .12) / 1.45), a = i * 2.4; ball(r * Math.cos(a), y, r * Math.sin(a), .08, [0xffd84a, 0xff6a8a, 0xffffff][i % 3], PLAIN, undefined, undefined, 5) } ball(0, 1.34, 0, .16, 0xffd84a, SOFT) }],
		'h.sun': ['Straw hat', 80, 0, () => { cyl(0, -.14, 0, 1.5, 1.42, .07, 0xdcb868, REED, 16); cyl(0, -.08, 0, .82, .66, .58, 0xe6c678, REED, 14); cyl(0, -.07, 0, .845, .81, .16, 0xb03a3a, CLOTH, 14) }],
		'h.flowers': ['Crown of flowers', 100, 0, () => { ring_(-.12, .86, 0x4f8a3a, SOFT, .14); around(9, .88, (a, b, t, i) => { ball(a, .02, b, .22, [0xf4a0b8, 0xfff0f0, 0xf6d04a][i % 3], SOFT, .16, undefined, 6); ball(a * 1.12, .06, b * 1.12, .08, 0xf0b030, PLAIN, undefined, undefined, 5) }) }],
		'h.turban': ['Turban', 120, 0, () => { for (const [y, r, c] of [[0, .88, 0x2f7a8a], [.24, .82, 0xf0e8d8], [.46, .62, 0x2f7a8a]]) ball(0, y, 0, r, c, CLOTH, .24, undefined, 12); ball(0, .22, .84, .13, RED, GOLD, .17); rods([[0, .3, .8], [.04, .8, .74], [-.05, 1.05, .6]], [.05, .1, .02], WHITE, SOFT) }],
		'h.krama': ['Krama', 120, 0, () => { for (let i = 0; i < 4; i++) cyl(0, -.3 + i * .17, 0, .98 - i * .07, .94 - i * .1, .17, i % 2 ? 0xf4ecdc : 0xb8323a, CHECKS, 14); ball(0, .34, 0, .66, 0xb8323a, CLOTH, .14, undefined, 12); at(.86, -.1, -.35, 0, 1, () => { ball(0, 0, 0, .2, 0xb8323a, CLOTH); for (const s of [-1, 1]) at(0, -.05, 0, 0, 1, () => box(0, -.8, 0, .26, .8, .07, 0xb8323a, CHECKS), s * .25, .3) }) }],
		'h.helmet': ['Little helmet', 250, 0, () => { ball(0, -.12, 0, .98, AG, GOLD, .82, 1.02, 12); ring_(-.2, 1, AU, GOLD, .14); for (let i = 0; i < 9; i++) { const a = -.5 + i * .32; box(0, .55 + .42 * Math.cos(a) - .1, -.9 * Math.sin(a), .16, .42, .3, 0xc03038, SOFT) } }],
		'h.crown': ['Little crown', 400, 0, () => { ring_(-.1, .74, AU, GOLD, .3); around(8, .74, (a, b, t, i) => { cyl(a, .18, b, .17, 0, i % 2 ? .3 : .5, AU, GOLD, 4); ball(a * 1.03, .05, b * 1.03, .085, [RED, 0x3a6ad0, 0x3f8f5a, PURPLE][i % 4], GOLD, undefined, undefined, 5) }); ball(0, .1, 0, .66, 0x8a2a4a, CLOTH, .3) }],
		'e.camel': ['Desert egg', 1500], 'e.leopard': ['Spotted egg', 1800], 'e.peacock': ['Jewelled egg', 2200], 'e.unicorn': ['Pearl egg', 3000], 'e.behemoth': ['Giant’s egg', 5000],
		'w.brick': ['Brick', 100], 'w.damask': ['Wallpaper', 180], 'w.tilework': ['Honeycomb tiles', 220], 'w.starry': ['Starry night', 300], 'w.glass': ['Stained glass', 400],
		'f.checks': ['Little checks', 100], 'f.parquet': ['Parquet', 180], 
		'roof.vine': ['Vines', 150], 'roof.glass': ['Glasshouse', 200], 'roof.stars': ['Starry dome', 300], 'roof.gilt': ['Golden dome', 450],
		's.winter': ['Winter', 100], 's.rose': ['Rose', 150], 's.moon': ['Moonlight', 200],
		'edge.topiary': ['Clipped trees', 120], 'edge.bamboo': ['Bamboo', 120], 'edge.lamps': ['Hanging lamps', 180],
		'mid.compass': ['A compass', 200], 'mid.lotus': ['A lotus', 250],
		...Object.fromEntries([['f7c6d0', 'Blush'], ['ff7f66', 'Coral'], ['f6e27a', 'Lemon'], ['a8e0d0', 'Mint'], ['9cc8f0', 'Sky blue'], ['b9a5e8', 'Lavender'], ['d81e5b', 'Raspberry'], ['7fbf3f', 'Lime'], ['00a3a3', 'Turquoise'], ['b5683a', 'Copper'], ['7a4a2a', 'Walnut'], ['5a1f2e', 'Burgundy'], ['1f3b2d', 'Forest'], ['14213d', 'Navy'], ['c9ccd6', 'Silver'], ['141216', 'Jet black']].map(([c, n]) => ['c.' + c, [n, 40]])), 'c.any': ['Every colour there is', 1500],
	};
	// Its tunes: [their name, whose, $ (0: there from the start), beats a minute, its four parts: two letters a note: which (A: none), how
	// many sixteenths]. From the Open Hymnal Project (openhymnal.org): all in the public domain, one verse of each
	const TUNES = {
		grace: ['Amazing Grace', 'New Britain, 1831, set by Edwin Excell, 1900', 0, 72, 'aEfIjCfCjIhEfIcEaIaEfIjCfCjIhEmUjEmGjCmCjCfIaEcGfCfCcCaIaEfIjCfCjIhEfU.XEXIaEaIYEXIYEXIXEXIaEaIaEaUaEaIaEaIaEYGaCYEXIaEXIaEfIeEaU.TEOITETISETITETITEOITETISETUTEXGTCXCTCTITETIQCTCTITETITCXCaIYEXU.HEHIHCLCOIOEQIMEHIHEHIHCLCOIMELUHETITELILEMGLCMEHILEQIOEOIOETU'],
		old: ['All People That on Earth Do Dwell', 'Old Hundredth, from the Psalter of 1561', 80, 76, 'fIfEeEcEaEfIhIjMjIjEjEhEfEkIjIhMfIhEjEhEfEcIeIfMmIjEfEhEkEjIhIfM.aIaEaEXEXEXIaIaMaIaEfEeEfEfIfIeMfIeEfEeEaEcIaIaMaIaEfEeEcCeCfIeIaM.XIXEVETESETISITMTIXEaEYEXEcIaIaMXIaEaEaEaEYEXEVIXMXITEXEaEcEaIaEYEXM.TITEOEQELEQIOIHMTITETEOEQEMIHIOMQIOETEOELEMIOIHMTITEQEOEJELEMEOIHM'],
		friend: ['What a Friend We Have in Jesus', 'Charles Converse, 1868', 100, 66, 'kGkCmCkChCdCdIaIYGdChCdCkChCfQkGkCmCkChCdCdIaIYGdChCfCdCcCdQfGeCfChCiCfChIkImGmCkChCiChCfQkGkCmCkChCdCdIaIYGdChCfCdCcCdM.dGdCdCdCdCYCaIWIYGYCYCYCdCdCcQdGdCdCdCdCYCaIWIVGYCdCYCYCYCYQcGbCcCdCfCcCdIdIdGdCdCdCfCdCcQdGdCdCdCdCYCaIWIVGYCdCYCYCYCYM.VGVCWCVCYCVCWIRIVGVCVCVCVCYCYQVGVCWCVCYCVCWIRIRGVCYCWCVCTCVQYGYCYCYCYCYCYIVIWGWCYCYCYCYCYQVGVCWCVCYCVCWIRIRGVCYCWCVCTCVM.RGRCRCRCRCRCKIKIRGRCRCRCRCRCMQRGRCRCRCRCRCKIKIMGMCMCMCMCMCRQMGMCMCMCMCMCRIRIWGWCVCRCQCRCYQRGRCRCRCRCRCKIKIMGMCMCMCMCMCRM'],
		shepherd: ['Beautiful Savior', 'Silesian folk tune, set by Richard Willis, 1850', 80, 76, 'bIbEbEdEaEbIfIfEfEgEdEfIiInEkEiIgEfEgIfIdQiIkEiEiEfEgIgIiEgEgEdEfIfIfEfEiMgEfIdIbQ.WIYEYEYEWEWIbIbEcEdEaEbIbIbIbIdEbEbEaEbIaQbIbEbEcIdIdIfEdEdEaEbIbIbEbEbMbEbIaIWQ.TITETEUERETIWIYEYEYEWEWITIYEUETIWIUIWIWQWIUEWEYIYIaIWEYEaEWEWIWIWEYEWEYEZEYEWIWEUETQ.PIMEMEIEKEPIPEOEMEKEIEKEPIPIIEMEPIPIRIPIKIWEUETIUETEMIRIKIKEKEKIPIPIOEMEHMIEKEIEKIPQ'],
		joy: ['Joy to the World', 'Lowell Mason, after Handel, 1836', 120, 88, 'mElDjBhGfCeEcEaGhCjGjClGlCmGmCmClCjChChDfBeCmCmClCjChChDfBeCeCeCeCeCeBfBhGfBeBcCcCcCcBeBfGeBcBaCmEjChDfBeCfCeEcEaI.eEhDfBeGcCaEZEaGaCfGfCcGcCeGeCeChCfCeCeDcBaCeCeChCfCeCeDcBaCaCaCaCaCaBcBeGcBaBZCZCZCZBaBcGaBZBaCeEfCeDcBaCcCaEZEaI.aEaDaBaGXCVGTCSGaCaGaCVGVCVGVCVEaEaGVCVEaEaOVCVCVCVCVCVIVGVBTBSCVEaCaGXCVEVCTCSI.OEODOBOGHCJEJEOGSCTGTCVGVCOGOCOEOEOGOCOEOEOOOCOCOCOCOCVGJCJCJCJCJCOGOCOGHCJEJEOI'],
		rose: ['Lo, How a Rose', 'Michael Praetorius, 1609', 120, 80, 'kIkEkEmEkEkIhIiIhEfIdIcEdMkIkEkEmEkEkIhIiIhEfIdIcEdMhEfEcEdEaEYMkEkEkEmEkEkIhIiIhEfIdIcEdM.hIhEdEdEdEcIaIaIYIaEVEYIYMhIhEdEdEdEcIaIaIYIaEVEYIYMdEaEYEYEXEYMcEfEdEdEdEcIaIaIdEaEcEdEYIYM.YIYEVEWEVETIRIRIVEYEWEVITEVMYIYEVEWEVETIRIRIVEYEWEVITEVMYEWEVEVETEQMTETEVEWEVETISITIYEWEVITIVM.RIREREWEREMIOIKIREQEOIMIRMRIREREWEREMIOIKIREQEOIMIRMRETEVERETEMMMEQEREKEREMIOIHIJEKEMIMIRM'],
		child: ['What Child Is This', 'Greensleeves, as set in 1871', 120, 96, 'cCfEhCjDkBjChEeCaDcBeCfEcCcDbBcCeGXEcCfEhCjDkBjChEeCaDcBeCfDeBcCbDZBbCcGcGmGmDlBjChEeCaDcBeCfEcCcDbBcCeEaCXGmGmDlBjChEeCaDcBeCfDeBcCbDZBbCcGcE.cCcEaCaEfCeEaCaEaCXEXCVEcCbGXEcCcEaCaEfCeEaCaEaCXEYCXEXCXGXGeGjDhBfCeEaCaEaCXEXCVEcCbEXCXGeGjDhBfCeEaCaEaCXEYCXEXCXGXE.TCXEVCTEXCaEVCSEVCTETCQEQCXGXETCXEVCTEXCaEVCSEVCTEVCSEXCVGTGaGaEaCaEVCSEVCTETCQEQCXGXGaGaEaCaEVCSEVCTEVCSEXCVGTE.QCQESCTETCOEOCOEOCQEQCMEMCLGLEQCQESCTETCOEOCOEOCQEJCLELCQGQGXGTETCOEOCOEOCQEQCMEMCLGLGXGTETCOEOCOEOCQEJCLELCQGQE'],
		holy: ['Holy, Holy, Holy', 'John Bacchus Dykes, 1861', 120, 84, 'aEaEeEeEhIhIjIjEjEhIeIhGhChEhEmIlEhEcEhEjGhChQaEaEeEeEhIhIjGjCjEjEhIhImIhEhEjIeIfEcEcGaCaQ.VEVEaEaEZEcEaEZEXEZEaEcEeIaIcEcEeEcEaEcEcEeEcEZEaGZCZQVEVEaEaEZEcEaEZEXEZEaEcEeIaIaIaEaEaIaEYEXEXEZGaCaQ.SESEOEOEQETESEVETEVEXEZEaEVEVIVEVEVEVESEUEVEVEZEVEUGVCVITISESEOEOEQETESEVETEVEXEZEaEVESISETEVEYEXIVITETETGSCOQ.OEOELELEJIOIHITETEOIOINENEOENELINEOEQEQEQGJCJQOEOELELEJIOIHGHCTETEOIOILIGEGEHIOIHEHEJGOCSQ'],
		head: ['O Sacred Head', 'Hassler, 1601, set by J. S. Bach, 1729', 150, 58, 'cEhEfEdEcEaIcEjEkEkEjChCjEhMcEhEfEdEcEaIcEjEkEkEjChCjEhMkEjChCfEhEjEkIkEfEhEfEdEdEcMkEjCkCmEkEjEhIjEcEdEcEaEfEcM.YEYEYEYCaCaCYCYEXEYEaEYCaCcEcGaCYMYEYEYEYCaCaCYCYEXEYEaEYCaCcEcGaCYMcEaCdCcCaCYEdEdEcCaCcEcEdEcEcEaEZMaEaEaEcCeCfEfEeEfEYCXCVCXCYEYCVCXEYM.TERETEVCTCTEVETETEUEVEVEVEUEVMTERETEVCTCTEVETETEUEVEVEVEUEVMVCTCRCVCYCXCVCTCRCTCVETCRCTEYEYEWEVEVEVMVETEVETCVCXCTCcEaEaETERETETETETM.MEREQEJCLCMEFEHEMELEJCLCMCOCQEEEJMMEREQEJCLCMEFEHEMELEJCLCMCOCQEEEJMJEOEQERCQCOEMIMEMERCQCOCNCOCQCRCTCVMSETESEQEOENEOEHEMEOEQCRCTEHEMM'],
		vision: ['Be Thou My Vision', 'Irish folk tune, set by Mark Hamilton Dewey', 150, 84, 'bEbEdCbCYEWEWCYCbEbEdEfMdEdEdEdEfEiEkEiEfEiMkEkCmCnCmCkEiEfEiEbEaEYIWEbEfEiEkCiCfEbCfCdEbEbEbM.bEbEaCbCYEWEWCYCbEbEaEbMaEaEaEaEaEfEbEdEfEbIfEgEbCgCkCiCgEdEbEbEWEWEUIWEWEbEfEgCfCfEbCbCaEbEbEbM.WEWEWCWCUERERCUCWEWEWEWMWEWEWEWEWEWEYEaEbEWEbIbEYCaCbCaCbEaEWEWETEREPITETEWEWEYCWCbEWEWEWEWEWM.TETERCTCPEOEOCPCTETEREPMKEKEKEKEHEPEUEWEYETMYEUCRCUCWCUEWETETEPEKEIIHEKEKETEUCTCWETEREPEKETM'],
		abide: ['Abide with Me', 'William Henry Monk, 1861', 100, 66, 'fIfEdEbIiIkEiEiEgEfQfIgEiEkIiIgEdEfEhEiQfIfEdEbIiIiEgEgEfEdQdIfEgEfEdEbEgEfIdIbQ.bIaEaEbIbIbEaEbEdEbQbIbEbEbIbIbEdEbEbEaQbIaEaEbIbIbEbEcEcEdQaIbEaEbEaEbEdEbIaIbQ.WIWEUETIPIPEWEWEWEWQWIUETEUITIYEWEWEPERQTEUEWEUETIbEaEYEYEYEWEUQWIWEWEWEUETEYEWMUETQ.PIKEKEMIHIIEKEMEOEPQPEOEMEKEIIPIREOEPEMEKQPIKEKEMIHIIGKCMEMERQUITEREPEKEMEIEKIKIPQ'],
		well: ['It Is Well with My Soul', 'Philip Bliss, 1876', 150, 66, 'gEgIeEdEdIbEdEeEiEgEeEdMgElIkEiEiIgEfEgMgElIlEkEiIiEiEnInElEkIiEgElIlElElIkGlClQgEgEgYgEgEgYdEgEiIiElElIkGlClM.dEdIbEZEZIYEZEYIYEbEZMdEdIbEZEdIbEbEbMeEdIdEgEeIiEgEfIfEfEgIgEgEgIZEZEdIbGdCdgdEdEbYbEeEdIZEdEeIeEeEdIbGdCdM.UEUIUEUEUIUEUEUIUEYEZMUEWIVEWEZIYEWEYMYEZIZEZEZIZEaEbIbEbEbIZEYEZIUEWEUIUGUCUgUEZEYYYEbEZIUEZEZIZEWEUIUGUCUM.NENINENCRCUISEREPIIEIENMNEKIMENENIPEPEIMUENINERESISEREPIPEPEUIUEUCSCRIRESEUIIGICNgNEREUYIEIENINENESISESEUIIGICNM'],
		praise: ['Praise to the Lord, the Almighty', 'Lobe den Herren, set by William Sterndale Bennett, 1863', 120, 96, 'fEfEmEjGhCfEeEcEaEcEeEfEhMfMfEfEmEjGhCfEeEcEaEcEeEfEhMfMmEmEmEoMjGkCmEmGkCjEhMaEcEeEfEhEjEhMfM.aEcEaEfGeCcEaEYEXEXEaEaEaMaMaEcEaEfGeCcEaEYEXEXEaEaEaMaMfEaEfEfMfGfCeEfGcCfEeMVEYEYEaEaEaEcIaCYCXM.XEXEVEaGYCXEXETETETESETETESCQCSEXMXEXEVEaGYCXEXETETETESETETESCQCSEXMXEVEXEYMaGYCVEXGYCaEaMSETEVETESETETESCQCSETM.TEQESETGOCQELEMEHEQEOEHEOMHMTEQESETGOCQELEMEHEQEOEHEOMHMTESETEMMTGQCOEHGJCLEOMOEMEJELEOETEMIOEHM'],
		yigdal: ['The God of Abraham Praise', 'Hebrew melody, set by Meyer Lyon, 1780', 120, 84, 'YEdEfEgEiEkMgEiEkElEnEkMfEgEiEkElEnEfEgElEkIiIgMgEkEkEkEkEiMgCfCdCfCgCiCkEdEdEcIYEdEfEgEiEkEiCkClEkCiCgIfIdM.YEdEYEYEdEcMYEdEbEdEbEbMbEbEZEYEdEbEZEYEdEbIbEZEYMbEbEYEbEdEfMbEZEZEYEZEYMYEYEYEYEbEbEdEdEdEdIcIdM.MEREQERERETMUEREUEUETEUMWEUETEUEUEUEWEUEUEUITIUMYEUEUEUEUETMUEUEREUEUETMQEREQERETEUEUEWEZEYIYEWEUM.AIMERENEMMRENEMEKEPEIMPEMEKEIENEMEPEREKEPIPIIMUEUEIEMEOEPMMENENEIEKEMMMEIEMEREPEIENEKEKEMIMIRM'],
		father: ['Of the Father’s Love Begotten', 'Plainsong, 13th century, set by Henry Smart, 1872', 120, 96, 'bEdEfEiEgEkEkEiEnEiEfEgEiEkEdIfEbEiEiEkEnEnEmEkEmEiEkEdEhEiIiGkCkEiEbEdEgEfEgEiEkEnElElEkImInIgIfIdIdIbQ.WEWEbEbEbEbEbEbEbEdEbEaEbEbEaIbEbEdEaEfEdEdEdEeEhEaEbEaEbEaIdGdCdEWEYEaEbEbEbEfEgEgEgEfEgIdIbIdIbIbIaIbQ.TEUEWETEUEUEUETETEREWEWEWCbCaCYCWIWETEREWEWEVEWEWEVEVEWETEWEYEWIaGaCaEbEYEUEYEWEbEbEbEbEdEbEbIWIWIYIYIYIWEUETQ.PEPEPEPEMEIEPEPEMEOEPERETEUEWIPEPEOETEPEREKEKEOESETEPEREREKIWGUCUETEUEREPENEMEPEUEYEWEPEIIUITIRIMIIIKIPQ'],
		rest: ['Now Rest Beneath Night’s Shadow', 'Innsbruck, set by J. S. Bach, 1734', 150, 56, 'jEfEhEjCkCmEkIjIjCkCmEmEhEjEfIeIaEfEhEjEjEhYjEfEhEjCkCmEkIjIjCkCmEmEhEjEfIeIaEfEhEjEkEjEhEfI.fEcEeEfChCjEjEhEfIfEfCeCfCcCeCcCaEaEZEaIVEaEYEXCYCaEaYeEcEaEaEcEcCaCcCeCgIfEhEfCeCcEeEeEcEbIaEaCcCaCYCXCaCcCeCfEeEaI.aEYEYEaCYCXCVCTEaEaIcEaEaEaESETCSCTEVISCQCOEQCSCTETESYXEXCYCXCVCTCVCXEVCXCYCaCcIcEaCYCXEZESEXIXIXEXCYCXCVCTETEcEVCXBYBXI.TEYCXCVETGSCQESETIQELCJCLCMCOCMCLEQIOIMELEJEHCJCLCMCOYPEQESETEUEVEJEQIQESETETCSCQCPCQCSCTCVCXILEQESETCSCQCOCMEOEHI'],
		firm: ['How Firm a Foundation', 'Joseph Funk, 1832', 80, 84, 'bEdEgIdEgEbIgEiEkIiEkEbIbIgIdEgEbIgEiEkIiEiEgIkInIkEnEgIgEiEkIiEkEbIbIgIdEgEbIgEiEkIiEiEgI.bEZEYEbEZEZEYIYEZEbIbEbEbIZIYIZEdEbIYEZEbIZEZEYIbIgIbEbEdIbEbEbIbEbEbIZIYIZEdEbIYEZEbIZEZEYI.UIPEUEUEUEUIPEPEUITERETIPIUIUEUEUIUEUEUITETEUIUIYIUEWEYIUETEUITERETIPIUIUEUEUIUEUEUITETEUI.IIIEMENEREUIIEIEIIKEKEPIPIIINENEMIREREPIPEPEIIUIUIUETERIMEKEIIKEKEPIPIMINENEMIREREPIPEPEII'],
		king: ['The King Shall Come', 'John Wyeth, 1813', 60, 84, 'YEdEfEgEiCgCfEdCbCYEYEdEfEgEiEkMgCiCkElCkCiEgEfEdCbCYEYEdEfEgCdCfEdM.YEYEYEYEZEbEYEUEYEWEbEYEbEbMbEbEZEdEZEWEYEYEYEYEbEYEYEUM.MEYEWEUEREPETEUETEREYEUETEUMUEUEREREREPCRCTEUEUCWCYEWEUEPERM.MEUETEREKEMEMEREPENEMEREPEIMMCKCIEKCMCNEKEPEMERERCTCUEPEIEMEFM']
	};
	for (const [id, g] of Object.entries(GOODS)) if (id[0] === 'i') { const f = g[3], k = id === 'i.organ' ? .55 : .7; g[2] *= k; g[3] = () => at(0, 0, 0, 0, k, f) } // (instruments: about as big as the rest)
	// (z.gen, z.my:abc: that room made bigger, small to normal to large to massive: how many times you've bought it)
	const BIGGER = [1, 1.25, 1.55, 1.9], SIZES = ['From small to normal', 'From normal to large', 'From large to massive', 'Massive: as big as it gets'], sizeOf = key => Math.min(3, guest ? Math.max(0, guest.d.shop?.big?.[key] | 0) : Object.values(buys()).filter(x => x.i === 'z.' + key).length);
	const HIGH = {low: 2.6, high: 6};
	const DEAR = 4, priceOf = id => id.startsWith('z.') ? [1000, 2500, 6000][sizeOf(id.slice(2))] || 0 : DEAR * (id.startsWith('t.') ? TUNES[id.slice(2)][2] : GOODS[id][1]), nameOf = id => id.startsWith('z.') ? esc(catOf(id.slice(2))?.name || i18n.tr(roomName(id.slice(2)))) : id.startsWith('t.') ? TUNES[id.slice(2)][0] : GOODS[id][0];

	const swirlUp = () => { for (let i = 0; i < 12; i++) ball(.12 * Math.sin(i), 1.6 + i * .17, .12 * Math.cos(i), .1 + i * .012, 0xb8b0c0, SOFT, undefined, undefined, 5) };
	const dead = () => { rods([[0, 0, 0], [.1, .8, 0], [0, 1.5, .1], [.1, 2, 0]], .13, 0x4a4038, PLANK, .03); for (const [y, x, z] of [[.8, .7, .2], [1.1, -.6, .3], [1.3, .3, -.6], [1.5, -.3, -.3]]) rods([[.05, y, 0], [x * .6, y + .25, z * .6], [x, y + .7, z]], .05, 0x4a4038, PLANK, .01) };
	const EDGE = {
		topiary() { cyl(0, 0, 0, .24, .32, .4, CLAY, PLAIN, 12); cyl(0, .38, 0, .34, .34, .06, CLAY, PLAIN, 12); rod([0, .4, 0], [0, 2.1, 0], .035, DARK, PLANK); for (const [y, r] of [[.92, .38], [1.6, .29], [2.14, .2]]) ball(0, y, 0, r, 0x3f7a36, SOFT, r * .92) },
		bamboo(i, r) { for (let j = 0; j < 7; j++) { const x = r() * .9 - .45, z = r() * .9 - .45, h = 2 + r() * 1.1, l = r() * .2 - .1; for (let k = 0; k < 6; k++) { const a = k / 6, b = (k + 1) / 6; rod([x + l * a, h * a, z], [x + l * b, h * b - .02, z], .04, k % 2 ? 0x7fae4a : 0x91bc58, PLAIN, .036, 5) } for (let k = 0; k < 4; k++) { const y = h * (.55 + k * .13), a = r() * 6.3, q = [Math.cos(a) * .4, Math.sin(a) * .4]; tri([x + l * .8, y, z], [x + q[0] * .5 - q[1] * .15, y + .1, z + q[1] * .5 + q[0] * .15], [x + q[0], y - .1, z + q[1]], ink(k % 2 ? 0x5f9a3c : 0x4f8a34, SOFT)); } } },
		lamps() { cyl(0, 0, 0, .26, .2, .08, IRON, GOLD, 10); rods([[0, .08, 0], [0, 2.1, 0], [.12, 2.4, 0], [.5, 2.45, 0]], .03, IRON, GOLD); for (const [x, y, r, c] of [[.5, 1.95, .17, 0xffb84a], [.06, 1.55, .12, 0xff7a5a]]) { rod([x, y + r, 0], [x, x > .3 ? 2.45 : y + r * 1.4, 0], .008, IRON); ball(x, y, 0, r, c, GLOW, r * 1.15, r, 10); for (const s of [-1, 1]) cyl(x, y + s * r * 1.05 - .02, 0, r * .45, r * .45, .04, AU, GOLD, 8) } },
		flowers(i, r) { for (let j = 0; j < 9; j++) { const x = r() * 1.6 - .8, z = r() * 1.6 - .8, h = .25 + r() * .25; rod([x, 0, z], [x, h, z], .012, LEAF); ball(x, h, z, .07, [0xe0506a, 0xf0c040, 0xf4f0f0, 0x9a6ae0][j % 4], PLAIN, .05, undefined, 6) } }, tents(i) { if (i % 2) at(0, 0, 0, i, .95, () => tentBig([0x9a5a3a, 0x4a5a7a, 0x6a7a4a][i % 3])); else EDGE.rocks(i, Math.random) }, rocks(i, r) { for (let j = 0; j < 3; j++) ball(r() - .5, .1, r() - .5, .22 + r() * .3, 0x8a7a68, SOFT, .2 + r() * .25, undefined, 6) },
		goldposts() { cyl(0, 0, 0, .12, .12, 4, AU, GOLD) }, goldcolumns(i, r, h) { column(Math.min(h, 5.5), AU, GOLD) }, columns(i, r, h) { column(Math.min(h, 6.5)) }, banners(i) { rod([0, 0, 0], [0, 3, 0], .04, WOOD); box(.32, 1.7, 0, .6, 1.2, .02, [RED, 0x2a5a9c, 0xd0a030, 0x3a7a4a][i % 4], CLOTH) }, pots(i) { jar(CLAY, 1.1); at(.45, 0, .1, 0, .7, () => jar(0xa85a34)); at(-.1, 0, .5, 0, .5, () => jar(0xc98a5a)) }, whitepots() { jar(0x3a6a9c, 1.1); at(.45, 0, .2, 0, .8, () => jar(WHITE)); at(0, .55, 0, 0, .5, () => THINGS.lily()) }, rubble() { at(0, 0, 0, 0, 1.2, () => stones(9, 0xb09a78)) },
		torches() { rod([0, 0, 0], [0, 1.7, 0], .05, IRON, GOLD); cyl(0, 1.7, 0, .06, .16, .14, IRON, GOLD); at(0, 1.8, 0, 0, .8, () => fire()) }, lanterns() { this.torches() }, lampposts() { this.torches() }, wheat() { at(0, 0, 0, 0, 1.3, () => THINGS.wheat()); at(.5, 0, .2, 0, 1.1, () => THINGS.wheat()) }, reeds(i, r) { for (let j = 0; j < 14; j++) { const x = r() - .5, z = r() - .5, h = 1 + r(); rod([x, 0, z], [x + .1, h, z], .015, 0x8a9a4a); ball(x + .1, h, z, .035, DARK, SOFT, .13, undefined, 5) } }, seaweed(i, r) { for (let j = 0; j < 6; j++) { const x = r() - .5, z = r() - .5; rods([[x, 0, z], [x + .15, .6, z], [x - .1, 1.2, z], [x + .1, 1.7, z]], .05, 0x4a7a4a, SOFT, .01) } },
		shelves(i, r) {
			// (a bookcase: books upright, some leaning, some lying, a jar or a scroll among them)
			box(0, 0, 0, 1.3, .14, .46, DARK, PLANK); box(0, .14, -.19, 1.16, 2.1, .04, 0x4a3020, PLANK); box(0, 2.24, .01, 1.34, .1, .5, DARK, PLANK); box(0, 2.34, .01, 1.22, .06, .42, 0x7a5030, PLANK);
			for (const s of [-1, 1]) box(s * .59, .14, 0, .07, 2.1, .42, 0x7a5030, PLANK);
			const BOOKS = [0x7a2f2a, 0x2f4a6a, 0x3f5a3a, 0x8a6a30, 0x5a3a5a, 0xb09468, 0x6a4028, 0x31464a];
			for (let y = 0; y < 4; y++) {
				const h = .14 + y * .525; if (y) box(0, h - .035, 0, 1.12, .035, .4, 0x7a5030, PLANK);
				const odd = (y + i) % 4;
				for (let x = -.53; x < (odd === 1 ? .1 : odd === 2 ? .2 : .44);) {
					const w = .05 + r() * .045, t = .3 + r() * .12, c = BOOKS[r() * 8 | 0], lean = r() < .12 ? -.14 : 0;
					at(x + w / 2, h, .02, 0, 1, () => { box(0, 0, 0, w, t, .27, c, PLAIN); box(0, t * .72, .002, w + .003, .025, .272, AU, GOLD) }, 0, lean); x += w + (lean ? .06 : .006);
				}
				if (odd === 1) for (let j = 0; j < 3; j++) box(.32, h + j * .065, .02, .36 - j * .04, .062, .27, BOOKS[(j + i) * 3 % 8], PLAIN);
				if (odd === 2) at(.38, h, .02, 0, .62, () => jar());
				if (odd === 3) { rod([.49, h + .06, -.12], [.49, h + .06, .16], .05, PAPER); rod([.49, h + .15, -.12], [.49, h + .15, .16], .04, PAPER) }
			}
		}, drapes(i, r, h) { box(0, 0, 0, .9, h, .3, 0x9a3a7a, CLOTH) }, willows() { rods([[0, 0, 0], [.1, 1.2, 0], [0, 2, 0]], .14, DARK, PLANK); ball(0, 2.4, 0, .8, 0x86a85a, SOFT, .5); around(10, .75, (x, z) => rod([x, 2.3, z], [x * 1.25, .7, z * 1.25], .06, 0x86a85a, SOFT, .01)) }, candles() { for (const [x, z, h] of [[0, 0, 1.2], [.25, .1, .8], [-.2, .15, 1]]) { cyl(x, 0, z, .09, .04, h - .3, AU, GOLD, 8); cyl(x, h - .3, z, .05, .05, .3, 0xf2e6c4); at(x, h, z, 0, .3, () => fire()) } },
		trellis(i, r) {
			// (an arch of climbing roses: each rose cups of petals, one in another)
			const rose = (x, y, z, k, c) => at(x, y, z, (r() - .5) * .9, k, () => { cyl(0, 0, 0, .05, .15, .09, dim(c, .72), SOFT, 7, true); at(0, .02, 0, .5, 1, () => cyl(0, 0, 0, .045, .115, .1, dim(c, .88), SOFT, 6, true)); at(0, .04, 0, 1.1, 1, () => cyl(0, 0, 0, .06, .025, .1, c, SOFT, 5, true)) }, 1.25 + (r() - .5) * .5);
			const arch = t => t < .3 ? [-.55, t / .3 * 1.55] : t > .7 ? [.55, (1 - t) / .3 * 1.55] : [-.55 * Math.cos((t - .3) / .4 * Math.PI), 1.55 + .6 * Math.sin((t - .3) / .4 * Math.PI)];
			for (const z of [-.13, .13]) rods(Array.from({length: 11}, (_, j) => [...arch(j / 10), z]), .028, WHITE);
			for (let j = 1; j < 10; j++) { const [x, y] = arch(j / 10); rod([x, y, -.13], [x, y, .13], .018, WHITE) }
			for (let j = 0; j < 15; j++) { const [x, y] = arch((j + .4) / 15), k = .18 + r() * .07; ball(x + (r() - .5) * .14, y + .02, (r() - .5) * .16, k, [0x3f6b34, 0x4f7d3c, 0x365c30][j % 3], SOFT, k * 1.1, k * .8, 6) }
			for (let j = 0; j < 13; j++) { const [x, y] = arch((j + .6) / 13.4); rose(x + (r() - .5) * .2, y + (r() - .5) * .1, .2 + r() * .05, .8 + r() * .35, [0xc8283c, 0xe0607a, 0xf2d8d4][(j * 2 + i) % 5 % 3]) }
		}, smoke(i) { at(0, 0, 0, i, 1, () => { cyl(0, 0, 0, .25, .3, .6, AU, GOLD); at(0, -.9, 0, 0, 1, swirlUp) }) }, deadtrees: () => dead(), lionstatues() { box(0, 0, 0, .9, .5, 1.2, 0x2f5aa8, BLOCK); at(0, .5, -.2, 0, 1.3, () => beast('lion')) }, vines: () => at(0, 0, 0, 0, 1.5, () => THINGS.vine()), timber(i) { for (let j = 0; j < 6; j++) { const l = j < 3 ? 0 : j < 5 ? 1 : 2; rod([-.9, .13 + l * .22, (j - [0, 3, 5][l] - 1 + l * .5) * .26], [.9, .13 + l * .22, (j - [0, 3, 5][l] - 1 + l * .5) * .26], .13, 0x9a6a3c, PLANK, .13, 8) } }, myrtles: () => at(0, 0, 0, 0, 1.6, () => tree(1.2, 0x3f7a4c, WHITE)), barrels(i) { barrel(); at(.7, 0, .1, 0, .8, i % 2 ? crate : barrel) },
		nets() { at(0, 0, 0, 0, 1.8, () => THINGS.net()) }, busts() { cyl(0, 0, 0, .3, .24, 1.1, WHITE, MARBLE, 12); ball(0, 1.22, 0, .26, WHITE, MARBLE, .15, .18); ball(0, 1.52, .02, .15, WHITE, MARBLE, .2) }, cloths(i) { for (let j = 0; j < 4; j++) box(0, j * .2, 0, 1 - j * .1, .2, .5, [RED, 0x3a5a9a, 0xd0a040, PURPLE][(i + j) % 4], CLOTH) }, chainswall() { for (const s of [-1, 1]) rod([s * .34, 0, 0], [s * .34, 2.05, 0], .045, DARK, PLANK); for (const s of [-1, 1]) for (let j = 0; j < 7; j++) at(s * .2, 1.9 - j * .16, 0, j % 2 ? 1.57 : 0, 1, () => ring(0, 0, 0, .09, .022, IRON, GOLD, 0, 1, 8)); rod([-.36, 1.98, 0], [.36, 1.98, 0], .04, IRON, GOLD) }, clouds: i => at(0, 0, 0, i, 2, () => cloud(WHITE)), crystals(i) { for (let j = 0; j < 5; j++) at(.3 * Math.cos(j * 2.2), 0, .3 * Math.sin(j * 2.2), j, 1, () => { cyl(0, 0, 0, .14, .16, .5 + j * .22, [0x70e0d0, 0xe070a0, 0x80a0f0, 0xf0d060][(i + j) % 4], GOLD, 5); cyl(0, .5 + j * .22, 0, .16, 0, .25, [0x70e0d0, 0xe070a0, 0x80a0f0, 0xf0d060][(i + j) % 4], GOLD, 5) }, 0, .15 * (j - 2)) },
	};
	// Past the walls, all round
	const FAR = {
		trees: r => around(26, 15, (x, z, t, i) => at(x * (1 + r() * .7), -.2, z * (1 + r() * .7), t, 3 + r() * 3, () => tree(1.1, [0x3f7a34, 0x55903f, 0x4a8a50][i % 3]))), palms: r => { around(14, 14, (x, z, t) => at(x * (1 + r()), -.2, z * (1 + r()), t * 7, 2 + r(), palm)); FAR.dunes(r) },
		mountains: r => around(12, 48, (x, z, t, i) => at(x, -2, z, t * 5, 7 + r() * 7, () => mountains(1, [0x7a6a60, 0x6a6470, 0x8a7460][i % 3]))), valley: r => { FAR.mountains(r); around(18, 26, (x, z, t) => at(x, -9, z, t, 4 + r() * 3, () => tree(1.1))) },
		hills: r => around(14, 34, (x, z, t, i) => ball(x, -3, z, 11 + r() * 5, [0x5f8a45, 0x6f9450, 0x547d42][i % 3], SOFT, 6 + r() * 4, undefined, 10)), dunes: r => around(14, 36, (x, z) => ball(x, -3, z, 12 + r() * 6, 0xd0aa70, SOFT, 5 + r() * 3, undefined, 10)),
		city: r => around(44, 20, (x, z, t, i) => { const k = 1 + r() * .9, h = 3 + r() * 5, w = 2.5 + r() * 2; box(x * k, -1, z * k, w, h, w, [0xd0b88c, 0xc0a478, 0xdcc8a0][i % 3], BLOCK); if (i % 3) box(x * k - Math.sign(x) * w * .51, h * .5, z * k, .05, .5, .35, 0xffd070, GLOW); if (i % 4 === 0) ball(x * k, h - 1, z * k, w * .45, 0xc89a60, PLAIN) }), ruins: r => around(36, 19, (x, z, t, i) => { const k = 1 + r() * .8; box(x * k, -1, z * k, 1.5 + r() * 2, 1.5 + r() * 4, 1.5, 0x5f5650, BLOCK); if (i % 5 === 0) at(x * k, 0, z * k, 0, 4, () => fire()) }),
		sea: r => { box(0, -.35, 0, 160, .05, 160, 0x2a7aa8, WATER); around(5, 60, (x, z) => ball(x, -2, z, 14, 0x8a9078, SOFT, 5 + r() * 4, undefined, 10), 3.6); for (const [x, z] of [[-14, -22], [18, -26], [6, -34]]) at(x, -.2, z, r() * 6, 3, () => boat()) }, clouds: r => around(26, 16, (x, z, t) => at(x * (1 + r()), -2.5 + r() * 2, z * (1 + r()), t * 3, 6 + r() * 5, () => cloud(WHITE))),
		jerusalem: r => { at(0, -4, -46, 0, 32, () => city(true)); FAR.clouds(r) },
	};
	// ---- What you've earned ----
	// {seen: {"gen 7 ark": 1}: given to you, and yours; queue: [things]: given, not put down yet; bag: [things]: put away; put: {thing: {at: place, x, z, r}}: where you put it (else its usual spot, in its own room); did: {comment: n}:
	// what you've posted; rooms: {place: {w: "stone#aabbcc", f, s, edge}}: how you've decorated it; walls: {gen: {pin:
	// {frame: verse}, off: [verses]}}: the verses you chose for a room's frames, and the ones they took the place of}
	const blank = o => { for (const k of ['seen', 'put', 'did', 'rooms', 'walls']) o[k] ||= {}; o.queue ||= []; o.bag ||= []; return o };
	const L = blank(load('swipe-palace', {})), trial = blank({queue: ['gen 7 ark', 'gen x2', 'hall f3']});
	// Yours on every device you're signed in on: each thing given, where it stands, each room's look and walls, ... an entry
	// of S.pal, {"seen gen 7 ark": {v, ts}} (no v: gone), which goes with your reading (swipe.js: NEWER, the newer of each). What
	// was here before that was so: older than whatever's been changed since (ts: small, and the same for the same thing)
	const PARTS = ['seen', 'put', 'rooms', 'walls', 'did'], ONES = ['base', 'since', 'shut'];
	function noteParts(first) {
		const P = S.pal ||= {}, now = {}; let any = false;
		for (const p of PARTS) for (const [k, v] of Object.entries(L[p])) now[`${p} ${k}`] = v;
		for (const k of L.bag) now['bag ' + k] = 1;
		for (const k of ONES) if (L[k] != null) now['one ' + k] = L[k];
		for (const [id, v] of Object.entries(now)) {
			const j = JSON.stringify(v), was = P[id];
			if (j === undefined || JSON.stringify(was?.v) === j || (!was && id.startsWith('walls ') && !Object.values(v).some(x => Object.keys(x || {}).length))) continue; // (walls as they come: nothing to say)
			P[id] = {v: JSON.parse(j), ts: first ? 1 + Math.floor(chance(j) * 1e6) : Date.now()}; any = true;
		}
		if (!first) for (const id in P) if (P[id].v != null && !(id in now)) { P[id] = {ts: Date.now()}; any = true }
		if (any) persist();
	}
	const saveL = () => { noteParts(); save('swipe-palace', L) };
	// Your other devices', taken into this one's: whether anything's changed
	function takeParts() {
		let any = false;
		for (const [id, {v}] of Object.entries(S.pal || {})) {
			const i = id.indexOf(' '), p = id.slice(0, i), k = id.slice(i + 1);
			if (p === 'bag') { const at = L.bag.indexOf(k); if (v && at < 0 && !L.queue.includes(k)) L.bag.push(k); else if (!v && at >= 0) L.bag.splice(at, 1); else continue; any = true; continue }
			const o = p === 'one' ? L : PARTS.includes(p) ? L[p] : null; if (!o || (p === 'one' && !ONES.includes(k)) || k === '__proto__') continue;
			const x = p === 'seen' && v ? Math.max(v, o[k] || 0) : v;
			if (JSON.stringify(o[k] ?? null) === JSON.stringify(x ?? null)) continue;
			x == null ? delete o[k] : o[k] = structuredClone(x); any = true;
		}
		const n = L.queue.length; L.queue = L.queue.filter(k => !L.put[k] && !L.bag.includes(k)); // (put somewhere, there)
		return any || n !== L.queue.length;
	}
	// (when they come: as you stand in it)
	function pull() {
		if (!takeParts()) return;
		saveL(); shares.clear(); counts.clear(); mine = null; publish();
		if (el && !guest && !demo && !lab && !carry && !going && !document.querySelector('.sheet-bg')) enter(place_.key, null, true);
	}
	let demo = null; // (trying it out: 'all' as if everything were read, 'half'; nothing kept: in trial)
	// A friend's palace you're in: {code, name, d: theirs (snapshot())}; and the messages in the one you're in: [{id, room, name, text, ts, mine}]
	let guest = null, notes = [];
	const K = () => guest ? guest.d : demo ? trial : L, keep = () => { if (!demo && !guest) { saveL(); publish() } };
	const R = () => trackOf('read');
	const shares = new Map(); // (counted once each time you come in: you don't read in here)
	const share = b => { if (guest) return guest.d.share[b] || 0; if (demo) return demo === 'all' ? 1 : (hue(b) % 100) / 100; if (!shares.has(b)) { const t = totalVerses(b); shares.set(b, t ? readCount(b, R()) / t : 0) } return shares.get(b) };
	const counts = new Map(), times = b => { if (guest) return guest.d.times[b] || 0; if (demo) return share(b) >= 1 ? 7 : 0; if (!counts.has(b)) counts.set(b, timesBook(b, R())); return counts.get(b) }; // (times you've read all of it)
	const finished = b => demo ? times(b) > 0 : !!K().seen[b + ' crown']; // (its room's own look is kept a secret till then)
	const subOf = b => ROOMS[b].split('|')[0];
	const OWN_LOOK = {'est 6 horse': 'kinghorse', 'zec 1 horse': 'redhorse', 'jam 3 horse': 'bridled', 'rev 6 horse': 'whitehorse', 'zec 9 donkey': 'colt', 'job 40 ox': 'behemoth', 'rev 1 lampstand': 'sevenlamps', 'rev 8 trumpet': 'seventrumpets', 'mic 7 sea': 'deep', 'mar 2 bed': 'mat', 'jer 36 scroll': 'burning'}; // (its own model, for what has the name of another: names are in what's been given, so they stay)
	const thingsOf = b => ROOMS[b].split('|').at(-1).split(';').map(x => { const [thing, ref, ...name] = x.split(':'), [c, v] = ref.split('.').map(Number); return {b, c, v, thing, name: name.join(':'), key: `${b} ${ref} ${thing}`} });
	function earned({b, c, v, key}) {
		if (guest) return !!guest.d.seen[key];
		if (demo) return demo === 'all' || hue(key) % 2 > 0;
		const read = new Set(expand(R().read[b]?.[c])), vs = v ? [v] : versesOf(b, c);
		return vs.length > 0 && vs.every(x => read.has(x));
	}
	let mine = null; // (your numbers, counted once too)
	function numbers() {
		if (!mine) {
			const st = friendsKept()?.me?.stats || {}, most = (k, n = 0) => Math.max(n, st[k + 's'] || 0, L.did[k] || 0), n = o => Object.keys(o || {}).length;
			mine = {...progress(), did: L.did, friends: friendsKept()?.friends?.length || 0, saved: n(R().liked), marked: new Set(Object.keys(S.hl || {}).map(k => k.slice(k.indexOf(' ')))).size, night: L.did.night || 0, sunday: L.did.sunday || 0, day: L.best || 0, comments: most('comment'), recordings: most('recording', [...taped.values()].flat().length), tags: most('tag', translated()), edits: Math.max(n(S.edits), L.did.edit || 0),
				ot: +CANON.slice(0, 39).every(b => times(b)), nt: +CANON.slice(39).every(b => times(b))};
			mine.again = mine.reads - mine.verses;
		}
	}
	// (started over: what counted then doesn't count again: L.base, {a: for achievements, c: for colours}; a run of days, once it's broken, does)
	const NUMS = ['streak', 'verses', 'reads', 'again', 'books', 'saved', 'marked', 'night', 'sunday', 'day', 'comments', 'recordings', 'tags', 'edits'];
	const less = k => { const b = L.base?.[k]; if (!b || demo) return mine; if (b.streak > mine.streak) b.streak = 0; const cut = (o, z) => Object.fromEntries(Object.entries(o).map(([i, n]) => [i, typeof n === 'number' && z[i] ? Math.max(0, n - z[i]) : n])); return {...cut(mine, b), did: cut(mine.did, b.did || {})} };
	function forget(ks) {
		asMe(() => {
			const on = k => ks.includes(k), pick = (o, f) => Object.fromEntries(Object.entries(o).filter(([k]) => f(k))), shop = k => k.startsWith('shop ');
			if (on('won')) { L.seen = pick(L.seen, k => k.startsWith('c ')); L.put = pick(L.put, shop); L.queue = L.queue.filter(shop); L.bag = L.bag.filter(shop) }
			if (on('colours')) L.seen = pick(L.seen, k => !k.startsWith('c '));
			if (on('decor')) { L.rooms = {}; L.walls = {}; L.put = {} }
			if (on('bought')) { L.put = pick(L.put, k => !shop(k)); L.queue = L.queue.filter(k => !shop(k)); L.bag = L.bag.filter(k => !shop(k)) }
			if (on('pets')) { L.mourned = []; delete L.warned; tallies.clear() }
			if (on('won') || on('colours')) L.day = null; // (chapters today: from none)
			shares.clear(); counts.clear(); mine = null; numbers();
			const now = {...Object.fromEntries(NUMS.map(k => [k, mine[k] || 0])), did: {...L.did}}, low = b => b && {...Object.fromEntries(NUMS.map(k => [k, Math.min(b[k] || 0, now[k])])), did: b.did};
			L.base = {a: on('won') ? now : low(L.base?.a), c: on('colours') ? now : low(L.base?.c)};
			L.since ||= Date.now(); saveL();
		});
		publish(); room_ = null; if (el) redraw();
	}
	function feats() {
		if (!guest) numbers(); const mine = guest ? null : less('a');
		return FEATS.map(([id, thing, name, count, sub, ...at]) => {
			const key = 'hall ' + id, now = demo ? demo === 'all' ? at.length : hue(name) % (at.length + 1) : guest ? 0 : at.filter(n => mine[count] >= n).length;
			const won = Math.max(now, !demo && K().seen[key] || 0), level = demo ? now : K().seen[key] || 0; // (earned; and given, so shown)
			return {key, name, won, level, best: level === at.length && level > 1, thing: thing === 'scroll' && level > 1 ? 'scrolls' : thing, sub: sub.replace('#', (at[level - 1] || 0).toLocaleString())};
		});
	}
	// A place's own things: {key, thing, name, sub, won, b, c, v}
	// (there once it's been given, at the end of a chapter; and then yours, though the book's been started again)
	const BIG = {bigtree: 'A great tree', campfire: 'A campfire', incense: 'The altar of incense', cairn: 'A heap of stones', torches: 'A torch', brazier: 'A brazier', cart: 'A cart', throneback: 'A throne', bronzesea: 'The bronze sea', pond: 'A pond', table: 'A table', feast: 'A feast', longtable: 'A long table', altarbig: 'A great altar', scaffold: 'Scaffolding', ashes: 'A heap of ashes', rubble: 'Rubble', sevenpillars: 'The house of seven pillars', sundial: 'A sundial', fountain: 'A fountain', coalaltar: 'The high throne', potter: 'The potter’s wheel', river: 'A river', trellis2: 'A vineyard walk', deadtree: 'A bare tree', figtree: 'A fig tree', bile: 'The belly of the fish', sheepfold: 'A sheepfold', brokencolumn: 'A fallen column', telescope: 'A telescope', lampcentre: 'The lampstand and two olive trees', refiner: 'The refiner’s furnace', teachersseat: 'The teacher’s seat', hearth: 'A hearth', mangerbig: 'The stable', crane: 'A crane', judgeseat: 'The judgement seat', stage: 'Steps', loom: 'A loom', brokenbars: 'The broken bars', armourstand: 'A suit of armour', globe: 'A globe', cot: 'A bed', amphora: 'Great jars', rug: 'A rug and a low table', veil: 'The veil', cornercentre: 'The cornerstone', lightcentre: 'A great light', beacon: 'A beacon', rainbowthrone: 'The throne and the rainbow'};
	const midOf = b => ROOMS[b].split('|')[6].split(' ')[0], wide = o => GOODS[o.mid]?.[2] || ({campfire: 1, rug: .7, cot: 1, beacon: 1.1, cairn: .9, incense: .6, torches: .8, brazier: .8, loom: 1.2, table: 1.1, telescope: 1.2, sundial: .8, hearth: 1, veil: 1.2})[o.mid] || (o.mid ? 1.6 : .55); // (how far out it goes)
	const own = place => ownOf(place).map(x => ({...x, won: !soldOff(x) && (place === 'shop' || (x.mid ? finished(place) : demo ? x.won : !!K().seen[x.key]))}));
	function ownOf(place) {
		if (place === 'hall') return feats();
		if (place === 'shop') return boughtThings();
		if (place === 'mine' || place.startsWith('my:')) return [];
		if (!ROOMS[place]) { const w = WINGS[+place.slice(1)]; return [{key: place + ' all', thing: w[5], name: w[0], sub: 'All of it read', won: booksOf(+place.slice(1)).every(b => times(b)), wing: true}] }
		return [...thingsOf(place).sort((x, y) => x.c - y.c || (x.v || 0) - (y.v || 0)).map(x => ({...x, sub: `${bookName(place)} ${x.c}${x.v ? ':' + x.v : ''}`, won: earned(x)})),
			{key: place + ' crown', thing: 'crown', name: `${bookName(place)}, finished`, sub: 'Every verse read', won: times(place) > 0, crown: true},
			...(BIG[midOf(place)] ? [{key: place + ' mid', mid: midOf(place), name: BIG[midOf(place)], sub: `From the room of ${bookName(place)}`, won: 0}] : []), // (there when the book's finished, with the rest of its room)
			...[[2, 'carpet', 'twice', [0, .4]], [3, 'lampstand', 'three times', [-1.6, .5]], [7, 'treasure', 'seven times', [1.6, .5]]].map(([n, thing, how, spot]) => ({key: `${place} x${n}`, thing, name: `${bookName(place)}, read ${how}`, sub: {carpet: 'A rug, for coming back', lampstand: 'A light that stays lit', treasure: 'Treasure, new and old'}[thing], won: times(place) >= n, spot}))];
	}
	const home = k => k.split(' ')[0], byKey = k => own(home(k)).find(x => x.key === k);
	// Colours for decorating: [colour, its name, what it's for (never told beforehand), whether it's been earned]. The materials,
	// lights and furniture come from the books you've finished: what's in their rooms
	const PAINTS = [['c9a066', 'Wheat', '3 days in a row', p => p.streak >= 3], ['a0563c', 'Clay', '3 books finished', p => p.books >= 3], ['b32a2a', 'Scarlet', '10 verses saved', p => p.saved >= 10], ['d86a8a', 'Rose', '10 verses highlighted', p => p.marked >= 10],
		['6d3a9c', 'Royal purple', '7 books finished', p => p.books >= 7], ['2f5aa8', 'Midnight blue', '3 chapters after midnight', p => p.did.night >= 3], ['4aa0c8', 'Daybreak', '3 chapters before six in the morning', p => p.did.dawn >= 3], ['2f8f80', 'Teal', '3 friends', p => p.friends >= 3],
		['4a7a3c', 'Green pastures', '5 chapters on Sundays', p => p.did.sunday >= 5], ['8fa060', 'Olive', '14 days in a row', p => p.streak >= 14], ['4a4550', 'Ink', 'five chapters in a day', p => p.did.five], ['e0a840', 'Gold', '30 days in a row', p => p.streak >= 30],
		['ffffff', 'White as snow', 'a chapter at Christmas', p => p.did.christmas], ['7ec8a0', 'Noonday', '3 chapters at noon', p => p.did.noon >= 3], ['e07848', 'Sunrise', 'a chapter on New Year’s Day', p => p.did.newyear]]; // (any colour at all: only from the shop)
	const paints = () => { numbers(); const mine = less('c'); return PAINTS.map(([c, name, sub, test]) => ({key: 'c ' + c, c, name, sub, paint: true, won: !!test(mine)})) };
	const colours = () => ['f4ecd8', 'd8c4a0', '8d8a86', ...PAINTS.map(x => x[0]).filter(c => demo ? demo === 'all' || hue(c) % 2 : L.seen['c ' + c]), ...bought('c')];
	const bought = kind => Object.values(buys()).filter(x => x.i.startsWith(kind + '.')).map(x => x.i.slice(kind.length + 1));
	// The materials you have, of a kind (w, f, s, edge)
	function stock(kind) {
		if (kind === 'mid') return new Set(['none', 'mosaic', 'star', ...Object.keys(MIDS_FROM).filter(k => finished(MIDS_FROM[k])), ...(allRead() ? ['city'] : []), ...bought('mid')]);
		if (kind === 'tall') return new Set(['low', 'norm', 'high']);
		if (kind === 'w' || kind === 'f') { const [w, f] = ['w', 'f'].map(got); return new Set(kind === 'w' ? [...w, ...[...f].map(onWall)] : [...f, ...[...w].map(onFloor)]) }
		return got(kind);
	}
	function got(kind) {
		const xs = {roof: ['open', 'flat', 'beams'], w: ['stone', 'plaster', 'plank'], f: ['plank', 'rock', 'straw'], s: ['noon', 'dusk'], edge: ['none', 'pots', 'candles']}[kind];
		for (const b of CANON) if (finished(b)) { const p = ROOMS[b].split('|'), [, ...edge] = p[6].split(' '); xs.push(...{w: [p[2].split('#')[0]], f: [p[3].split('#')[0]], s: [p[4].split('+')[0]], roof: [p[4].split('+')[1] || 'open'], edge}[kind]) }
		return new Set([...xs, ...bought(kind)]);
	}
	// All you've earned and not yet been given: given now. The first time ever, for someone who's read a lot already,
	// all that's just there, but for what chapter c of b has this moment earned
	function given(b, c) {
		shares.clear(); counts.clear(); mine = null;
		const all = [...['hall', ...WINGS.map((w, i) => 'w' + i), ...CANON.filter(has)].flatMap(ownOf), ...paints()].filter(x => x.won > (L.seen[x.key] || 0));
		const old = !L.since && readTotal() > 200, xs = all.filter(x => !old || (b && x.b === b && x.c === c)).sort((x, y) => !!y.crown - !!x.crown);
		L.since ||= Date.now();
		for (const x of all) { x.up = !!L.seen[x.key]; L.seen[x.key] = +x.won } // (up: a better one of what you have, where it stands)
		const some = xs.length <= 12; // (more: read on another device: just there)
		if (some) { L.queue.push(...xs.filter(x => !x.paint && !x.up).map(x => x.key)); if (xs.some(x => x.up)) room_ = null }
		saveL();
		return some ? xs : [];
	}
	// Told by the app: chapter c of b is finished, and only then is anything given, whatever it's for; or something's been
	// posted (did: 'comment' ...): only counted
	function news({b, c, did}) {
		if (did) { L.did[did] = (L.did[did] || 0) + 1; return saveL() }
		const t = new Date(), h = t.getHours(), md = `${t.getMonth() + 1}-${t.getDate()}`, d = today();
		L.day = L.day?.[0] === d ? [d, L.day[1] + 1] : [d, 1];
		for (const [k, on] of Object.entries({night: h < 4, dawn: h >= 4 && h < 6, noon: h === 12, sunday: !t.getDay(), christmas: md === '12-25', newyear: md === '1-1', five: L.day[1] >= 5})) if (on) L.did[k] = (L.did[k] || 0) + 1;
		L.best = Math.max(L.best || 0, L.day[1]);
		asMe(() => {
			if (lay()) unlocked([i18n.tr('An egg')]); else { const w = L.warned !== d && mourn(true); if (w) { L.warned = d; saveL(); $('#palaceBtn').classList.add('lit'); toast(w) } }
			const xs = given(b, c); if (xs.length) unlocked(xs.map(x => { const n = i18n.tr(x.name); return i18n.tr(x.paint ? `${n}, a new colour (${i18n.tr(x.sub)})` : x.up ? `${n} (improved)` : n) }));
		});
		publish();
	}
	// What goes on the walls of room b (a book's, or a category's): what you've written for it, and its verses, saved, the
	// newest first, then highlighted: {b, c, v1, v2, hl (a colour), at}, or {b: the room, id, text, at}
	function versesFor(b) {
		if (guest) return [...(guest.d.texts?.[b] || []).map(([id, text, at]) => ({b, id, text, at})), ...(guest.d.verses[b] || []).map(([c, v1, v2, hl, at, marks, o]) => ({b: o || b, c, v1, v2, hl: hl || undefined, at, marks})).filter(x => has(x.b))];
		const ws = Object.entries(S.walls || {}).filter(([, x]) => x.room === b && x.text).map(([id, x]) => ({b, id, text: x.text, at: x.at})), col = x => ({...x, hl: x.hl || hlIn(x)});
		if (catOf(b)) return [...ws, ...filed(b.slice(3)).filter(x => has(x.b)).map(col)].sort((x, y) => y.at - x.at);
		if (!ROOMS[b]) return ws.sort((x, y) => y.at - x.at); // (the hall, the wings: only what's put there)
		if (demo) return [...ws, ...thingsOf(b), ...(b === 'psa' ? chaptersOf(b).slice(1, 60).map(c => ({c})) : [])].filter((x, i, a) => x.id || a.findIndex(y => y.c === x.c) === i).map(({c, v = 1}, i) => ({b, c, v1: v, v2: v, hl: [, , 'y', , 'b', , 'p'][i]})).filter(x => versesOf(b, x.c).includes(x.v1));
		const xs = Object.values(R().liked || {}).filter(x => x.b === b).sort((x, y) => y.at - x.at), on = (c, v) => xs.some(x => x.c === c && x.v1 <= v && x.v2 >= v);
		for (const [k, h] of Object.entries(S.hl)) { const m = /^\S+ (\S+) (\d+):(\d+)$/.exec(k), hl = Object.keys(h)[0]; if (m?.[1] === b && hl && !on(+m[2], +m[3])) xs.push({b, c: +m[2], v1: +m[3], v2: +m[3], hl}) }
		return [...ws, ...xs.map(col)].sort((x, y) => (y.at || 0) - (x.at || 0));
	}
	// Your highlights in it: in the translation you highlighted it in, if it's one you're reading: {t, 3: {y: "2-4"}} (the words in verse 3)
	function marksOf({b, c, v1, v2}) {
		for (const t of activeTexts()) if (t.books.has(b)) { const m = {}; for (let v = v1; v <= v2; v++) { const h = S.hl[editKey(t.path, b, c, v)]; if (h) m[v] = h } if (Object.keys(m).length) return {t: noteKey(t.path), ...m} }
	}
	const hlIn = x => { const m = marksOf(x), v = m && Object.keys(m).find(k => k !== 't'); return v && Object.keys(m[v])[0] };
	// A verse's words as they're read: in the translation it's highlighted in, its colours on them: {marked, vs: [{v, text, lang, marks: word -> colour}]}
	async function reading(p) {
		const on = activeTexts().filter(t => t.books.has(p.b)), m = guest ? p.marks : marksOf(p), h = m && on.find(t => noteKey(t.path) === m.t), t = h || on[0], ch = await t.chapter(p.b, p.c);
		return {marked: !!h, vs: versesOf(p.b, p.c).filter(v => v >= p.v1 && v <= p.v2).map(v => {
			const x = guest ? ch.get(v) : verseIn(t, ch, p.b, p.c, v);
			return {v, text: x?.text || '', lang: langOf(t.path), marks: new Map(h ? Object.entries(m[v] || {}).flatMap(([c, ws]) => expand(ws).map(w => [w, c])) : [])};
		})};
	}
	const titleOf = x => x.id ? x.text.replace(/\s+/g, ' ').slice(0, 60) : `${bookName(x.b)} ${refText(x.b, x.c, x.v1, x.v2)}`;
	// Which go in book b's n frames: the ones you chose, where you put them (from any book; '': none, left empty); round
	// them the rest of the book's in order, last the ones you put another in place of, never the ones you took down
	const wallOf = b => { const w = K().walls[b] ||= {pin: {}, off: []}; w.down ||= []; return w };
	const vkey = x => x.id ? '~' + x.id : `${x.c}:${x.v1}-${x.v2}`, wkey = (b, x) => x && (x.b === b ? '' : x.b + ' ') + vkey(x);
	function hang(b, n) {
		const {pin, off, down} = wallOf(b), xs = versesFor(b), of = {[b]: xs}, at = {}, key = x => wkey(b, x);
		for (const [i, k] of Object.entries(pin)) if (i < n) {
			const [v, o = b] = k.split(' ').reverse(), x = k && (xs.find(x => key(x) === k) || (of[o] ||= has(o) || !ROOMS[o] && exists(o) ? versesFor(o) : []).find(x => x.b === o && vkey(x) === v));
			if (x || !k) at[i] = x;
		}
		const used = new Set(Object.values(at).filter(Boolean).map(key)), rest = xs.filter(x => !used.has(key(x)) && !down.includes(key(x))).sort((x, y) => off.includes(key(x)) - off.includes(key(y)));
		const up = Array.from({length: n}, (_, i) => i in at ? at[i] : rest.shift());
		// (each keeps its frame from then on: one saved later goes in an empty one, and moves none)
		if (!guest && !demo) { const moved = up.flatMap((x, i) => x && pin[i] !== key(x) ? [[i, key(x)]] : []); if (moved.length) { Object.assign(pin, Object.fromEntries(moved)); keep() } }
		return up;
	}
	// Verse x (none: it's taken down) into frame i of book b, where old is; one that's in another frame changes places with it
	function swap(b, i, old, x) {
		const w = wallOf(b), k = wkey(b, x), j = x ? place_.hung.findIndex(y => y && wkey(b, y) === k) : -1;
		w.pin[i] = k || '';
		if (j >= 0) w.pin[j] = wkey(b, old) || '';
		w.off = w.off.filter(y => y !== k); w.down = w.down.filter(y => y !== k);
		if (old && j < 0 && versesFor(b).some(y => wkey(b, y) === wkey(b, old))) w[x ? 'off' : 'down'].push(wkey(b, old));
		keep();
	}
	// What you've recorded, in your translations: book -> [[b, c, v1, v2, its translation]]
	const taped = new Map();
	async function loadTaped() {
		const rs = [], out = guest ? [] : (await outbox.all().catch(() => [])).filter(x => x.path === 'recording').map(x => x.body); // (not sent yet: there too)
		if (guest) { // (a friend's: theirs)
			if (guest.code === 'pretend') return rs;
			const r = await net(`${server()}/v1/activity?code=${encodeURIComponent(guest.code)}`, {headers: authed()});
			return r.ok ? (await r.json()).filter(x => x.kind === 'recording' && x.audio && has(x.b)).map(x => [x.b, x.c, x.v1, x.v2, null, x.audio]) : rs;
		}
		for (const path of S.trs) {
			const tr = noteKey(path);
			if (social.shared() && !isMine(tr)) { const r = await net(`${server()}/v1/recorded?tr=${encodeURIComponent(tr)}&d=${S.device}`, {headers: authed()}).catch(() => ({})); if (r.ok) for (const [b, c, v1, v2, mine] of await r.json()) if (mine) rs.push([b, c, v1, v2, path]);
				for (const x of out) if (x.tr === tr && !rs.some(r => r[4] === path && vkey({c: r[1], v1: r[2], v2: r[3]}) === vkey(x) && r[0] === x.b)) rs.push([x.b, x.c, x.v1, x.v2, path]) }
			else for (const x of local.get().recordings || []) if (x.tr === tr) rs.push([x.b, x.c, x.v1, x.v2, path]);
		}
		return rs;
	}
	// The recordings of the room you're in, kept as you stand there, to play offline too
	const warmed = new Set();
	async function warm(b) {
		const at = guest, k = `${at?.code || ''} ${b}`, on = () => el && guest === at && place_?.key === b && navigator.onLine;
		if (demo || warmed.has(k)) return; warmed.add(k);
		try {
			const c = await caches.open(NET);
			for (const [, ch, v1, v2, path, audio] of (taped.get(b) || []).slice(0, 300)) {
				if (!on()) return void warmed.delete(k);
				const a = await keyOf_([b, ch, v1, v2, path, audio]);
				if (/\.tnefar$/.test(a || '') && !/^(idb|blob):/.test(a) && !await c.match(audioUrl(a), {ignoreVary: true})) await net(audioUrl(a));
			}
		} catch (e) { warmed.delete(k) }
	}
	function tapes(rs) {
		taped.clear();
		for (const r of rs) taped.get(r[0])?.push(r) || taped.set(r[0], [r]);
		for (const x of taped.values()) x.sort((p, q) => p[1] - q[1] || p[2] - q[2]);
	}

	// ---- Visiting: your palace as your friends see it, kept on the server; theirs; and the messages left in it ----
	const HALLS = ['hall', 'mine', ...WINGS.map((w, i) => 'w' + i)];
	const all_ = () => ['hall', ...WINGS.map((w, i) => 'w' + i), ...CANON.filter(has)];
	// (yours for a moment, whatever's being tried out or wherever you are)
	const mineAs = f => { const was = guest; guest = null; try { return f() } finally { guest = was } }; // (yours, or the demo's, while you're visiting)
	function asMe(f) { const was = [demo, guest]; demo = guest = null; try { return f() } finally { [demo, guest] = was } }
	function snapshot() {
		const d = {seen: {}, share: {}, times: {}, verses: {}, walls: {}, put: {}, rooms: Object.fromEntries(Object.entries(K().rooms).filter(([k]) => !isShut(k))), closed: CANON.filter(isShut), queue: [], bag: [...K().queue, ...K().bag]};
		// (what stands in a room only you see: not sent)
		for (const x of all_().flatMap(own)) { const p = K().put[x.key], here = p && exists(p.at) ? p.at : home(x.key); if (x.won && !isShut(here)) { d.seen[x.key] = x.level || 1; if (p) d.put[x.key] = p } }
		// (what's from the shop: apart, for apps from before it: its things, and the rooms made of what it sells)
		d.shop = {things: boughtThings().map(x => [x.key, K().put[x.key]]).filter(([, p]) => p && exists(p.at) && !isShut(p.at)), rooms: d.rooms, big: Object.fromEntries(['hall', ...CANON, ...cats().map(c => 'my:' + c.id)].filter(k => !isShut(k) && sizeOf(k)).map(k => [k, sizeOf(k)]))}; if (allRead()) d.all = 1;
		d.rooms = Object.fromEntries(Object.entries(d.rooms).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).filter(([p, v]) => !MUSICAL.includes(p) && !GOODS[`${p}.${String(v).split('#')[0]}`]))]));
		d.bag = d.bag.filter(k => d.seen[k]); if (!lab) d.pets = pets().filter(p => p.born && !died(p)).sort((a, b) => (b.on || 0) - (a.on || 0)).map(p => { const {cap, day} = how(p); return {id: p.id, nm: p.name || '', ...lookOf(p), fl: [+(p.f ?? 1).toFixed(2), p.fts || p.born, cap, day, Math.max(p.born, p.ate || 0, tally(p.id).last || 0)], born: p.born, sd: seedOf(p), lk: likes(p).map(xs => xs.filter(([k]) => !isShut(k)))} }); if (!lab) d.eggs = pets().filter(p => !p.born).map(p => [p, nestOf(p)]).filter(([, n]) => !isShut(n.at)).map(([p, n]) => ({id: p.id, k: shellOf(p.k), h: p.hatch, ...n})); d.tz = new Date().getTimezoneOffset(); if (!lab) d.rip = pets().filter(died).map(p => [p.name || '', p.k, +p.id.slice(1)]);
		const pins = new Set(Object.entries(K().walls).flatMap(([b, w]) => Object.values(w.pin).map(k => k.includes(' ') ? k : `${b} ${k}`)));
		const mineOpen = cats().filter(c => !isShut('my:' + c.id)); d.cats = mineOpen.map(c => [c.id, c.name]); d.texts = {};
		for (const b of [...CANON.filter(b => has(b) && !isShut(b)), ...mineOpen.map(c => 'my:' + c.id), ...HALLS]) {
			if (ROOMS[b]) { const s = share(b), n = times(b); if (s) d.share[b] = +s.toFixed(3); if (n) d.times[b] = n }
			const w = K().walls[b], up = x => pins.has(`${x.b} ${vkey(x)}`), all = versesFor(b).filter(x => up(x) || !w?.down?.includes(wkey(b, x))), xs = [...all.filter(up), ...all.filter(x => !up(x))].slice(0, 50); if (w) d.walls[b] = w;
			const ts = xs.filter(x => x.id), vs = xs.filter(x => !x.id);
			if (ts.length) d.texts[b] = ts.map(x => [x.id, x.text, x.at]);
			if (vs.length) d.verses[b] = vs.map(x => { const m0 = marksOf(x), m = m0 && !isMine(m0.t) ? m0 : null, o = x.b === b ? '' : x.b; return [x.c, x.v1, x.v2, x.hl || '', x.at || 0, ...(m || o ? [m || 0] : []), ...(o ? [o] : [])] });
		}
		return d;
	}
	// Yours, sent when it's changed (a little later, all at once); L.shut: you don't want visitors
	let later = 0;
	const mineShown = () => social.shared() && !!S.auth;
	function publish(wait = 3000) {
		clearTimeout(later); if (lab) return;
		if (mineShown()) later = setTimeout(async () => {
			const data = L.shut ? null : asMe(() => { shares.clear(); counts.clear(); return snapshot() }), s = '2 ' + S.auth?.id + JSON.stringify(data), k = [...s].reduce((h, c) => (h * 33 ^ c.charCodeAt(0)) >>> 0, 5381) + '.' + s.length; // (kept: the same isn't sent again the next time either)
			if (!S.auth || lab || k === L.sent) return;
			try { await social.send('palace', {data}); L.sent = k; saveL() } catch (e) { console.warn('Palace not sent:', e.message) }
		}, wait);
	}
	// (what's written with no connection waits in the outbox: shown as if sent; a message deleted without one: gone)
	async function withWaiting(j, code) {
		const out = await outbox.all().catch(() => []), gone = new Set(out.filter(x => x.path === 'delete').map(x => x.body.note));
		return [...out.filter(x => x.path === 'note' && (x.body.code || '') === (code || '')).map(x => ({id: x.key, room: x.body.room, name: myName(), text: x.body.text, ts: x.ts, mine: true})).reverse(), ...(j.notes || []).filter(x => !gone.has(x.id))];
	}
	addEventListener('online', () => publish());
	async function fetchPalace(code, room) {
		const r = await net(`${server()}/v1/palace${code ? `?code=${encodeURIComponent(code)}&room=${encodeURIComponent(room)}` : ''}`, {headers: authed()}), j = await r.json().catch(() => ({}));
		if (!r.ok) throw new Error(j.error || r.status);
		return j;
	}
	// A friend's rooms are downloaded as you come to them (what's on their walls, their messages), and those kept to visit offline
	async function theirs(key) {
		const g = guest; if (!g?.got || g.got.has(key) || key === 'hall' || !exists(key)) return;
		const j = await fetchPalace(g.code, key).catch(e => { throw e.offline ? new Error('Not visited yet: it needs a connection') : e });
		for (const k of ['verses', 'texts', 'walls']) Object.assign(g.d[k] ||= {}, j.data?.[k]);
		g.got.add(key); if (guest === g) await hear(j, key);
	}
	// A room's messages, as just fetched, in place of what there was of it
	const hear = async (j, room) => { const code = guest?.code, xs = await withWaiting(j, code); notes = [...notes.filter(x => x.room !== room), ...xs.filter(x => x.room === room)] };
	const onWalls = key => guest?.d.n ? guest.d.n[key] || 0 : versesFor(key).length;
	// To a friend's (true: you're there). 'pretend': one made up, to try it with
	async function callOn(code, name) {
		if (lab) { lab = null; publish() } // (nothing pretend for theirs)
		let d, ns;
		if (code === 'pretend') {
			[d, ns] = [structuredClone(asMe(() => { demo = 'half'; return snapshot() })), [{id: 'p1', room: 'guests', name: 'Ruth', text: 'What a lovely palace!', ts: Date.now() - 9e6}, {id: 'p2', room: 'gen', name: 'Boaz', text: 'I like where you put the ark.', ts: Date.now() - 9e7}]];
			d.queue = d.bag = []; for (const b of CANON) if (hue(b) % 3 === 0 || b === 'gen') { d.share[b] = d.times[b] = 1; d.seen[b + ' crown'] = 1 }
		} else {
			const j = await fetchPalace(code, 'hall').catch(e => { throw e.offline ? new Error('Not visited yet: it needs a connection') : e });
			if (!j.data) throw new Error(`${name} hasn’t opened a palace yet`);
			[d, ns, name] = [blank(j.data), await withWaiting(j, code), j.name || name]; d.fed = Array.isArray(j.fed) ? j.fed : [];
			for (const [id, ts, what] of d.fed) { const p = what && (Array.isArray(d.pets) ? d.pets : []).find(p => p?.id === id); if (p && ts > num_(p.fl?.[1])) { const [b, c, h, e] = what.split(' '); eatTheirs(p, {b, c: +c, h: h === '-' ? '' : h, e: 0, l: /[+=-]/.exec(e)?.[0] || '=', ts}) } } // (what you've fed it, and their app hasn't yet)
			for (const k of ['share', 'times', 'verses']) d[k] ||= {};
		}
		if (d.shop) { d.rooms = d.shop.rooms || d.rooms; for (const [k, p] of Array.isArray(d.shop.things) ? d.shop.things : []) if (/^shop \S+ \S+$/.test(k) && p) d.put[k] = p }
		leave({code, name, d, got: code === 'pretend' ? null : new Set()}, ns);
		return true;
	}
	// From one palace to another: a friend's, or back to yours
	function leave(g, ns = []) {
		tape.stop(); hush(); carry = null; guest = g; notes = ns; demo = null; going = false; taped.clear();
		if (!el) return open('hall');
		const m = q$('[data-b=demo]'); if (m) m.textContent = 'Yours';
		shares.clear(); counts.clear(); mine = null; arrive(); go('hall');
	}
	// (then what has to be asked for: the recordings, and yours: the messages)
	const petNews = () => { const s = mourn(); if (s) toast(s) };
	async function arrive() {
		const at = guest, still_ = () => el && guest === at;
		const again = () => { if (still_() && !carry && !going) enter(place_.key, null, true) };
		loadTaped().then(rs => { if (!still_()) return; tapes(rs); if (rs.length) bibleAudio.ready().catch(() => {}); hud(); if (taped.has(place_.key) || place_.key === 'hall') again() }).catch(e => console.warn('Recordings:', e));
		if (!guest && !demo && mineShown()) fetchPalace().catch(() => ({})).then(j => withWaiting(j)).then(ns => { if (!still_() || demo) return; const pet = takeGifts(ns), by = !lab && fedBy(ns) || pet; ns = ns.filter(x => x.room !== 'pet' && x.room !== 'gift'); petNews(); if (by && !ns.length) again(); notes = ns; L.noteSeen = Math.max(L.noteSeen || 0, ...notes.map(x => x.ts)); saveL(); if (notes.length) again() }).catch(e => console.warn('Messages:', e.message));
	}
	const hasNotes = () => !!guest || !!demo || mineShown();
	const notesIn = room => notes.filter(x => x.room === room), fresh_ = room => !guest && !demo ? notesIn(room).filter(x => !x.mine && x.ts > (L.read?.[room] || 0)).length : 0;
	const count_ = (room, none) => { const n = notesIn(room).length, f = fresh_(room); return n ? `${n} message${n === 1 ? '' : 's'}${f ? `, ${f} new` : ''}` : none };
	// A message board, the hall's or a room's: what's written there, and yours to add
	function openNotes(room) {
		document.exitPointerLock?.();
		const s = sheet(`Message board · ${room === 'guests' ? 'The great hall' : esc(bookName(room))}${guest ? ` · ${esc(guest.name)}` : ''}`, '<div></div>', {foot: `<div class="compose"><textarea rows="2" maxlength="500" placeholder="Leave a message"></textarea><button class="post">Post</button></div>`});
		const body = s.querySelector('.sheet-body'), ta = s.querySelector('textarea'), pretend = demo || guest?.code === 'pretend';
		const done = () => { draw(); enter(place_.key, null, true) };
		const draw = () => {
			const xs = notesIn(room);
			body.innerHTML = xs.map(x => `<div class="friend ask" data-id="${esc(x.id)}"><span class="av" style="background:hsl(${hue(x.name)} 55% 48%)">${esc((x.name || '?')[0])}</span><span class="who"><b>${esc(x.name)}</b> <small style="display:inline">${ago(x.ts)}</small><small translate="no" style="display:block;white-space:pre-wrap;color:var(--text);font-size:15px">${x.text ? esc(x.text) : `<i>${i18n.tr('was here')}</i>`}</small></span>${x.mine || !guest ? '<button class="unf" title="Delete">×</button>' : '<button class="unf rep" title="Report">⚑</button>'}</div>`).join('') || '<div class="empty">No messages here yet.</div>';
			body.querySelectorAll('.unf').forEach(b => b.onclick = async () => {
				const id = b.closest('.friend').dataset.id, rep = b.classList.contains('rep');
				if (!confirm(rep ? 'Report this message?' : 'Delete this message?')) return;
				try { if (!pretend) await social.sendOr(rep ? 'flag' : 'delete', {note: id}); if (rep) return toast('Reported'); notes = notes.filter(x => x.id !== id); done() } catch (e) { toast(e.message) }
			});
		};
		const post = s.querySelector('.post');
		post.onclick = async () => {
			const text = ta.value.trim(); if (!text) return ta.focus();
			post.disabled = true;
			try {
				if (!pretend) await social.sendOr('note', {room, text, ...(guest && {code: guest.code})});
				if (pretend) notes = [{id: 'x' + Date.now(), room, name: myName() || 'You', text, ts: Date.now(), mine: true}, ...notes]; else await hear(await fetchPalace(guest?.code, room === 'guests' ? 'hall' : room).catch(() => ({notes: notes.filter(x => !x.id.startsWith('out:'))})), room);
				ta.value = ''; if (!s.isConnected) return; done();
			} catch (e) { toast(e.message) } finally { post.disabled = false }
		};
		draw();
		if (fresh_(room)) { (L.read ||= {})[room] = Date.now(); saveL(); enter(place_.key, null, true) }
	}

	// ---- What you've recorded, played: all of the book's, one after another (the cassette player), or a verse's on the wall ----
	const keyOf_ = async ([b, c, v1, v2, path, audio]) => audio || (await recordingsOf({b, c, v1, v2}, path)).find(r => r.mine)?.audio;
	const tape = (() => {
		const a = new Audio();
		let job = 0, on = null, id = null, at = null, loading = false; // (id: whose it is, what you pressed; at: where it's heard from)
		const stop = () => { job++; a.pause(); if (on) speech.quiet(); on = id = at = null; loading = false; hud() };
		async function play(id_, list, at_, any) { // (any: a verse, played in someone else's voice if there's none of these)
			stop(); hush(); speech.stop(); player.stop();
			const me = ++job, got = [];
			// (one that can't be had is passed over; the next one's fetched while this one plays)
			const get = i => i < list.length ? got[i] ||= keyOf_(list[i]).then(k => k && soundOf(k)).catch(e => void console.warn('Recording:', e)) : null;
			on = 'Rewinding…'; id = id_; at = at_; loading = true; hud();
			bless(a); bibleAudio.unlock(); // (in the tap: phones play sound only from one)
			let n = 0;
			const begun = (b, c, v1, v2) => { if (me !== job) return; n++; loading = false; on = `${bookName(b)} ${refText(b, c, v1, v2)}`; hud() };
			for (let i = 0; i < list.length; i++) {
				const x = await get(i), [b, c, v1, v2] = list[i];
				if (me !== job) return;
				if (!x) continue;
				get(i + 1);
				try {
					await new Promise((ok, no) => { a.onerror = no; playSound(x, a, ok, {begun: () => begun(b, c, v1, v2)}).catch(no) });
				} catch (e) { console.warn('Recording:', e) }
				if (me !== job) return;
			}
			if (!n && any) await playPassage(any, a, () => begun(any.b, any.c, any.v1, any.v2), () => me === job);
			if (me !== job) return;
			stop();
			if (!n) toast('Couldn’t play it: no connection?');
		}
		return {stop, get on() { return on }, get id() { return id }, get loading() { return loading },
			toggle: (id_, list, at_, any) => id !== id_ ? play(id_, list, at_, any) : loading || stop(), // (pressed again while it's coming: still coming)
			near(x, z) { if (at) { const v = Math.min(1, 2.2 / Math.max(2.2, Math.hypot(x - at.x, z - at.z))); a.volume = v; bibleAudio.volume(v) } }};
	})();
	// The recordings of a verse on the wall, yours (or whose palace it is): they're played before anyone else's
	const heard = x => x.id ? [] : (taped.get(x.b) || []).filter(([, c, v1, v2]) => c === x.c && v1 <= x.v2 && v2 >= x.v1);

	// ---- A place: its triangles (in F), doors, what you can look at, what you bump into, what's written ----
	const hex = (h, s, l) => { const f = n => { const k = (n + h / 30 + 120) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))) }; return f(0) << 16 | f(8) << 8 | f(4) };
	const dim = (c, k) => [16, 8, 0].reduce((o, s) => o | Math.min(255, (c >> s & 255) * k) << s, c & COATED);
	const mat = (table, spec) => { const [n, c] = spec.split('#'), [d, m] = table[n] || Object.values(table)[2]; return [c ? parseInt(c, 16) : d, m] };
	const wingOf = b => { let i = CANON.indexOf(b), w = 0; while (i >= WINGS[w][1]) i -= WINGS[w++][1]; return w };
	const booksOf = w => { const a = WINGS.slice(0, w).reduce((n, x) => n + x[1], 0); return CANON.slice(a, a + WINGS[w][1]) };
	const DW = .75, DH = 2.35; // (a door: half its width, its height)

	// A rug, in the book's colours: bands, diamonds and a fringe
	function carpet(b) {
		const h = hueOf(b), A = hex(h, .55, .32), B = hex(h + 40, .55, .55), C = 0xf0e2c0;
		[[2.7, 3.7, A], [2.45, 3.45, C], [2.35, 3.35, B], [2.1, 3.1, A]].forEach(([w, d, c], i) => box(0, .012 + i * .004, 0, w, .012, d, c, CLOTH));
		for (let i = -1; i < 2; i++) for (const [k, c] of [[.48, C], [.36, B], [.18, A]]) cyl(0, .03 + (.5 - k) * .02, i * 1, k, 0, .004, c, CLOTH, 4);
		for (const s of [-1, 1]) for (let i = 0; i < 14; i++) box(-1.27 + i * .195, .01, s * 1.92, .05, .008, .16, C, CLOTH);
	}
	// A thing on its stand, h high. Those with better ones to come (level: 1 the first), from rough stone to silver, marble
	// and gold, and gold with jewels and a light round it; the thing itself bigger each time
	// (a big thing: on the floor, as it is; the great tree smaller under a roof)
	function onStand({thing, mid, level = 0, best, key}, h, roof) {
		if (mid) return at(0, 0, 0, 0, roof && mid === 'bigtree' ? .6 : 1, () => MID[mid] ? MID[mid]() : GOODS[mid][3]());
		const [c, m, cap, cm] = [[0xb8aea0, MARBLE, AU, GOLD], [0x8a8176, BLOCK, 0x9c9184, BLOCK], [0x98a0ac, MARBLE, AG, GOLD], [WHITE, MARBLE, AU, GOLD], [AU, GOLD, AU, GOLD]][best ? 4 : level], w = 1 + Math.max(0, level - 1) * .08;
		cyl(0, 0, 0, .52 * w, .46 * w, .1, dim(c, .8), m, 12); cyl(0, .1, 0, .4 * w, .4 * w, h - .16, c, m, 12); cyl(0, h - .06, 0, .46 * w, .46 * w, .06, cap, cm, 14);
		if (level > 1) cyl(0, .1, 0, .46 * w, .42 * w, .06, cap, cm, 14);
		if (best) { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ball(.42 * w * Math.cos(a), h * .55, .42 * w * Math.sin(a), .055, [RED, 0x3a6ad0, 0x3f8f5a, PURPLE][i % 4], GOLD, undefined, undefined, 5) } cyl(0, .012, 0, .8, .8, .012, 0xffd890, GLOW, 24) }
		at(0, h, 0, 0, .92 * (level ? .85 + level * .13 : 1), () => THINGS[OWN_LOOK[key] || thing]());
	}
	// The middle of the great hall's floor: a design in a colour (c), and what it's for if you can't walk on it (how wide)
	const allRead = () => { const xs = ownOf('hall'), on = k => { const x = xs.find(x => x.key === k); return demo ? x.won : K().seen[k] }; return !!(guest?.d.all || on('hall ot') && on('hall nt')) };
	const disc = (r, y, c, m, n = 32) => cyl(0, y, 0, 0, r, 0, c, m, n);
	// (n petals or points round: from r0 out to r, w wide at k of the way; no wider than where they meet: over each other at the
	// same height, they'd flicker)
	const points = (n, r0, r, w, k, y, c, m, turn = 0) => { for (let i = 0; i < n; i++) { const t = turn + i * 2 * Math.PI / n, p = (d, s) => [Math.sin(t) * d + Math.cos(t) * s, y, Math.cos(t) * d - Math.sin(t) * s], h = r0 + (r - r0) * k; w = Math.min(w, h * Math.tan(Math.PI / n)); tri(p(r0, 0), p(h, w), p(r, 0), ink(c, m)); tri(p(r0, 0), p(r, 0), p(h, -w), ink(dim(c, .72), m)) } };
	const MIDDLE = {
		compass(c) { disc(4.4, .012, dim(c, .5), MARBLE); disc(4.15, .02, 0xeae2d2, MARBLE); disc(3.1, .028, dim(c, .75), MARBLE); disc(2.95, .036, 0xeae2d2, MARBLE); points(16, 2.95, 4.1, .16, .4, .044, dim(c, .8), MARBLE, Math.PI / 16); points(4, 0, 2.7, .5, .22, .044, dim(c, .7), MARBLE, Math.PI / 4); points(4, 0, 4, .6, .2, .052, c, MARBLE); disc(.5, .06, AU, GOLD, 16); disc(.3, .068, RED, MARBLE, 16) },
		lotus(c) { disc(4.4, .012, 0x2a6a88, MARBLE); points(16, .8, 4.2, .75, .6, .02, 0x3f8f6a, MARBLE); points(12, .5, 3.4, .75, .6, .03, dim(c, .8), MARBLE, Math.PI / 12); points(12, .4, 2.6, .62, .6, .04, dim(c, 1.3), MARBLE); points(8, .2, 1.6, .5, .6, .05, 0xfaf0e6, MARBLE); disc(.5, .058, AU, GOLD, 16) },
		mosaic(c) { disc(4.4, .012, c, TILE, 24) }, city(c) { MIDDLE.mosaic(c) },
		star(c) { disc(4.4, .012, dim(c, .55), MARBLE); disc(4.15, .02, 0xeae2d2, MARBLE); points(8, 0, 3.2, .62, .3, .028, dim(c, .8), MARBLE, Math.PI / 8); points(8, 0, 4.1, .7, .28, .036, c, MARBLE); disc(.45, .044, AU, GOLD, 16) },
		rays(c) { disc(4.4, .012, 0xeae2d2, MARBLE); points(16, 1.2, 4.3, .5, .92, .02, c, MARBLE); disc(1.5, .028, dim(c, .6), MARBLE); disc(1.3, .036, AU, GOLD) },
		cross(c) { disc(4.4, .012, dim(c, .55), MARBLE); disc(4.15, .02, 0xeae2d2, MARBLE); disc(3.3, .028, c, MARBLE); disc(3.1, .036, 0xeae2d2, MARBLE); box(0, .03, .3, .75, .014, 5.2, dim(c, .7), MARBLE); box(0, .03, -.75, 3.2, .014, .75, dim(c, .7), MARBLE) },
		flower(c) { disc(4.4, .012, dim(c, .5), MARBLE); disc(4.15, .02, 0xeae2d2, MARBLE); points(12, .6, 4, .8, .62, .028, 0x7a9a68, MARBLE, Math.PI / 12); points(12, .4, 3.2, .75, .62, .036, c, MARBLE); points(6, .1, 1.7, .6, .6, .044, dim(c, 1.35), MARBLE); disc(.5, .052, AU, GOLD, 16) },
		rug(c) { [[4.2, .6], [3.95, 1.5], [3.7, 1], [2.7, 1.5], [2.5, .7], [1.2, 1.4], [1, 1]].forEach(([r, k], i) => disc(r, .012 + i * .007, dim(c, k), CLOTH)); points(12, 2.75, 3.6, .22, .5, .062, 0xf0e2c0, CLOTH); points(8, 1.25, 2.4, .26, .5, .062, 0xf0e2c0, CLOTH) },
		pool(c) { disc(4.4, .012, dim(c, .7), TILE); filled(0, 2.9, 2.9, .42, 0xe6e0d6, MARBLE, 0x2a86bc, 28, .8); return 2.95 },
		fountain(c) { disc(4.4, .012, c, TILE); filled(0, 2.2, 2.2, .5, 0xe6e0d6, MARBLE, 0x2a86bc, 24, .8); cyl(0, .1, 0, .3, .2, 1.1, WHITE, MARBLE, 12); at(0, 1.15, 0, 0, 1, () => filled(0, .4, 1.05, .28, WHITE, MARBLE, 0x2a86bc, 18, .85)); cyl(0, 1.3, 0, .14, .1, .75, WHITE, MARBLE, 10); ball(0, 2.1, 0, .16, AU, GOLD); for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4, a = Math.cos(t), b = Math.sin(t); rods([[a * .1, 2.15, b * .1], [a * .4, 2.3, b * .4], [a * .75, 1.9, b * .75], [a * .85, 1.4, b * .85]], .018, 0xbfe4f4, STILL) } return 2.25 },
	};
	// Which of them you have: these, and one more for each of these books
	const MIDS_FROM = {rays: 'psa', cross: 'mat', flower: 'sol', rug: 'est', pool: 'neh', fountain: 'joh'};
	// What's over a place: its roof (corners: its walls' top corners)
	function overhead(roof, {corners, sides, rx, rz, H, wc, wm, accent, rnd}) {
		const domed = /^(dome|stars|gilt)$/.test(roof);
		const lid = (y, k) => corners.forEach((p, i) => { const q = corners[(i + 1) % sides]; tri([0, y, 0], [p[0], H, p[2]], [q[0], H, q[2]], k) });
		if (roof === 'tent') lid(H + 1.8, ink(dim(wc, 1.1), CLOTH));
		if (roof === 'flat' || roof === 'beams') lid(H, ink(roof === 'beams' ? 0x6a4a30 : dim(wc, .8), roof === 'beams' ? PLANK : PLAIN));
		if (roof === 'beams') for (let z = -rz + .8; z < rz; z += 1.6) { const half = sides === 4 ? rx : Math.min(rx / Math.cos(Math.PI / sides), Math.sqrt(Math.max(0, (rx * 1.03) ** 2 - z * z))); rod([-half, H - .15, z], [half, H - .15, z], .15, DARK, PLANK, .15, 4) }
		if (domed || roof === 'hole') {
			const steps = domed ? 5 : 1, P_ = (p, j) => domed ? [p[0] * Math.cos(j / 5 * 1.4), H + Math.min(rx, 6) * .7 * Math.sin(j / 5 * 1.4), p[2] * Math.cos(j / 5 * 1.4)] : [p[0] * (1 - .72 * j), H, p[2] * (1 - .72 * j)];
			corners.forEach((p, i) => { const q = corners[(i + 1) % sides]; for (let j = 0; j < steps; j++) quad(P_(p, j), P_(q, j), P_(q, j + 1), P_(p, j + 1), roof === 'stars' ? ink(0x1b2a60, STARRY) : roof === 'gilt' ? ink(j % 2 ? AU : dim(AU, .8), GOLD) : ink(domed ? j % 2 ? dim(accent, .8) : dim(wc, .9) : dim(wc, .7), domed ? MARBLE : wm)) });
		}
		if (roof === 'ribs') for (let i = -3; i < 4; i++) { const z = i * rx / 3.6, w = Math.sqrt(Math.max(1, rx * rx - z * z)); rods(Array.from({length: 11}, (_, j) => { const a = j / 10 * Math.PI; return [w * Math.cos(a), .2 + (H + 1) * Math.sin(a), z] }), .16, 0xe8d8c0, PLAIN) }
		// (a glasshouse: only its iron; vines over bars)
		if (roof === 'glass') corners.forEach((p, i) => { const q = corners[(i + 1) % sides], P_ = (p, k) => [p[0] * (1 - k), H + 1.6 * Math.sin(k * Math.PI / 2), p[2] * (1 - k)], m = p.map((v, j) => (v + q[j]) / 2); for (const c of sides === 12 ? [p] : [p, m]) rods([0, .3, .65, 1].map(k => P_(c, k)), .045, WHITE, GOLD, .03, 4); for (const k of [0, .3, .65]) rod(P_(p, k), P_(q, k), .035, WHITE, GOLD, .035, 4) });
		if (roof === 'vine') for (let z = -rz + .5; z < rz; z += 1.3) {
			const half = sides === 4 ? rx : Math.min(rx / Math.cos(Math.PI / sides), Math.sqrt(Math.max(0, (rx * 1.03) ** 2 - z * z))); rod([-half, H - .1, z], [half, H - .1, z], .06, WOOD, PLANK, .06, 4);
			for (let x = -half + .4; x < half - .2; x += .85 + rnd() * .5) { ball(x, H - .04, z, .3 + rnd() * .14, [LEAF, 0x5c8f3c, 0x3f7a36][rnd() * 3 | 0], SOFT, .09, .34, 5); if (rnd() < .3) for (let j = 0; j < 3; j++) ball(x, H - .24 - j * .1, z, .1 - j * .025, 0x5c2a78, GOLD, undefined, undefined, 4) }
		}
	}
	function build(key) {
		N = 0; T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
		const cat = catOf(key), wing = /^w\d$/.test(key) ? +key.slice(1) : -1, room = ROOMS[key] || cat && `|8 7.5 ${/hedge|stone/.test(LOOKS[hue(cat.id) % 6]) ? 3 : 4}|${LOOKS[hue(cat.id) % 6]}`, rnd = seeded(key);
		const P = {key, doors: [], insts: [], toys: [], hots: [], solids: [], signs: [], walls: [], light: 1};
		let sides, rx, rz, H, wall, floor, sky, far = '', decor = [];
		if (room) {
			const [name, size, w, f, s, past, furn] = room.split('|'), [n, r, h] = size.split(' ');
			sides = +n; [rx, rz = rx] = r.split('x').map(Number); H = +(h || 4); [wall, floor, sky, far] = [w, f, s, past]; decor = furn.split(' ').slice(1);
			P.room = true; P.raw = !!cat; P.name = cat ? cat.name : bookName(key); P.sub = cat ? 'Your own wing' : subOf(key);
			if (!cat) { P.dark = !share(key) && !times(key); P.light = P.dark ? 1 : .72 + .38 * (times(key) ? 1 : share(key)) }
		} else if (key !== 'hall') {
			const W = WINGS[wing] || ['Your own wing', Math.max(3, myCats().length), 'plaster#dccba8', 'plank#a07848', 'beams'], n = W[1];
			[P.name, , wall, floor] = W; sky = 'noon+' + W[4]; sides = 4; rx = 3.4; rz = Math.ceil(n / 2) * 1.7 + 2; H = 4.4; P.sub = 'Your Bible palace';
		} else { [sides, rx, rz, H, wall, floor, sky] = [8, 11, 11, 7, 'marble', 'marble#d8d0c4', 'gold+dome']; P.name = 'The great hall'; P.sub = 'Your Bible palace'; decor = ['columns'] }
		const hall = key === 'hall', big = room || hall ? BIGGER[sizeOf(key)] : 1, x0 = rx, z0 = rz; rx *= big; rz *= big; // (x0, z0: as it was made)
		const dec = K().rooms[key] || {}, [sky0_, roof0] = sky.split('+'), skyName = dec.s || sky0_, roof = !(room || hall) || !Object.hasOwn(NAMES.roof[1], dec.roof) ? roof0 : dec.roof === 'open' ? undefined : dec.roof, airy = !roof || roof === 'glass' || roof === 'vine'; // (airy: the sky and what's past the walls seen through it)
		if (roof0 && airy) far ||= 'hills'; // (its roof taken off: something past the walls)
		if (room && HIGH[dec.tall]) H = HIGH[dec.tall];
		P.was = {roof: roof0 || 'open', tall: 'norm', w: wall, f: floor, s: sky0_, edge: decor[0], ...(key === 'hall' && {mid: allRead() ? 'city' : 'mosaic'})}; // (as it comes)
		wall = dec.w || wall; floor = dec.f || floor;
		if (dec.edge) decor = dec.edge === 'none' ? [] : [dec.edge];
		const [wc, wm] = mat(WALLS, wall), [fc, fm] = mat(FLOORS, floor), kind = wall.split('#')[0];
		P.sky = SKIES[skyName] || SKIES.noon; P.roof = airy ? undefined : roof; P.lid = roof; if (roof) H = Math.max(H, DH + 1.15); // (under a roof: above the signs over the doors)
		const accent = room ? hex(cat ? hue(cat.id) : hueOf(key), .55, .5) : AU;
		// Walls, from the south one round: their middle, the way in (nx, nz), along (ax, az)
		for (let i = 0; i < sides; i++) {
			const t = i * 2 * Math.PI / sides, ox = Math.sin(t), oz = Math.cos(t), side = Math.abs(ox) > .7, r = sides === 4 && !side ? z0 : x0;
			const half = sides === 4 ? side ? z0 : x0 : x0 * Math.tan(Math.PI / sides), ry = Math.atan2(-ox, -oz);
			P.walls.push({cx: ox * r * big, cz: oz * r * big, x0: ox * r, z0: oz * r, nx: -ox, nz: -oz, ax: Math.cos(ry), az: -Math.sin(ry), half: half * big, half0: half, ry, doors: []});
		}
		const wallTo = (x, z) => P.walls.reduce((a, w) => -w.nx * x - w.nz * z > -a.nx * x - a.nz * z + 1e-6 ? w : a);
		const on = (w, t, y, z = 0) => [w.cx + w.ax * t + w.nx * z, y, w.cz + w.az * t + w.nz * z];
		const sign = (w, t, y, wd, ht, text, sub, c, raw) => P.signs.push({q: [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => on(w, t + a * wd / 2, y + b * ht / 2, .09)), text, sub, c, raw});
		// (lit: 0 to 1, how much there is behind it: next to nothing, dark and grey; the more, the brighter)
		function door(w, t, to, label, sub, h, full, lit, raw) {
			const [x, , z] = on(w, t, 0), g = guest && isShut(to) ? 0 : Math.sqrt(Math.min(1, lit));
			at(x, 0, z, w.ry, 1, () => {
				const c = full ? AU : dim(wc, .35 + .4 * g), m = full ? GOLD : wm === CLOTH || wm === SOFT || wm === REED ? PLANK : wm;
				for (const s of [-1, 1]) { box(s * (DW + .14), 0, .04, .28, DH, .36, c, m); box(s * (DW + .14), 0, .06, .38, .2, .44, c, m) }
				box(0, DH, .04, DW * 2 + .8, .26, .44, c, m); box(0, 0, .1, DW * 2, .05, .5, dim(fc, .7), fm);
				quad([-DW, 0, .07], [DW, 0, .07], [DW, DH, .07], [-DW, DH, .07], ink(hex(h, .08 + .57 * g, .13 + .51 * g), DOOR));
			});
			w.doors.push(t); sign(w, t, DH + .56, 1.9, .42, label, sub, full, raw);
			if (guest && isShut(to)) return P.hots.push({x, y: 1.3, z, r: .8, far: 7, name: label, sub, raw}); // (theirs alone)
			const d = {w, t, to, label, x: x + w.nx * .1, z: z + w.nz * .1}; P.doors.push(d);
			P.hots.push({x, y: 1.3, z, r: .8, far: 7, name: label, sub: sub || 'Walk through', act: () => go(to), verb: 'Go in', raw});
		}
		const S_ = wallTo(0, 1), N_ = wallTo(0, -1), E_ = wallTo(1, 0), W_ = wallTo(-1, 0);
		const book = (w, t, b) => door(w, t, b, bookName(b), guest && isShut(b) ? 'Private' : `${Math.floor(share(b) * 100)}% read`, hueOf(b), share(b) >= 1, share(b));
		const mineDoor = (w, t, c) => { const n = onWalls('my:' + c.id); door(w, t, 'my:' + c.id, c.name, `${n} on its walls`, hue(c.id), false, n / 8, true) };
		if (cat) {
			const cs = myCats(), i = cs.findIndex(c => c.id === cat.id);
			door(S_, 0, 'mine', 'Your own wing', 'Back to the wing', 40, false, .3);
			if (i) mineDoor(W_, 0, cs[i - 1]);
			if (cs[i + 1]) mineDoor(E_, 0, cs[i + 1]);
			sign(N_, 0, Math.max(2.75, Math.min(H - .55, 3.1)), 2.9, .64, cat.name, '', true, true);
		} else if (room) {
			const i = CANON.indexOf(key), w = wingOf(key);
			door(S_, 0, 'w' + w, WINGS[w][0], 'Back to the wing', 40, false, .3);
			if (i) book(W_, 0, CANON[i - 1]);
			if (i < 65) book(E_, 0, CANON[i + 1]);
			sign(N_, 0, Math.max(2.75, Math.min(H - .55, 3.1)), 2.9, .64, bookName(key), P.sub, true);
		} else if (key !== 'hall') {
			door(S_, 0, 'hall', 'The great hall', '', 45, true, true);
			// (up the left side and back down the right: as the rooms join, the one before to the left as you go in, the next to the right)
			(wing < 0 ? myCats() : booksOf(wing)).forEach((b, j, xs) => { const up = Math.ceil(xs.length / 2), z = rz - 2.4 - (j < up ? j : xs.length - 1 - j) * 3.4, w = j < up ? W_ : E_; (wing < 0 ? mineDoor : book)(w, z * w.az, b) });
			sign(N_, 0, 3.4, 3.4, .75, P.name, '', true);
		} else WINGS.forEach(([name], i) => { const own = !i && (!guest || myCats().length); if (own) door(N_, -2.1, 'mine', guest ? `${guest.name}’s own wing` : 'Your own wing', myCats().length ? `${myCats().length} room${myCats().length === 1 ? '' : 's'}` : 'Rooms you name', 200, false, myCats().reduce((n, c) => n + (guest && isShut('my:' + c.id) ? 0 : onWalls('my:' + c.id)), 0) / 12); const bs = booksOf(i), s = bs.reduce((n, b) => n + share(b), 0) / bs.length; door(P.walls[(4 + 8 - i) % 8], own ? 2.1 : 0, 'w' + i, name, `${Math.floor(s * 100)}% read`, 30 + i * 45, s >= 1, Math.sqrt(bs.reduce((n, b) => n + (guest && isShut(b) ? 0 : share(b) ** 2), 0) / bs.length)) }); // (one book well read among many: worth a visit)

		// The floor, and the ground past it
		const corners = P.walls.map(w => on(w, w.half, 0)); // (the one before each wall)
		corners.forEach((p, i) => tri([0, 0, 0], p, corners[(i + 1) % sides], ink(fc, fm)));
		if (airy) {
			if (far !== 'sea' && far !== 'clouds' && far !== 'jerusalem' && far !== 'valley') cyl(0, -.12, 0, 0, 95, 0, fm === SOFT ? dim(fc, .92) : 0xb09a70, SOFT, 20);
			if (far === 'valley') cyl(0, -9, 0, 0, 95, 0, 0x7a9a55, SOFT, 20);
			if (far === 'sea') corners.forEach((p, i) => { const q = corners[(i + 1) % sides]; quad([p[0], -.6, p[2]], [q[0], -.6, q[2]], q, p, ink(dim(fc, .6), fm)) });
			if (far) { coarse = true; at(0, 0, 0, 0, /trees|palms|city|ruins|clouds/.test(far) ? big : hall ? rx / 8 : 1, () => FAR[far](rnd)); coarse = false }
		}
		// The walls (outdoors with a top; a ruin's broken), a skirting, a post at each corner, windows up high
		for (const w of P.walls) at(w.cx, 0, w.cz, w.ry, 1, () => {
			if (kind === 'ruin') { const n = Math.ceil(w.half * 2 / .9), d = w.half * 2 / n; for (let i = 0; i < n; i++) box(-w.half + (i + .5) * d, 0, -.2, d, H * (.92 + rnd() * .35), .4, wc, wm) }
			else if (roof) quad([-w.half, 0, 0], [w.half, 0, 0], [w.half, H, 0], [-w.half, H, 0], ink(wc, wm));
			else box(0, 0, -.2, w.half * 2 + .3, H, .4, wc, wm);
			if (kind === 'hedge' || kind === 'cloudwall') for (let i = 0; i < w.half * 2; i++) ball(-w.half + i + .5, H, -.4, .62, i % 2 ? wc : dim(wc, 1.12), SOFT, .3, .35, 6);
			else if (kind === 'reed') { // (their tips, uneven)
				if (!roof) for (let i = 0, n = w.half * 14; i < n; i++) {
					const x = -w.half + (i + rnd()) / n * w.half * 2, z = -.05 - rnd() * .3, h = .2 + rnd() * .5, l = (rnd() - .5) * .3, k = ink([0x8f9a4c, 0xb8a868, 0x72863e][i % 3], SOFT);
					tri([x - .035, H - .02, z], [x + .035, H - .02, z], [x + l, H + h, z], k);
				}
			} else if (wm !== SOFT) { box(0, 0, 0, w.half * 2, .16, .1, dim(wc, .6), wm); if (roof) box(0, H - .22, 0, w.half * 2, .22, .16, dim(accent, .9), kind === 'gold' ? GOLD : PLAIN) }
			if (roof && H >= 4.4) for (const t of hall ? big < 1.5 ? [-3.3, 3.3] : [] : Array.from({length: Math.ceil((w.half * 2 - 1.9) / 2.4)}, (_, i) => -w.half + 1.1 + i * 2.4)) if (key === 'hall' || w.doors.every(d => Math.abs(d - t) > 1.4) && !(w === N_ && Math.abs(t) < 2.1)) { box(t, H - 1.65, 0, .62, 1.15, .1, dim(wc, .62), wm); box(t, H - 1.58, .02, .44, 1, .1, P.sky[1], GLOW) }
		});
		if (sides < 12 && wm !== SOFT) corners.forEach(([x, , z]) => cyl(x * .985, 0, z * .985, .2, .18, H * (kind === 'ruin' ? .8 : 1), dim(wc, .78), wm, 8));
		if (roof) overhead(roof, {corners, sides, rx, rz, H, wc, wm, accent, rnd});

		// (along a wing: before the first doors, and between them)
		const between = room || key === 'hall' ? [] : Array.from({length: Math.ceil((rz * 2 - 2.2) / 3.4)}, (_, i) => rz - .7 - i * 3.4);
		// What's in it: the middle, the edges, your things on their stands
		const shade = (x, z, r) => cyl(x, .008, z, 0, r, 0, dim(fc, .55), fm, 14);
		const edge = decor;
		const say = (x, y, z, r, name, sub, act, verb, extra) => P.hots.push({x, y, z, r, far: 4.5, name, sub, act, verb, ...extra});
		if (cat) {
			if (fm !== WATER) shade(0, .4, .6);
			at(0, 0, .4, 0, 1, lectern); P.solids.push([0, .4, .35]);
			say(0, 1.15, .4, .5, cat.name, guest ? `${versesFor(key).length} on its walls` : 'All that’s in it, its name, who sees it', () => openCat(cat), 'Open', {raw: true});
		} else if (key === 'mine' && !guest) {
			at(0, 0, -rz + 1.3, 0, 1, lectern); P.solids.push([0, -rz + 1.3, .4]);
			say(0, 1.15, -rz + 1.3, .6, 'A new room', 'For the verses you save under a name of your own', makeRoom, 'Name it', {far: 6});
		} else if (room) {
			const [c, v] = isDone(key, R()) || demo ? [chaptersOf(key)[0] || 1, 1] : posOf(key); // (finished: from its start, what you've read kept)
			if (fm !== WATER) shade(0, .4, .6);
			at(0, 0, .4, 0, 1, lectern); if (P.dark) { cyl(.5, 0, .4, .14, .03, .08, IRON, GOLD); cyl(.5, .08, .4, .025, .025, 1.1, IRON, GOLD); at(.5, 1.05, .4, 0, .6, () => THINGS.candle()) } P.solids.push([0, .4, .35]);
			say(0, 1.15, .4, .5, bookName(key), `${share(key) > 0 && share(key) < 1 ? 'Read on from' : 'Read from'} ${c}:${v}`, () => read(key, c, v), 'Read');
		}
		if (edge.length) corners.forEach(([x, , z], i) => {
			if (sides === 12 && i % 3 !== 2) return;
			const l = Math.hypot(x, z), k = (l - (sides === 4 ? 1.25 : 1)) / l, name = edge[(sides === 12 ? i / 3 | 0 : i) % edge.length];
			if (fm !== WATER) shade(x * k, z * k, .6);
			at(x * k, 0, z * k, Math.atan2(-x, -z), 1, () => EDGE[name]?.(i, rnd, H)); P.solids.push([x * k, z * k, .55]);
		});
		const stand = (x, z, o, h, r) => { if (fm !== WATER) shade(x, z, wide(o) * (o.mid ? 1.15 : 1.3)); at(x, 0, z, r, 1, () => onStand(o, h, P.lid)); P.solids.push([x, z, wide(o)]) };
		// (each where you put it; else its usual spot, clockwise from the way in, a quarter at a time: the ways to the doors
		// are left clear, and what's behind the Bible; moved round a little if something's been put there. Not earned:
		// nothing there, and nothing said of it. In your hands, or still to be put down: not here)
		const put = K().put, placed = k => put[k] && exists(put[k].at), away = new Set([carry?.key, ...K().queue, ...K().bag]), mineHere = own(key), n = mineHere.filter(x => !x.crown && !x.spot && !x.mid).length, here_ = [];
		const add = (o, px, pz, r, h = .55) => {
			const flat = o.thing === 'carpet', from = N;
			if (flat) at(px, key === 'hall' ? .06 : 0, pz, r, 1, () => carpet(key)); // (over the hall's design)
			else if (o.toy) { GOODS[o.good][3](); P.toys.push({o, kind: o.toy, x: px, z: pz, ry: r, vx: 0, vz: 0, roll: 0}) }
			else { stand(px, pz, o, h, r); here_.push([px, pz, wide(o)]) }
			let hi = 0; for (let i = from + 1; i < N; i += 4) hi = Math.max(hi, F[i]);
			if (o.toy || o.inst) N = from; // (measured here; drawn with the pets, as it moves)
			if (o.inst && fm !== WATER) shade(px, pz, wide(o) * 1.15);
			if (o.inst) P.insts.push([o.inst, px, pz, hi, r]);
			say(px, flat ? 0 : o.mid ? .9 : h + .5, pz, flat ? .9 : o.mid ? wide(o) * .7 : .6, o.name, o.inst ? tuneOf(key) ? `Playing: ${i18n.tr(TUNES[tuneOf(key)][0])}` : 'Quiet' : o.sub, o.c ? () => read(o.b, o.c, o.v) : o.inst && !guest ? openTunes : null, o.inst ? 'Choose a tune' : guest ? 'Read it' : 'Read it again', {key: o.key, ...(!flat && {hi: Math.min(hi, 2.2)})});
			if (o.toy) { const y = P.toys.at(-1), hot = y.hot = P.hots.at(-1); hot.r = Math.max(.35, wide(o) * .8); if (o.toy === 'r') Object.assign(hot, {verb: 'Roll it', act: () => kick(y, Math.sin(yaw), -Math.cos(yaw), 5)}) }
		};
		for (const [k, at] of Object.entries(put)) if (at.at === key && !away.has(k)) { const o = byKey(k); if (o?.won) { let {x: px, z: pz} = at; for (const w of P.walls) { const d = (px - w.cx) * w.nx + (pz - w.cz) * w.nz; if (d < 0) { px += w.nx * (.6 - d); pz += w.nz * (.6 - d) } } add(o, px, pz, at.r) } } // (past a wall, in a room that was bigger: just inside)
		mineHere.forEach((o, i) => {
			if (!o.won || placed(o.key) || away.has(o.key)) return;
			const f = (i + .5) / n * 4, q = f | 0;
			let a = Math.PI / 2 + (q * 90 + [20, 16, 36, 20][q] + (f % 1) * [50, 38, 38, 50][q]) * Math.PI / 180, kx = rx * .62, kz = rz * .62;
			if (key === 'hall') { a = (i % 8 + .5) * Math.PI / 4; kx = kz = [7.2, 9.3, 5.1][i >> 3] * big }
			let px = Math.cos(a) * kx, pz = Math.sin(a) * kz;
			if (o.crown) { px = sides === 12 ? -1.25 : -1.5; pz = -(sides === 4 ? rz : rx) + .75 }
			if (o.spot) [px, pz] = o.spot;
			if (o.mid) { px = 0; pz = -wide(o) - .7 }
			if (o.wing) { px = 0; pz = -rz + 1.1 }
			const a0 = a, full = () => here_.some(([u, v, w = .55]) => Math.hypot(u - px, v - pz) < w + .6) || pz > 0 && Math.abs(px) < 1;
			for (let j = 1; j < 40 && o.thing !== 'carpet' && !o.spot && !o.mid && full(); j++) { a = a0 + (j >> 1) * .16 * (j % 2 ? 1 : -1); px = Math.cos(a) * kx; pz = Math.sin(a) * kz }
			add(o, px, pz, o.thing === 'carpet' || o.mid ? 0 : Math.atan2(-px, -pz), o.crown ? .9 : .55);
		});
		if (room) {
			const z = -(sides === 4 ? rz : rx) + .75, tx = sides === 12 ? 1.25 : 1.5;
			if (P.tapes = taped.get(key)) {
				at(tx, 0, z, 0, 1, () => { slab(1.1, .55, .8); at(0, .8, 0, -.12, 1, () => THINGS.cassette()); for (let i = 0; i < Math.min(8, P.tapes.length); i++) box(-.42 + (i >> 2) * .02, .8 + (i % 4) * .035, .12 - (i >> 2) * .16, .16, .03, .1, [RED, 0x3a6ad0, 0xe0b040, 0x3f8f5a][i % 4]) });
				P.solids.push([tx, z, .6]);
				const n = P.tapes.length;
				say(tx, 1, z, .5, 'The cassette player', `${n} recording${n === 1 ? '' : 's'} ${guest ? `by ${guest.name}` : 'of yours'}`, () => tape.toggle(key, taped.get(key), {x: tx, z}), 'Play', {tape: key});
			}
		} else if (key !== 'hall') {
			for (const [i, z] of between.entries()) for (const s of [-1, 1]) at(s * (rx - .22), i ? 2.32 : 1.75, z, -s * Math.PI / 2, i ? .5 : .7, () => { cyl(0, 0, 0, .04, .16, .2, IRON, GOLD); at(0, .18, 0, 0, .7, () => fire()) });
			box(0, .006, 0, 1.7, .012, rz * 2 - 1, dim(hex(30 + wing * 45, .5, .4), 1), CLOTH);
		} else {
			const [mid, col] = (dec.mid || P.was.mid).split('#');
			if (MIDDLE[mid]) { const r = MIDDLE[mid](col ? parseInt(col, 16) : 0xb08a50); if (r) P.solids.push([0, 0, r]) }
			if (mid === 'city') { cyl(0, 0, 0, 2, 2, .16, WHITE, MARBLE, 24); cyl(0, .16, 0, 1.6, 1.6, .16, WHITE, MARBLE, 24); at(0, .32, 0, 0, 1.9, () => city(true)); P.solids.push([0, 0, 2]); say(0, 1.2, 0, 1.4, 'The whole Bible', 'Every book, every verse') }
		}
		// Your verses, round the walls from the north one, in frames
		P.papers = [];
		let pinned = [];
		// A message board on a wall, its newest pinned to it
		const board = (w, t, where) => {
			const [px, y, pz] = on(w, t, 1.72);
			at(px, y, pz, w.ry, 1, () => { box(0, -.52, .02, 1.3, 1.04, .04, 0xb98a58, SOFT); for (const s of [-1, 1]) { box(s * .66, -.58, .03, .07, 1.16, .07, DARK, PLANK); box(0, s * .55 - .035, .03, 1.39, .07, .07, DARK, PLANK) } });
			pinned = notesIn(where).slice(0, 4).map((x, i) => {
				const u = (i % 2 - .5) * .62, v = y + .24 - (i >> 1) * .48, a = (hue(x.id + '') % 9 - 4) * .015;
				return {b: where, note: x, hl: 'ygbpo'[hue(x.name) % 5], q: [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([p, q]) => on(w, t + u + p * .28 - q * a * .2, v + q * .21 + p * a * .28, .055 + i * .002))};
			});
			say(px, y, pz, .66, 'The message board', count_(where, guest ? 'Leave a message' : 'Nothing yet'), () => openNotes(where), 'Look', {far: 6});
		};
		if (key === 'hall' && hasNotes()) board(N_, N_.doors.length > 1 ? 0 : 2.3, 'guests'); // (straight ahead, between the doors)
		// A stone for each pet that died, its name on it, where it used to rest
		if (key === 'hall' && (!demo || lab)) for (const [nm, k, n] of guest ? [...(Array.isArray(guest.d.rip) ? guest.d.rip.slice(0, 12) : []), ...theirPets().filter(d => d.died).map(d => [d.nm, d.k, +d.id.slice(1)])] : pets().filter(died).map(p => [p.name || '', p.k, +p.id.slice(1)])) {
			if (!PETS[k]) continue;
			const [px, pz] = SPOTS[((+n || 1) - 1) % SPOTS.length], ry = Math.atan2(-px, 5 - pz), c = 0x9a958c, to = (a, b, d) => [px + a * Math.cos(ry) + d * Math.sin(ry), b, pz - a * Math.sin(ry) + d * Math.cos(ry)], name = String(nm).slice(0, 24);
			at(px, 0, pz, ry, 1, () => { box(0, 0, .02, .86, .1, .4, dim(c, .8), BLOCK); cut([[-.34, .1], [.34, .1], [.34, .62], [.26, .8], [.13, .89], [0, .92], [-.13, .89], [-.26, .8], [-.34, .62]], -.07, .14, c, BLOCK); for (const [a, b] of [[-.32, 0xffffff], [.33, 0xf4c0d0], [.24, 0xffe27a]]) { rod([a, .1, .16], [a, .22, .17], .008, 0x4a7a3a); ball(a, .24, .17, .035, b, PLAIN, .025, .035, 5) } });
			P.signs.push({q: [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => to(a * .31, .56 + b * .075, .078)), text: name || i18n.tr(PETS[k][0]), sub: PETS[k][0], raw: true});
			P.solids.push([px, pz, .45]); P.hots.push({x: px, y: .5, z: pz, r: .45, far: 6, pet: 1, name: name || PETS[k][0], raw: !!name, sub: 'It went unfed too long'});
		}
		// The frames: the same ones, in the same order, whatever's in the corners, whoever's in: what's on a wall stays where it is
		const slots = []; // ([wall, along it, how high, how big])
		if (hall) for (let i = 0; i < 8; i++) slots.push([P.walls[(4 + i) % 8], 0, 4.97, 3.15]);
		// (bigger: small ones beside the doors, then great ones to either side of the first)
		if (hall && big > 1) for (let i = 0; i < 8; i++) for (const s of [-1, 1]) slots.push([P.walls[(4 + i) % 8], s * (i ? 3 : 4), 1.7, 1]); // (clear of what's in the corners; ahead, two doors to clear)
		if (hall && big > 1.5) for (let i = 0; i < 8; i++) for (const s of [-1, 1]) slots.push([P.walls[(4 + i) % 8], s * 4.2, 4.97, 3.15]);
		if (room) {
			const taken = (w, t) => w.doors.some(d => Math.abs(d - t) <= DW + 1) || cat && (w === W_ || w === E_) && Math.abs(t) <= DW + 1; // (a door there once you've more rooms)
			// (as it was made; then, for each time it's been made bigger, what that adds at the walls' ends)
			const frames = (from, to) => {
				for (const w of [...P.walls].sort((a, b) => a.z0 - b.z0)) {
					const m = sides !== 12 ? 1.45 : .75, fit = k => Math.max(0, Math.floor((2 * (w.half0 * k - m) + 1.4) / 1.42)), n0 = fit(1), n = k => n0 + 2 * Math.max(0, fit(k) - n0 >> 1), had = from ? n(from) : 0, all = n(to);
					for (let i = 0; i < all; i++) { const t = (i - (all - 1) / 2) * 1.42; if (Math.abs(t) > (had - 1) / 2 * 1.42 + .1 || !had) if (!taken(w, t)) slots.push([w, t, 1.68, 1]) }
				}
			};
			frames(0, 1);
			// The message board: in the place of the frame nearest to where you look, ahead and to the right, as you come in
			// (none: a frame there, but the last)
			if (slots.length && !cat) {
				const dz = S_.z0 - 1.6, off = ([w, t]) => { const px = w.x0 + w.ax * t, pz = w.z0 + w.az * t; return Math.abs(Math.atan2(px, dz - pz) - .6) };
				const [b] = slots.splice(slots.indexOf(slots.reduce((a, b) => off(b) < off(a) ? b : a)), 1);
				if (hasNotes()) board(b[0], b[1], key); else slots.push(b);
			}
			for (let i = 1; BIGGER[i] <= big; i++) frames(BIGGER[i - 1], BIGGER[i]);
		} else if (!hall) {
			for (const w of [S_, N_]) for (const s of [-1, 1]) slots.push([w, s * 1.78, 1.7, .85]);
			for (const z of between.slice(1)) for (const w of [W_, E_]) slots.push([w, z * w.az, 1.7, .85]); // (between the doors)
		}
		P.hung = hang(key, Math.min(hall ? 40 : 36, slots.length));
		P.hung.forEach((x, i) => {
			const [w, t, y, k] = slots[i], big = k > 2, a = big ? 0 : (rnd() - .5) * .05, [px, , pz] = on(w, t, y), c = Math.cos(a) * k, s = Math.sin(a) * k, r = .62 * k, far = big ? 18 : 4.5;
			at(px, y, pz, w.ry, k, () => { box(0, -.5, .02, 1.3, 1, .05, big ? AU : 0x6a4426, big ? GOLD : PLANK); if (!x) box(0, -.45, .05, 1.2, .9, .01, 0x3a2a1c, CLOTH) }, 0, a);
			if (!x) return guest ? 0 : say(px, y, pz, r, 'An empty frame', 'For a verse, or words of your own', () => chooseVerse(null, i), 'Find a verse', {far, alt: ['Write on it', () => writeWords(null, i)]});
			P.papers.push({...x, q: [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([p, q]) => on(w, t + p * .6 * c - q * .45 * s, y + p * .6 * s + q * .45 * c, .052 * k))});
			say(px, y, pz, r, titleOf(x), x.id ? guest ? `${guest.name} wrote it` : 'You wrote it' : guest ? `${guest.name} ${x.at ? 'saved' : 'highlighted'} it` : x.at ? 'You saved it' : demo ? 'As if you’d saved it' : 'You highlighted it', () => openVerse(x, i), x.id && !guest ? 'Edit' : 'Read', {far, ...(guest ? {} : {alt: ['Change it', () => chooseVerse(x, i)]}), raw: !!x.id, x_: x});
		});
		P.papers.push(...pinned);
		box(0, -90, 0, 220, 200, 220, 0, SKY); // (last: only where nothing's in front)
		P.n = N / 4;
		return P;
	}

	// ---- What's written: the signs and the verses, on one canvas ----
	const PAPERS = {y: '#fbeea0', g: '#cdeebc', b: '#c4e2f6', p: '#f8cfe0', o: '#fbd9ac', r: '#f9c2bc', v: '#dccbf8', t: '#bdebe5', n: '#e2ccb4'};
	const INKS = {y: '#ffe066', g: '#a3e8b0', b: '#a6d4ff', p: '#ffb8e0', o: '#ffc689', r: '#ff958c', v: '#c9a8ff', t: '#86e3da', n: '#d3ad87'};
	// Words, [{s, hl: a colour}], in lines no wider than w; a verse's as they're highlighted (and the spaces between two words of one colour)
	const wordsIn = (text, lang = langOf(S.trs[0]), marks) => { const xs = wordsOf(text, lang), hl = x => marks?.get(x?.w); return xs.map((x, i) => ({s: x.s.replace(/[{}]/g, ''), hl: x.w != null ? hl(x) : /^\s+$/.test(x.s) && hl(xs[i - 1]) === hl(xs[i + 1]) ? hl(xs[i - 1]) : undefined})) };
	function lines(g, ws, w) {
		const out = [[]]; let s = '';
		for (const x of ws) {
			if (/\n/.test(x.s)) { out.push([]); s = ''; continue }
			if (s && x.s.trim() && !/^[\p{Pe}\p{Pf}\p{Po}]+$/u.test(x.s) && g.measureText(s + x.s).width > w) { out.push([]); s = '' }
			if (!s && !x.s.trim()) continue;
			out.at(-1).push(x); s += x.s;
		}
		for (const l of out) while (l.length && !l.at(-1).s.trim()) l.pop();
		return out;
	}
	// A line, its middle at x: its highlights, then the words
	function line(g, ws, x, y, z) {
		const text = ws.map(w => w.s).join(''), W = g.measureText(text).width, rtl = g.direction === 'rtl', ink = g.fillStyle;
		for (let i = 0, a = ''; i < ws.length;) {
			const c = ws[i].hl; let b = a; while (i < ws.length && ws[i].hl === c) b += ws[i++].s;
			if (c) { const p = g.measureText(a).width, q = g.measureText(b).width; g.fillStyle = INKS[c]; g.fillRect(rtl ? x + W / 2 - q - 2 : x - W / 2 + p - 2, y - z * .66, q - p + 4, z * 1.32) }
			a = b;
		}
		g.fillStyle = ink; g.fillText(text, x, y);
	}
	async function write(P) {
		for (const s of P.signs) { if (!s.raw) s.text = i18n.tr(s.text); s.sub = i18n.tr(s.sub) }
		const cv = document.createElement('canvas'), g = cv.getContext('2d'), font = getComputedStyle(document.documentElement).getPropertyValue('--font');
		const ph = Math.ceil(P.papers.length / 4) * 384, q = [];
		cv.width = 2048; cv.height = ph + Math.ceil(P.signs.length / 4) * 112;
		const place = (s, x, y, w, h) => { const c = [[x + 2, y + 2], [x + w - 2, y + 2], [x + w - 2, y + h - 2], [x + 2, y + h - 2]].map(([u, v]) => [u / 2048, v / cv.height]); for (const i of [0, 1, 2, 0, 2, 3]) q.push(...s.q[i], ...c[i]) };
		g.textAlign = 'center'; g.textBaseline = 'middle';
		P.signs.forEach((s, i) => {
			const x = i % 4 * 512, y = ph + (i >> 2) * 112;
			g.fillStyle = s.c ? '#4a2f12' : '#2b2118'; g.fillRect(x, y, 512, 112); g.strokeStyle = s.c ? '#e8b84a' : '#8a6a42'; g.lineWidth = 6; g.strokeRect(x + 5, y + 5, 502, 102);
			g.fillStyle = '#ffe9b8'; let z = 52; do g.font = `700 ${z}px ${font}`; while (g.measureText(s.text).width > 470 && (z -= 4) > 16); g.fillText(s.text, x + 256, y + (s.sub ? 44 : 58));
			if (s.sub) { g.fillStyle = '#d8b98a'; z = 25; do g.font = `500 ${z}px ${font}`; while (g.measureText(s.sub).width > 470 && --z > 10); g.fillText(s.sub, x + 256, y + 86) }
			place(s, x, y, 512, 112);
		});
		const show = () => {
			if (place_ !== P) return; // (gone on to another meanwhile)
			gl.bindBuffer(gl.ARRAY_BUFFER, tb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.STATIC_DRAW);
			gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D);
			tn = q.length / 5; wake();
		};
		show(); // (the signs at once; the verses when they've been read out of the Bible)
		if (P.papers.length) await Promise.all(P.papers.map(async (p, i) => {
			const x = i % 4 * 512, y = (i >> 2) * 384;
			let ws = p.id || p.note ? wordsIn(p.id ? p.text : p.note.text || '…') : [], tint = p.hl;
			if (!p.id && !p.note) try { const d = await reading(p); if (d.marked) tint = null; ws = d.vs.flatMap((v, j) => [...(j ? [{s: ' '}] : []), ...wordsIn(v.text, v.lang, v.marks)]) } catch (e) { console.warn(e) }
			// (the colours on the words; the whole of it in the colour where they can't be: a friend's, in a translation you don't have)
			g.fillStyle = PAPERS[tint] || '#f6ecd2'; g.fillRect(x, y, 512, 384);
			g.fillStyle = '#2a1d10'; g.direction = /[\u0590-\u06ff]/.test(ws.map(w => w.s).join('')) ? 'rtl' : 'ltr';
			const most = p.id ? 344 : 290;
			let z = p.id ? 60 : 46, ls;
			do { g.font = `500 ${z}px ${font}`; ls = lines(g, ws, 452) } while ((ls.length * z * 1.4 > most || ls.some(l => g.measureText(l.map(w => w.s).join('')).width > 490)) && (z -= 2) > 17);
			const max = Math.floor(most / z / 1.4); if (ls.length > max) { ls.length = max; ls[max - 1].push({s: '…'}) }
			ls.forEach((l, j) => line(g, l, x + 256, y + (p.id ? 192 : 168) + (j - (ls.length - 1) / 2) * z * 1.4, z));
			g.direction = 'ltr'; g.fillStyle = '#8a4a20'; g.font = `700 27px ${font}`; if (!p.id) g.fillText(p.note ? p.note.name : titleOf(p), x + 256, y + 350);
			place(p, x, y, 512, 384);
		}));
		if (P.papers.length) show();
	}

	// ---- On the screen ----
	let el = null, gl, pr, tp, vao, vb, tva, tb, tex, tn = 0, at0 = {}, place_ = null;
	let carry = null, cva, cb; // (in your hands: {key, name, r: turned by, from: moved, not new, x, z, ry, ok: where it'd go, n})
	let x = 0, z = 0, yaw = 0, pitch = 0, vx = 0, vz = 0, bob = 0, target = null, raf = 0, rest = 0, last = 0, drawn = 0, awake = 0, stir = 0, scale = 1, slow = 0, going = false;
	let edge = 0, room_ = null; // (the mouse, not captured, at the screen's edge: turning, -1 or 1; the room you were last in)
	const keys = new Set(), stick = {id: null, x: 0, y: 0};
	const wake = () => { awake = performance.now() + 500; if (el && !raf) { clearTimeout(rest); rest = 0; raf = requestAnimationFrame(frame) } };
	const still = matchMedia('(prefers-reduced-motion: reduce)');
	const CSS_ = `#palace{position:fixed;inset:0;z-index:9;background:#000;touch-action:none;user-select:none;-webkit-user-select:none;color:#fff;font:15px/1.35 var(--font)}
#palace canvas{width:100%;height:100%;display:block;outline:0}#palace .veil{position:absolute;inset:0;background:#000;transition:opacity .18s;pointer-events:none}
#palace .ttl{position:absolute;left:16px;top:calc(env(safe-area-inset-top) + 12px);text-shadow:0 1px 5px #000;pointer-events:none}#palace .ttl b{font-size:20px;display:block}@media(max-width:560px){#palace .ttl{top:calc(env(safe-area-inset-top) + 54px)}#palace .tape{top:calc(env(safe-area-inset-top) + 104px)!important}}
@media(orientation:landscape){#palace.side,.sheet-bg.side{--w:min(50vw,560px)}#palace.side canvas{margin-left:var(--w);width:calc(100% - var(--w))}#palace.side .dot,#palace.side .btns,#palace.side .card_,#palace.side .tip{display:none}.sheet-bg.side{right:auto;width:var(--w)}.sheet-bg.side .sheet{width:100%;height:100%;max-height:none;border-radius:0}}
.pal-map .sheet{width:min(1100px,100%)}.pal-map .sheet-body{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:0 14px;align-items:stretch}.pal-map .sheet-body>.sec,.pal-map .sheet-body>.row{grid-column:1/-1}
#palace .btns{position:absolute;right:12px;top:calc(env(safe-area-inset-top) + 10px);display:flex;gap:8px}#palace button{border:0;border-radius:999px;background:#0008;color:#fff;padding:9px 15px;font:600 14px/1 var(--font)}@media(max-width:560px){#palace .btns{gap:4px;right:8px}#palace .btns button{padding-left:7px;padding-right:7px}}
#palace .dot{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#fffc;box-shadow:0 0 3px #000;pointer-events:none}
#palace .card_{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 26px);transform:translateX(-50%);max-width:min(440px,88vw);background:#0b0910cc;border-radius:16px;padding:11px 18px;text-align:center}#palace .card_[hidden]{display:none}#palace .card_ b{font-size:17px;display:block}#palace .card_ small{opacity:.8;display:block}#palace .card_ button{background:var(--accent);margin:8px 2px 0}#palace .card_ button~button{background:#fff3}#palace kbd{font:600 11px/1 system-ui;opacity:.7;border:1px solid #fff6;border-radius:4px;padding:1px 4px;margin-left:3px}#palace [data-b=new]:not([hidden]){display:flex;align-items:center;gap:5px}#palace [data-b=new] i{font-style:normal}#palace [hidden]{display:none}#palace .card_.slim{bottom:calc(env(safe-area-inset-bottom) + 8px);padding:6px 12px;display:flex;align-items:center;gap:8px;white-space:nowrap}#palace .card_.slim[hidden]{display:none}#palace .card_.slim small,#palace .card_.slim button{margin:0}#palace .card_.slim small{white-space:normal}
#palace .card_{width:max-content;max-width:min(94vw,440px)}#palace .card_ button.mine{background:#f2b632;color:#2a1c00}#palace .card_ button.other{background:#5a6478}
.purse{display:flex;align-items:baseline;gap:8px;margin:0 0 10px}.purse b{font-size:26px}.ware{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line)}.ware>span{flex:1;min-width:0}.ware.many{flex-wrap:wrap}.ware.many>span{flex:1 1 180px}.ware.many>div{display:flex;flex-wrap:wrap;gap:6px}.ware b{display:block;font-size:15px}.ware small{color:var(--dim);display:block;font-size:13px}.ware img{width:72px;height:72px;flex:none;border-radius:10px;background:#8883}.ware .ink{width:40px;height:40px;border-radius:50%;flex:none;border:1px solid var(--line)}.ware .btn{flex:none;margin:0;padding:9px 13px;white-space:nowrap}.ware .btn[disabled]{opacity:.55}.ware .play,.ware .sell{background:none;border:1px solid var(--line);color:var(--text)}.ware .play{display:flex;align-items:center;gap:5px}.ware .play svg{width:15px;height:15px}.ware .fee{flex:none}.btn.ask{outline:3px solid var(--accent);outline-offset:1px}
.sw button,.sw input{width:30px;height:30px;border-radius:50%;border:2px solid var(--line);padding:0;margin-top:8px}.sw button.on{box-shadow:0 0 0 2px var(--accent)}
#palace .say{position:absolute;left:0;top:0;max-width:min(300px,76vw);background:#fff;color:#2a1d10;border-radius:14px;padding:7px 12px;font-size:14px;line-height:1.3;box-shadow:0 2px 8px #0006;pointer-events:none}#palace .say[hidden]{display:none}.ink{display:inline-block;width:12px;height:12px;border-radius:50%;margin:0 2px;vertical-align:-1px}.petb .bar{height:8px;border-radius:4px;background:var(--line);overflow:hidden}.petb .bar i{display:block;height:100%;background:var(--accent)}.sl{display:grid;grid-template-columns:minmax(90px,1fr) 2fr 26px;gap:8px;align-items:center;font-size:13px;padding:2px 0}.sl input{width:100%}
#palace .tape{position:absolute;left:50%;top:calc(env(safe-area-inset-top) + 58px);transform:translateX(-50%);background:#000a;border-radius:999px;padding:6px 14px;font-size:13px;white-space:nowrap}#palace .tape[hidden]{display:none}
#palace .stk{position:absolute;margin:-56px;width:112px;height:112px;border-radius:50%;border:2px solid #fff5;background:#0003;pointer-events:none;display:none}#palace .stk i{position:absolute;left:32px;top:32px;width:44px;height:44px;border-radius:50%;background:#fff8}
#palace .tip{position:absolute;left:16px;bottom:16px;animation:fade 1s 14s reverse forwards;font-size:12.5px;opacity:.75;text-shadow:0 1px 3px #000;pointer-events:none}@media (pointer:coarse){#palace .tip{display:none}}
.pal-row{display:grid;grid-template-columns:30px 1fr auto;gap:0 10px;align-items:center;width:100%;border:0;border-bottom:1px solid var(--line);background:none;color:var(--text);padding:7px 0;text-align:left;font-size:14px}.pal-row .avatar{width:30px;height:30px;padding:2px;background:conic-gradient(var(--g1) calc(var(--p)*1%),var(--line) 0)}.pal-row .avatar b{font-size:8.5px;border-width:1.5px}.read-me [data-hl]{background:color-mix(in srgb,var(--hl) 50%,transparent)}.pal-row small{color:var(--muted)}.pal-how{display:grid;grid-template-columns:auto 1fr;gap:10px 16px;align-items:center;margin:14px 0}.pal-how>:nth-child(odd){text-align:center;font-size:18px;white-space:nowrap}.pal-how kbd{font:600 12px/1 system-ui;border:1px solid var(--line);border-bottom-width:3px;border-radius:6px;padding:5px 8px;margin:0 1px;display:inline-block}`;
	const q$ = s => el?.querySelector(s);

	function program(vs, fs) {
		const p = gl.createProgram();
		for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)) }
		gl.linkProgram(p);
		const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n) }
		return {p, u};
	}
	function setup() {
		pr = program(VS, FS); tp = program(VT, FT);
		const arr = (n, set) => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); set(); return [v, b] };
		[vao, vb] = arr(0, () => { gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12) });
		[tva, tb] = arr(0, () => { gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12) });
		[pva, pb] = arr(0, () => { gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12) });
		[cva, cb] = arr(0, () => { gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12) });
		tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
		gl.enable(gl.DEPTH_TEST);
	}
	// The light of a sky (s), under a roof or not; dark: a room not read in yet
	function lights(s, roof, dark) {
		const lin = c => [16, 8, 0].map(k => ((c >> k & 255) / 255) ** 2), e = s[4] * Math.PI / 2 * .9, a = 2.3, {u, p} = pr, k = roof ? .45 : 1; gl.useProgram(p);
		gl.uniform3f(u.sun, Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); gl.uniform3fv(u.sunC, lin(s[2]).map(v => v * k * 1.15));
		gl.uniform3fv(u.sky0, lin(s[0])); gl.uniform3fv(u.sky1, lin(s[1])); gl.uniform3fv(u.amb, lin(s[3]).map(v => v * 1.35 + .06)); gl.uniform1f(u.dk, dark ? 1 : 0); gl.uniform3fv(u.lamp, dark ? [.5, 1.75, .75] : [0, roof ? 2.9 : 3.2, .3]);
	}
	// Into a place, by the door from where you were (stay: it's only been made again)
	function enter(key, from, stay) {
		if (!exists(key)) key = 'hall';
		const t0 = performance.now(), P = place_ = build(key);
		gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, F.subarray(0, N), gl.STATIC_DRAW);
		P.ms = performance.now() - t0; tn = 0; if (P.room && !guest) room_ = key;
		const s = P.sky;
		lights(s, P.roof, P.dark);
		if (!stay) {
			const d = P.doors.find(d => d.to === from) || (key === 'hall' ? null : P.doors[0]);
			if (d) { x = d.x + d.w.nx * 1.5; z = d.z + d.w.nz * 1.5; yaw = Math.atan2(d.w.nx, -d.w.nz) } else { x = 0; z = 5; yaw = 0 }
			pitch = vx = vz = 0;
		}
		q$('.ttl').innerHTML = `<b${P.raw ? ' translate="no"' : ''}>${esc(P.name)}</b>${esc(guest ? `${guest.name}’s palace` : P.sub)}`; gather(P, stay); q$('[data-b=deco]').hidden = !!guest; lockBtn();
		target = null; hud(); write(P).catch(e => console.warn(e)); if (P.tapes) warm(key); wake();
		const tune = P.insts.length ? tuneOf(key) : ''; music.in(tune ? {tune, ...playedAs(key), band: P.insts.map(x => x[0]), at: P.insts.map(x => x.slice(1))} : null); muteBtn(); q$('[data-b=shop]').hidden = !!guest; q$('[data-b=gift]').hidden = !guest;
	}
	// Who sees the room you're in: friends who visit, or only you
	// Looking round by turning the phone, on or off (a line through it)
	function tiltBtn() {
		const b = q$('[data-b=tilt]'); if (!b) return;
		b.hidden = !canTilt(); b.title = L.still ? 'Look around by turning the phone: it’s off' : 'Look around by turning the phone'; b.style.opacity = L.still ? .6 : '';
		b.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M8 5h8v14H8zM4 8c-2 2.500-2 5.500 0 8M20 8c2 2.500 2 5.500 0 8${L.still ? 'M3 3l18 18' : ''}"/></svg>`;
		b.onclick = () => { setTilt(!L.still); toast(L.still ? 'Turning the phone no longer turns you' : 'Turn the phone to look around') };
	}
	const setTilt = still => { L.still = still; saveL(); tiltBtn(); if (still) tilt(false); else tryTilt() };
	function lockBtn() {
		const b = q$('[data-b=lock]'), on = isShut(place_.key); b.hidden = !place_.room || !!guest || !mineShown();
		b.style.background = on ? 'var(--accent)' : '';
		b.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 ${on ? '8 0v4' : '7.6-1.8'}"/></svg>`;
		b.onclick = () => { setShut(place_.key, !on); lockBtn() };
	}
	function go(key) {
		if (going || !el) return;
		if (guest && isShut(key)) return toast('This room is private');
		going = true; tape.stop(); q$('.veil').style.opacity = 1;
		const at = guest, here = () => el && guest === at;
		Promise.all([theirs(key), new Promise(r => setTimeout(r, 190))]).then(() => here() && enter(key, place_?.key), e => here() && toast(e.message)).finally(() => { if (here()) { going = false; q$('.veil').style.opacity = 0 } });
	}
	const read = (b, c, v) => { close(); useReading().then(() => pick(b, c, v)) };
	const useReading = async () => { if (S.view !== 'read') await setView('read') };
	const redraw = () => enter(place_.key, null, true);
	function openVerse(p, i) {
		document.exitPointerLock?.();
		if (p.id) return guest ? sheet('On the wall', `<p class="read-me" style="white-space:pre-wrap">${esc(p.text)}</p>`) : writeWords(p, i);
		reading(p).then(({vs}) => {
			const s = sheet(esc(titleOf(p)), `<p class="read-me">${vs.map(v => verseHtml(v.text, v.lang, v.marks)).join(' ')}</p><div class="row"><button class="btn">Go there</button>${guest ? '' : `${i == null ? '' : '<button class="btn" id="chg">Change it</button>'}<button class="btn" id="cat">Categories</button>`}</div>`);
			if (s.querySelector('#chg')) s.querySelector('#chg').onclick = () => { s.close(); chooseVerse(p, i) };
			if (s.querySelector('#cat')) s.querySelector('#cat').onclick = () => { s.close(); openCats(p, () => { if (el) { keep(); redraw() } }) };
			s.querySelector('.btn').onclick = () => { s.close(); read(p.b, p.c, p.v1) };
		});
	}
	// Words of your own on the wall: new ones (into frame i, where old is), or p's changed
	function writeWords(p, i, old) {
		document.exitPointerLock?.();
		const key = place_.key, s = sheet('Words of your own', `<p class="legend">A prayer, a thought, a promise to remember.${mineShown() && !L.shut && !isShut(key) ? ' Friends who visit can read it.' : ''}</p>${p ? `<div class="row">${i == null ? '' : '<button class="btn" id="chg">Another in its place</button><button class="btn" id="down">Take it down</button>'}<button class="btn" id="del">Delete it</button></div>` : i == null ? '' : '<div class="row"><button class="btn" id="chg">Find a verse instead</button></div>'}`,
			{foot: `<div class="compose"><textarea rows="4" maxlength="400" placeholder="Write it here">${esc(p?.text || '')}</textarea><button class="post">${p ? 'Save' : 'Put it up'}</button></div>`});
		const ta = s.querySelector('textarea'), on = (q, f) => { const b = s.querySelector(q); if (b) b.onclick = f }, set = (id, o) => { (S.walls ||= {})[id] = {...S.walls[id], ...o, ts: Date.now()}; persist() }, done = () => { s.close(); keep(); redraw() };
		ta.focus();
		on('.post', () => {
			const text = ta.value.trim(); if (!text) return ta.focus();
			if (p) set(p.id, {text});
			else { const id = newId(); set(id, {room: key, text, at: Date.now()}); if (i != null) swap(key, i, old, {b: key, id, text}) }
			done();
		});
		on('#chg', () => { s.close(); chooseVerse(p || old, i) });
		on('#down', () => { swap(key, i, p, null); done() });
		on('#del', () => { if (confirm('Delete it?')) { set(p.id, {text: ''}); done() } });
	}
	// Any verse in the Bible: a reference, or words in it, typed in s's box (what's in .kept hidden meanwhile). It's saved too,
	// which is what keeps it on the wall
	const FIND = '<input class="goto-q" type="search" placeholder="John 3:16, or words to find" autocomplete="off" enterkeyhint="search"><div class="hits"></div>';
	function anyVerse(s, key, then) {
		const q = s.querySelector('.goto-q'); if (!q) return;
		const c = catOf(key), out = s.querySelector('.hits'), find = finder(q, out, x => { if (c) fileIn(c.id, x, true); else saveToo(x); then(x) });
		q.oninput = () => { s.querySelector('.kept').hidden = !!q.value.trim(); find() };
		q.onkeydown = e => { if (e.key === 'Enter') { q.blur(); const xs = out.querySelectorAll('.hit'); if (xs.length === 1) xs[0].click() } };
	}
	// Another for a frame (old's there now): a verse you've saved or highlighted, or what you've written, this room's first; new words; or none
	function chooseVerse(old, i) {
		document.exitPointerLock?.();
		const key = place_.key, all = x => `${x.b} ${vkey(x)}`, up = new Set(place_.hung.filter(Boolean).map(all));
		const mine = versesFor(key).filter(x => !old || all(x) !== all(old)), here = new Set([...mine, ...old ? [old] : []].map(all)), xs = [...mine, ...(demo ? [] : [...CANON.filter(has), ...cats().map(c => 'my:' + c.id), ...HALLS].filter(b => b !== key).flatMap(versesFor)).filter(x => !here.has(all(x)) && here.add(all(x)))].slice(0, 300);
		const s = sheet(old ? 'In its place' : 'For this frame', (demo ? '' : FIND) + `<div class="kept"><div class="row"><button class="btn" id="own">Write your own</button>${old ? '<button class="btn" id="down">Take it down</button>' : ''}</div>`
			+ xs.map((x, j) => `${j === mine.length ? '<div class="sec">From other rooms</div>' : ''}<button class="saved-item" data-j="${j}"><b>${esc(titleOf(x))}${up.has(all(x)) ? ' · ' + i18n.tr('on the wall') : ''}</b><small translate="no"></small></button>`).join('')
			+ `<p class="legend">Save or highlight a verse while you’re reading, and it’s here to choose.</p></div>`);
		const put = x => { s.close(); swap(key, i, old, x); redraw() };
		s.querySelector('#own').onclick = () => { s.close(); writeWords(null, i, old) };
		if (old) s.querySelector('#down').onclick = () => put(null);
		listed(s, xs, put);
		anyVerse(s, key, put);
	}
	// (a list's rows: each verse's words, and what a tap does)
	function listed(s, xs, tap) {
		s.querySelectorAll('.saved-item').forEach(async bt => {
			const x = xs[+bt.dataset.j];
			bt.onclick = () => tap(x);
			if (!x.id) try { bt.lastElementChild.textContent = spoken((await reading({...x, v2: x.v1})).vs[0]?.text) } catch (e) { console.warn(e) }
		});
	}
	// A room of your own: named
	function makeRoom() {
		document.exitPointerLock?.();
		const id = newCat(prompt('A name for the room: Healing, Promises…')); if (!id) return;
		keep(); go('my:' + id);
	}
	// All that's in one of your rooms (its walls hold so many), its name, whether friends see it
	function openCat(c) {
		document.exitPointerLock?.();
		const key = 'my:' + c.id, xs = versesFor(key), on = (q, f) => { const b = s.querySelector(q); if (b) b.onclick = f };
		const s = sheet(raw(c.name), (guest || demo ? '' : FIND) + '<div class="kept">' + (guest ? '' : `<div class="row"><button class="btn" id="own">Write your own</button><button class="btn" id="name">Rename</button>${mineShown() ? `<button class="btn" id="hid">${isShut(key) ? 'Let friends see it' : 'Hide it from friends'}</button>` : ''}<button class="btn" id="del">Delete the room</button></div>`)
			+ xs.map((x, j) => `<button class="saved-item" data-j="${j}"><b>${esc(titleOf(x))}</b><small translate="no"></small></button>`).join('') + (guest ? '' : '<p class="legend">To put a verse here: find it above, or hold Like while you’re reading it.</p>') + '</div>');
		listed(s, xs, x => { s.close(); openVerse(x) }); anyVerse(s, key, () => { s.close(); keep(); redraw(); openCat(c) });
		on('#own', () => { s.close(); writeWords() });
		on('#name', () => { const n = prompt('A name for the room: Healing, Promises…', c.name)?.replace(/\s+/g, ' ').trim().slice(0, 40); if (n) { setCat(c.id, {name: n}); s.close(); keep(); redraw() } });
		on('#hid', () => { setShut(key, !isShut(key)); s.close(); redraw() });
		on('#del', () => { if (confirm('Delete this room? Its verses stay saved; what you wrote for it goes.')) { for (const x of xs) if (x.id) S.walls[x.id] = {...S.walls[x.id], text: '', ts: Date.now()}; setCat(c.id, {off: true}); s.close(); keep(); go('mine') } });
	}
	// ---- Putting things where you like: in your hands it stands where you look, into other rooms too ----
	function lift(key, moved) {
		const egg = eggOf(key);
		if (egg) carry = {key, egg, name: 'An egg', home: 'shop', r: 0, moved: true, w: .4};
		const o = !egg && byKey(key); if (!egg && !o?.won) { K().queue = K().queue.filter(k => k !== key); return }
		if (o) carry = {key, name: o.name, home: home(key), r: 0, moved, w: wide(o)};
		N = 0; T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; if (egg) eggShape(egg, 0, 0); else if (carry.flat = o.thing === 'carpet') carpet(carry.home); else onStand(o, .55, place_?.lid); carry.n = N / 4;
		gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, F.subarray(0, N), gl.STATIC_DRAW);
	}
	const eggOf = key => key.startsWith('egg ') && pets().find(p => p.id === key.slice(4) && !p.born);
	const liftNew = () => { if (K().queue.length) lift(K().queue[0]) };
	const pickUp = key => { lift(key, true); enter(place_.key, null, true) };
	function aim() {
		const d = pitch < -.05 ? Math.max(1.5, Math.min(5, 1.65 / Math.tan(-pitch))) + carry.w - .55 : 2.5 + carry.w, c = carry;
		c.x = x + Math.sin(yaw) * d; c.z = z - Math.cos(yaw) * d;
		for (const w of place_.walls) { const k = (c.x - w.cx) * w.nx + (c.z - w.cz) * w.nz; const m = c.w + .2; if (k < m) { c.x += w.nx * (m - k); c.z += w.nz * (m - k) } }
		c.ry = Math.atan2(x - c.x, z - c.z) + c.r;
		c.ok = c.flat || place_.solids.every(([a, b, r]) => Math.hypot(a - c.x, b - c.z) > r + c.w - .05) && place_.doors.every(o => Math.hypot(o.x - c.x, o.z - c.z) > c.w + .85) && beings.every(b => !b.egg || Math.hypot(b.x - c.x, b.z - c.z) > c.w + .4) && Math.hypot(x - c.x, z - c.z) > c.w + .35;
	}
	// Down here; or in its usual spot; the next new one after it
	function drop(usual) {
		const c = carry;
		if (!usual) { aim(); if (!c.ok) return toast('There’s no room for it there'); const to = {at: place_.key, x: +c.x.toFixed(2), z: +c.z.toFixed(2), r: +c.ry.toFixed(2)}; if (c.egg) setPet(c.egg.id, {nest: to}); else K().put[c.key] = to } else delete K().put[c.key];
		unbag(c.key); next(c);
	}
	// (each to its own room, in its usual spot: what's from the shop has none)
	const sendHome = ks => { for (const k of ks) { unbag(k); delete K().put[k] } keep(); toast(ks.length === 1 ? `In its room: ${i18n.tr(roomName(home(ks[0])))}` : 'Each is in its own room') };
	const unbag = k => { for (const q of ['queue', 'bag']) K()[q] = K()[q].filter(x => x !== k) };
	// (what's in your hands seen to: the next new thing)
	function next(c) { keep(); carry = null; if (c && !c.moved) liftNew(); enter(place_.key, null, true) }
	// Put away: in no room, till it's got out again
	function stow(key) { const c = carry; unbag(key); K().bag.push(key); delete K().put[key]; next(c) }
	function openBag() {
		document.exitPointerLock?.();
		const {queue, bag} = K(), xs = [...queue, ...bag].map(byKey).filter(x => x?.won);
		const homes = xs.filter(x => home(x.key) !== 'shop'), again = () => { s.close(); redraw(); openBag() };
		const s = sheet('Put away', (xs.length ? (homes.length > 1 ? '<div class="row"><button class="btn" id="homes">Send them all to their rooms</button></div>' : '') + xs.map((x, i) => `<div class="ware many"><span><b>${esc(i18n.tr(x.name))}${queue.includes(x.key) ? ' · ' + i18n.tr('new') : ''}</b><small>${esc(x.sub)}</small></span><div><button class="btn" data-i="${i}">Get it out</button>${homes.includes(x) ? `<button class="btn" data-home="${i}">To its room</button>` : ''}<button class="btn" data-gift="${i}">Give</button>${worth(x) ? `<button class="btn sell" data-sell="${i}">Sell: ${money(worth(x))}</button>` : ''}</div></div>`).join('') : '<p class="legend">Nothing here. Look at something in a room to put it away.</p>') + (() => { const ks = Object.entries(buys()).filter(([k, x]) => k.startsWith('sold:') && x.cost < 0 && !x.gave).sort((a, b) => b[1].ts - a[1].ts).slice(0, 20), at = ks.map(([k, x]) => [ownOf(home(k.slice(5))).find(o => o.key === k.slice(5)), x, k]).filter(([o]) => o); return at.length ? `<div class="sec">Sold</div>${at.map(([o, x, k]) => `<div class="ware"><span><b>${esc(i18n.tr(o.name))}</b><small>${esc(o.sub)}</small></span><button class="btn sell" data-back="${esc(k)}">Buy it back: ${money(-x.cost)}</button></div>`).join('')}` : '' })());
		if (homes.length > 1) s.querySelector('#homes').onclick = () => { sendHome(homes.map(x => x.key)); again() };
		s.querySelectorAll('[data-home]').forEach(b => b.onclick = () => { sendHome([xs[+b.dataset.home].key]); again() });
		s.querySelectorAll('[data-gift]').forEach(b => b.onclick = () => { s.close(); giveAway(thingGift(xs[+b.dataset.gift])) });
		s.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => { const o = xs[+b.dataset.sell]; if (!sure(b, `Sell for ${money(worth(o))}?`)) return; sell(o); toast(`Sold: you have ${money(cash())}`); s.close(); hud(); openBag() });
		s.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { const k = b.dataset.back, x = buys()[k]; if (-x.cost > cash()) return toast(`You need ${money(Math.ceil(-x.cost - cash()))} more`); if (!sure(b, `Buy: ${money(-x.cost)}`)) return; spend({id: k, i: 'sold', cost: 0}); K().bag.push(k.slice(5)); keep(); s.close(); hud(); openBag() });
		s.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { s.close(); lift(xs[+b.dataset.i].key, true); hud(); wake() });
	}
	const letGo = () => { carry = null; enter(place_.key, null, true) }; // (as it was: where it stood, or still to be put down)

	// ---- Music: the instruments in a room play its tune, sharing its four parts between them. Made here, nothing to download:
	// each instrument's sound worked out once for every third pitch (the ones between by speed), then only played ----
	// How a tune's played: [name, what's under it, each beat: [when in the beat, which part, how long], how much of an eighth comes late]
	const STYLES = {
		'': ['As written'], roll: ['Gentle', [[0, 3, .9], [.25, 2, .7], [.5, 1, .7], [.75, 2, .5]]], dance: ['Dance', [[0, 3, .4], [.5, 2, .3], [.5, 1, .3]]],
		swing: ['Swing', [[0, 3, .8], [.5, 2, .25], [.5, 1, .25]], .17], grand: ['Grand'], solo: ['Just the tune'],
	}, PACES = {.6: 'Slowest', .8: 'Slow', 1: 'Usual', 1.25: 'Quick', 1.5: 'Quickest'};
	const music = (() => {
		const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', SR = 32000, hz = p => 440 * 2 ** ((p - 69) / 12);
		const part = s => { const out = []; let t = 0; for (let i = 0; i < s.length; i += 2) { const d = A.indexOf(s[i + 1]) / 4, p = A.indexOf(s[i]); if (p) out.push([t, d, p + 36]); t += d } return out }; // ([start, length, pitch], in beats)
		// Struck: [how much higher, how loud, how long it rings] of each of its tones; and the knock of it
		const struck = (p, tones, secs, soft = 0) => {
			const f = hz(p), n = SR * secs | 0, x = new Float32Array(n);
			for (const [k, a, d] of tones) if (f * k < SR * .45) for (let i = 0, w = 2 * Math.PI * f * k / SR; i < n; i++) x[i] += a * Math.sin(w * i) * Math.exp(-i / SR / d);
			if (soft) for (let i = 0, l = 0; i < 700; i++) { l += .3 * (Math.random() * 2 - 1 - l); x[i] += l * soft * (1 - i / 700) }
			for (let i = 0; i < 50; i++) x[i] *= i / 50;
			return x;
		};
		// Plucked: a burst going round a loop as long as its wave, softened each time
		const plucked = (p, secs, ring, bright, pick, off = 0) => {
			const f = hz(p) * 2 ** (off / 1200), n = SR * secs | 0, x = new Float32Array(n), per = SR / f - .5, N = Math.floor(per), c = (1 - per + N) / (1 + per - N), d = new Float32Array(N), g = Math.exp(-6.9 / (f * ring * Math.min(1.25, (330 / f) ** .5)));
			let s = p * 7919 + off * 31 + 1, lp = 0, ap = 0, px = 0, last = 0;
			for (let i = 0; i < N; i++) { s = Math.abs(s * 16807 + 11) % 2147483647; lp += bright * (s / 1073741823.5 - 1 - lp); d[i] = lp }
			const e = Float32Array.from(d), k = Math.max(1, N * pick | 0); for (let i = 0; i < N; i++) d[i] = e[i] - e[(i + k) % N] * .85;
			const m = d.reduce((a, b) => a + b, 0) / N; for (let i = 0; i < N; i++) d[i] -= m;
			for (let i = 0, j = 0; i < n; i++) { const v = d[j], a = (v + last) * .5 * g, o = c * a + px - c * ap; last = v; px = a; ap = o; x[i] = v; d[j] = o; j = (j + 1) % N }
			return x;
		};
		// Held: two seconds of it that go round without a seam (whole waves), two pipes a hair apart
		const held = (p, tones, apart, air = 0) => {
			const n = SR * 2, x = new Float32Array(n), f = Math.round(hz(p) * 2) / 2;
			tones.forEach((a, h) => { for (const [df, g] of [[0, 1], [apart, .6]]) { const q = Math.round((f + df) * (h + 1) * 2) / 2; if (q < SR * .45) for (let i = 0, w = 2 * Math.PI * q / SR, o = h * 1.7 + df; i < n; i++) x[i] += a * g * Math.sin(w * i + o) } });
			if (air) for (let i = 0, l = 0; i < n; i++) { l += .25 * (Math.random() * 2 - 1 - l); x[i] += l * air * Math.min(1, i / 800, (n - i) / 800) }
			return x;
		};
		const SOUNDS = {
			box: p => struck(p, [[1, 1, 1], [2.003, .22, .6], [3.01, .07, .3], [6.27, .1, .09]], 2.4), bells: p => struck(p, [[.5, .3, 1.8], [1, 1, 1.5], [1.19, .32, .9], [1.5, .2, .8], [2, .4, .7], [2.74, .16, .4], [4.07, .1, .2]], 3.6),
			roneat: p => struck(p, [[1, 1, .34], [2.76, .26, .12], [5.4, .1, .05]], 1.1, .5), harp: p => plucked(p, 3.2, 3.6, .32, .28),
			khim: p => { const a = plucked(p, 2.6, 2.6, .8, .12, -4), b = plucked(p, 2.6, 2.6, .8, .12, 5); return a.map((v, i) => v + b[i]) },
			organ: p => held(p, [1, .55, .3, .22, .08, .1, .02, .05], .5), flute: p => held(p, [1, .28, .1, .03], .5, .07),
		};
		// [how soon it's there, how it fades, whether it's held, how loud, how much higher it plays, how much it leads: the tune is the first's, the bass the last's]
		const HOW = {flute: [.09, .3, true, .22, 12, 7], box: [.002, .9, false, .2, 12, 6], bells: [.002, 1, false, .2, 0, 5], roneat: [.002, .4, false, .34, 0, 4], khim: [.002, .7, false, .4, 0, 3], harp: [.002, .7, false, .6, 0, 2], organ: [.08, .35, true, .24, 0, 1]};
		const bufs = new Map();
		function sound(k, p) {
			const base = Math.round(p / 3) * 3, id = k + base;
			if (!bufs.has(id)) { const x = SOUNDS[k](base), m = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6), b = new AudioBuffer({length: x.length, sampleRate: SR}); b.copyToChannel(x.map(v => v / m), 0); bufs.set(id, b) }
			return [bufs.get(id), 2 ** ((p - base) / 12)];
		}
		// A verse as sounds, in seconds. pass 0: the tune over its bass; 1: all four parts; 2: fuller: the chords broken upward, the tune an octave up over itself
		function score(tune, band, pass, style = '', pace = 1) {
			const [, , , bpm, notes] = TUNES[tune], [, under, late = 0] = STYLES[style], ps = notes.split('.').map(part), beats = Math.max(...ps.flat().map(([t, d]) => t + d)), q = 60 / bpm / pace, out = [];
			if (under) { // (the parts under the tune: whatever each is holding just then, struck in the style's pattern)
				const was = ps.slice(); for (const i of [1, 2, 3]) ps[i] = [];
				for (let b = 0; b < beats; b++) for (const [w, i, len] of under) { const n = was[i].find(([t, d]) => t <= b + w && b + w < t + d); if (n) ps[i].push([b + w, len, n[2]]) }
			}
			if (style === 'grand') { pass = 2; ps[3].push(...ps[3].filter(n => n[2] >= 43).map(([t, d, p]) => [t, d, p - 12])) }
			const ks = [...new Set(band)].sort((a, b) => HOW[b][5] - HOW[a][5]), time = b => { const r = Math.max(0, b - beats + 6), f = b % 1; b += late * (f < .5 ? f : 1 - f) * 2; return (b + r * r * .035) * q }; // (slowing into the end)
			ps.forEach((ns, i) => {
				if (style === 'solo' ? i : pass === 0 && !under && (i === 1 || i === 2)) return;
				const k = ks[Math.floor(i * ks.length / 4)], [, , hold, vol, up] = HOW[k];
				if (hold && i) ns = ns.reduce((a, n) => { const l = a.at(-1); if (l && l[2] === n[2] && l[0] + l[1] === n[0] && l[1] + n[1] <= 4) l[1] += n[1]; else a.push([...n]); return a }, []); // (the same note again under the tune: it goes on)
				ns.forEach(([t, d, p], j) => {
					const at = time(t) + (hold ? 0 : (pass === 2 && !under || t + d >= beats ? [.21, .14, .07, 0] : [.018, .012, .006, 0])[i]) + (Math.sin(j * 78.2 + i * 3.7) + 1) * .005;
					const o = {k, at, len: time(t + d) - time(t), p: p + up, g: [1, .5, .5, .66][i] * vol * (1 + .12 * Math.sin(Math.PI * t / beats)), pan: [0, -.35, .35, -.1][i]};
					out.push(o); if (pass === 2 && !i && p + up < 86) out.push({...o, at: at + .03, p: o.p + 12, g: o.g * .3, pan: .25});
				});
			});
			return {notes: out.sort((x, y) => x.at - y.at), secs: time(beats), beats, q};
		}
		let ac = null, out, inn, job = 0, now = '', room = null, trying = null, level = -1, live = [], flown = [], verse_ = null; // (verse_: the one that's playing: {t0: when it began, q: seconds a beat, …})
		function start() {
			ac = new AudioContext({latencyHint: 'playback'}); out = new GainNode(ac, {gain: 0}); out.connect(ac.destination);
			// (the room it's in: echoes going round and round between three walls, duller each time)
			inn = new BiquadFilterNode(ac, {type: 'lowpass', frequency: 5200, Q: .4}); inn.connect(out);
			const ds = [.0797, .1131, .1493].map((delayTime, i) => { const d = new DelayNode(ac, {delayTime, maxDelayTime: .2}), f = new BiquadFilterNode(ac, {type: 'lowpass', frequency: 2400, Q: 0}), p = new StereoPannerNode(ac, {pan: [-.7, .7, 0][i]}); inn.connect(d); d.connect(f); f.connect(p).connect(new GainNode(ac, {gain: .3})).connect(out); return [d, f] });
			ds.forEach(([, f], i) => f.connect(new GainNode(ac, {gain: .68})).connect(ds[(i + 1) % 3][0]));
		}
		function strike(o, t0) {
			const [on, off, hold] = HOW[o.k], [buffer, playbackRate] = sound(o.k, o.p), s = new AudioBufferSourceNode(ac, {buffer, playbackRate, loop: hold}), g = new GainNode(ac, {gain: 0}), at = Math.max(ac.currentTime, t0 + o.at), end = Math.max(at + on, hold ? at + o.len - .03 : at + Math.max(o.len, 1.1));
			g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(o.g, at + on); g.gain.setValueAtTime(o.g, end); g.gain.setTargetAtTime(0, end, off / 3);
			s.connect(g).connect(new StereoPannerNode(ac, {pan: o.pan})).connect(inn); s.start(at); s.stop(end + off * 2); live.push(s); flown.push({k: o.k, at, p: o.p}); s.onended = () => { live = live.filter(x => x !== s) };
		}
		const loud = v => { if (v === level) return; level = v; out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(v, ac.currentTime, v ? .35 : .12) };
		// How loud: by how near you are; quiet under the cassette player and a pet talking
		const how = () => trying ? .85 : tape.on || va.on ? .1 : room ? .32 + .5 / (1 + (Math.min(...room.at.map(([a, b]) => Math.hypot(a - x, b - z))) / 3.5) ** 2) : 0;
		function turn_() {
			const m = trying || (L.mute || document.hidden || !el ? null : room), k = m ? [m.tune, m.style, m.pace, [...new Set(m.band)].sort()].join(' ') : '';
			if (k === now) return;
			now = k; const me = ++job, was = live; live = []; flown = []; verse_ = null;
			if (ac && was.length) { loud(0); setTimeout(() => was.forEach(s => { try { s.stop() } catch (e) { /* it had */ } }), 450) }
			if (!m) return void (ac && setTimeout(() => { if (me === job) ac.suspend() }, 700)); // (nothing playing: nothing running)
			if (!ac) start(); ac.resume();
			const verse = (pass, t0) => {
				const s = score(m.tune, m.band, pass, m.style, m.pace); let i = 0; verse_ = {...s, t0};
				const tick = () => {
					if (me !== job) return;
					if (ac.state !== 'running') { t0 += .25; verse_.t0 = t0; ac.resume(); return setTimeout(tick, 250) } // (phones play only after a tap)
					loud(how());
					while (i < s.notes.length && t0 + s.notes[i].at < ac.currentTime + 1.2) strike(s.notes[i++], t0);
					if (i < s.notes.length || ac.currentTime < t0 + s.secs) return setTimeout(tick, 250);
					verse((pass + 1) % 3, Math.max(ac.currentTime, t0 + s.secs) + (pass === 2 ? 9 : 2.5));
				};
				tick();
			};
			setTimeout(() => { if (me === job) verse(trying ? 1 : 0, ac.currentTime + .1) }, was.length ? 500 : 60);
		}
		document.addEventListener('visibilitychange', () => { if (document.hidden) trying = null; turn_() });
		return {
			// What's sounded in the last few seconds: [{k: which instrument, p: how high, age: seconds}], not all of them if they're close together
			flying() {
				if (!now || trying || !ac) return []; const t = ac.currentTime, was = {}; flown = flown.filter(n => t - n.at < 2.6);
				return flown.filter(n => n.at <= t).sort((a, b) => a.at - b.at).filter(n => { const ok = !(n.at - was[n.k] < .28); if (ok) was[n.k] = n.at; return ok }).map(n => ({k: n.k, p: n.p, age: t - n.at}));
			},
			// How far into a beat it is, 0 to 1 (null: nothing's playing)
			beat() {
				if (!now || trying || !ac || !verse_ || ac.currentTime < verse_.t0 || ac.currentTime > verse_.t0 + verse_.secs) return null;
				const s = (ac.currentTime - verse_.t0) / verse_.q, e = verse_.beats - 6; return (s < e ? s : e + (Math.sqrt(1 + .14 * (s - e)) - 1) / .07) % 1;
			},
			in(m) { room = m; turn_() }, // (the room you're in: {tune, band: [instruments], at: [[x, z]]})
			hear(m) { trying = m; turn_() }, get trying() { return trying }, turn: turn_, get on() { return now }, get ac() { return ac },
			wake() { if (now && ac?.state === 'suspended') ac.resume() }, score, sound, SOUNDS, HOW,
		};
	})();

	// ---- The shop: what you've earned (purse(): swipe.js) for instruments, tunes, furniture, colours and what rooms are made of.
	// A thing you buy is one thing, in one place: another place, another of it. Kept in S.bought, on all your devices; where it
	// stands, with the rest of the palace (key: "shop <which> <what>") ----
	const buys = () => demo ? trial.bought ||= {} : S.bought ||= {}, spend = o => { buys()[o.id || newId()] = {...o, id: undefined, ts: Date.now()}; if (!demo) persist() };
	const cash = () => demo ? 80000 - Object.values(buys()).reduce((n, x) => n + x.cost, 0) : purse().left;
	const owns = id => id.startsWith('t.') && !priceOf(id) || Object.values(buys()).some(x => x.i === id || id.startsWith('w.') && x.i === 'f.' + onFloor(id.slice(2)));
	const money = n => `$${Math.floor(n).toLocaleString('en')}`;
	const boughtThings = () => (guest ? Object.keys(guest.d.put).filter(k => k.startsWith('shop ')) : Object.entries(buys()).filter(([, x]) => /^[ioya]\./.test(x.i)).map(([id, x]) => `shop ${id} ${x.i}`)).map(key => ({key, good: key.split(' ')[2]})).map(x => x.good.startsWith('a.') ? prize(x) : GOODS[x.good]?.[3] && ({...x, mid: x.good, name: GOODS[x.good][0], inst: x.good[0] === 'i' && x.good.slice(2), toy: x.good[0] === 'y' && GOODS[x.good][4], sub: x.good[0] === 'i' ? 'An instrument' : x.good[0] === 'y' ? 'A toy for your pet' : 'From the shop', won: 1})).filter(Boolean);
	// (an achievement a friend gave you: "a.gen~7~ark^1", its key and how good a one)
	const prize = ({key, good}) => {
		const [k, l] = good.slice(2).split('^'), of = k.replaceAll('~', ' '), h = home(of), o = h !== 'shop' && (h === 'hall' || ROOMS[h] || WINGS[h.slice(1)] && /^w\d$/.test(h)) && ownOf(h).find(x => x.key === of); if (!o) return;
		const by = !guest && buys()[key.split(' ')[1]]?.by, level = Math.min(4, +l || 0);
		return {key, good, name: o.name, ...(o.mid ? {mid: o.mid} : {thing: o.thing}), ...(level && {level}), sub: by ? `A gift from ${by}` : 'A gift', won: 1};
	};
	// What a thing's worth sold: half its price; what you've earned, by how much it took
	const worth = o => o.good ? Math.floor((buys()[o.key.split(' ')[1]]?.cost ?? 0) / 2) : o.crown ? 100 : o.wing ? 300 : o.mid ? 60 : o.spot ? {2: 50, 3: 100, 7: 200}[o.key.at(-1)] : home(o.key) === 'hall' ? 40 * (o.level || 1) : 20;
	const soldOff = o => { if (guest) return false; const x = buys()['sold:' + o.key]; return !!x && (x.cost < 0 || !!x.gave) && (o.level || 1) <= (x.l || 1) }; // (a better one earned since: that's yours)
	function sell(o) { spend({id: 'sold:' + o.key, i: 'sold', cost: -worth(o), l: o.level || 1}); unbag(o.key); delete K().put[o.key]; keep() }
	// (what you've bought and is nowhere: put away. On another of your devices, that's all of it)
	// (and one kept twice, from when walls and floors were bought apart: the second one's money back)
	function restock() { if (guest) return; for (const [id, x] of Object.entries(buys())) if (x.cost > 0 && /^f\.(comb|stars|lights)$/.test(x.i) && Object.values(buys()).some(y => y.i === 'w.' + onWall(x.i.slice(2)))) spend({id, i: x.i, cost: 0}); const {put, bag, queue} = K(); for (const {key} of own('shop')) if (!(put[key] && exists(put[key].at)) && !bag.includes(key) && !queue.includes(key) && carry?.key !== key) { delete put[key]; bag.push(key) } }
	// ---- Gifts: money, things and pets, as messages in 'gift': a number, or {i: what (as in S.bought)} or {pet}. Each counted once,
	// kept by the message's own id, so it's the same on all your devices ----
	function takeGifts(ns) {
		const xs = ns.filter(x => x.room === 'gift' && !x.mine && !S.gifts?.[x.id]), cashes = xs.filter(x => +x.text > 0), said = []; let pet = false;
		for (const x of xs) {
			let what; if (!(+x.text > 0)) { try { what = JSON.parse(x.text) } catch { } what = what && taken(what, x); if (!what) continue; if (what.pet) pet = true; said.push([x.name, what.name]) }
			(S.gifts ||= {})[x.id] = {n: Math.max(0, Math.min(1000, Math.floor(+x.text) || 0)), by: x.name, ts: x.ts};
		}
		if (!cashes.length && !said.length) return;
		persist(); if (said.length) { restock(); keep(); hud() }
		toast(said.length === 1 && !cashes.length ? `${said[0][0]} gave you: ${i18n.tr(said[0][1])}` : said.length ? 'Your friends gave you presents' : cashes.length === 1 ? `${cashes[0].name} gave you ${money(cashes[0].text)}` : `Your friends gave you ${money(cashes.reduce((n, x) => n + +x.text, 0))}`);
		return pet;
	}
	// One, made yours (sent by another's app: nothing in it is taken as it comes)
	function taken(what, {id, name}) {
		const clean = (s, n) => String(s || '').replace(/[<>&"]/g, '').slice(0, n), by = clean(name, 60);
		if (typeof what.i === 'string') {
			const o = GOODS[what.i] && /^[ioyh]\./.test(what.i) ? {name: GOODS[what.i][0]} : /^a\.[\w~.-]+(\^\d)?$/.test(what.i) && prize({key: `shop g${id} ${what.i}`, good: what.i}); if (!o) return;
			spend({id: 'g' + id, i: what.i, cost: 0, by}); return {name: o.name};
		}
		const p = what.pet; if (!p || !Object.hasOwn(PETS, p.k)) return;
		const at = +chance('gift' + id).toFixed(4) * (99 - RARES) | 0, pid = Array.from({length: 99 - RARES}, (_, i) => 'e' + (RARES + 1 + (at + i) % (99 - RARES))).find(k => !S.pets?.[k]); if (!pid) return;
		const now = Date.now(), n_ = (v, m = 1e4) => Math.max(0, Math.min(m, +v || 0)), nums = (o, ok, m) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => ok(k)).map(([k, v]) => [k, Math.max(m || 0, Math.min(1e4, +v || 0))])), t = p.t || {}, list = (xs, f) => (Array.isArray(xs) ? xs : []).filter(x => Array.isArray(x) && ROOMS[x[0]] && +x[1] > 0).slice(-40).map(([b, c, x]) => f(b, Math.floor(+c), x));
		setPet(pid, {k: p.k, by, got: now, ...(p.hatch ? {hatch: now + n_(p.hatch, 5 * DAY)} : {born: Math.min(now, +p.born || now), sd: n_(p.sd, .9999), name: clean(p.name, 24), f: n_(p.f, 40), fts: now, ate: now, petted: now, on: now, pets: n_(p.pets),
			base: {n: Math.floor(n_(t.n)), e: Math.floor(n_(t.e)), c: nums(t.c, k => PURE[k] != null), s: nums(t.s, k => PURE[k] != null, -1e4), t: nums(t.t, k => GROWS[k]), b: nums(t.b, k => ROOMS[k]), fed: list(t.fed, (b, c) => [b, c]), said: list(t.said, (b, c, e) => [b, c, e === 'p' ? 'p' : 'b']), theirs: list(t.theirs, (b, c, by) => [b, c, clean(by, 60)])}})});
		return {pet: true, name: p.hatch ? 'An egg' : clean(p.name, 24) || PETS[p.k][0]};
	}
	// What can be given: {name, send: what's sent, gone: it's no longer yours}
	const thingGift = o => ({name: i18n.tr(o.name), send: {i: o.good || `a.${o.key.replaceAll(' ', '~')}${o.level ? '^' + o.level : ''}`}, gone() {
		const id = o.key.split(' ')[1];
		if (o.good) spend({...buys()[id], id, i: 'gave'}); else spend({id: 'sold:' + o.key, i: 'sold', cost: buys()['sold:' + o.key]?.cost || 0, gave: 1, l: o.level || 1});
		unbag(o.key); delete K().put[o.key]; keep();
	}});
	const hatGift = h => ({name: i18n.tr(GOODS[h][0]), send: {i: h}, gone() { const [id, x] = Object.entries(buys()).find(([, x]) => x.i === h); spend({...x, id, i: 'gave'}) }});
	const petGift = p => ({name: p.born ? p.name || i18n.tr(PETS[p.k][0]) : i18n.tr('An egg'), send: {pet: petSent(p)}, gone() { setPet(p.id, {gave: Date.now(), hat: undefined}) }});
	function petSent(p) {
		if (!p.born) return {k: p.k, hatch: Math.max(1, p.hatch - clock())};
		const t = tally(p.id), short = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, +v.toFixed(2)])), some = xs => (xs || []).slice(-25);
		return {k: p.k, name: p.name, born: p.born, sd: seedOf(p), f: +Math.max(0, how(p).f).toFixed(2), pets: p.pets || 0, t: {n: t.n, e: t.e, c: short(t.c), s: short(t.s), t: short(t.t), b: t.b, fed: some(t.fed), said: some(t.said), theirs: some(t.theirs)}};
	}
	const alive = () => demo ? [] : pets().filter(p => !died(p)), hatsIn = () => Object.keys(GOODS).filter(h => h.startsWith('h.') && hatsLeft(h) > 0), pals = () => S.auth && social.shared() ? friendsKept()?.friends || [] : [];
	// Sent, and only then no longer yours
	async function give(code, name, x) {
		try { if (code !== 'pretend' && !demo) await social.send('gift', {code, item: x.send}); if (code !== 'pretend' || demo) mineAs(x.gone); toast(`You gave ${name}: ${x.name}`); return true } catch (e) { toast(e.offline ? 'It needs a connection' : e.message) }
	}
	// To whom?
	function giveAway(x, done = redraw) {
		const fs = [...(LOCAL || demo ? [{code: 'pretend', name: 'Naomi (pretend)'}] : []), ...pals()];
		const s = sheet(`Give ${esc(x.name)}`, fs.length ? '<p class="legend">It’s theirs the next time they’re in their palace, and no longer yours.</p>' + fs.map(f => `<div class="ware"><span><b translate="no">${esc(f.name)}</b></span><button class="btn" data-to="${esc(f.code)}">Give</button></div>`).join('') : '<div class="empty">Add friends, and you can give them things.</div>');
		s.querySelectorAll('[data-to]').forEach(b => b.onclick = async () => { if (!sure(b, 'Give it away?') || s.busy) return; s.busy = true; const f = fs.find(f => f.code === b.dataset.to); if (await give(f.code, f.name, x)) { s.close(); done() } s.busy = false });
	}
	// To this friend: what?
	function openGift(code, name) {
		document.exitPointerLock?.();
		const s = sheet(`Give to ${esc(name)}`, ''), body = s.querySelector('.sheet-body');
		const draw = () => {
			const xs = mineAs(() => [...K().queue, ...K().bag].map(byKey).filter(x => x?.won).map(thingGift).concat(hatsIn().map(hatGift))), ps = mineAs(() => alive().map(petGift)), all = [...ps, ...xs];
			const rows = (xs, from) => xs.map((x, i) => `<div class="ware"><span><b translate="no">${esc(x.name)}</b></span><button class="btn" data-x="${from + i}">Give</button></div>`).join('');
			body.innerHTML = `<p class="purse">You have ${money(cash())}</p><div class="chips">${[10, 25, 50, 100, 250, 500, 1000].map(n => `<button class="chip" data-n="${n}">${money(n)}</button>`).join('')}</div><p class="legend">It’s theirs the next time they’re in their palace.</p>${ps.length ? `<div class="sec">Pets</div>${rows(ps, 0)}` : ''}<div class="sec">Things</div>${rows(xs, ps.length)}<p class="legend">To give something that’s in a room, put it away first.</p>`;
			body.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { if (!sure(b, 'Give it away?') || s.busy) return; s.busy = true; if (await give(code, name, all[+b.dataset.x])) { draw(); if (!guest) redraw() } s.busy = false });
			body.querySelectorAll('[data-n]').forEach(b => b.onclick = async () => {
				const n = +b.dataset.n; if (n > cash()) return toast('You haven’t that much');
				if (!sure(b, `Give ${money(n)}?`) || s.busy) return; s.busy = true;
				try { if (code !== 'pretend' && !demo) await social.send('gift', {code, n}); if (code !== 'pretend' || demo) spend({i: 'gift', cost: n}); toast(`You gave ${name} ${money(n)}`); draw() } catch (e) { toast(e.offline ? 'It needs a connection' : e.message) } finally { s.busy = false }
			});
		};
		draw();
	}
	// (a second tap to do it: the first says what it'll do)
	function sure(b, ask) { if (b.dataset.sure) { const was = b.dataset.sure; delete b.dataset.sure; b.textContent = was; b.classList.remove('ask'); return true } const was = b.dataset.sure = b.textContent; b.textContent = ask; b.classList.add('ask'); setTimeout(() => { if (b.dataset.sure) { delete b.dataset.sure; b.textContent = was; b.classList.remove('ask') } }, 3500); return false }
	// A picture of something: drawn by the palace itself, once
	const pics = new Map();
	function picture(id) {
		if (pics.has(id)) return pics.get(id);
		const [k, v] = id.split('.'), W = 176, flat = k === 'f' || k === 'mid';
		N = 0; T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
		if (k === 'w' || k === 'f') { const [c, m] = (k === 'w' ? WALLS : FLOORS)[v], q = ink(c, m); k === 'w' ? quad([-1.1, 0, 0], [1.1, 0, 0], [1.1, 2.2, 0], [-1.1, 2.2, 0], q) : quad([-1.8, 0, 1.8], [1.8, 0, 1.8], [1.8, 0, -1.8], [-1.8, 0, -1.8], q) }
		else if (k === 'e') eggShape({k: v}, 0, 0); else if (k === 's') { quad([-60, 0, 30], [60, 0, 30], [60, 0, -60], [-60, 0, -60], ink(0x7a9a68, SOFT)); at(0, 0, 0, 0, 1, () => tree(2)); box(0, -90, 0, 220, 200, 220, 0, SKY) } else if (k === 'roof') { const cs = Array.from({length: 8}, (_, i) => { const a = (i + .5) * Math.PI / 4; return [3 * Math.sin(a), 0, 3 * Math.cos(a)] }); cs.forEach(([x, , z]) => cyl(x, 0, z, .12, .12, 1.6, WHITE, MARBLE, 6)); overhead(v, {corners: cs, sides: 8, rx: 2.77, rz: 2.77, H: 1.6, wc: WHITE, wm: MARBLE, accent: AU, rnd: seeded(id)}) } else if (k === 'edge') EDGE[v](1, seeded(id), 3.6); else if (k === 'mid') MIDDLE[v](0xb08a50); else GOODS[id][3]();
		const n = N / 4, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < N; i++) if (i % 4 < 3) { lo[i % 4] = Math.min(lo[i % 4], F[i]); hi[i % 4] = Math.max(hi[i % 4], F[i]) }
		const mid = lo.map((a, i) => (a + hi[i]) / 2), r = Math.hypot(...lo.map((a, i) => hi[i] - a)) / 2, turn = 'ioyhe'.includes(k) || k === 'edge' || k === 'roof' ? .45 : 0, tip = flat ? .75 : k === 'w' || k === 's' ? 0 : .22, d = k === 'w' ? 1.9 : k === 'f' ? 2.7 : k === 's' ? 5 : r / Math.sin(.44);
		const c = k === 's' ? [0, 1.7, 0] : mid, e = [c[0] - Math.sin(turn) * Math.cos(tip) * d, c[1] + Math.sin(tip) * d, c[2] + Math.cos(turn) * Math.cos(tip) * d];
		const tx = gl.createTexture(), rb = gl.createRenderbuffer(), fb = gl.createFramebuffer(), px = new Uint8Array(W * W * 4), {u} = pr;
		gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, W, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, W);
		gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
		gl.viewport(0, 0, W, W); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(pr.p);
		lights(SKIES[k === 's' ? v : 'noon'], false, false); gl.uniform3fv(u.lamp, [e[0], e[1] + 1.2, e[2]]); gl.uniformMatrix4fv(u.V, false, viewOf(e, turn, -tip, .9, 1)); gl.uniform3fv(u.eye, e); gl.uniform4f(u.o, 1, SKIES[v]?.[5] || 0, 0, 1); gl.uniform4f(u.mv, 0, 0, 1, 0);
		gl.bindVertexArray(cva); gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, F.subarray(0, N), gl.STATIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, n); gl.readPixels(0, 0, W, W, gl.RGBA, gl.UNSIGNED_BYTE, px);
		gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(tx); gl.deleteRenderbuffer(rb); gl.bindTexture(gl.TEXTURE_2D, tex); lights(place_.sky, place_.roof, place_.dark);
		if (carry) { const c = carry; lift(c.key, c.moved); Object.assign(carry, {r: c.r}) } // (what's in your hands: its triangles again)
		const cv = document.createElement('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d'), im = g.createImageData(W, W); for (let y = 0; y < W; y++) im.data.set(px.subarray((W - 1 - y) * W * 4, (W - y) * W * 4), y * W * 4); g.putImageData(im, 0, 0);
		pics.set(id, cv.toDataURL()); return pics.get(id);
	}
	const SHELVES = {i: 'Instruments', t: 'Tunes', o: 'Furniture', p: 'Pets', m: 'Walls, floors and roofs', z: 'Bigger rooms', c: 'Colours', give: 'Give', how: 'Earn'};
	const EARN = [['A verse read, or read again another day', () => 1], ['A verse only listened to, the phone untouched for 3 minutes', () => '33¢'], ['A verse saved or highlighted', () => WORTH.hl], ['Someone’s correction or tagging reviewed', () => WORTH.review], ['A comment', () => WORTH.comment], ['A verse recorded', () => WORTH.recording], ['A verse flagged as needing correction', () => WORTH.need], ['A verse tagged', () => WORTH.tag], ['A verse corrected', () => WORTH.edit], ['A verse made in a new translation', () => WORTH.made]];
	function openShop(tab = 'i') {
		if (guest) return; document.exitPointerLock?.();
		const s = sheet('Shop', '<p class="purse"></p><div class="chips tabs"></div><div class="goods"></div>', {onclose: () => { music.hear(null); wake() }}), $s = q => s.querySelector(q), body = $s('.goods');
		const friends = pals;
		const heard = id => id[0] === 'i' ? {tune: 'grace', band: [id.slice(2)]} : {tune: id.slice(2), band: [own('shop').find(x => x.inst)?.inst || 'harp']};
		const count = () => { $s('.purse').innerHTML = `<b>${money(cash())}</b><span>to spend</span>` };
		const row = id => {
			if (id[0] === 'z') { const n = sizeOf(id.slice(2)); return `<div class="ware"><span><b translate="no">${nameOf(id)}</b><small>${SIZES[n]}</small></span><button class="btn buy" data-buy="${id}"${n < 3 ? '' : ' disabled'}>${n < 3 ? money(priceOf(id)) : 'Yours'}</button></div>` }
			const [k] = id.split('.'), one = 'ioyhe'.includes(k), n = one ? Object.values(buys()).filter(x => x.i === id).length : 0, have = !one && owns(id), p = priceOf(id);
			return `<div class="ware">${k === 't' ? '' : k === 'c' ? `<i class="ink" style="background:${id === 'c.any' ? 'conic-gradient(red,#ff0,#0f0,#0ff,#00f,#f0f,red)' : '#' + id.slice(2)}"></i>` : `<img alt="" data-pic="${id}">`}<span><b>${nameOf(id)}</b><small>${k === 't' ? TUNES[id.slice(2)][1] : k === 'e' ? 'Something found in no other egg' : n ? `You have ${n}` : ''}</small></span>${k === 'i' || k === 't' ? `<button class="btn play" data-hear="${id}">${ICON.play}<span>Listen</span></button>` : ''}<button class="btn buy" data-buy="${id}"${have ? ' disabled' : ''}>${have ? 'Yours' : money(p)}</button></div>`;
		};
		const draw = () => {
			count(); const ids = k => Object.keys(GOODS).filter(id => id.startsWith(k + '.')).map(row).join('');
			$s('.tabs').innerHTML = Object.entries(SHELVES).map(([k, n]) => `<button class="chip${k === tab ? ' on' : ''}" data-tab="${k}">${n}</button>`).join('');
			body.innerHTML = tab === 'i' ? '<p class="legend">Put one in a room and it fills it with music. Several in a room share the parts. For another room, buy another.</p>' + ids('i')
				: tab === 't' ? '<p class="legend">Look at an instrument to choose what its room plays.</p>' + Object.keys(TUNES).map(k => row('t.' + k)).join('') + '<p class="legend">Old hymns in the public domain, from the Open Hymnal Project.</p>'
				: tab === 'o' ? ids('o') : tab === 'p' ? `<div class="sec">Toys</div><p class="legend">In a room, for any pet that comes by.</p>${ids('y')}<div class="sec">Hats</div><p class="legend">Choose one when you look at your pet’s food.</p>${ids('h')}<div class="sec">Rare eggs</div>${ids('e')}` : tab === 'm' ? '<p class="legend">Buy it once, for any room: then choose it in Decorate.</p>' + ['w', 'roof', 's', 'edge', 'mid'].map(k => `<div class="sec">${k === 'w' ? 'Walls and floors' : NAMES[k][0]}</div>${ids(k)}${k === 'w' ? ids('f') : ''}`).join('')
				: tab === 'z' ? '<p class="legend">Make a room bigger: more floor for your things and, as its walls get longer, more frames. Each size costs more than the last.</p>' + [['The room you’re in', place_.room ? [place_.key] : []], ['The great hall', ['hall']], ['Your own wing', myCats().map(c => 'my:' + c.id)], ...WINGS.map(([n], w) => [n, booksOf(w).filter(has)])].map(([n, ks]) => ks.length ? `<div class="sec">${n}</div>${ks.map(k => row('z.' + k)).join('')}` : '').join('')
				: tab === 'c' ? ids('c') : tab === 'give' ? (friends().length ? '<p class="legend">Give a friend money, a pet, or something you’ve put away.</p>' + friends().map(f => `<button class="pal-row" data-give="${esc(f.code)}"><span>🎁</span><span translate="no">${esc(f.name)}</span></button>`).join('') : '<div class="empty">Add friends, and you can give them things.</div>')
				: `${EARN.map(([n, v]) => `<div class="ware"><span><b>${n}</b></span><b class="fee" translate="no">${typeof v() === 'number' ? money(v()) : v()}</b></div>`).join('')}<p class="legend">Each counts once for a verse; reading counts again each day you read it. You can sell what you’ve put away, too. It’s only for your palace: it isn’t real money.</p>`;
			body.querySelectorAll('[data-hear]').forEach(b => b.onclick = () => { const on = b.classList.contains('on'); body.querySelectorAll('.play').forEach(x => { x.classList.remove('on'); x.innerHTML = `${ICON.play}<span>Listen</span>` }); if (on) return music.hear(null); b.classList.add('on'); b.innerHTML = `${ICON.pause}<span>Stop</span>`; music.hear(heard(b.dataset.hear)) });
			body.querySelectorAll('[data-give]').forEach(b => b.onclick = () => { s.close(); openGift(b.dataset.give, b.lastElementChild.textContent) });
			body.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
				const id = b.dataset.buy, p = priceOf(id), short = p - cash(); if (short > 0) return toast(`You need ${money(Math.ceil(short))} more`);
				if (!sure(b, `Buy: ${money(p)}`)) return;
				const had = new Set(Object.keys(buys())); spend({i: id, cost: p});
				if (id[0] === 'z') { keep(); if (place_.key === id.slice(2)) redraw(); toast('The room’s bigger now'); const t = s.querySelector('.sheet-body'), y = t.scrollTop; draw(); t.scrollTop = y; return }
				if (/^[ioy]\./.test(id)) { const key = own('shop').find(x => !had.has(x.key.split(' ')[1])).key; K().bag.push(key); keep(); s.close(); lift(key, true); hud(); return wake() }
				if (id.startsWith('e.')) { layRare(id.slice(2)); s.close(); toast('Your egg’s in the great hall'); return place_.key === 'hall' ? redraw() : go('hall') }
				if (id[0] === 'h') { const ps = pets().filter(p => p.born && !died(p)); if (ps.length === 1 && !ps[0].hat) wear(ps[0].id, id); else toast(ps.length ? 'Choose who wears it: look at a pet, and Feed it' : 'It’s there for when you have a pet'); return draw() }
				toast(id[0] === 't' ? 'Look at an instrument to play it' : 'It’s in Decorate, for any room'); draw();
			});
			setTimeout(function pic() { const im = body.querySelector('[data-pic]'); if (!im || !el) return; im.src = picture(im.dataset.pic); im.removeAttribute('data-pic'); setTimeout(pic) }); // (one at a time)
		};
		$s('.tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; music.hear(null); draw(); s.querySelector('.sheet-body').scrollTop = 0 } };
		s.classList.add('shop'); draw();
	}
	// What a room plays
	const MUSICAL = ['tune', 'style', 'pace']; // (of what's kept of a room)
	const tuneOf = key => { const t = K().rooms[key]?.tune; return t === '' ? '' : TUNES[t] ? t : 'grace' };
	const playedAs = key => { const {style, pace} = K().rooms[key] || {}; return {style: Object.hasOwn(STYLES, style) ? style : '', pace: Object.hasOwn(PACES, pace) ? +pace : 1} };
	function openTunes() {
		document.exitPointerLock?.();
		const key = place_.key, s = sheet('Music in this room', '<div></div>'), body = s.querySelector('.sheet-body');
		const draw = () => {
			const t = tuneOf(key), {style, pace} = playedAs(key), chips = (k, xs, now) => `<div class="chips">${xs.map(([v, n]) => `<button class="chip${String(now) === v ? ' on' : ''}" data-how="${k}" data-v="${v}">${n}</button>`).join('')}</div>`;
			body.innerHTML = (t ? `<div class="sec">Speed</div>${chips('pace', Object.entries(PACES).sort((a, b) => a[0] - b[0]), pace)}<div class="sec">Style</div>${chips('style', Object.entries(STYLES).map(([k, x]) => [k, x[0]]), style)}<div class="sec">Tune</div>` : '') + Object.entries(TUNES).filter(([k]) => owns('t.' + k)).map(([k, [n, by]]) => `<button class="saved-item${k === t ? ' on' : ''}" data-t="${k}"><b>${k === t ? '♪ ' : ''}${i18n.tr(n)}</b><small>${by}</small></button>`).join('') + `<button class="saved-item${t ? '' : ' on'}" data-t=""><b>${i18n.tr('Nothing')}</b><small>Quiet in this room</small></button><div class="row"><button class="btn" id="more">More tunes</button></div>`;
			body.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { (K().rooms[key] ||= {}).tune = b.dataset.t; if (b.dataset.t && L.mute) { L.mute = false; saveL() } keep(); redraw(); draw() });
			body.querySelectorAll('[data-how]').forEach(b => b.onclick = () => { (K().rooms[key] ||= {})[b.dataset.how] = b.dataset.v; keep(); redraw(); draw() });
			body.querySelector('#more').onclick = () => { s.close(); openShop('t') };
		};
		draw();
	}
	function muteBtn() {
		const b = q$('[data-b=mute]'); b.hidden = !place_.insts?.length; b.title = L.mute ? 'Music: it’s off' : 'Music: it’s on'; b.style.opacity = L.mute ? .6 : '';
		b.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z${L.mute ? 'M3 3l18 18' : ''}"/></svg>`;
		b.onclick = () => { L.mute = !L.mute; saveL(); muteBtn(); music.turn() };
	}

	// ---- Decorating a place ----
	const NAMES = {w: ['Walls', {stone: 'Stone', sand: 'Sandstone', cedar: 'Cedar', linen: 'Linen', cloudwall: 'Cloud', plaster: 'Plaster', marble: 'Marble', plank: 'Wood', cloth: 'Curtains', hedge: 'Hedge', rock: 'Rock', reed: 'Reeds', brick: 'Brick', damask: 'Wallpaper', tilework: 'Honeycomb tiles', starry: 'Starry night', glass: 'Stained glass', ruin: 'Ruins', glazed: 'Glazed brick', gold: 'Gold', jewels: 'Jewels', grass: 'Grass', dunes: 'Sand', tile: 'Tiles', mosaic: 'Mosaic', straw: 'Straw', water: 'Water', checks: 'Little checks', parquet: 'Parquet'}], f: ['Floor', {grass: 'Grass', sand: 'Sand', rock: 'Earth', plank: 'Wood', tile: 'Tiles', marble: 'Marble', straw: 'Straw', glass: 'Water', mosaic: 'Mosaic', cloudfloor: 'Cloud', stone: 'Stone', sandstone: 'Sandstone', cedar: 'Cedar', linen: 'Linen', plaster: 'Plaster', cloth: 'Carpet', hedge: 'Hedge', reed: 'Reeds', brick: 'Brick', damask: 'Wallpaper', comb: 'Honeycomb tiles', stars: 'Starry night', lights: 'Stained glass', glazed: 'Glazed brick', gold: 'Gold', jewels: 'Jewels', checks: 'Little checks', parquet: 'Parquet'}],
		roof: ['Roof', {open: 'Open to the sky', flat: 'Flat ceiling', beams: 'Wooden beams', tent: 'Tent', hole: 'Open in the middle', dome: 'Dome', ribs: 'Ribs', vine: 'Vines', glass: 'Glasshouse', stars: 'Starry dome', gilt: 'Golden dome'}], tall: ['Wall height', {low: 'Low', norm: 'Normal', high: 'High'}],
		s: ['Light', {dawn: 'Dawn', noon: 'Noon', gold: 'Golden', dusk: 'Dusk', red: 'Red', night: 'Night', storm: 'Storm', aurora: 'Aurora', winter: 'Winter', rose: 'Rose', moon: 'Moonlight'}],
		edge: ['In the corners', {none: 'Nothing', flowers: 'Flowers', willows: 'Willows', columns: 'Columns', goldcolumns: 'Gold columns', banners: 'Banners', torches: 'Torches', candles: 'Candles', shelves: 'Shelves', pots: 'Pots', barrels: 'Barrels', rocks: 'Rocks', trellis: 'Roses', crystals: 'Crystals', topiary: 'Clipped trees', bamboo: 'Bamboo', lamps: 'Hanging lamps'}],
		mid: ['In the middle', {none: 'Nothing', mosaic: 'Mosaic', star: 'A star', rays: 'The sun', cross: 'A cross', flower: 'A flower', rug: 'A round rug', pool: 'A pool', fountain: 'A fountain', city: 'The city', compass: 'A compass', lotus: 'A lotus'}]};
	function openDecor() {
		document.exitPointerLock?.();
		const key = place_.key, D = K().rooms[key] ||= {}, was = place_.was, now = k => D[k] || was[k] || 'none';
		const s = sheet(`Decorate · ${esc(place_.name)}`, '<div class="deco"></div>', {peek: true, onclose: () => { el?.classList.remove('side'); wake() }}), body = s.querySelector('.deco');
		s.style.background = 'none'; s.classList.add('side'); el.classList.add('side'); wake(); // (on a wide screen: beside the room, which you can go on looking round)
		const draw = () => {
			body.innerHTML = Object.entries(NAMES).filter(([k]) => k === 'mid' ? key === 'hall' : k === 'roof' ? place_.room || key === 'hall' : k === 'tall' ? place_.room : place_.room || key === 'hall' || k !== 'edge').map(([k, [title, xs]]) => {
				const [n, c] = now(k).split('#'), [wn, wc] = (was[k] || 'none').split('#'), have = stock(k), base = k === 'w' ? WALLS : k === 'mid' ? {[wn]: [0xb08a50]} : FLOORS;
				const vs = Object.entries(wn in xs ? xs : {[wn]: 'As it came', ...xs}).filter(([v]) => (have.has(v) || v === n || v === wn)); // (what it came with, too, though you've not got it)
				const paint = /^(w|f|mid)$/.test(k), cs = paint ? [...new Set([wc || base[wn][0].toString(16).padStart(6, '0'), ...colours()])] : [];
				return `<div class="sec">${title}</div><div class="chips">${vs.map(([v, name]) => `<button class="chip${v === n ? ' on' : ''}" data-k="${k}" data-v="${v}">${name}</button>`).join('')}</div>`
					+ (paint ? `<div class="chips sw">${cs.filter(x => x !== 'any').map(x => `<button data-k="${k}" data-c="${x}" class="${x === c ? 'on' : ''}" style="background:#${x}" title="${PAINTS.find(p => p[0] === x)?.[1] || GOODS['c.' + x]?.[0] || ''}"></button>`).join('')}${cs.includes('any') ? `<input type="color" data-k="${k}" value="#${c || cs[0]}" title="Any colour">` : ''}</div>` : '');
			}).join('') + '<p class="legend">Finish a book, and what its room is made of is yours for any room.</p><div class="row" style="margin-top:16px"><button class="btn" id="shop">More in the shop</button><button class="btn" id="asWas">As it was</button></div>' + ((place_.room || key === 'hall') && sizeOf(key) < 3 ? '<div class="row"><button class="btn" id="bigger">Make it bigger</button></div>' : '');
			const set = (k, v) => { if (v === was[k]) delete D[k]; else D[k] = v; done() }; // (what it came with: always there to go back to)
			const done = () => { keep(); enter(key, null, true); const t = body.parentElement.scrollTop; draw(); body.parentElement.scrollTop = t };
			body.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { const k = b.dataset.k, c = D[k]?.split('#')[1], [wn, wc] = (was[k] || 'none').split('#'); set(k, b.dataset.v === wn && (!c || c === wc) ? was[k] || 'none' : b.dataset.v + (c ? '#' + c : '')) });
			body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => set(b.dataset.k, now(b.dataset.k).split('#')[0] + '#' + b.dataset.c));
			body.querySelectorAll('input').forEach(i => i.onchange = () => set(i.dataset.k, now(i.dataset.k).split('#')[0] + i.value));
			body.querySelector('#asWas').onclick = () => { for (const k in D) if (!MUSICAL.includes(k)) delete D[k]; done() };
			body.querySelector('#shop').onclick = () => { s.close(); openShop('m') };
			const bg = body.querySelector('#bigger'); if (bg) bg.onclick = () => { s.close(); openShop('z') };
		};
		draw();
	}
	// How to get about: shown the first time, and from the map
	function explain() {
		document.exitPointerLock?.();
		const mouse = !matchMedia('(pointer: coarse)').matches, key = x => `<kbd>${x}</kbd>`;
		const xs = mouse ? [[['W', 'A', 'S', 'D'].map(key).join(''), 'Walk'], [key('Shift'), 'Run'], ['🖱', 'Look around: move the mouse'], [key('E'), 'Use what you’re looking at (or click)'], [key('M'), 'The map: go to any room'], [key('C'), 'Decorate the room'], [key('I'), 'What you’ve put away'], [key('B'), 'The shop'], [key('Esc'), 'Leave']]
			: [['◐', 'Walk: drag with your left thumb'], ['◑', 'Look around: drag with your right thumb'], ...(canTilt() ? [['📱', L.still ? 'Look around by turning the phone: it’s off' : 'Or turn the phone: you look the same way']] : []), ['●', 'Tap something to use it']];
		const turn = canTilt() ? `<p class="legend">${iOS && !L.still ? '<span>Your iPhone will ask about motion: tap Allow.</span> ' : ''}<span>To turn this on or off: the phone button at the top.</span></p>` : '';
		const s = sheet('Your Bible palace', `<p>Each book of the Bible has a room. Finish chapters, and what you’ve earned is given to you to put where you like.</p><div class="pal-how">${xs.map(([k, t]) => `<span>${k}</span><span>${t}</span>`).join('')}</div><p class="legend">Walk through a doorway to go in. Open the Bible in a room to read that book.</p>${turn}<div class="row"><button class="btn">Walk in</button></div>`);
		s.querySelector('.btn').onclick = () => { s.close(); q$('canvas')?.focus(); if (canTilt() && !L.still) tryTilt() };
	}
	// Looking round by turning the phone: what it is, on or off; no: the phone isn't saying how it's turned, and what to do
	function aboutTilt(no) {
		const s = sheet('Look around by turning the phone', `<p>Hold the phone up like a window and turn round: you look the same way in the palace. Your right thumb still works too.</p>`
			+ (no ? `<p><b>This phone isn’t saying how it’s turned.</b></p><p>${iOS ? 'Close Swipe completely and open it again. In the palace, when it asks about motion, tap Allow.' : 'In your browser: open this site’s settings (the icon beside the address), then allow Motion sensors. Then come back and try again.'}</p>`
				: iOS && !L.still ? '<p class="legend">Your iPhone will ask about motion: tap Allow.</p>' : '')
			+ `<div class="row"><button class="btn" id="on">${L.still ? 'Turn it on' : no ? 'Try again' : 'OK'}</button>${L.still ? '' : '<button class="btn" id="off">Turn it off</button>'}</div>` + (no ? '' : '<p class="legend">The phone button at the top turns it on or off.</p>'));
		const set = still => { s.close(); setTilt(still) };
		s.querySelector('#on').onclick = () => set(false);
		if (s.querySelector('#off')) s.querySelector('#off').onclick = () => set(true);
	}
	// (in a tap: an iPhone asks then. Nothing heard from the phone after that: how to allow it)
	async function tryTilt() {
		asked = false; tilt(true); await askTilt();
		const n = tiltEvents; setTimeout(() => { if (el && !document.hidden && !L.still && tiltEvents - n < 5 && !document.querySelector('.sheet-bg')) aboutTilt(true) }, 3000);
	}
	function openMap() {
		document.exitPointerLock?.();
		const mail = room => fresh_(room) ? `${fresh_(room)} new` : '', local = /^(localhost|127\.)/.test(location.hostname);
		const friends = [...(local ? [{code: 'pretend', name: 'Naomi (pretend)'}] : []), ...(S.auth && social.shared() ? friendsKept()?.friends || [] : [])].filter(f => f.code !== guest?.code);
		const s = sheet(guest ? `${esc(guest.name)}’s palace` : 'Your palace', (guest ? '<button class="pal-row" data-k=""><span>↩</span><span>Back to your palace</span></button>' : '') + `<button class="pal-row" data-k="hall"><span>🏛</span><span>The great hall</span><small>${mail('guests')}</small></button>` + (guest ? '' : pets().filter(p => p.born && !died(p)).map(p => `<button class="pal-row" data-pet="${p.id}"><span>🐾</span><span translate="no">${esc(p.name || i18n.tr(PETS[p.k][0]))}</span><small><span>${mood(how(p))}</span> · <span>${with_(p.id) ? 'Here' : haunt(p)[0] === 'you' ? 'With you' : roomName(haunt(p)[0])}</span></small></button>`).join('')) + WINGS.map(([name], w) => `<div class="sec">${name}</div>` + booksOf(w).map(b => { return `<button class="pal-row" data-k="${b}" style="${themeVars(b)};--p:${share(b) * 100}">${avatar(b).replace(/ style="[^"]*"/, '')}<span>${esc(bookName(b))}<br><small>${esc(subOf(b))}</small></span><small>${[isShut(b) && (guest || mineShown()) ? '🔒' : '', mail(b), own(b).filter(x => x.won).length || ''].filter(Boolean).join(' · ')}</small></button>` }).join('')).join('')
			+ (guest && !myCats().length ? '' : `<div class="sec">${guest ? `${esc(guest.name)}’s own wing` : 'Your own wing'}</div>${myCats().map(c => `<button class="pal-row" data-k="my:${c.id}"><span>🚪</span><span translate="no">${esc(c.name)}</span><small>${isShut('my:' + c.id) ? '🔒 · ' : ''}${onWalls('my:' + c.id)}</small></button>`).join('')}${guest ? '' : '<div class="row" style="margin-top:8px"><button class="btn" id="newRoom">A new room</button></div>'}`)
			+ (friends.length ? `<div class="sec">Your friends’ palaces</div>${friends.map(f => `<button class="pal-row" data-f="${esc(f.code)}"><span>🏛</span><span>${esc(f.name)}</span></button>`).join('')}` : '')
			+ (mineShown() && !guest ? `<div class="row" style="margin-top:16px"><button class="btn" id="shut">${L.shut ? 'Let friends visit' : 'Friends can visit: stop that'}</button></div>` : '') + '<div class="row"><button class="btn" id="how">How to get about</button></div>');
		s.classList.add('pal-map');
		if (s.querySelector('#newRoom')) s.querySelector('#newRoom').onclick = () => { s.close(); makeRoom() };
		s.querySelectorAll('[data-pet]').forEach(b => b.onclick = () => { s.close(); const p = pets().find(p => p.id === b.dataset.pet), at_ = haunt(p)[0]; with_(p.id) || at_ === 'you' ? openPet(p.id) : go(at_) }); // (over to it)
		s.querySelector('#how').onclick = () => { s.close(); explain() };
		s.querySelectorAll('[data-f]').forEach(r => r.onclick = () => callOn(r.dataset.f, r.lastElementChild.textContent).then(() => s.close(), e => toast(e.message)));
		if (s.querySelector('#shut')) s.querySelector('#shut').onclick = () => { L.shut = !L.shut; keep(); s.close(); toast(L.shut ? 'Your palace is closed to visitors' : 'Your friends can visit your palace') };
		s.querySelectorAll('[data-k]').forEach(r => r.onclick = () => { s.close(); if (r.dataset.k) go(r.dataset.k); else leave(null) });
	}
	// What you're looking at: the nearest thing the ray (from the eye, or through a tap) goes by
	function look(dx = 0, dy = 0) {
		const f = innerHeight / 2 / Math.tan(fov() / 2), cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), rx = dx / f, ry = -dy / f;
		let d = [sy * cp + cy * rx - sy * sp * ry, sp + cp * ry, -cy * cp + sy * rx + cy * sp * ry]; const l = Math.hypot(...d); d = d.map(v => v / l);
		let best = null, bd = 1e9;
		for (const h of place_.hots) { // (what stands on the floor: anywhere up it, to its top (hi))
			const y = h.hi == null ? h.y : Math.max(0, Math.min(h.hi - h.r / 2, 1.65 + d[1] * ((h.x - x) * d[0] + (h.z - z) * d[2]) / (d[0] ** 2 + d[2] ** 2))), v = [h.x - x, y - 1.65, h.z - z], t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; if (t < .2 || t > h.far || t > bd) continue; if (Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) < h.r) { best = h; bd = t } }
		return best;
	}
	function hud() {
		if (!el) return;
		const c = q$('.card_'), t = target, mouse = matchMedia('(any-pointer: fine)').matches, k = x => mouse ? ` <kbd>${x}</kbd>` : '';
		c.hidden = !t && !carry; c.classList.toggle('slim', !carry && !!t?.pet && !t.more);
		const playing = id => tape.id !== id ? 'Play' : tape.loading ? 'Rewinding…' : 'Stop';
		const bs = carry ? [['Put it here' + k('E'), () => drop()], ['Turn' + k('R'), turnIt], ...(carry.home === 'shop' ? [] : [['Send it to its room' + k('X'), () => drop(true)]]), carry.egg ? ['Put it back' + k('Q'), letGo] : ['Put away' + k('Q'), () => stow(carry.key)]]
			: t ? [...(t.act ? [[(t.tape ? playing(t.tape) : t.verb) + k('E'), t.act]] : []), ...(t.x_ && !t.x_.id ? [[playing(vid(t)) + k('P'), () => playWall(t), heard(t.x_).length ? 'mine' : 'other']] : []), ...(t.alt ? [[t.alt[0] + k('G'), t.alt[1]]] : []), ...(t.more ? [[t.more[0] + k('X'), t.more[1]]] : []), ...(t.key && !guest ? [['Move it' + k('G'), () => pickUp(t.key)], ...(K().put[t.key] && home(t.key) !== 'shop' ? [['Send it to its room', () => { sendHome([t.key]); redraw() }]] : []), ['Put away' + k('Q'), () => stow(t.key)]] : [])] : [];
		if (carry || t) { c.innerHTML = `<b${!carry && t.raw ? ' translate="no"' : ''}>${esc((carry || t).name)}</b><small>${carry ? 'Where would you like it? Take it to any room' : esc(t.sub || '')}</small>${bs.map(([l, , cls]) => `<button${cls ? ` class="${cls}"` : ''}>${l}</button>`).join(' ')}`; c.querySelectorAll('button').forEach((b, i) => b.onclick = bs[i][1]) }
		const n = K().queue.length + K().bag.length; q$('[data-b=new]').hidden = !n || !!carry || !!guest; q$('[data-b=new] i').textContent = n;
		q$('.tape').hidden = !tape.on; if (tape.on) q$('.tape').textContent = '▶ ' + tape.on;
	}
	const vid = t => `wall ${likeKey(t.x_)}`, playWall = t => { if (!t.x_.id) tape.toggle(vid(t), heard(t.x_), {x: t.x, z: t.z}, t.x_) };
	const turnIt = () => { carry.r += Math.PI / 4; wake() };
	function step(dt) {
		const has_ = (...ks) => ks.some(k => keys.has(k)) ? 1 : 0;
		const f = has_('KeyW', 'ArrowUp') - has_('KeyS', 'ArrowDown') - stick.y, s = has_('KeyD') - has_('KeyA') + stick.x;
		yaw += (has_('ArrowRight') - has_('ArrowLeft') + edge) * 2.2 * dt;
		const l = Math.max(1, Math.hypot(f, s)), v = (has_('ShiftLeft', 'ShiftRight') ? 9 : 5.4) / l, k = 1 - Math.exp(-dt * 11);
		vx += ((Math.sin(yaw) * f + Math.cos(yaw) * s) * v - vx) * k; vz += ((-Math.cos(yaw) * f + Math.sin(yaw) * s) * v - vz) * k;
		const sp = Math.hypot(vx, vz); if (sp < .02) vx = vz = 0;
		x += vx * dt; z += vz * dt; bob += sp * dt;
		for (const [a, b, r] of place_.solids) { const dx = x - a, dz = z - b, d = Math.hypot(dx, dz) || .001; if (d < r + .3) { x = a + dx / d * (r + .3); z = b + dz / d * (r + .3) } }
		for (const w of place_.walls) {
			const d = (x - w.cx) * w.nx + (z - w.cz) * w.nz; if (d > .7) continue;
			const t = (x - w.cx) * w.ax + (z - w.cz) * w.az, door = !going && vx * w.nx + vz * w.nz < -.4 && place_.doors.find(o => o.w === w && Math.abs(o.t - t) < DW);
			if (door) go(door.to);
			if (d < .5) { x += w.nx * (.5 - d); z += w.nz * (.5 - d) }
		}
		if (sp || f || s || keys.size || edge) wake();
	}
	// (30 frames a second at most, for the battery, or as Settings' quality has it: that while you move; about 20 if it's only a pet moving; standing still, 10 for
	// the fires and the water; none with reduced motion, or a sheet over it. raf stays set while this runs, and till the next
	// one is due, so that wake() doesn't ask for it sooner)
	function frame(t) {
		if (!el) return void (raf = 0);
		if (t - drawn < quality().every - 5) return void (raf = requestAnimationFrame(frame)); // (not due yet)
		const gap = t - drawn, dt = Math.min(.05, (t - last) / 1000), sheetOn = document.querySelector('.sheet-bg'); last = t;
		if (!sheetOn && !document.hidden) step(dt);
		// (frames coming late while you move: a smaller picture)
		if (t < awake && gap < 200) { slow = gap > quality().every + 15 ? slow + 1 : Math.max(0, slow - .5); if (slow > 10 && scale > .5) { scale *= .84; slow = 0 } }
		if (place_.toys.length) toys(t, Math.min(.1, gap / 1000));
		if (beings.length) live(t, Math.min(.1, gap / 1000));
		drawn = t; draw(t);
		const h = carry ? null : look(); if (h !== target) { target = h; hud() }
		tape.near(x, z);
		if (!el) return void (raf = 0);
		const busy = t < awake, on = !document.hidden && (busy || t < stir || !still.matches && !sheetOn), next = () => { rest = 0; raf = requestAnimationFrame(frame) };
		raf = on && busy ? -1 : 0; rest = on ? setTimeout(next, until(t, busy ? quality().every : t < stir ? 50 : 100)) : 0;
	}
	const fov = () => innerHeight > innerWidth ? 1.38 : 1.15; // (upright: more of the room above and below, and so to the sides)
	// What the eye (at e, turned by yaw and pitch) sees: right, up, back; then the projection
	function viewOf(e, yaw, pitch, wide, shape) {
		const f = 1 / Math.tan(wide / 2), n = .08, r = 260, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), a = f / shape;
		const R_ = [cy, 0, sy], U_ = [-sy * sp, cp, cy * sp], B_ = [-sy * cp, -sp, cy * cp], dot = v => -(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]), A = (r + n) / (n - r), B = 2 * r * n / (n - r), V = [];
		for (let i = 0; i < 3; i++) V.push(a * R_[i], f * U_[i], A * B_[i], -B_[i]);
		V.push(a * dot(R_), f * dot(U_), A * dot(B_) + B, -dot(B_));
		return V;
	}
	function draw(t) {
		const cv = gl.canvas, d = Math.min(devicePixelRatio || 1, quality().sharp) * scale, W = Math.round((cv.clientWidth || innerWidth) * d), H = Math.round((cv.clientHeight || innerHeight) * d);
		if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
		gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT);
		const ey = 1.65 + (still.matches ? 0 : Math.sin(bob * 3.4) * .03);
		const e = [x, ey, z], V = viewOf(e, yaw, pitch, fov(), W / H);
		const {u} = pr, s = place_.sky;
		gl.useProgram(pr.p); gl.uniformMatrix4fv(u.V, false, V); gl.uniform3fv(u.eye, e); gl.uniform4f(u.o, still.matches ? 1 : t / 1000 % 1000, s[5], place_.roof ? .004 : s[6], place_.light);
		gl.uniform4f(u.mv, 0, 0, 1, 0); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, place_.n);
		if (carry) { aim(); gl.uniform4f(u.mv, carry.x, carry.z, Math.cos(carry.ry), Math.sin(carry.ry)); gl.uniform4f(u.o, t / 1000 % 1000, 0, 0, carry.ok ? 1.25 : .3); gl.bindVertexArray(cva); gl.drawArrays(gl.TRIANGLES, 0, carry.n) }
		const notes_ = place_.insts.length && !still.matches ? music.flying() : []; if (place_.insts.length && !still.matches && music.beat() != null) stir = t + 300;
		if (beings.length || place_.toys.length || place_.insts.length) { gl.uniform4f(u.o, still.matches ? 1 : t / 1000 % 1000, 0, place_.roof ? .004 : s[6], place_.dark ? 1 : place_.light); drawPets(t, u, notes_) }
		bubbles(t, V, W, H);
		if (tn) { gl.useProgram(tp.p); gl.uniformMatrix4fv(tp.u.V, false, V); gl.uniform1f(tp.u.l, place_.dark ? .38 : .95); gl.bindVertexArray(tva); gl.drawArrays(gl.TRIANGLES, 0, tn) }
	}

	// ---- Pets: an egg once you've read 3% of the Bible, another at every 10%, each once the one before has hatched. What
	// you've read becomes food for 12 hours; what you feed a pet changes it: its colours (highlighted chapters), its voice
	// (chapters you listened to), its shape (the animals in them). S.pets: {e1: {k: which animal, w: the verses you'd read in
	// each wing then, got, hatch, born, name, f: how full it was at fts, petted, pets: how many times (once an hour), on: when chosen to come along, ts}};
	// S.larder: {"gen 1": {ts: when you finished it}}; S.heard: {"gen 1": {v: "1-31", ts}}; S.meals: {"<the chapter's ts> <pet> gen 1
	// <colours> <listened: 0, b the audio Bible, p the phone's voice, r someone's recording>": when it was fed (1: an older app's, or a friend fed it: about when the chapter's ts is)}: everything it has become is counted from these, the same on every device ----
	const HOUR = 36e5, KEEPS = 12 * HOUR, EGG1 = 3, EGGS = 10;
	// [name, body, how many hours a full meal lasts it, what it says, size]
	const PETS = {lamb: ['Lamb', 'beast', 24, 'Baa', 1.1, 7], goat: ['Goat', 'beast', 24, 'Meh', 1, 8], donkey: ['Donkey', 'beast', 36, 'Hee-haw', .85, 9], ox: ['Ox', 'beast', 30, 'Moo', .85, 8], deer: ['Deer', 'beast', 24, 'Eep', .9, 7], horse: ['Horse', 'beast', 24, 'Neigh', .8, 7],
		lion: ['Lion', 'beast', 60, 'Rawr', 1, 10], eagle: ['Eagle', 'bird', 48, 'Kree', 1.1, 8], raven: ['Raven', 'bird', 18, 'Kraa', .95, 6], dove: ['Dove', 'bird', 18, 'Coo', .85, 5], lizard: ['Lizard', 'lizard', 72, 'Tss', 1.1, 14],
		bear: ['Bear', 'beast', 40, 'Grr', 1.05, 12], leviathan: ['Leviathan', 'sea', 96, 'Hrrrm', 1.15, 14],
		camel: ['Camel', 'beast', 60, 'Mrrgh', .8, 16], leopard: ['Leopard', 'beast', 48, 'Rrraow', 1, 10], peacock: ['Peacock', 'bird', 30, 'May-ow', 1.05, 9], unicorn: ['Unicorn', 'beast', 36, 'Whinny', .82, 12], behemoth: ['Behemoth', 'beast', 96, 'Hroooom', 1.15, 16]}; // (these: only from the shop)
	const NESTS = ['lamb donkey ox', 'lion horse raven bear', 'deer goat lizard leviathan', 'eagle lion deer leviathan', 'bear dove horse goat', 'donkey lamb dove', 'ox eagle lion', 'lizard horse eagle'].map(x => x.split(' ')); // (by wing)
	const STAGES = [[0, 'Baby', 2], [10, 'Young', 3], [35, 'Grown', 4], [100, 'Majestic', 5]]; // (from how many chapters, chapters a day)
	const TINTS = {y: 0xffd84d, o: 0xffa64d, r: 0xff5a52, p: 0xff8fd0, v: 0xa472ff, b: 0x6cc0ff, t: 0x2fd0c4, g: 0x6fe08a, n: 0xb5835a};
	// (in its coat they're pure; W and K, white and black, are of no highlight: from chapters read early, or at night, with none.
	// A highlighted one read early gives a paler shade of its colour, at night a darker)
	const PURE = {y: 0xffdc00, o: 0xff7400, r: 0xff0000, p: 0xff2ca4, v: 0x7a14ff, b: 0x0058ff, t: 0x00ccb8, g: 0x10c41c, n: 0x6e3a10, W: 0xffffff, K: 0x050507}, shade = (k, l) => l ? mix(PURE[k], l > 0 ? 0xffffff : 0, Math.min(1, Math.abs(l)) * .75) : PURE[k];
	const GROWS = {O: ['Ox', 'horns'], G: ['Goat', 'curled horns'], D: ['Deer', 'antlers'], S: ['Sheep', 'wool'], B: ['Bird', 'wings'], L: ['Lion', 'a mane'], N: ['Serpent', 'spines'], A: ['Donkey', 'long ears'], H: ['Horse', 'a flowing tail'], C: ['Camel', 'a hump'], F: ['Fish', 'fins'], I: ['Insect', 'feelers'], R: ['Bear', 'claws and shaggy shoulders'], V: ['Leviathan', 'armour and fire']};
	const HAS = 'AQQAAQABAAAIAAAAAQAAQAAQAQQAAAAAAAKJAAJAAAAATACAAAAAABAAAAAJAAJACKAAAAKJAAAAAJAAKAAAAAIAKKAIKAKLAAJACJAAAACAAIKAAKAAAAAQAEBACAACAACAACJAEJAGJAAAAHlAEJ,AAAAAIAAIADAAAAAAAARAAgAAOJAgJAABAALACIAEAAEAAAQAAAAAAAASACLACBACJAiDAABAASAACAAAAAAAALAAAAAAAABAAAACLAACAACAAQAAAAACAAA,AAbAAAAALAALAAaAAKAAbAADAALAACApQAAYAAAAAYAAQAADAAbAAAAACAAQAAAAALAALAAAAAAAAAAAJ,AAAAAAAAAAAAAACAAaAALAABAAIAAAAQZAAAAgAAAAAALACAAAAAALAABAABABAACJAAjAAhAAAAAAAAIAALAALAAAACLAAJAAAAAAAAJAAA,AgAAAAAAAAwQACBAAAAgJAhJAABAAAAEAAANAAAAIfAANAAJAEJAAJAgAAEAAABACZAAAAAAAABAAAAAAAiZAAAAAAAAAABbAAhAAA,AAAAAAAAAAAAAAAACLACJAABACAAAAAEAAAAAAAAAJACAAAAAEAAAAAAAAAAAAAAABAAAAkA,AGAAAAAACAEAAGIAqLAoCAIAAAAACAAAAACAAACAgjACCAAAAAAAAAACAAAAAAA,AAAAAQAAAAAA,AABAAAAAAAAAAAAAABAAIAGJACAACCAABACBAECAAJAKLACLBA4AAAAACAAAAAAACJAAAAAAACKAAAAKJAABAAAAIJAAA,AEwAAGAAAAAAAAAAADAAIAEAAAAAAAAAAAAJACAAAAAEAACABCpACCACAAACAAQAAUAAgAAJ,AGLACAAAAAUdAAAAAQAEhAgZAEAAOgAAAAkBACgAAQAAAAEQAAQAGBAABAEqAAQAEI,AAABEAAELACAAGJAGQAGAAMAAECAEBAEAAAAAEAAEAAAAAABAAhAFAAEAAAAAAAAAAAEAAAAAAA,AAAAAAAAAAAIAKIAAAAAAAAAAAAAAAAAgAKtAABAAAAADAAAAAIAEAAEAAAAAAJAAAAAAAAAAAAAAAAKJAERAAL,AEAAAAAAAAABAAZAgAAgJAEAAOgAkAAADAEAAADAMIAALAEAAAKAEJAAAAAAAEAAAAAAAAAAAEAAAAAAAACAAALAAJAAJAAJAAAAAAAELAAA,AAAAOAAAAAAAAAAAALAALAELAAAAAK,AAAAAAAAAAAAAAJAAAAOAAAAAABAAJAAAAAAASA,AAAAAAAAAAAAAAAAEAAAAAEAAAAAAA,AKJAAACAAAggAAAACBCgAAgADAQAAgACAAQQAgAAAAAAQAAAAgAAABAAAABAAgJAAAAAAAiJAgACBAAgAAAwAAAAAYAAIAAAAAAAAAAAQAABAAABAwAmXAABCAQAKL,AAAAAAAAAAAAAAAAAAAAgAQZAAAAAgAAQAAAAAAAAAAAAAAAAAwAAUAAAAEAAAAAghAAAAAAAAAAAAAAAAAAAABAAAAAAAGAAEAAAgAAgAAQAAAAAAAgAAAAAAAAAEAAAAAIAAAAAAAAAAAAAAIAATAABAAAAAAAAAAAQAAAAAwABgAAAAAAAAQAAAAAQAAAAAIAADAAAAEZAABAAAAAAAAAAAACBYAAAAEAAAIAgZAAYAAIAACAAAAAAAAQAAAAAAAAAAAACAAAAAAhwAABAAAAAAAAIAAAAAAAACAAAAAIAAAAAQAAQCGyAwQAABAAJAAAAgAAAAAAAAAAAAAAAKAAAAAAAAAAgAAAIAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQABAAAAAAAAAAAAJAAAAAAAEQAARAAAAAA,AAQAAAAAAAAAAAEAgUAAVAAAAAAAAAAAAAAAAAAAABAABAAABAgAAAAAgAAgAEAAAgAhQAAAAAAAGwAAbBAgAAAAhyAAA,AAAAAJAAAAAAAAAAAAAAAAAAAQwAhQAAAAgQ,AEaAAcAAEAA-AAQAEaAAEAAE,ACLAEAAAAAAAAEgAAQAgJAAAAAAAAABBrAAAAAOAhAAAgAAYAAIAASAAAAAAAOAAEJAAAAAAAAAAAACBDAEAAAAAPhAEwACJAgAAAbAAkAEAAEAAAwAAAAgYAgAAAAAEYAAAAAAAARAAAAAAAAAAwAChEAAAAAIAAAAAAAAAAAAAACBhQAIaAAIAAAAEJAAAABpAuJ,AAAAKgAAJAEyAA5AEKAAQAFAAARAAIAAIAE4AAIACEAAQAAQAEAAAAAAQAAAAAAAGAAAIAAAAAoAAAAAAAAAAAAAAAAAJAAAAAIAARAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAlBAEAAAQAI5AE7AkrAAB,AAEAAABAwAAQAAA,AAxAgAAAQAADAAAAAAAAQAAAAAAAAwAAQAAAAAQAAAAAAAAAAEQAAAAAgAAAAACAAgAGAAAIAIIAECAGKAAACQQAAAAAQCAxAACAAKAAAAAIAAAAURAEbAAAAAgAAAAALAAQAALAALAQAAAA,AAAAAQAAAAARACBAAgBAwAACAAAAAAAEAAAA,AEAAAQAAAAQZAgrAAAAAQACTAAQAABAAwAAJBAhAEA,AgpAkCAAA,AAAAACAAyAkBBBhAEJAgIAAAABA,AAQ,AQAAQAAAJAgB,AEQAAIAAAAAIAEoAADABI,AAAAEwAkA,AUQAAAAEN,AQQAAIAAg,AAAAEA,AEAAAAAAAAAAAAQAEAAAAAAAAGKAEIAAoAEAAAIAOA,AAIAAAAAAAAR,AAAAAAApQAAAAAAAgQARIAARAAIABYAAAARIAQQAQAAQIAAAAQAAAIAIAAAAACQAABAJQAAQAAKAAYAAAAAA,AoQAAAAAAAAQAABAQIAAAAQAAgAAIAACQAAAAAQAAYAAAABA,AAAAAYABQAAAAQAAAAAAAAARAQQAhIAxAAgYACRAABAALAAAAAQAIAACAAAAAAAAAYAAAAQA,AAQAAZABAAAAAAAAQAAAAAAAAAAAAIAAAACAAAQAAAAAAAAAAAAAAQAAAAAAAQI,AAAAAAAAAAAAAAAAAAAABAEIAAAAAQAAQAgAAAAAABAAAAAAAAAAAAAAAAAIAAAAAAAEAAAAAAAAAAAAAABA,AAQAAAABAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAA,AAAAAAAAAAAAAAIAAAAAAAAAAAJABAAAAAAAAAAAAAAQQAAA,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAA,AAAAAAAAAAAAAAAAAA,AAAAAAAAAAAAAAAAAA,AAAAAAAAAAAA,AAAAAAAAAAAA,AAAAAAAAAAAAAAA,AAAAAAAAA,AAAAAAAAAAAAAABAAA,AAAAAAAgAAAg,AAAAAAAAA,AAA,AAAAAAAAAAAAAAAAAAAAAAAAAADAADAAgAAAAAI,AAAAAAAEQAAAAgA,AAIAAIAAAAAAAAo,AAAACAAAA,AAAAAAAAAAAAAAA,AAA,AAA,AAA,AAAAAAAAAAAxAAAAECAAAAAQAlwAAgAAAABQBBoAEAAAAABAAAAAEZAEQABAAAAAAA'.split(','); // (which of GROWS each chapter has: utils/chapterbeasts.py)
	const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
	const beastsIn = (b, c) => { const s = HAS[CANON.indexOf(b)] || '', n = [3, 2, 1].reduce((n, i) => n << 6 | B64.indexOf(s[c * 3 - i]), 0); return n > 0 ? Object.keys(GROWS).filter((_, i) => n >> i & 1) : [] };
	const mix = (a, b, t) => [16, 8, 0].reduce((o, s) => o | Math.round((a >> s & 255) * (1 - t) + (b >> s & 255) * t) << s, (a | b) & COATED);
	// (the lab: a pretend pet, its clock (skew) and what it's been fed (t) set by hand)
	let lab = null;
	const PS = () => lab || S, clock = () => Date.now() + (lab?.skew || 0), savePets = () => { if (!lab) { persist(); keep() } };
	// (an edging bought in the shop was an egg too once, of no animal there is: 'edge.lamps', 'ge.lamps'. It's one now, the same on every device)
	const kindOf = (id, {k, got}) => { if (Object.hasOwn(PETS, k ?? '')) return k; const ks = [...new Set(NESTS.flat())]; return ks[chance(`${id} ${got}`) * ks.length | 0] };
	const allPets = () => Object.entries(PS().pets || {}).map(([id, p]) => ({id, ...p, k: kindOf(id, p)})).sort((a, b) => a.id.length - b.id.length || (a.id < b.id ? -1 : 1));
	const pets = () => allPets().filter(p => !p.gave); // (gave: when you gave it to a friend)
	const setPet = (id, o) => { const P = PS().pets ||= {}; P[id] = {...P[id], ...o, ts: Date.now()}; savePets() };
	const yours = () => pets().filter(p => p.born && !died(p)).sort((a, b) => (b.on || 0) - (a.on || 0))[0]; // (the one that comes along)
	const wingsRead = () => WINGS.map((_, w) => booksOf(w).reduce((n, b) => n + readCount(b, R()), 0));
	// An egg, if it's time for one: an animal of the part of the Bible you've read most since the last (one you haven't had, if there is one)
	function lay() {
		if (demo || guest || lab) return;
		const xs = allPets().filter(p => +p.id.slice(1) <= RARES), pc = bibleTotal(R()), due = pc < EGG1 ? 0 : 1 + Math.floor(pc / EGGS + 1e-9);
		if (xs.length >= due || xs.some(p => !p.born && !p.gave)) return;
		const now = wingsRead(), was = xs.at(-1)?.w || [], more = now.map((n, i) => n - (was[i] || 0)), w = more.indexOf(Math.max(...more));
		setPet('e' + (xs.length + 1), {...egg(w, xs.map(p => p.k)), w: now});
		return true;
	}
	// One from the shop: only that one's in it
	const RARES = 50;
	function layRare(k) { const free = Array.from({length: 99 - RARES}, (_, i) => 'e' + (RARES + 1 + i)).filter(id => !(PS().pets || {})[id]); if (free.length) setPet(free[Math.random() * free.length | 0], {k, got: clock(), hatch: clock() + (2 + Math.random() * 3) * 24 * HOUR}) }
	// Hats: each on one pet at a time, given back when it dies
	const hatsLeft = h => Object.values(buys()).filter(x => x.i === h).length - pets().filter(p => p.hat === h && !died(p)).length;
	const wear = (id, h) => { setPet(id, {hat: h}); if (el) redraw(); joy(2200, id) };
	function egg(w, had = []) {
		const of = NESTS[w], fresh = of.filter(k => !had.includes(k)), ks = fresh.length ? fresh : of;
		return {k: ks[Math.random() * ks.length | 0], got: clock(), hatch: clock() + (2 + Math.random() * 3) * 24 * HOUR};
	}
	// What it's been fed, counted: {n: chapters, c: {y: how many chapters' worth}, e: listened to, t: {O: chapters with oxen}}
	const tallies = new Map();
	function tally(id) {
		if (lab) return lab.t;
		const ks = Object.keys(S.meals || {}), k = tallies.get(id); if (k?.of === ks.length) return k;
		const o = {n: 0, c: {}, e: 0, t: {}, fed: [], ...structuredClone(S.pets?.[id]?.base || {}), of: ks.length}; // (base: what it had been fed when it was given to you)
		for (const m of ks) { const [ts, p, b, c, h, e, , by] = m.split(' '); if (p === id) { if (by) (o.theirs ||= []).push([b, +c, decodeURIComponent(by)]); eat(o, {b, c: +c, h: h === '-' ? '' : h, e: e[0] === '0' ? 0 : e[0], l: e[1], ts: +ts}); o.last = Math.max(o.last || 0, +m.split(' ')[0]) } }
		tallies.set(id, o); return o;
	}
	// (when a chapter was read, where its reader was: early +, at night -, else =: kept with the meal)
	const early = ts => { const h = new Date(ts).getHours(); return h >= 21 || h < 5 ? '-' : h < 9 ? '+' : '=' };
	function eat(o, {b, c, h, e, ts, l: when = early(ts)}) {
		const l = {'-': -1, '+': 1}[when] || 0, S_ = o.s ||= {}, xs = h || (l ? l > 0 ? 'W' : 'K' : '');
		o.n++; for (const x of xs) { o.c[x] = (o.c[x] || 0) + (h ? 1 / h.length : .5); if (h) S_[x] = (S_[x] || 0) + l / h.length } // (s: how pale, or dark, each has been, in all)
		if (e) { o.e++; if (e !== 'r') (o.said ||= []).push([b, c, e]) } o.fed.push([b, c]); (o.b ||= {})[b] = (o.b[b] || 0) + 1;
		for (const x of beastsIn(b, c)) o.t[x] = (o.t[x] || 0) + 1;
	}
	const stageOf = n => STAGES.findLast(s => n >= s[0]);
	// How long it has left: unfed for its kind's number of days, it dies (told from its last meal, so the same on every device)
	const DAY = 24 * HOUR, left = p => p.born ? PETS[p.k][5] * DAY - (clock() - Math.max(p.born, p.ate || 0, tally(p.id).last || 0)) : Infinity, died = p => left(p) <= 0;
	// How it is: how full (chapters; below 0: how long it's gone without), how full it can be, what it eats a day
	function how(p) {
		const t = tally(p.id), [, stage, day] = stageOf(t.n), cap = Math.round(Math.max(2, day * PETS[p.k][2] / 24) * 1.5), f = Math.min(cap, (p.f ?? 1) - (clock() - (p.fts || p.born)) / DAY * day);
		return {t, stage, day, cap, f, full: f > cap - .6, hungry: f <= 0, weak: left(p) < PETS[p.k][5] * DAY * .4, shy: clock() - (p.petted || p.born) > 1.5 * DAY};
	}
	// How many chapters it has had since midnight
	const today = id => { const d = new Date(clock()).setHours(0, 0, 0, 0); return Object.entries(PS().meals || {}).filter(([m, t]) => m.split(' ')[1] === id && (t > 1 ? t : parseInt(m)) >= d).length };
	const mood = h => h.weak ? 'Starving: feed it soon' : h.hungry ? 'Hungry' : h.shy ? 'Shy: it wants petting' : h.full ? 'Full and happy' : 'Happy';
	// The chapters you've read in the last 12 hours, and not fed to one: the newest first
	function food() {
		const now = clock(), ate = new Set(Object.keys(PS().meals || {}).map(m => { const [t, , b, c] = m.split(' '); return `${b} ${c} ${t}` }));
		return Object.entries(PS().larder || {}).filter(([k, x]) => now - x.ts < KEEPS && x.ts <= now + HOUR && !ate.has(`${k} ${x.ts}`)).sort(([, a], [, b]) => b.ts - a.ts).map(([k, x]) => {
			const [b, c] = [k.split(' ')[0], +k.split(' ')[1]]; return {b, c, ts: x.ts, left: KEEPS - now + x.ts, h: x.h ?? inks(b, c), e: x.e ?? ears(b, c), has: beastsIn(b, c)};
		});
	}
	// (its highlights' colours, the most used first; whether you listened to most of it)
	function inks(b, c) {
		const n = {}, re = new RegExp(`^\\S+ ${b} ${c}:`);
		for (const k in S.hl) if (re.test(k)) for (const x in S.hl[k]) n[x] = (n[x] || 0) + 1;
		return Object.keys(n).filter(x => TINTS[x]).sort((x, y) => n[y] - n[x]).slice(0, 4).join('');
	}
	const ears = (b, c) => { const vs = versesOf(b, c), h = new Set(expand(S.heard?.[`${b} ${c}`]?.v)); return vs.length > 0 && vs.filter(v => h.has(v)).length >= vs.length * .6 && (S.heard[`${b} ${c}`].k || 'b') };
	function feed(p, x) {
		if (died(p)) return toast('It’s too late'); const h = how(p); if (h.full) return toast('It’s full: later');
		if (!food().some(y => y.b === x.b && y.c === x.c && y.ts === x.ts)) return toast('That’s gone bad');
		const was = h.stage;
		(PS().meals ||= {})[`${x.ts} ${p.id} ${x.b} ${x.c} ${x.h || '-'} ${x.e || 0}${early(x.ts)}`] = clock(); if (lab) eat(lab.t, x);
		setPet(p.id, {f: Math.max(0, h.f) + 1, fts: clock(), ate: clock(), rooms: {...p.rooms, [place_.key]: (p.rooms?.[place_.key] || 0) + 1}});
		const now = how({...p, ...PS().pets[p.id]}).stage; joy(2200, p.id); speak(p, true);
		if (now !== was) toast(`${p.name} has grown: ${i18n.tr(now)}`);
		return true;
	}

	// ---- How one looks: {k, n, c: its colours' amounts, e, t}: from its tally, or a friend's as sent ----
	const COATS = ['clouds', 'marbled', 'stripes', 'patches', 'spots'], lookOf = (p, t = tally(p.id)) => ({k: p.k, ...(p.hat && {h: p.hat}), sd: seedOf(p), ...(lab && lab.pt != null && {pt: lab.pt}), n: t.n, c: Object.entries(t.c).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => [k, +v.toFixed(2), +((t.s?.[k] || 0) / v).toFixed(2)]), t: t.t});
	const num = v => Math.max(0, Math.min(9999, +v || 0));
	const theirPet = d => d && PETS[d.k] ? {k: d.k, ...(/^h\.\w+$/.test(d.h) && GOODS[d.h] && {h: d.h}), sd: Math.max(0, Math.min(.9999, +d.sd || 0)), n: num(d.n), c: (Array.isArray(d.c) ? d.c : []).filter(x => PURE[x?.[0]] != null).slice(0, 4).map(([k, v, l]) => [k, num(v), Math.max(-1, Math.min(1, +l || 0))]), t: Object.fromEntries(Object.entries(d.t || {}).filter(([k]) => GROWS[k]).map(([k, v]) => [k, num(v)]))} : null;
	const EGGC = [0xe8c890, 0xc8b8a0, 0xd8d090, 0xc8b0d8, 0xb8d0c0, 0xf0d8c0, 0xd8b0a0, 0xb0c8e0];
	// (o: {t: seconds, walk: how far through a step, go: how fast 0 to 1, up: off the ground, low: lying down, dull})
	function creature(L_, o = {}) {
		const spots = L_.k === 'leopard'; if (spots) L_ = {...L_, pt: 4, c: L_.c.slice(0, 3)}; // (its own, below)
		const [, body, , , size] = PETS[L_.k], young = Math.exp(-L_.n / 14), s = size * (.6 + .57 * (1 - Math.exp(-L_.n / 42))), sum = L_.c.reduce((n, [, v]) => n + v, 0), much = .95 * (1 - Math.exp(-sum / 40)); // (much: how far its colours have come through, a little with each chapter)
		const base = {eagle: 0x6b4a2c, raven: 0x2c2e3c, dove: 0xeef0f4, peacock: 0x1a5cb0, lizard: 0x7f9a58, leviathan: 0x2f7a86}[L_.k] ?? BEASTS[L_.k][0], fade = c => o.dull ? mix(c, 0x77716a, .55) : c;
		// (its coat: its own colour, and those it's been fed, by how much of each, in a pattern of its own: the shader's COAT;
		// here only how light each part is)
		const own_ = fade(base), cs = [1, .92, 1, .84].map(k => dim(own_, k) | COATED), of = c => [16, 8, 0].map(s => (c >> s & 255) / 255).map(v => v * v), cols = L_.c.map(([k, v, l]) => of(fade(mix(base, shade(k, l), .4 + .6 * (1 - Math.exp(-v / 12)))))), w = L_.c.map(([, v]) => v / sum * much * (spots ? .6 : 1)), fields = L_.c.map(([k]) => 1 + Object.keys(PURE).indexOf(k)); // (each a tint of its own colour first, purer the more of it)
		if (spots) { cols.push(of(fade(PURE.K))); w.push(.4); fields.push(12) }
		if (L_.k === 'eagle') cs[2] = fade(0xe8dcc4) | COATED;
		const lift = (o.up || 0) + (body === 'bird' ? o.low ? -.36 * s : (.12 + .05 * Math.sin((o.t || 0) * 2.2)) * s : 0), coat = {s, lift, sd: L_.sd || 0, pt: L_.pt ?? Math.floor(chance('coat' + (L_.sd || 0)) * COATS.length), w: [0, 1, 2, 3].map(i => w[i] || 0), f: [0, 1, 2, 3].map(i => fields[i] || 0), h: spots ? 1 : .3 + .7 * much, lum: of(own_).reduce((a, b) => a + b) + .01, c: [0, 1, 2, 3].flatMap(i => cols[i] || [0, 0, 0])};
		const g = k => { const n = (L_.t[k] || 0) * ('RV'.includes(k) ? 4 : 1); return n < 2 ? 0 : Math.min(1, .15 + (n - 2) / 10) }, look_ = {cs, g, k: L_.k, flap: o.go || o.up > .02 ? Math.sin((o.t || 0) * 13) : Math.sin((o.t || 0) * 1.6) * .25 - .55, step: Math.sin(o.walk || 0) * (o.go || 0), young, t: o.t || 0, up: o.up > .01, hat: L_.h};
		cyl(0, .012, 0, .3 * s, .3 * s, 0, 0x201a16, PLAIN, 10); // (its shadow)
		at(0, lift, 0, 0, s, () => {
			if (body === 'beast') {
				const p = [...BEASTS[L_.k]]; p[1] *= 1 - .14 * young; p[2] *= 1 - .18 * young; p[4] *= 1 - .3 * young; p[7] *= 1 + .12 * young; p[8] *= 1 + .45 * young; p[11] *= 1 + .2 * young;
				at(0, o.low ? -(p[1] - p[3] * 2.1) : 0, 0, 0, 1, () => beast(L_.k, {p, cs, step: look_.step * .09, more: A => grown(A, look_)}));
			} else if (body === 'bird') bird(L_.k === 'dove' ? WHITE : L_.k === 'eagle' ? 0x6b4a2c : 0x2c2e3c, {cs, hr: 1 + .4 * young, flap: look_.flap, more: A => grown(A, look_)});
			else if (body === 'sea') leviathan(look_, o);
			else lizard(look_);
		});
		const {neck, face, mouth, hr} = look_.A; coat.nk = [neck[2] - .5 * (face[2] - neck[2]), face[2], Math.min(neck[1], mouth[1]) - hr * .6 + lift / s].map(v => v * s);
		return coat;
	}
	// What only the rare ones have
	const RARE = {
		camel(A, q) { ball(0, A.y + A.r * 1.15, -A.l * .1, A.r * .95, q.cs[1], SOFT, A.r * 1.05, A.l * .42, 7); ball(0, A.y + A.r * 1.9, -A.l * .1, A.r * .4, q.cs[3], SOFT, A.r * .4, undefined, 5) },
		unicorn(A) { const [, y, z] = A.head, n = 5; for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n; rod([0, y - A.hr * .3 + t * .3, z + A.hr * .5 + t * .13], [0, y - A.hr * .3 + u * .3, z + A.hr * .5 + u * .13], .026 * (1 - t), i % 2 ? 0xfff4d8 : AU, GOLD, .026 * (1 - u), 6) } },
		behemoth(A, q) { const w = Math.sin(q.t * .8) * .1; rods([[0, A.y + A.r * .4, -A.l * .9], [w * .4, A.y + .06, -A.l - .24], [w, A.y - .06, -A.l - .52], [w * 1.7, A.y - .02, -A.l - .82]], [.15, .13, .1, .05], [q.cs[0], q.cs[1], q.cs[3], q.cs[3]], PLAIN, 0, 6); for (const s of [-1, 1]) rods([[s * A.hr * .55, A.mouth[1] - .02, A.mouth[2] - .08], [s * A.hr * .75, A.mouth[1] + .06, A.mouth[2]]], .022, 0xf0e6cc, PLAIN, 0, 4) },
		peacock(A, q) { // (its train: shut behind it, or, now and then, or when it's pleased, a fan)
			const open = q.up ? 1 : Math.max(0, Math.min(1, Math.sin(q.t * .35) * 3 - 1)), n = 11, [, y, z] = A.rump;
			for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * (.35 + 2.5 * open), l = .5 + .14 * open, up = .1 + .8 * open, P_ = k => [Math.sin(a) * l * k, y + Math.cos(a) * l * k * up + .02 * open, z - l * k * (1.05 - .85 * open) - .001 * i], c = P_(.55), e = P_(1), s = .035 + .012 * open; tri([0, y, z], [c[0] - s, c[1], c[2]], [c[0] + s, c[1], c[2]], ink(i % 2 ? 0x1f8a5a : 0x2a9a6a)); quad([c[0] - s, c[1], c[2]], [c[0] + s, c[1], c[2]], [e[0] + s * 1.3, e[1], e[2]], [e[0] - s * 1.3, e[1], e[2]], ink(i % 2 ? 0x1f8a5a : 0x2a9a6a)); ball(e[0], e[1], e[2] + .004, .05, 0xd0a030, GOLD, .06, .008, 6); ball(e[0], e[1], e[2] + .008, .027, 0x1a3ab0, GOLD, .034, .01, 5) }
			for (const x of [-.02, 0, .02]) { rod([x, A.head[1], A.head[2]], [x * 2, A.head[1] + .09, A.head[2] - .02], .004, 0x1a5cb0, PLAIN, .004, 3); ball(x * 2, A.head[1] + .095, A.head[2] - .02, .013, 0x2aa0c0, GOLD, undefined, undefined, 4) }
		},
	};
	// A lizard: low, its legs out to the sides, its tail swinging
	function lizard(q) {
		const [a, b, c, d] = q.cs, hr = .075 * (1 + .4 * q.young), w = Math.sin(q.t * 1.7) * .06 + q.step * .08, y = .13;
		rods([[0, y, -.3], [0, y + .01, -.12], [0, y + .015, .08], [0, y + .02, .24]], [.05, .1, .11, .06], [a, b, a], PLAIN, 0, 6);
		rods([[0, y, -.27], [w, y - .02, -.5], [-w, y - .05, -.72], [w * 1.4, y - .08, -.95]], [.055, .04, .025, 0], [a, d, c], PLAIN, 0, 5);
		rods([[0, y + .015, .2], [0, y + .05, .32], [0, y + .045, .43], [0, y + .035, .5]], [.055, hr, hr * .8, hr * .35], c, PLAIN, 0, 6);
		for (const s of [-1, 1]) {
			ball(s * hr * .75, y + .05 + hr * .55, .36, .02, 0x1c120a, PLAIN, undefined, undefined, 4);
			for (const z of [.14, -.17]) { const g = q.step * s * (z > 0 ? .07 : -.07); rods([[s * .07, y, z], [s * .19, y + .02, z + g * .5], [s * .22, 0, z + .03 + g]], [.035, .026, .022], b, PLAIN, 0, 4); box(s * .235, 0, z + .05 + g, .07, .015, .07, b) }
		}
		grown({y, l: .28, r: .1, hr, head: [0, y + .05 + hr * .7, .33], face: [0, y + .05, .4], neck: [0, y + .03, .24], rump: [0, y + .03, -.28], mouth: [0, y + .035, .5], feet: [-1, 1].flatMap(s => [.14, -.17].map(z => [s * .235, z + .08 + q.step * s * (z > 0 ? .07 : -.07)]))}, q);
	}
	// Leviathan: its coils in arches along the ground, its neck up, plated, its eyes alight
	function leviathan(q, o) {
		const [a, b, c, d] = q.cs, hr = .085 * (1 + .35 * q.young), up = o.low ? .12 : .42, t = q.t * 1.5 + (o.walk || 0) * .4, C = i => [Math.sin(t + i * .9) * .07 * Math.min(1, i / 2), Math.max(.035, .1 + .13 * Math.cos(i * 1.55 + .3)) * (i > 6 ? .6 : 1), .1 - i * .15], H = [Math.sin(t * .6) * .03, up, .3];
		const ps = [[0, 0, .1].map((v, k) => k === 1 ? .06 : v), ...Array.from({length: 8}, (_, i) => C(i + 1))], w = [.1, .11, .11, .1, .088, .072, .055, .035, 0];
		rods(ps, w, ps.map((_, i) => [a, b, a, c][i % 4]), PLAIN, 0, 6);
		rods([[0, .08, -.02], [0, .1, .13], [H[0] * .5, up * .6, .22], [H[0], up, .27]], [.09, .1, .075, .065], [a, a, b, b], PLAIN, 0, 6);
		rods([[H[0], up, .24], [H[0], up + .02, .33], [H[0], up, .47], [H[0], up - .01, .54]], [.05, hr, hr * .7, .02], c, PLAIN, 0, 6); rods([[H[0], up - .05, .32], [H[0], up - .075, .49]], [hr * .6, .012], dim(c, .7), PLAIN, 0, 4);
		for (const s of [-1, 1]) { ball(H[0] + s * hr * .72, up + hr * .55, .35, .02, 0xffc040, STILL, undefined, undefined, 4); tri([H[0] + s * hr * .7, up + .02, .3], [H[0] + s * (hr + .11), up + .1, .2], [H[0] + s * hr * .6, up - .05, .26], ink(d)) }
		for (const [i, [px, py, pz]] of ps.entries()) if (i && i < 8) for (const s of [-1, 1]) tri([px + s * .02, py + w[i] * .8, pz + .05], [px + s * .02, py + w[i] * .8, pz - .05], [px, py + w[i] + .075, pz - .03], ink(d));
		const e = ps[8]; for (const s of [-1, 1]) tri([ps[7][0], ps[7][1], ps[7][2]], [e[0] + s * .13, e[1] + .04, e[2] - .1], [e[0], e[1], e[2]], ink(d));
		if (o.up > .01) flames([H[0], up - .02, .55], .8, q.t);
		grown({y: .14, l: .26, r: .1, hr, head: [H[0], up + hr * .75, .31], face: [H[0], up, .4], neck: [H[0] * .5, up * .6, .2], rump: ps[7], mouth: [H[0], up - .02, .55], feet: []}, q);
	}
	const flames = ([x, y, z], k, t) => { for (let i = 0; i < 4; i++) { const f = (t * 1.7 + i / 4) % 1, r = (.02 + .05 * f) * k * (1 - f * .5); ball(x + Math.sin(i * 9 + t * 5) * .03 * f, y + .07 * f * f, z + .3 * f * k, r, [0xfff0a0, 0xffb030, 0xff6a1c, 0xd8401c][f * 4 | 0], STILL, undefined, undefined, 4) } };
	// What its food's animals have given it, each as big as there's been of them. A: where its parts are
	function grown(A, q) {
		q.A = A;
		RARE[q.k]?.(A, q);
		if (GOODS[q.hat]) at(A.head[0], A.head[1] + A.hr * .3, A.head[2] - A.hr * .1, 0, A.hr * 1.15, GOODS[q.hat][3], -.1);
		const {g, cs, k} = q, [, b, c, d] = cs, {hr, l, r, y} = A, [, hy, hz] = A.head, horned = ['O', 'G', 'D'].filter(x => g(x) && !({ox: 'O', goat: 'G', deer: 'D'}[k] === x)).sort((x, z) => g(z) - g(x))[0], bone = 0xd8c8a4, line_ = (ps, w, c, n = 4) => rods(ps, w, c, PLAIN, 0, n);
		for (const s of [-1, 1]) {
			const h = horned && g(horned), big = (.35 + .85 * h) * Math.min(1, hr / .11), at_ = ps => ps.map(([x, y, z]) => [s * (hr * .45 + x * big), hy + y * big - hr * .12, hz + z * big]);
			if (horned === 'O') line_(at_([[0, 0, 0], [.13, .03, 0], [.17, .17, .03]]), [.022 + .02 * h, .018 + .016 * h, 0], bone);
			if (horned === 'G') line_(at_(Array.from({length: 6}, (_, i) => { const t = 1.9 - i * 1.05, w = .1 - i * .008; return [.01 + i * .014, w * Math.sin(t) - .03, w * Math.cos(t) - .03] })), .02 + .022 * h, 0x8a7350);
			if (horned === 'D') { const ps = [[[0, 0, 0], [.05, .14, -.05], [.12, .28, -.05], [.09, .4, .02]], [[.04, .1, -.03], [.04, .18, .06]], [[.1, .24, -.06], [.11, .32, .05]], [[.12, .29, -.04], [.18, .37, -.06]]]; ps.slice(0, h > .6 ? 4 : h > .3 ? 3 : 2).forEach((p, i) => line_(at_(p), i ? .01 : .015, 0x7a5636, 3)) }
			// Long ears, up; feelers, with a bead at the end
			if (g('A') && k !== 'donkey') { const e = .1 + .2 * g('A'); line_([[s * hr * .5, hy - hr * .2, hz - .02], [s * (hr * .6 + e * .25), hy + e * .55, hz - .03], [s * (hr * .6 + e * .35), hy + e, hz - .02]], [.016, .03, 0], c, 3) }
			if (g('I')) { const e = .1 + .16 * g('I'), w = Math.sin(q.t * 3 + s) * .015, tip = [s * (hr * .3 + e * .5) + w, hy + e, hz + hr + e * .5]; line_([[s * hr * .3, hy - hr * .2, hz + hr * .4], [s * hr * .5, hy + e * .7, hz + hr * .6 + e * .1], tip], .007, 0x2c241e, 3); ball(...tip, .014 + .01 * g('I'), d, PLAIN, undefined, undefined, 4) }
			// Wings: feathers from the shoulder out, flapping
			if (g('B')) {
				const e = g('B'), span = (.22 + .5 * e) * (l / .3) ** .5, up = .55 + q.flap * .5, x0 = s * r * .6, y0 = y + r * .7, z0 = l * .45, n = 6;
				for (let i = 0; i < n; i++) { const t = i / (n - 1), w = span * (1 - .45 * t), ex = x0 + s * w * Math.cos(up * (1 - .4 * t)), ey = y0 + w * Math.sin(up * (1 - .4 * t)), ez = z0 - .06 - t * (.3 + .2 * e) * l / .3 * .8, zr = z0 - t * l * .55; quad([x0, y0, zr + .03], [ex, ey, ez + .05], [ex - s * .03, ey - .01, ez - .03], [x0, y0 - .005, zr - .05], ink(i % 2 ? dim(b, .78) : b)) }
			}
			// Fins at its cheeks
			if (g('F')) { const e = .06 + .12 * g('F'), [, fy, fz] = A.face; tri([s * hr * .8, fy + .03, fz - .1], [s * (hr * .8 + e), fy + e * .7, fz - .16 - e * .5], [s * hr * .8, fy - .04, fz - .12], ink(d, GOLD)) }
		}
		// A bear's: claws, round ears, shaggy shoulders. Leviathan's: plates down its sides, and sparks from its mouth (Job 41)
		if (g('R') && k !== 'bear') {
			const e = g('R'); for (const [fx, fz] of A.feet) for (const i of [-1, 0, 1]) tri([fx + i * .025 - .01, .05, fz], [fx + i * .025 + .01, .05, fz], [fx + i * .03, .005, fz + .05 + .06 * e], ink(0xf0e6cc));
			for (const s of [-1, 1]) { if (k !== 'lion') ball(s * hr * .75, hy - hr * .05, hz - .02, hr * (.3 + .25 * e), b, SOFT, undefined, hr * .2, 5); for (let i = 0; i < 4; i++) tri([s * r * .3, y + r * (1 + .1 * e), l * (.75 - i * .2)], [s * r * .5, y + r * .7, l * (.5 - i * .2)], [s * r * (1.15 + .5 * e), y + r * (.5 - .5 * e) , l * (.45 - i * .22)], ink(dim(i % 2 ? cs[0] : b, .75), SOFT)) }
		}
		if (g('V') && k !== 'leviathan') {
			const e = g('V'); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = l * (.65 - i * .33), w = r * (1.08 + .1 * e); quad([s * w * .45, y + r * .95, z + .05], [s * w, y + r * .25, z + .06], [s * w * 1.04, y - r * .15, z - .02 - .05 * e], [s * w * .5, y + r * .98, z - .07], ink(i % 2 ? d : dim(d, .75), GOLD)) }
			if (Math.sin(q.t * .9) > .75 - e || q.up) flames(A.mouth, .5 + .5 * e, q.t);
		}
		if (g('S') && !['lamb', 'ram'].includes(k)) { const e = g('S'), w = mix(0xf4ede0, b, .3); for (const u of [-.65, -.05, .55]) ball(0, y + r * .3, u * l, r * (.75 + .5 * e), w, SOFT, r * (.7 + .5 * e), l * .4, 6); ball(0, A.neck[1], A.neck[2], r * (.5 + .35 * e), w, SOFT, undefined, undefined, 5) }
		if (g('C')) { const e = g('C'); ball(0, y + r * (.75 + .3 * e), -l * .1, r * (.45 + .4 * e), b, SOFT, r * (.35 + .75 * e), l * (.25 + .15 * e), 6) }
		if (g('L') && k !== 'lion') { const e = g('L'), [, fy, fz] = A.face, p = i => { const t = i * Math.PI / 8, w = hr * (i % 2 ? 1.25 + .4 * e : 1.5 + .9 * e); return [w * Math.sin(t), fy + w * Math.cos(t), fz - hr * 1.6 - (i % 2 ? 0 : .04)] }; for (let i = 0; i < 16; i++) tri([0, fy, fz - hr * .7], p(i), p(i + 1), ink(i & 2 ? dim(d, .6) : mix(d, 0x7f4a1e, .5), SOFT)) }
		// Spines down its back, and a barb at the tail; a fin like a sail
		const back = t => [0, y + r * .95, l * (.6 - 1.45 * t)];
		if (g('N')) { const e = .05 + .13 * g('N'); for (let i = 0; i < 6; i++) { const [, by, bz] = back(i / 5), h = e * (1 - Math.abs(i - 2) * .14); for (const s of [-1, 1]) tri([s * .022, by - .02, bz + .045], [0, by + h, bz - .03], [s * .022, by - .02, bz - .045], ink(d)); tri([-.022, by - .02, bz + .045], [.022, by - .02, bz + .045], [0, by + h, bz - .03], ink(d)) } }
		if (g('F')) { const e = .08 + .2 * g('F'), n = 5; for (let i = 0; i < n; i++) { const h = j => e * Math.sin((j + .6) / (n + .8) * Math.PI), [, y1, z1] = back(i / n), [, y2, z2] = back((i + 1) / n); quad([0, y1 - .03, z1], [0, y1 + h(i), z1 - .05], [0, y2 + h(i + 1), z2 - .05], [0, y2 - .03, z2], ink(i % 2 ? d : c, GOLD)) } }
		if (g('H') && k !== 'horse') { const e = .15 + .3 * g('H'), [, ty, tz] = A.rump, w = Math.sin(q.t * 1.6) * .04; line_([[0, ty, tz], [w * .5, ty + .02, tz - .08], [w, ty - e * .4, tz - .13 - e * .1], [w * 1.6, ty - e, tz - .1 - e * .2]], [.025, .045 + .02 * g('H'), .05 + .02 * g('H'), 0], d) }
	}
	function eggShape(p, t, shake) {
		const w = WINGS.length && NESTS.findIndex(n => n.includes(p.k)), rare = {camel: 0xd8a868, leopard: 0xe0a83a, peacock: 0x1f7a9a, unicorn: 0xf4eefa, behemoth: 0x707a80}[p.k], c = rare ?? EGGC[w] ?? EGGC[0], big = p.k === 'behemoth' ? 1.35 : 1;
		cyl(0, 0, 0, .3, .36, .1, 0x8a6a3c, PLANK, 9, true); ball(0, .07, 0, .3, 0x9a7a48, SOFT, .05, .3, 9); ring_(.07, .37, 0x7a5c30, PLANK, .05);
		at(0, .1, 0, t * .1, big, () => { if (rare) for (let i = 0; i < 14; i++) { const a = i * 2.4, y = .06 + i * .022, r = Math.sqrt(Math.max(0, 1 - ((y - .15) / .27) ** 2)) * .153; ball(r * Math.cos(a), y, r * Math.sin(a), .022, p.k === 'leopard' ? 0x3a2414 : i % 2 ? AU : 0xffffff, GOLD, undefined, undefined, 5) } const R = [[0, .07], [.05, .125], [.13, .155], [.22, .145], [.31, .105], [.375, .055], [.4, 0]]; R.slice(1).forEach(([y, r], i) => cyl(0, R[i][0], 0, R[i][1], r, y - R[i][0], i === 2 || i === 4 ? rare ? AU : dim(c, .72) : c, rare ? GOLD : PLAIN, 11, true)) }, 0, Math.sin(t * 17) * shake);
	}

	// ---- With you: the one that comes along (in the hall: the others too, and an egg). beings: [{p, look, x, z, ry, egg, rest, hot}] ----
	let beings = [], pva, pb;
	const SPOTS = [-67.5, -112.5, -22.5, -157.5, 22.5, 157.5, 67.5, 112.5, -45, -135, 180, 0].map((a, i) => [Math.cos(a * Math.PI / 180) * (i < 8 ? 3.75 : 2.7), Math.sin(a * Math.PI / 180) * (i < 8 ? 3.75 : 2.7)]); // (each its own, by its number)
	// (an egg: where you put it, p.nest; else its spot in the hall)
	const nestOf = p => { const [x, z] = SPOTS[(p.id.slice(1) - 1) % SPOTS.length]; return p.nest && exists(p.nest.at) ? p.nest : {at: 'hall', x, z, r: Math.atan2(-x, 5 - z)} };
	// (as friends are sent it: an animal whose egg looks the same, not which one's in it)
	const shellOf = k => { const w = NESTS.findIndex(n => n.includes(k)); return w < 0 ? k : NESTS[w].find(x => NESTS.findIndex(n => n.includes(x)) === w) };
	const eggHot = h => ({name: 'An egg', sub: clock() >= h ? 'It’s cracking!' : h - clock() < 24 * HOUR ? 'Something’s moving in it' : 'Warm, and quiet'}), cosy = o => { o.joy = performance.now() + 1500; wake() };
	const forward = (a, d) => [x + Math.sin(yaw + a) * d, z - Math.cos(yaw + a) * d];
	function gather(P, stay) {
		const was = stay ? beings : [], hall = P.key === 'hall', now = performance.now(); beings = [];
		const add = (o, hot) => { o.hot = {x: o.x, y: .5, z: o.z, r: .5, far: 6, pet: 1, raw: !!o.p.name, ...hot}; P.hots.push(o.hot); beings.push(o); return o };
		// (where it is in the room: where it was, beside you, or a spot of its own)
		const put = (p, mode) => {
			const w = was.find(b => b.p.id === p.id), i = beings.filter(b => b.mode === 'you').length, a = chance(p.id + P.key + p.k) * 6.3;
			const [px, pz] = w ? [w.x, w.z] : mode === 'you' ? forward(.5 + i * .5, 2.3) : hall ? SPOTS[(p.id.slice(1) - 1) % SPOTS.length] : [Math.cos(a) * 2.4, Math.sin(a) * 2.4];
			return {p, mode: w?.mode === 'roam' && mode === 'sleep' ? 'roam' : mode, x: px, z: pz, hx: w?.hx ?? px, hz: w?.hz ?? pz, ry: w?.ry ?? (mode === 'you' ? yaw : Math.atan2(-px, (hall ? 5 : 0) - pz)), gx: px, gz: pz, next: now + 1500 + Math.random() * 4000, walk: 0, joy: w?.joy, say: w?.say};
		};
		if (guest) { // (theirs, about their palace as they are when they're not with them)
			for (const d of theirPets()) {
				if (d.died || d.at !== P.key) continue;
				const o = add({...put(d, d.mode === 'you' ? 'roam' : d.mode), look: theirPet(d), how: d}, {name: d.nm || PETS[d.k][0], raw: !!d.nm, sub: mood(d), verb: 'Pet it', act: () => { if (o.mode === 'sleep') o.mode = 'roam'; o.joy = performance.now() + 2200; bubble(o, i18n.tr(PETS[d.k][3]) + '!') }, alt: ['Feed it', () => feedTheirs(o, d)]});
				nudge(o);
			}
			for (const d of (Array.isArray(guest.d.eggs) ? guest.d.eggs : []).slice(0, 12)) {
				if (d?.at !== P.key || !Object.hasOwn(PETS, d.k) || ![d.x, d.z].every(v => Math.abs(v) < 60)) continue;
				const o = add({p: {id: String(d.id), k: d.k}, egg: true, ready: Date.now() >= d.h, x: +d.x, z: +d.z, ry: +d.r || 0}, {...eggHot(num_(d.h)), verb: 'Keep it warm', act: () => cosy(o)});
			}
			return;
		}
		if (demo && !lab) return;
		for (const p of pets()) try { // (one that can't be shown: the others, and the room, without it)
			if (!p.born) {
				const nest = nestOf(p); if (nest.at !== P.key || carry?.key === 'egg ' + p.id) continue;
				const {x: px, z: pz} = nest, ready = clock() >= p.hatch, o = add({p, egg: true, ready, x: px, z: pz, ry: nest.r}, {...eggHot(p.hatch), verb: ready ? 'See what it is' : 'Keep it warm', act: () => ready || clock() >= p.hatch ? hatch(p) : cosy(o), alt: ['Move it', () => pickUp('egg ' + p.id)], ...(!ready && !lab && {more: ['Give it to a friend', () => giveAway(petGift(p))]})});
				continue;
			}
			if (died(p)) continue;
			const [at_, mode] = haunt(p); if (at_ !== 'you' && at_ !== P.key) continue;
			const o = add(put(p, mode), {name: p.name || PETS[p.k][0], verb: p.name ? 'Pet it' : 'Name it', act: () => p.name ? petIt(p.id) : nameIt(p), alt: ['Feed it', () => openPet(p.id)]});
			nudge(o); refresh(o);
		} catch (e) { console.error('A pet:', p.id, e) }
	}
	// ---- What it's like: each has a temper of its own, and is about the palace as it likes: with you, in the hall, in the rooms
	// of the books it's been fed, or where you feed it; which, by the time of day; asleep at night (some, by day). Every 3
	// hours it may be somewhere else. Called, it's with you for an hour; the day it hatches, too; starving, it lies in the hall ----
	const chance = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
	// [how much it likes to be with you, in the hall, in the rooms it knows; how near it comes; how restless it is; how much it talks]
	const TEMPERS = [[5, 1, 2, 1.5, 1, 1.2], [2, 1, 6, 2.4, 1.7, 1], [2, 5, 1.5, 2, .5, .8], [.8, 1, 5, 3.6, 1.2, .5], [3, 1.5, 3, 1.8, 2.2, 2]], BYDAY = ['lion', 'raven', 'leviathan', 'lizard']; // (those asleep by day)
	const seedOf = p => p.sd ?? +chance(p.id + p.k + p.born).toFixed(4), temper = p => TEMPERS[seedOf(p) * TEMPERS.length | 0], most_ = (o, n) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, n);
	const likes = p => p.lk || [most_(tally(p.id).b, 6), most_(p.rooms, 4)]; // ([[the books it's been fed most, how many]], [[where, how many]])
	function haunt(p, t = clock(), h_ = p.lk ? p : how(p)) {
		if (lab && !lab.free && !p.lk || t - (p.on || 0) < HOUR || t - p.born < DAY) return ['you', 'you'];
		if (h_.weak) return ['hall', 'sleep'];
		const l = new Date(t - (p.tz ?? new Date(t).getTimezoneOffset()) * 6e4), h = l.getUTCHours(), sd = seedOf(p), slot = `${sd} ${l.toISOString().slice(0, 10)} ${h / 3 | 0}`, [you, hall, out] = temper(p);
		const ok = ([k]) => exists(k) && !/^my:|^mine$/.test(k) && (!ROOMS[k] || has(k)), [ate, fedAt] = likes(p).map(xs => xs.filter(ok)), sum = xs => xs.reduce((n, x) => n + x[1], 0) || 1;
		if ((BYDAY.includes(p.k) ? h >= 9 && h < 17 : h >= 21 || h < 5) && chance('z' + slot) > .12) return [out > hall && ate[0] ? ate[0][0] : 'hall', 'sleep'];
		// (in the morning, where it's fed; by day, among its books; in the evening, with you, or by the others in the hall)
		const am = h >= 5 && h < 10, pm = h >= 17, xs = [['you', you * (pm ? 1.8 : 1) * (h_.hungry ? 1.5 : 1) * (h_.shy ? .25 : 1)], ['hall', hall * (pm ? 1.6 : 1)], ...ate.map(([k, n]) => [k, out * (am || pm ? .6 : 1.3) * n / sum(ate)]), ...fedAt.map(([k, n]) => [k, out * (am ? 1.4 : .4) * n / sum(fedAt)])];
		let r = chance(slot) * xs.reduce((n, x) => n + x[1], 0); const at_ = (xs.find(x => (r -= x[1]) <= 0) || xs[0])[0];
		return [at_, at_ === 'you' ? 'you' : 'roam'];
	}
	const roomName = k => k === 'hall' ? 'The great hall' : k === 'mine' ? 'Your own wing' : catOf(k) ? catOf(k).name : /^w\d$/.test(k) ? WINGS[k[1]][0] : bookName(k);
	// A friend's pets as they are now, though they've been away: what's been fed them since (by you, or others) counted
	function theirPets() {
		return (Array.isArray(guest?.d.pets) ? guest.d.pets : []).slice(0, 12).filter(d => theirPet(d) && /^e\d{1,2}$/.test(d.id)).map(d => {
			const [f0, fts, cap, day, ate] = (Array.isArray(d.fl) ? d.fl : [0, 0, 3, 2]).map(num_), life = PETS[d.k][5] * DAY, now = Date.now(), nm = String(d.nm || '').slice(0, 24); let f = f0, at_ = fts, last = Math.max(ate || 0, fts ? 0 : now) || fts, gone = false;
			for (const [, ts] of (guest.d.fed || []).filter(x => x[0] === d.id && x[1] > at_).sort((a, b) => a[1] - b[1])) { if (ts - last > life) break; f = Math.min(cap, Math.max(0, f - (ts - at_) / DAY * day) + 1); at_ = last = ts }
			gone = now - last > life; f -= (now - at_) / DAY * day;
			const x = {...d, nm, p: 0, name: nm, tz: num_(guest.d.tz), sd: Math.max(0, Math.min(.9999, num_(d.sd))), lk: [0, 1].map(i => (Array.isArray(d.lk?.[i]) ? d.lk[i] : []).slice(0, 6).filter(x => typeof x?.[0] === 'string' && !isShut(x[0])).map(x => [x[0], num(x[1])])), born: num_(d.born), on: 0, died: gone, hungry: f <= 0, full: f > cap - .6, weak: now - last > life * .6, shy: false};
			const [r, mode] = haunt(x, now); return Object.assign(x, {at: r === 'you' ? 'hall' : r, mode});
		});
	}
	const with_ = id => beings.find(b => !b.egg && (!id || b.p.id === id));
	const refresh = o => { if (guest) return; o.p = pets().find(p => p.id === o.p.id) || o.p; o.look = lookOf(o.p); o.how = how(o.p); o.hot.sub = moodOf(o); if (target === o.hot) target = null; wake() };
	const moodOf = (o, h = o.how) => o.mode === 'sleep' && !h.hungry && !h.weak ? 'Asleep' : mood(h);
	const joy = (ms, id) => { const o = with_(id); if (o) { refresh(o); o.joy = performance.now() + ms } };
	function petIt(id) { const o = with_(id), {p} = o; if (o.mode === 'sleep') { o.mode = 'roam'; o.next = performance.now() + 4000 } const more = clock() - (p.last || 0) > HOUR; setPet(p.id, {petted: clock(), ...(more && {pets: (p.pets || 0) + 1, last: clock()})}); joy(2200, id); speak(p); navigator.vibrate?.(15) }
	function bring(p) { setPet(p.id, {on: clock()}); enter(place_.key, null, true); toast(`${p.name || i18n.tr(PETS[p.k][0])} comes with you`) }
	// Those that have died since you were last told; those that soon will
	function mourn(only) { // (only: those starving)
		if (guest || demo || lab) return;
		const gone = pets().filter(p => died(p) && !L.mourned?.includes(p.id)), nm = p => p.name || i18n.tr(PETS[p.k][0]);
		if (gone.length && !only) { L.mourned = [...(L.mourned || []), ...gone.map(p => p.id)]; saveL(); return `${gone.map(nm).join(', ')} went unfed too long, and died. There’s a stone in the great hall` }
		const w = pets().find(p => p.born && !died(p) && how(p).weak); if (w) return `${nm(w)} is starving: feed it soon`;
	}
	// A friend's: a chapter of yours to it, gone from your own. Their app gives it to it (fedBy), and it changes as theirs would
	function feedTheirs(o, d) {
		document.exitPointerLock?.();
		const s = sheet(raw(o.hot.name), '<div class="petb"></div>', {peek: true}), body = s.querySelector('.petb'), g = guest; let busy_ = false;
		const now = () => theirPets().find(x => x.id === d.id);
		const draw = () => {
			const fs = food(); body.innerHTML = chapterList(fs);
			body.querySelectorAll('[data-f]').forEach(b => b.onclick = async () => {
				const x = fs.find(x => `${x.b} ${x.c} ${x.ts}` === b.dataset.f); if (busy_) return; if (!now()?.hungry) return toast('It isn’t hungry'); busy_ = true;
				try {
					const spoke = (await social.chapter(x.b, x.c).catch(() => null))?.recordings?.some(r => r.mine); // (you've recorded some of it: it'll say that, in your voice)
					if (g.code !== 'pretend') await social.send('note', {code: g.code, room: 'pet', text: `${x.ts} ${o.p.id} ${x.b} ${x.c} ${x.h || '-'} ${x.e || 0}${early(x.ts)}${spoke ? 'v' : ''}`});
					(PS().meals ||= {})[`${x.ts} @ ${x.b} ${x.c} ${x.h || '-'} ${x.e || 0}`] = 1; savePets(); if (guest !== g) return; (g.d.fed ||= []).push([d.id, Date.now()]);
					const p = g.d.pets.find(p => p.id === d.id); eatTheirs(p, x); o.look = theirPet(p); o.how = now(); o.hot.sub = mood(o.how); if (o.mode === 'sleep') o.mode = 'roam';
					o.joy = performance.now() + 2200; bubble(o, i18n.tr(PETS[o.look.k][3]) + '!'); if (s.isConnected) draw();
				} catch (e) { toast(e.offline ? 'It needs a connection' : e.message) } finally { busy_ = false }
			});
		};
		draw();
	}
	const eatTheirs = (p, x) => { const l = theirPet(p); if (!l) return; const t = {n: l.n, c: Object.fromEntries(l.c), s: Object.fromEntries(l.c.map(([k, v, x]) => [k, v * x])), e: 0, t: l.t, fed: []}; eat(t, x); Object.assign(p, lookOf(p, t)) };
	// What friends have fed yours (ns: from the server): each once, counted as fed then; not after it had died. You aren't told
	function fedBy(ns) {
		let any = false; const M = S.meals ||= {}, had = new Set(Object.keys(M).map(k => k.split(' ')[6]).filter(Boolean));
		for (const x of ns.filter(x => x.room === 'pet' && !x.mine && !had.has(x.id)).sort((a, b) => a.ts - b.ts)) {
			const [read_, id, b, c, h, e] = x.text.split(' '), p = pets().find(p => p.id === id); if (!p?.born || !ROOMS[b] || !/^[a-z-]+$/.test(h)) continue;
			if (x.ts - Math.max(p.born, p.ate || 0, tally(id).last || 0) > PETS[p.k][5] * DAY) continue;
			const {f, cap} = how(p); M[`${x.ts} ${id} ${b} ${+c} ${[...h].filter(k => TINTS[k]).join('') || '-'} ${/^[bpr]/.test(e) ? e[0] : 0}${/[+=-]/.exec(e)?.[0] || early(+read_)} ${x.id}${e.endsWith('v') ? ' ' + encodeURIComponent(x.name) : ''}`] = 1;
			setPet(id, {f: Math.min(cap, Math.max(0, f) + 1), fts: clock(), ate: Math.max(p.ate || 0, x.ts)}); any = true;
		}
		return any;
	}
	const num_ = v => +v || 0, chapterList = fs => fs.map(x => `<button class="saved-item" data-f="${x.b} ${x.c} ${x.ts}"><b translate="no">${esc(bookName(x.b))} ${x.c}</b></button>`).join('') || '<p class="legend">You haven’t finished a chapter in the last 12 hours.</p>';
	function hatch(p) {
		setPet(p.id, {nest: undefined, born: clock(), fts: clock(), f: .8, petted: clock(), on: clock()});
		if (lab) lab.t = blankTally(); enter(place_.key, null, true); joy(4000, p.id); nameIt({...p, born: 1});
		if (lay()) toast('There’s another egg');
	}
	function nameIt(p) {
		document.exitPointerLock?.();
		const s = sheet(p.name ? 'Its name' : `It’s a${/^([aeio]|u(?!ni))/i.test(PETS[p.k][0]) ? 'n' : ''} ${i18n.tr(PETS[p.k][0]).toLowerCase()}!`, `<p class="legend">${p.name ? '' : 'What will you call it?'}</p><div class="row"><input type="text" id="pn" maxlength="24" value="${esc(p.name || '')}" placeholder="Its name"><button class="btn">Name it</button></div>`, {peek: true});
		const i = s.querySelector('#pn'), ok = () => { const n = i.value.replace(/\s+/g, ' ').trim(); if (!n) return i.focus(); setPet(p.id, {name: n}); s.close(); enter(place_.key, null, true); joy(2000, p.id) };
		s.querySelector('.btn').onclick = ok; i.onkeydown = e => { if (e.key === 'Enter') ok(); e.stopPropagation() }; i.focus();
	}
	// Kept in the room: out of its walls, and what stands in it
	function nudge(o, r = .35) {
		for (const [a, b, q] of place_.solids) { const dx = o.x - a, dz = o.z - b, d = Math.hypot(dx, dz) || .001; if (d < q + r) { o.x = a + dx / d * (q + r); o.z = b + dz / d * (q + r) } }
		for (const w of place_.walls) { const d = (o.x - w.cx) * w.nx + (o.z - w.cz) * w.nz; if (d < .7) { o.x += w.nx * (.7 - d); o.z += w.nz * (.7 - d) } }
	}
	let checked = 0;
	// A toy sent rolling (dx, dz: which way)
	const kick = (y, dx, dz, v) => { const l = Math.hypot(dx, dz) || 1; y.vx = dx / l * v; y.vz = dz / l * v; stir = performance.now() + 200; wake() };
	// Pets at play: over to a toy now and then, and at it once there
	function play(o, t) {
		const y = place_.toys[Math.random() * place_.toys.length | 0], a = Math.random() * 6.3, d = y.kind === 'r' ? 0 : y.kind === 'l' ? .1 : .5;
		o.toy = y; o.gx = y.x + Math.cos(a) * d; o.gz = y.z + Math.sin(a) * d; o.next = t + 9000;
	}
	function toys(t, dt) {
		for (const y of place_.toys) {
			const v = Math.hypot(y.vx, y.vz);
			if (v > .05) { y.x += y.vx * dt; y.z += y.vz * dt; const px = y.x, pz = y.z; nudge(y, .18); const bx = y.x - px, bz = y.z - pz, b = Math.hypot(bx, bz); if (b > 1e-4) { const k = 2 * (y.vx * bx + y.vz * bz) / b / b; if (k < 0) { y.vx -= k * bx; y.vz -= k * bz; y.vx *= .7; y.vz *= .7 } } const f = Math.exp(-dt * .9); y.vx *= f; y.vz *= f; y.ry = Math.atan2(y.vx, y.vz); y.roll += v * dt / .16; y.hot.x = y.x; y.hot.z = y.z; stir = t + 200 }
			else y.vx = y.vz = 0;
			if (y.kind === 'r' && Math.hypot(y.x - x, y.z - z) < .5) kick(y, y.x - x, y.z - z, 2 + Math.hypot(vx, vz) * .6); // (you walk into it)
		}
		for (const o of beings) if (o.toy && !o.egg) {
			const y = o.toy, d = Math.hypot(y.x - o.x, y.z - o.z); if (!place_.toys.includes(y) || t > o.next + 6000) { o.toy = null; continue }
			if (y.kind === 'r') { o.gx = y.x; o.gz = y.z } if (d > (y.kind === 'r' ? .42 : 1.1) && !(Math.hypot(o.gx - o.x, o.gz - o.z) < .15)) continue;
			if (y.kind === 'r') kick(y, y.x - o.x + (Math.random() - .5) * .3, y.z - o.z + (Math.random() - .5) * .3, 2.2 + Math.random() * 1.6); else o.joy = t + (y.kind === 'j' ? 2600 : 900);
			if (!guest && !o.egg && clock() - (o.p.petted || 0) > HOUR) { setPet(o.p.id, {petted: clock()}); refresh(o) } // (good company, for a while)
			if (y.kind !== 'r' || Math.random() < .3) { o.toy = null; o.next = t + 5000 + Math.random() * 8000 } else o.next = t + 3000;
		}
	}
	function live(t, dt) {
		if (!guest && t > checked) { checked = t + 5000; if (beings.some(o => !o.egg && died(o.p))) { if (!lab) toast(mourn()); return enter(place_.key, null, true) } for (const o of beings) if (!o.egg && o.hot.sub !== moodOf(o, how(o.p))) refresh(o) }
		for (const o of beings) {
			o.up = o.joy > t ? Math.abs(Math.sin(t / 95)) * .16 : 0; o.go = 0; if (o.joy > t || o.say?.till > t) stir = t + 200;
			if (o.egg && !guest && !o.ready && clock() >= o.p.hatch) { o.ready = true; Object.assign(o.hot, {sub: 'It’s cracking!', verb: 'See what it is'}); if (target === o.hot) target = null; wake() }
			if (o.egg || o.mode === 'sleep') continue;
			const h = o.how, d = Math.hypot(o.x - x, o.z - z), fast = Math.hypot(vx, vz), [, , , near, busy, ] = temper(o.p), you = o.mode === 'you', far = near + (h?.shy ? 3 : 1.4);
			if (h?.weak) continue;
			if (you && (d > 13 || !isFinite(d))) { [o.x, o.z] = forward(2.6, 1.8); nudge(o) }
			if (you && !(o.toy && d < 7) && (d > far || fast > 1 && d > far - .8)) { [o.gx, o.gz] = forward(.6, near + (h?.shy ? 2 : .4)); o.next = t + 3000 }
			else if (t > o.next && !still.matches && !o.say && place_.toys.length && !o.toy && Math.random() < .55) play(o, t);
			else if (t > o.next && !still.matches && !o.say && !o.toy) { // (about it, or where it likes to be; the friendlier, the oftener over to you)
				const a = Math.random() * 6.3, to = !you && d < 7 && !h?.shy && Math.random() < .9 / near; [o.gx, o.gz] = to ? forward(Math.random() - .5, near) : [(you ? o.x : o.hx) + Math.cos(a) * 1.6, (you ? o.z : o.hz) + Math.sin(a) * 1.6];
				if (!to && Math.hypot(o.gx - x, o.gz - z) < 1.3) { o.gx = o.x; o.gz = o.z } o.next = t + (4000 + Math.random() * 11000) / busy;
			}
			// (near you and standing: its side a little to you, its head turned to look; now and then it shifts, to more or less, or the other side)
			const side_ = () => (Math.random() < .5 ? -1 : 1) * (.4 + Math.random() * .55), you_ = Math.atan2(x - o.x, z - o.z);
			if (t > (o.shift ||= t + 3000) && !still.matches) { o.shift = t + (3500 + Math.random() * 7000) / Math.sqrt(busy); o.lean = Math.random() < .35 ? side_() : Math.sign(o.lean || 1) * (.4 + Math.random() * .55); o.away = Math.random() < .2 ? (Math.random() - .5) * 1.2 : 0 }
			const dx = o.gx - o.x, dz = o.gz - o.z, g = Math.hypot(dx, dz), to = g > .12 ? Math.atan2(dx, dz) : d < 6 ? you_ + (o.lean ||= side_()) : o.ry, a = Math.atan2(Math.sin(to - o.ry), Math.cos(to - o.ry));
			o.ry += a * Math.min(1, dt * (g > .12 ? 9 : 2.2));
			const see_ = g > .12 || d > 6 ? 0 : Math.max(-.85, Math.min(.85, .9 * Math.atan2(Math.sin(you_ - o.ry), Math.cos(you_ - o.ry)) + (o.away || 0))), n_ = see_ - (o.neck || 0);
			o.neck = (o.neck || 0) + n_ * Math.min(1, dt * 4); if (Math.abs(n_) > .03) stir = t + 200;
			if (g > .12) {
				const v = Math.min(you && d > far ? 7 : .7 + .35 * busy, g * 2.5 + .3), px = o.x, pz = o.z; o.x += dx / g * v * dt; o.z += dz / g * v * dt; nudge(o);
				if (Math.hypot(o.x - px, o.z - pz) < v * dt * .3) { o.gx = o.x; o.gz = o.z } // (something's in the way)
				o.go = Math.min(1, v / 1.5); o.walk += v * dt * 7; stir = t + 200;
			} else if (Math.abs(a) > .05) { stir = t + 200; if (PETS[o.look.k][1] !== 'bird') { o.go = Math.min(.45, Math.abs(a)); o.walk += dt * 6 } } // (it steps round)
			o.hot.x = o.x; o.hot.z = o.z;
			if (!guest && o.p.name && d < 7 && !document.querySelector('.sheet-bg') && t > (o.chat ||= t + 20000)) { o.chat = t + (90 - 70 * talk(o.p)) * (600 + Math.random() * 800) / temper(o.p)[5]; if (!o.say) speak(o.p) }
		}
	}
	// The notes that rise from what's playing: a quaver, coloured by how high it is
	const NOTES = [0xff5a6e, 0xff9a3c, 0xffd84a, 0x7ad85a, 0x4ac8e8, 0x6a8aff, 0xc87aff];
	function quaver(c) { ball(0, 0, 0, .3, c, GLOW, .22, .07, 7); box(.26, .05, 0, .06, .95, .06, c, GLOW); cut([[.23, 1], [.62, .62], [.56, .42], [.23, .72]], -.03, .06, c, GLOW) }
	function drawPets(t, u, notes_ = []) {
		N = 0; T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; const s = still.matches ? 1 : t / 1000, y = place_.key === 'hall' ? .05 : 0, parts = beings.map(o => {
			const from = N / 4; let coat = null;
			at(0, y, 0, 0, 1, () => {
				if (o.egg) return eggShape(o.p, s, o.joy > t ? .16 : o.ready ? .09 : Math.sin(s * .7) > .96 ? .07 : 0);
				coat = creature(o.look, {t: s, walk: o.walk, go: o.go, up: o.up, low: o.mode === 'sleep' && !(o.joy > t) || o.how?.weak, dull: o.how?.weak});
				if (o.joy > t) for (const [i, a] of [[0, -.2], [1, .15], [2, 0]]) { const f = (t / 900 + i / 3) % 1; at(a, .75 + f * .55, 0, 0, .16 * Math.sin(f * Math.PI), () => heart(0xff4d6e)) }
			});
			return [o, from, N / 4 - from, coat];
		});
		for (const o of place_.toys) { const from = N / 4, r = o.kind === 'r' ? GOODS[o.o.good][2] * .5 : 0; at(0, y + r, 0, 0, 1, () => at(0, -r * Math.cos(o.roll), -r * Math.sin(o.roll), 0, 1, GOODS[o.o.good][3], o.roll)); parts.push([o, from, N / 4 - from, null]) }
		if (place_.insts.length) { // (instruments: swelling on each beat as they play)
			const b = still.matches ? null : music.beat(), k = b == null ? 1 : 1 + .07 * Math.exp(-b * 4.5) * Math.min(1, b * 16), from = N / 4;
			for (const [i, px, pz, , r] of place_.insts) at(px, 0, pz, r, k, GOODS['i.' + i][3]);
			parts.push([{x: 0, z: 0, ry: 0}, from, N / 4 - from, null]);
		}
		if (notes_.length) {
			const from = N / 4; for (const [k, px, pz, hi] of place_.insts) for (const n of notes_) if (n.k === k) { const a = n.age / 2.6, side = ((n.p * 5) % 7 - 3) * .07; at(px + Math.cos(yaw) * (side + Math.sin(n.age * 2.4 + n.p) * .07), y + hi + .05 + a * 1.1, pz + Math.sin(yaw) * (side + Math.sin(n.age * 2.4 + n.p) * .07), -yaw, .15 * Math.min(1, n.age * 5) * Math.min(1, (1 - a) * 3), () => quaver(NOTES[n.p % 7]), 0, Math.sin(n.age * 3 + n.p) * .2) }
			parts.push([{x: 0, z: 0, ry: 0}, from, N / 4 - from, null]);
		}
		gl.bindVertexArray(pva); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, F.subarray(0, N), gl.DYNAMIC_DRAW);
		for (const [o, from, n, coat] of parts) {
			gl.uniform4f(u.mv, o.x, o.z, Math.cos(o.ry), Math.sin(o.ry)); gl.uniform4f(u.nk, coat && o.mode !== 'sleep' && !o.how?.weak && o.neck || 0, ...(coat?.nk || [0, 1, 0]));
			if (coat) { gl.uniform4f(u.pet, y + coat.lift, 1 / coat.s, coat.sd * 40, coat.pt); gl.uniform4fv(u.pw, coat.w); gl.uniform4fv(u.pj, coat.f); gl.uniform1f(u.ph, coat.h); gl.uniform1f(u.pb, coat.lum); gl.uniform3fv(u['ct[0]'], coat.c) }
			gl.drawArrays(gl.TRIANGLES, from, n);
		}
		gl.uniform4f(u.mv, 0, 0, 1, 0); gl.uniform4f(u.nk, 0, 0, 1, 0);
	}
	// What it says, over its head
	function bubble(o, text) { o.say = {text, till: performance.now() + 2200 + text.length * 55}; wake() }
	function bubbles(t, V, W, H) {
		const b = q$('.say'), o = beings.find(o => o.say); if (!b) return;
		if (o && o.say.till <= t) o.say = null;
		const p = o?.say && [o.x, .95 * (o.egg ? .6 : .7 + .45 * (1 - Math.exp(-o.look.n / 42))) + .15, o.z, 1], c = p && [0, 1, 3].map(i => p.reduce((n, v, j) => n + V[j * 4 + i] * v, 0));
		b.hidden = !c || c[2] < .2; if (b.hidden) return;
		if (b.textContent !== o.say.text) b.textContent = o.say.text;
		const cv = gl.canvas, w = b.offsetWidth / 2 + 8; b.style.transform = `translate(-50%,-100%) translate(${Math.max(w, Math.min(cv.clientWidth - w, (c[0] / c[2] + 1) / 2 * cv.clientWidth))}px,${Math.max(110 + b.offsetHeight, (1 - c[1] / c[2]) / 2 * cv.clientHeight)}px)`;
	}
	// Its speech: only its animal's noise at first; then words of the chapters it's been fed among the noises, more of them
	// and longer the more it's been fed and petted (60 in all: whole verses). It pipes up by itself, more and more often too
	const talk = p => Math.min(1, (tally(p.id).n + (p.pets || 0)) / 60);
	async function speak(p, ate) {
		const o = with_(p.id), t = tally(p.id), noise = i18n.tr(PETS[p.k][3]), q = talk(p), mine_ = [...taped.values()].flat(); if (!o || va.on) return;
		if (mine_.length && !tape.on && Math.random() < Math.min(.75, .25 + mine_.length / 20)) return repeat(o, mine_[Math.random() * mine_.length | 0]);
		if (t.theirs?.length && !tape.on && Math.random() < .5) return parrot(o, t.theirs[Math.random() * t.theirs.length | 0]);
		if (t.said?.length && !tape.on && Math.random() < .25 + .6 * Math.min(1, t.e / 12)) return aloud(o, t.said[Math.random() * t.said.length | 0], q);
		sound(p, t);
		if (!t.fed?.length || Math.random() > .35 + q) return bubble(o, `${noise}${ate ? '!' : '?'}`);
		try {
			const [b, c] = t.fed[Math.random() * t.fed.length | 0], tx = activeTexts().find(t => t.books.has(b)), ch = await tx.chapter(b, c), vs = [...ch.keys()], v = vs[Math.random() * vs.length | 0];
			const ws = wordsOf(spoken(ch.get(v).text), langOf(tx.path)), most = q >= 1 ? 45 : 2 + Math.round(q * 24); let n = 0, out = '';
			for (const w of ws) { if (w.w != null && ++n > most) { out += '…'; break } out += w.w != null && Math.random() > .2 + .8 * q ? noise.toLowerCase() : w.s }
			if (with_(p.id) === o) bubble(o, q >= .6 ? `${out.trim()} (${bookName(b)} ${c}:${v})` : out.trim());
		} catch (e) { bubble(o, noise + '!') }
	}
	// Verses you've recorded, said back out loud in your own voice, the more the more you've recorded
	const va = new Audio();
	async function repeat(o, [b, c, v1, v2, path, audio], blessed) {
		if (speech.on) return void (va.on = null);
		const me = va.on = {}; if (!blessed) { bless(va); bibleAudio.unlock() } // (in a tap: phones play sound only from one)
		try {
			const key = await keyOf_([b, c, v1, v2, path, audio]), snd = key && await soundOf(key); if (va.on !== me) return;
			if (!snd) throw new Error('not here');
			const tx = activeTexts().find(t => t.path === path && t.books.has(b)) || activeTexts().find(t => t.books.has(b)), ch = tx && await tx.chapter(b, c); let s = '';
			for (let v = v1; ch && v <= v2; v++) if (ch.has(v)) s += spoken(ch.get(v).text) + ' ';
			if (va.on !== me) return;
			const over = new Promise((ok, no) => { va.onerror = no; playSound(snd, va, ok, {begun() { if (va.on !== me) return; bubble(o, `${s.length > 180 ? s.slice(0, s.lastIndexOf(' ', 180)) + '…' : s.trim()} (${bookName(b)} ${refText(b, c, v1, v2)})`); o.say.till = Infinity }}).catch(no) });
			await over; if (o.say) o.say.till = performance.now() + 900; wake();
		} catch (e) { if (va.on === me) { console.warn('What you recorded:', e); bubble(o, i18n.tr(PETS[o.p.k][3]) + '!') } }
		if (va.on === me) va.on = null;
	}
	// What a friend recorded of a chapter they fed it, in their voice (as anyone reading it can hear it)
	async function parrot(o, [b, c, name]) {
		const me = va.on = {}; bless(va); bibleAudio.unlock();
		const rs = ((await social.chapter(b, c).catch(() => null))?.recordings || []).filter(r => !r.mine && r.friend && r.name === name), r = rs[Math.random() * rs.length | 0]; if (va.on !== me) return;
		if (!r) { va.on = null; return bubble(o, i18n.tr(PETS[o.p.k][3]) + '!') }
		repeat(o, [b, c, r.v1, r.v2, activeTexts().find(t => noteKey(t.path) === r.tr)?.path, r.audio], true);
	}
	// A verse of a chapter you listened to and fed it, out loud in the voice you heard it in: the audio Bible's (b), or the
	// phone's (p); short ones first, any as it learns to talk
	async function aloud(o, [b, c, kind], q) {
		const me = va.on = {}; bibleAudio.unlock();
		try {
			const tx = primary(b), ch = await tx.chapter(b, c), vs = [...ch.keys()].filter(v => ch.get(v).text).sort((x, y) => ch.get(x).text.length - ch.get(y).text.length), v = vs[Math.random() * Math.ceil(vs.length * (.2 + .8 * q)) | 0], s = spoken(ch.get(v).text).trim();
			if (va.on !== me) return;
			await speech.aloud(tx, {b, c, v1: v, v2: v}, kind, s, () => { if (va.on !== me) return; bubble(o, `${s.length > 180 ? s.slice(0, s.lastIndexOf(' ', 180)) + '…' : s} (${bookName(b)} ${c}:${v})`); o.say.till = Infinity });
			if (va.on === me && o.say) o.say.till = performance.now() + 900; wake();
		} catch (e) { if (va.on === me) { console.warn('Its voice:', e); bubble(o, i18n.tr(PETS[o.p.k][3]) + '!') } }
		if (va.on === me) va.on = null;
	}
	const hush = () => { if (va.on) speech.quiet(); va.on = null; va.pause(); for (const o of beings) o.say = null };
	// Its voice, out loud, once it's been fed chapters you listened to: faint and short at first, then louder, fuller, and more
	// of it (12 of them: all it has). Made here, not recorded: [wave, its pitch at the start, middle and end, how long, a
	// quaver (how fast, how much), breath, the throat's pitch, how many at most]; higher when it's small
	const VOICES = {lamb: ['sawtooth', 330, 380, 300, .55, 9, .09, .05, 1100, 2], goat: ['sawtooth', 300, 420, 330, .6, 13, .14, .08, 1400, 2], donkey: ['sawtooth', 620, 380, 190, .42, 5, .04, .35, 900, 5], ox: ['sawtooth', 105, 135, 90, 1.1, 4, .02, .04, 420, 1], deer: ['triangle', 700, 900, 640, .22, 7, .03, .1, 1500, 2], horse: ['sawtooth', 900, 700, 320, 1, 16, .12, .2, 1300, 1],
		lion: ['sawtooth', 85, 120, 60, 1.2, 24, .16, .5, 380, 2], bear: ['sawtooth', 75, 95, 60, .8, 30, .2, .45, 320, 3], eagle: ['triangle', 2300, 2700, 1700, .38, 26, .06, .12, 2400, 4], raven: ['square', 480, 430, 330, .3, 40, .2, .5, 1200, 4], dove: ['sine', 430, 560, 420, .5, 20, .03, .06, 600, 4], lizard: ['sine', 90, 80, 60, .6, 3, 0, 1, 4200, 2], leviathan: ['sawtooth', 48, 82, 38, 1.9, 6, .05, .35, 260, 2],
		camel: ['sawtooth', 160, 120, 95, 1.3, 11, .12, .2, 500, 2], leopard: ['sawtooth', 130, 190, 90, .5, 28, .2, .5, 620, 4], peacock: ['sawtooth', 620, 980, 560, .55, 6, .03, .08, 1600, 3], unicorn: ['triangle', 1150, 900, 520, 1, 15, .1, .12, 1700, 1], behemoth: ['sawtooth', 42, 60, 34, 2.1, 9, .08, .3, 200, 2]};
	let ac = null;
	function sound(p, t = tally(p.id)) {
		const e = Math.min(1, t.e / 12), V = VOICES[p.k]; if (!t.e || !V || tape.on) return;
		try {
			ac ||= new AudioContext(); ac.resume();
			const [wave, f0, f1, f2, len, vf, vd, air, throat, most] = V, high = 1 + .7 * Math.exp(-t.n / 14), n = 1 + Math.round(Math.random() * (most - 1) * e), d = len * (.5 + .5 * e) / Math.sqrt(high), out = ac.createGain();
			out.gain.value = .07 + .28 * e; out.connect(ac.destination);
			for (let i = 0; i < n; i++) {
				const at = ac.currentTime + .03 + i * d * 1.25, k = high * (.96 + Math.random() * .08) * (p.k === 'donkey' && i % 2 ? .55 : 1), g = ac.createGain(), f = ac.createBiquadFilter(), o = ac.createOscillator(), q = ac.createOscillator(), w = ac.createGain();
				g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + d * .15); g.gain.setValueAtTime(1, at + d * .6); g.gain.linearRampToValueAtTime(0, at + d); g.connect(out);
				f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(throat * .7, at); f.frequency.linearRampToValueAtTime(throat * 1.3, at + d * .4); f.frequency.linearRampToValueAtTime(throat * .8, at + d); f.connect(g);
				o.type = wave; o.frequency.setValueAtTime(f0 * k, at); o.frequency.linearRampToValueAtTime(f1 * k, at + d * .35); o.frequency.linearRampToValueAtTime(f2 * k, at + d);
				q.frequency.value = vf; w.gain.value = f1 * k * vd; q.connect(w).connect(o.frequency); const og = ac.createGain(); og.gain.value = 1 - air * .8; o.connect(og).connect(f);
				const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * d), ac.sampleRate), D = b.getChannelData(0); for (let j = 0; j < D.length; j++) D[j] = Math.random() * 2 - 1;
				const s = ac.createBufferSource(), sg = ac.createGain(); s.buffer = b; sg.gain.value = air; s.connect(sg).connect(f);
				for (const x of [o, q, s]) { x.start(at); x.stop(at + d + .02) }
			}
			sound.n = (sound.n || 0) + 1;
		} catch (e) { console.warn('Its voice:', e) }
	}
	// It, what it's become, and what there is to feed it
	function openPet(id) {
		document.exitPointerLock?.();
		const get = () => pets().find(p => p.id === id), o = with_(id), wide_ = {peek: true, onclose: () => { el?.classList.remove('side'); clearInterval(tick); wake() }}, s = sheet(raw(get().name || i18n.tr(PETS[get().k][0])), '<div class="petb"></div>', wide_), body = s.querySelector('.petb');
		s.style.background = 'none'; s.classList.add('side'); el.classList.add('side');
		if (o?.p.id === id) { yaw = Math.atan2(o.x - x, z - o.z); pitch = -.42; wake() }
		// (only what you've read: what it makes of it is for you to find out)
		const draw = () => {
			if (!el || !get()) return;
			const p = get(), fs = food();
			const hats = Object.keys(GOODS).filter(h => h.startsWith('h.') && (p.hat === h || hatsLeft(h) > 0));
			body.innerHTML = (died(p) ? '' : `<p style="margin:0 0 10px"><b>${today(id)} of ${how(p).day} chapters eaten today</b></p>`) + chapterList(fs) + `<div class="sec">Its hat</div><div class="chips">${hats.length ? ['', ...hats].map(h => `<button class="chip${(p.hat || '') === h ? ' on' : ''}" data-hat="${h}">${h ? GOODS[h][0] : 'None'}</button>`).join('') : ''}<button class="chip" data-hats>Hats in the shop</button></div>` + '<div class="row"><button class="btn" id="nm">Rename</button>' + (with_(id)?.mode === 'you' ? '' : '<button class="btn" id="br">Bring it along</button>') + (lab ? '' : '<button class="btn" id="gv">Give it to a friend</button>') + '</div>';
			if (body.querySelector('#br')) body.querySelector('#br').onclick = () => { s.close(); bring(p) };
			if (body.querySelector('#gv')) body.querySelector('#gv').onclick = () => { s.close(); giveAway(petGift(p)) };
			body.querySelector('#nm').onclick = () => { s.close(); nameIt(p) };
			body.querySelectorAll('[data-hat]').forEach(b => b.onclick = () => { wear(id, b.dataset.hat); draw() });
			body.querySelector('[data-hats]').onclick = () => { s.close(); openShop('p') };
			body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const x = fs.find(x => `${x.b} ${x.c} ${x.ts}` === b.dataset.f); if (feed(p, x)) navigator.vibrate?.(20); const m = body.parentElement.scrollTop; draw(); body.parentElement.scrollTop = m });
		};
		s.redraw = draw; const tick = setInterval(() => wake(), 400); draw();
	}
	// ---- The lab (on this computer, or by ?palace=animaltest): every part of it by hand, nothing of it kept or sent ----
	const LOCAL = /^(localhost|127\.)/.test(location.hostname), blankTally = () => ({n: 0, c: {}, e: 0, t: {}, fed: []});
	function openLab() {
		document.exitPointerLock?.();
		const start = (k = 'lamb', o = {}) => { lab = {skew: 0, t: blankTally(), pets: {e1: {k, got: Date.now(), hatch: Date.now(), born: Date.now(), name: 'Test', f: 1, fts: Date.now(), petted: Date.now(), ...o}}, larder: {}, meals: {}, heard: {}} };
		if (!lab) start();
		const again = () => { enter(place_.key, null, true); draw() }, s = sheet('Pet lab', '<div class="lab"></div>', {peek: true, onclose: () => { el?.classList.remove('side'); wake() }}), body = s.querySelector('.lab');
		s.style.background = 'none'; s.classList.add('side'); el.classList.add('side');
		const see = () => { const o = with_(); if (o) { o.gx = o.x; o.gz = o.z; yaw = Math.atan2(o.x - x, z - o.z); pitch = -.42; refresh(o) } };
		const give = f => { const all = CANON.filter(has).flatMap(b => chaptersOf(b).map(c => [b, c])).filter(([b, c]) => f !== 'a' || beastsIn(b, c).length), [b, c] = all[Math.random() * all.length | 0], ks = Object.keys(TINTS).sort(() => Math.random() - .5); lab.larder[`${b} ${c}`] = {ts: Math.round(clock() - Math.random() * 6 * HOUR), h: f === 'h' ? ks.slice(0, 1 + Math.random() * 3 | 0).join('') : '', e: f === 'e' ? 'bp'[Math.random() * 2 | 0] : 0} };
		const slide = (l, id, v, max, css = '') => `<label class="sl"><span>${css}${l}</span><input type="range" min="0" max="${max}" step="1" value="${v}" data-s="${id}"><output>${v}</output></label>`;
		const day_ = p => { const f = lab.free, t0 = clock(), was = [p.on, p.born]; lab.free = true; p.on = 0; p.born -= 2 * DAY; p.sd = seedOf({...p, born: was[1], sd: p.sd}); const xs = Array.from({length: 8}, (_, i) => { const t = new Date(t0 + i * 3 * HOUR); return [t.getHours(), haunt(p, +t, {})] }); lab.free = f; [p.on, p.born] = was; return xs };
		const draw = () => {
			const p = pets()[0], t = lab.t, h = p?.born && how(p);
			body.innerHTML = `<p class="legend">Pretend: nothing here touches your own reading or pets.</p><p id="ls"><b>${p.born ? `${PETS[p.k][0]}, ${h.stage}${died(p) ? "" : `: ${mood(h)}`}` : `An egg: hatches in ${Math.max(0, (p.hatch - clock()) / 24 / HOUR).toFixed(1)} days`}</b><br><small>${p.born ? (died(p) ? 'It has died: its stone’s in the great hall' : `Full ${h.f.toFixed(1)} of ${h.cap}, eats ${h.day} a day, dies in ${(left(p) / DAY).toFixed(1)} days unfed`) : 'In the great hall'} · clock +${(lab.skew / 24 / HOUR).toFixed(1)} days</small></p>
				<div class="sec">Animal</div><div class="chips">${Object.keys(PETS).map(k => `<button class="chip${p.k === k ? ' on' : ''}" data-k="${k}">${PETS[k][0]}</button>`).join('')}</div>
				<div class="sec">Egg</div><div class="chips"><button class="chip" data-a="egg">New random egg</button><button class="chip" data-a="hatch">Make it ready to hatch</button></div>
				<div class="sec">Time</div><div class="chips">${[[6, '+6 hours'], [12, '+12 hours'], [24, '+1 day'], [72, '+3 days'], [168, '+1 week']].map(([n, l]) => `<button class="chip" data-t="${n}">${l}</button>`).join('')}${p.born ? (died(p) ? '<button class="chip" data-a="stone">See its stone</button>' : '') + '<button class="chip" data-a="live">Bring it back</button>' : ''}</div>
				${p.born && !died(p) ? `<div class="sec">Its day (${['cuddly', 'curious', 'a homebody', 'a loner', 'lively'][seedOf(p) * TEMPERS.length | 0]})</div><p class="legend">${day_(p).map(([h, [k, m]]) => `${h}:00 ${k === 'you' ? 'with you' : roomName(k)}${m === 'sleep' ? ' (asleep)' : ''}`).join('<br>')}</p><div class="chips"><button class="chip${lab.free ? ' on' : ''}" data-a="free">Let it go where it likes</button><button class="chip" data-a="temper">Another temper</button><button class="chip" data-a="find">Go to it</button></div>` : ''}
				<div class="sec">Food in the larder: ${food().length}</div><div class="chips"><button class="chip" data-g="p">+ Plain chapter</button><button class="chip" data-g="h">+ Highlighted</button><button class="chip" data-g="e">+ Listened to</button><button class="chip" data-g="a">+ With animals</button>${p.born ? '<button class="chip on" data-a="feed">Open the feeding screen</button>' : ''}</div>
				<div class="sec">Growth and speech</div>${slide('Chapters eaten', 'n', t.n, 150)}${slide('Times petted', 'p', p.pets || 0, 60)}${slide('Heard: audio Bible', 'e', lab.eb || 0, 15)}${slide('Heard: phone’s voice', 'h', lab.ep || 0, 15)}<div class="chips"><button class="chip" data-a="vb">Say a verse: audio Bible</button><button class="chip" data-a="vp">Say a verse: phone’s voice</button><button class="chip on" data-a="say">Make it speak</button><button class="chip" data-a="rec">Repeat a recording of yours</button></div>
				<div class="sec">Highlight colours</div>${Object.keys(PURE).map(k => slide({W: 'read early', K: 'read at night'}[k] || '', 'c' + k, Math.round(t.c[k] || 0), 20, `<i class="ink" style="border:1px solid #888;background:#${PURE[k].toString(16).padStart(6, '0')}"></i>`)).join('')}${slide('Highlighted ones: at night, by day, early', 'l', lab.tone ?? 5, 10)}
				<div class="sec">Its coat</div><div class="chips">${COATS.map((n, i) => `<button class="chip${(lab.pt ?? Math.floor(chance('coat' + seedOf(p)) * COATS.length)) === i ? ' on' : ''}" data-c="${i}">${n}</button>`).join('')}</div>
				<div class="sec">Animals in the chapters</div>${Object.entries(GROWS).map(([k, [a, w]]) => slide(`${a}: ${w}`, 't' + k, t.t[k] || 0, 14)).join('')}
				<div class="row"><button class="btn" data-a="rand">Surprise me</button><button class="btn" data-a="zero">Clear</button><button class="btn" data-a="off">Leave the lab</button></div>`;
			body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { setPet('e1', {k: b.dataset.k, born: p.born || clock(), name: p.name || 'Test', fts: clock(), f: 1, ate: clock(), petted: clock()}); again(); see() });
			body.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { lab.skew += b.dataset.t * HOUR; again(); see() });
			body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { lab.pt = +b.dataset.c; draw(); see() });
			body.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { give(b.dataset.g); draw() });
			body.querySelectorAll('[data-s]').forEach(i => i.oninput = () => {
				const [a, k] = [i.dataset.s[0], i.dataset.s[1]], v = +i.value; i.nextElementSibling.textContent = v;
				if (a === 'l') { } else if (a === 'n') { t.n = v; t.fed = v ? [['gen', 1], ['psa', 23], ['joh', 3]] : []; t.b = v ? {gen: v / 4, psa: v / 2, joh: v / 4} : {} } else if (a === 'p') setPet('e1', {pets: v}); else if (a === 'e' || a === 'h') { lab[a === 'e' ? 'eb' : 'ep'] = v; const n = (k, m) => Array.from({length: m || 0}, (_, i) => [...[['gen', 1], ['psa', 23], ['joh', 3]][i % 3], k]); t.said = [...n('b', lab.eb), ...n('p', lab.ep)]; t.e = t.said.length } else t[a][k] = v;
				if (a === 'l') lab.tone = v; if ('lc'.includes(a)) t.s = Object.fromEntries(Object.entries(t.c).map(([k, n]) => [k, n * ((lab.tone ?? 5) - 5) / 5]));
				see();
			});
			const A = {egg: () => { const w = Math.random() * 8 | 0; start(); lab.pets.e1 = egg(w); go('hall'); s.close() }, hatch: () => { if (p.born) return toast('It has hatched: ask for a new egg'); lab.pets.e1.hatch = clock(); s.close(); place_.key === 'hall' ? enter('hall', null, true) : go('hall') },
				feed: () => { s.close(); openPet('e1') }, say: () => { const o = with_(); if (o) { hush(); speak(o.p) } }, vb: () => { const o = with_(); if (o) { hush(); aloud(o, ['joh', 3, 'b'], 1) } }, vp: () => { const o = with_(); if (o) { hush(); aloud(o, ['joh', 3, 'p'], 1) } }, live: () => { setPet('e1', {ate: clock(), f: 1, fts: clock(), petted: clock()}); again(); see() }, stone: () => { s.close(); go('hall') }, free: () => { lab.free = !lab.free; if (lab.free) setPet('e1', {on: 0, sd: seedOf(p), born: Math.min(p.born, clock() - 2 * DAY)}); again(); see() }, temper: () => { setPet('e1', {sd: Math.random()}); again(); see() }, find: () => { const k = haunt(pets()[0])[0]; s.close(); if (k !== 'you' && k !== place_.key) go(k) }, rec: () => { const xs = [...taped.values()].flat(), o = with_(); if (!xs.length) return toast('You haven’t recorded any verses in this browser'); if (o) { hush(); repeat(o, xs[Math.random() * xs.length | 0]) } }, zero: () => { lab.t = blankTally(); again(); see() }, off: () => { lab = null; publish(); s.close(); enter(place_.key, null, true) },
				rand: () => { const pick = (o, n, m) => Object.fromEntries(Object.keys(o).sort(() => Math.random() - .5).slice(0, n).map(k => [k, 2 + Math.random() * m | 0])); lab.t = {n: Math.random() * 130 | 0, e: Math.random() * 24 | 0, fed: [['gen', 1], ['psa', 23], ['joh', 3]], c: pick(PURE, 1 + Math.random() * 4 | 0, 10), t: pick(GROWS, 1 + Math.random() * 3 | 0, 12)}; const ks = Object.keys(PETS); setPet('e1', {k: ks[Math.random() * ks.length | 0], born: p.born || clock(), name: p.name || 'Test'}); again(); see() }};
			body.querySelectorAll('[data-a]').forEach(b => b.onclick = A[b.dataset.a]);
		};
		again(); see();
	}

	function close() {
		if (!el) return;
		hush(); beings = []; lab = null; music.in(null);
		tape.stop(); document.exitPointerLock?.(); cancelAnimationFrame(raf); clearTimeout(rest); raf = rest = 0; keys.clear(); stick.id = null; stick.x = stick.y = edge = 0;
		gl.getExtension('WEBGL_lose_context')?.loseContext(); el.remove(); el = place_ = target = carry = guest = null; notes = []; taped.clear(); going = false;
		$('#palaceBtn').classList.toggle('lit', L.queue.length > 0);
		backdrop.run(); tilt(false);
	}
	// In: to a book's room, the one you were last in, or the hall
	async function open(key, opts = {}) {
		if (el) return go(key || 'hall');
		if ('demo' in opts) demo = opts.demo;
		if (guest) demo = null;
		if (!demo && !guest && !L.since && readTotal() > 200) given(); // (all you'd read before there was a palace)
		shares.clear(); counts.clear(); mine = null;
		if (!guest) { for (const q of ['queue', 'bag']) K()[q] = K()[q].filter(k => byKey(k)?.won); restock() }
		const fresh = !key && K().queue[0]; // (something new: to its room, in your hands)
		key ||= fresh ? home(fresh) : exists(room_) ? room_ : 'hall';
		if (!$('#palCss')) document.head.insertAdjacentHTML('beforeend', `<style id="palCss">${CSS_}</style>`);
		el = document.createElement('div'); el.id = 'palace';
		el.innerHTML = `<canvas tabindex="0"></canvas><div class="dot"></div><div class="ttl"></div><div class="tape" hidden></div><div class="card_" hidden></div><div class="say" translate="no" hidden></div><div class="stk"><i></i></div><div class="tip">WASD to walk · mouse to look · click, E or F to use · Shift to run · M for the map · C to decorate · I for what’s put away · Esc to leave</div><div class="veil"></div><div class="btns">${/^(localhost|127\.)/.test(location.hostname) ? '<button data-b="demo"></button>' : ''}${LOCAL || opts.lab ? '<button data-b="lab" title="Pet lab">🧪 Lab</button>' : ''}<button data-b="new" hidden title="What you’ve put away"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 9h18v11H3zM3 9l3-5h12l3 5M9 13h6"/></svg><i></i></button><button data-b="lock" title="Who sees this room" hidden></button><button data-b="deco" title="Decorate"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" style="display:block"><path d="M4 4h14v6H4zM18 7h3v6h-10v3M9 16h4v5H9z"/></svg></button><button data-b="tilt" hidden></button><button data-b="mute" hidden></button><button data-b="gift" title="Give them something" hidden>🎁</button><button data-b="shop" title="Shop"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M5 8h14l1 12H4zM9 11V7a3 3 0 0 1 6 0v4"/></svg></button><button data-b="friends" title="Friends"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="display:block"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5a5 5 0 0 1 5 5.5"/></svg></button><button data-b="map">Map</button><button data-b="x" title="Close">✕</button></div>`;
		document.body.append(el);
		const cv = q$('canvas');
		scale = 1; slow = 0;
		gl = cv.getContext('webgl2', {antialias: true, alpha: false, powerPreference: 'low-power'});
		if (!gl) { el.remove(); el = null; return toast('Your browser can’t draw the palace (it needs WebGL 2)') }
		cv.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); clearTimeout(rest); raf = rest = 0 }); cv.addEventListener('webglcontextrestored', () => { if (el) { setup(); enter(place_.key, null, true) } });
		setup(); bind(cv); tilt(true); tiltBtn();
		if (fresh) liftNew();
		try { enter(key) } catch (e) { // (something in that room it can't show: the hall, else out again, so that it can be opened again, or a friend's)
			console.error(e);
			try { if (key === 'hall') throw e; enter(key = 'hall') } catch (x) { try { close() } catch (y) { el?.remove(); el = place_ = guest = null } throw x }
		}
		q$('.veil').style.opacity = 0;
		arrive(); publish(); if (opts.lab || opts.shop) openLab(); if (opts.shop) { document.querySelector('.sheet-bg')?.close?.(); openShop() }
		if (!demo && !guest) pastDeeds().catch(e => console.warn('What you’d done before:', e));
		if (!mineShown()) petNews(); // (else once it's known what friends have fed them)
		const laid = lay(), due = pets().find(p => !p.born && clock() >= p.hatch);
		if ((laid || due) && !guest && !demo) { toast(due ? `Your egg’s hatching: ${i18n.tr(roomName(nestOf(due).at))}` : 'There’s an egg for you in the great hall'); if (laid && place_.key === 'hall') enter('hall', null, true) }
		// (the first time: how to get about; before turning the phone was told of: that, once)
		const first = !L.told, turns = !L.toldTilt && canTilt() && !L.still; if (first) L.told = 1; if (canTilt()) L.toldTilt = 1; saveL();
		if (opts.shop) { /* (it's the shop they came for) */ } else if (first) explain(); else if (turns) aboutTilt();
	}
	function bind(cv) {
		const locked = () => document.pointerLockElement === cv, use = h => { if (document.querySelector('.sheet-bg')) return; if (carry) drop(); else if (h?.act) h.act() };
		const mode = q$('[data-b=demo]'), label = () => { if (mode) mode.textContent = {all: 'Demo: everything', half: 'Demo: half'}[demo] || 'Yours' };
		label(); if (mode) mode.onclick = () => { demo = demo === 'all' ? 'half' : demo === 'half' ? null : 'all'; label(); if (guest) return leave(null); carry = null; notes = []; arrive(); enter(place_.key, null, true); cv.focus() };
		if (q$('[data-b=lab]')) q$('[data-b=lab]').onclick = openLab;
		q$('[data-b=map]').onclick = openMap; q$('[data-b=friends]').onclick = () => { document.exitPointerLock?.(); openFriends() }; q$('[data-b=deco]').onclick = openDecor; q$('[data-b=shop]').onclick = () => openShop(); q$('[data-b=gift]').onclick = () => openGift(guest.code, guest.name); q$('[data-b=new]').onclick = openBag; q$('[data-b=x]').onclick = close;
		// As in tnesh. A mouse turns you as it moves, captured or not (not: held at the screen's edge it goes on turning);
		// a click captures it, then uses what's in the middle. Touch: the left side is a stick, wherever you put your thumb;
		// the right side looks, and a quick tap there uses what's tapped
		let p = null;
		const STICK = 55, QUICK = 260, TAP = 14, st = q$('.stk'), touch = e => e.pointerType !== 'mouse';
		cv.onpointerdown = e => {
			if (!touch(e)) { cv.focus(); return locked() ? e.button === 0 && use(look()) : grab() }
			if (e.clientX < innerWidth * .45) { if (stick.id == null) { Object.assign(stick, {id: e.pointerId, ox: e.clientX, oy: e.clientY}); st.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; st.firstChild.style.transform = '' } }
			else p ||= {id: e.pointerId, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, t: e.timeStamp};
			cv.setPointerCapture(e.pointerId); wake();
		};
		cv.onpointermove = e => {
			if (!touch(e)) { turn(e.movementX, e.movementY, .0022); edge = locked() ? 0 : e.clientX < innerWidth * .04 ? -1 : e.clientX > innerWidth * .96 ? 1 : 0 }
			else if (e.pointerId === stick.id) { const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, l = Math.max(STICK, Math.hypot(dx, dy)); stick.x = dx / l; stick.y = dy / l; st.firstChild.style.transform = `translate(${stick.x * STICK}px,${stick.y * STICK}px)`; wake() }
			else if (p?.id === e.pointerId) { turn(e.clientX - p.x, e.clientY - p.y, .0105); p.x = e.clientX; p.y = e.clientY }
		};
		cv.onpointerup = cv.onpointercancel = e => {
			music.wake(); if (touch(e) && e.type === 'pointerup') askTilt();
			if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; st.style.display = 'none' }
			else if (p?.id === e.pointerId) {
				const q = p; p = null;
				if (e.type === 'pointerup' && e.timeStamp - q.t < QUICK && Math.hypot(e.clientX - q.ox, e.clientY - q.oy) < TAP) use(look(e.clientX - innerWidth / 2, e.clientY - innerHeight / 2));
			}
		};
		cv.onpointerleave = () => { edge = 0 };
		cv.focus();
	}
	// Turning the phone turns you, as in tnesh (its controls.js): the gyroscope's rates; the tilt's angles on a phone without them
	const canTilt = () => isSecureContext && 'DeviceMotionEvent' in window && matchMedia('(pointer: coarse)').matches;
	const iOS = /iPhone|iPad|iPod/i.test(navigator.userAgent), RAD = Math.PI / 180;
	let tilted = 0, rates = 0, tiltEvents = 0, was = null, up = null, gravAngle = 90, asked = false;
	// (which way the screen is turned: some browsers, Brave, say 0 even on its side; then from gravity)
	const screenAngle = () => { const a = (((+(screen.orientation?.angle ?? window.orientation ?? 0) || 0) % 360) + 360) % 360; return (a % 180 === 0 && innerWidth > innerHeight ? gravAngle : a) * RAD };
	const tilting = () => el && !L.still && !document.hidden && !document.querySelector('.sheet-bg');
	function tiltBy(bx, gy, bz) { // (radians about the phone's x, y, z)
		if (!bx && !gy && !bz) return;
		const a = screenAngle(), sx = bx * Math.cos(a) - gy * Math.sin(a), sy = bx * Math.sin(a) + gy * Math.cos(a);
		let t = sy;
		if (up) { const w = sy * up[1] + bz * up[2]; t = Math.sign(w) * Math.min(Math.abs(w) * 1.41, Math.hypot(sy, bz)) } // (round the world's up, however it's held; a twist of the wrist at full speed)
		turn(-t * 2.5, -sx * 2, 1);
	}
	function onMotion(e) {
		const now = performance.now(), dt = tilted ? Math.min(.1, (now - tilted) / 1000) : 0, r = e.rotationRate, G = e.accelerationIncludingGravity, g = G?.x != null; tilted = now; tiltEvents++;
		if (g && Math.abs(G.x) > 5 && Math.abs(G.x) > Math.abs(G.y)) gravAngle = (G.x > 0) !== iOS ? 90 : 270; // (Android's gravity points up, an iPhone's down)
		if (r?.beta == null) return;
		rates++;
		if (!dt || !tilting()) return;
		if (g) { const a = screenAngle(), k = (iOS ? -1 : 1) / (Math.hypot(G.x, G.y, G.z) || 1); up = [(G.x * Math.cos(a) - G.y * Math.sin(a)) * k, (G.x * Math.sin(a) + G.y * Math.cos(a)) * k, G.z * k] }
		const v = d => { d = (d || 0) * RAD; return Math.abs(d) < .03 ? 0 : d * dt }; // (not the sensor's drift)
		// (Android's alpha, beta, gamma are about x, y, z; an iPhone's, as the standard has it, about z, x, y)
		if (iOS) tiltBy(v(r.beta), v(r.gamma), v(r.alpha)); else tiltBy(v(r.alpha), v(r.beta), v(r.gamma));
	}
	function onTilt(e) {
		if (e.beta == null) return;
		tiltEvents++;
		const o = [e.beta, e.gamma], d = was && o.map((v, i) => ((v - was[i] + 540) % 360 - 180) * RAD); was = o;
		if (d && !rates && tilting() && d.every(v => Math.abs(v) < .3) && d.some(v => Math.abs(v) > .0015)) tiltBy(d[0], d[1], 0);
	}
	function tilt(on) { // (listened to only in the palace)
		const f = on && canTilt() && !L.still ? addEventListener : removeEventListener; tilted = 0; was = null;
		f('devicemotion', onMotion); f('deviceorientation', onTilt);
	}
	const askTilt = () => { if (asked || L.still || !canTilt()) return; asked = true; return Promise.all([window.DeviceMotionEvent, window.DeviceOrientationEvent].map(E => E?.requestPermission?.().catch(() => {}))) }; // (an iPhone asks you, and only from a touch)
	const grab = () => { const c = q$('canvas'); if (c && document.pointerLockElement !== c) c.requestPointerLock?.()?.catch?.(() => {}) }; // (browsers let it only from a click or a key)
	document.addEventListener('pointerlockchange', () => { edge = 0 });
	const turn = (dx, dy, k) => { yaw += dx * k; pitch = Math.max(-1.45, Math.min(1.45, pitch - dy * k)); wake() };
	document.addEventListener('keydown', e => {
		if (!el || document.querySelector('.sheet-bg') || e.ctrlKey || e.metaKey || e.altKey) return;
		const k = e.code;
		if (k === 'Escape') return carry ? letGo() : close();
		if (k === 'KeyM') return openMap();
		if (guest && ['KeyC', 'KeyI', 'KeyQ', 'KeyG'].includes(k)) return; // (theirs)
		if (k === 'KeyC') return openDecor();
		if (k === 'KeyB') return openShop();
		if (k === 'KeyI') return carry ? undefined : openBag();
		if (k === 'KeyQ' && carry?.egg) return letGo();
		if (k === 'KeyQ' && (carry || target?.key)) return stow((carry || target).key);
		if (e.target.closest?.('#palace button')) return;
		grab(); music.wake(); // (any key captures the mouse)
		if (['KeyE', 'KeyF', 'Enter'].includes(k) && !e.repeat) { e.preventDefault(); return carry ? drop() : target?.act?.() }
		if (carry && k === 'KeyR') return turnIt();
		if (carry && carry.home !== 'shop' && k === 'KeyX') return drop(true);
		if (target?.x_ && k === 'KeyP') return playWall(target);
		if (!carry && target?.more && k === 'KeyX') return target.more[1]();
		if (target?.alt && k === 'KeyG') return target.alt[1]();
		if (target?.key && k === 'KeyG') return pickUp(target.key);
		if (/^(Key[WASD]|Shift(Left|Right)|Arrow\w+)$/.test(k)) { keys.add(k); e.preventDefault(); wake() }
	});
	document.addEventListener('keyup', e => keys.delete(e.code));
	addEventListener('blur', () => { keys.clear(); edge = 0 }); addEventListener('resize', wake);
	document.addEventListener('visibilitychange', () => { keys.clear(); wake() });
	// (once a sheet over it closes: drawn again)
	new MutationObserver(() => el && wake()).observe(document.body, {childList: true});
	takeParts(); noteParts(!L.parted); L.parted = 1; save('swipe-palace', L);
	return {publish, pull, forget, quiet: () => tape.stop(), texts: () => [...all_().flatMap(own).flatMap(x => [x.name, x.sub]), ...PAINTS.flatMap(x => [x[1], x[2]]), ...Object.values(NAMES).flatMap(([t, xs]) => [t, ...Object.values(xs)]), ...CANON.map(b => ROOMS[b].split('|')[0]), ...WINGS.map(w => w[0]), ...Object.values(BIG), ...FEATS.map(f => f[2]), ...Object.values(PETS).flatMap(p => [p[0], p[3]]), ...STAGES.map(s => s[1]), ...Object.values(GOODS).map(g => g[0]), ...Object.values(TUNES).flatMap(t => t.slice(0, 2)), ...Object.values(SHELVES), ...EARN.map(e => e[0])], music, shop: {open: openShop, picture, GOODS, TUNES, owns, cash, buys, tuneOf}, pet: () => ({beings, lab, food: food(), how: yours() && how(yours()), voiced: sound.n || 0, theirs: guest ? theirPets() : [], feedTheirs: n => { const d = theirPets().find(d => d.nm === n), o = beings.find(b => b.p.id === d.id) || {p: d, look: theirPet(d), hot: {name: n}}; feedTheirs(o, d) }}), openLab, openPet, labSet: f => { f(lab, tapes); enter(place_.key, null, true) }, open, close, news, go, stats: () => ({at: place_?.key, corners: place_?.n, ms: place_?.ms, scale, x, z, yaw, pitch, things: place_?.hots.length}), set: (o) => { if ('x' in o) x = o.x; if ('z' in o) z = o.z; if ('yaw' in o) yaw = o.yaw; if ('pitch' in o) pitch = o.pitch; wake() }, callOn, notes: () => notes, where_: () => guest?.name, papers: () => place_.papers.filter(x => !x.note).map(vkey), use: i => openVerse(place_.papers[i], i), state: () => ({carry, ...K()}), give: (k, n = 1) => { for (const x of [k].flat()) L.seen[x] = n; keep() }, where: n => place_.hots.find(h => h.name === n), hots: () => place_.hots.map(h => h.name), all: () => ['hall', ...WINGS.map((w, i) => 'w' + i), ...CANON].flatMap(own).map(o => [o.key, o.thing === 'carpet' || !!THINGS[o.thing]])};
})();
