// Ships the live map's paths ready-made, so phones skip the 960 × 540 grid work in
// src/border-lines.js. The build runs that same file in Node and inlines its output,
// so there is no generated file to keep in sync. The dev server still computes live.
import { fileURLToPath } from 'node:url'
import { normalizePath } from 'vite'
import { boroughLines } from '../src/border-lines.js'
import { GEO } from '../src/geography.js'

const source = name => normalizePath(fileURLToPath(new URL(`../src/${name}`, import.meta.url)))
const borderLines = source('border-lines.js')
const geography = source('geography.js')

export function precomputeMap() {
  return {
    name: 'precompute-map',
    apply: 'build',
    // The app only needs boroughLines(). If it ever imports another export from
    // border-lines.js, the build fails with a missing-export error.
    load(id) {
      if (id !== borderLines) return
      return `const lines = ${JSON.stringify(boroughLines())}\nexport const boroughLines = () => lines\n`
    },
    // The raw borough polygons only feed that computation, so leave them out of the
    // bundle. GEO[n].path is therefore undefined in production.
    transform(code, id) {
      if (id !== geography) return
      let removed = 0
      const slim = code.replace(/^[ \t]*path: `[^`]*`,\r?\n/gm, () => (removed++, ''))
      if (removed !== GEO.length) this.error(`expected ${GEO.length} borough paths in geography.js, found ${removed}`)
      return { code: slim, map: null }
    },
  }
}
