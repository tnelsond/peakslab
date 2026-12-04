// files-src.json -> files.json (stdout): tdewolff's minify, its npm build (the same output as its CLI)
import { minify } from '@tdewolff/minify';
import { readFileSync } from 'node:fs';
process.stdout.write(await minify('application/json', readFileSync(process.argv[2], 'utf8')));
