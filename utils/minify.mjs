#!/usr/bin/env node
// A source file minified, for the site: node utils/minify.mjs SRC OUT [--toplevel]
// .js: terser (--toplevel: its own names too, for a file nothing else shares names with, like a worker);
// .html: html-minifier-terser, its inline CSS and JS too. The sources are the *-src.* files beside them
// (swipe/swipe-src.js -> swipe/swipe.js): edit those, then make.
import {readFile, writeFile} from 'node:fs/promises';
import {minify as js} from 'terser';
import {minify as html} from 'html-minifier-terser';

const [src, out] = process.argv.slice(2), toplevel = process.argv.includes('--toplevel');
if (!src || !out) { console.error('Usage: node utils/minify.mjs SRC OUT [--toplevel]'); process.exit(1) }
const code = await readFile(src, 'utf8');
// (classic scripts share their top-level names with each other and the page: kept, unless --toplevel)
const terser = {ecma: 2022, compress: {passes: 2}, mangle: true, toplevel, format: {ecma: 2022}};
let min;
if (/\.m?js$/.test(src)) {
	const r = await js(code, terser);
	min = r.code;
} else if (/\.html$/.test(src)) {
	min = await html(code, {collapseWhitespace: true, conservativeCollapse: true, removeComments: true, minifyCSS: true, minifyJS: {...terser, toplevel: false},
		removeRedundantAttributes: true, removeScriptTypeAttributes: true, useShortDoctype: true, keepClosingSlash: false, sortAttributes: false});
} else throw new Error(`Not .js or .html: ${src}`);
await writeFile(out, min);
console.log(`${out}: ${code.length.toLocaleString()} → ${min.length.toLocaleString()} bytes`);
