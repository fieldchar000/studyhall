// Bundles src/maker (the parts Maker pages are built from) into one script and one stylesheet, which the app puts
// inside every page it makes. Runs before each build.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

mkdirSync('src/main/gen', { recursive: true })
const r = await build({ entryPoints: ['src/maker/kit.ts'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'eof' })
// (it goes between <script> tags, so it must never close them)
writeFileSync('src/main/gen/maker-kit.js', r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
writeFileSync('src/main/gen/maker-page.css', readFileSync('src/maker/page.css', 'utf8'))
