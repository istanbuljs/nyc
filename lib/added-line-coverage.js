'use strict'

const { resolve } = require('path')
const { readFile } = require('./fs-promises')

module.exports = async function addedLineCoverage (map, patchFile, cwd) {
  const { patchCoordinates } = await import('@mattbusel/throng-review/coordinates')
  const diff = await readFile(patchFile, 'utf8')
  if (diff.trim() && !diff.startsWith('diff --git ')) {
    throw new Error('Expected a Git patch for --lines-from-diff')
  }

  // Match paths against the remapped coverage map. Never read a file named in a patch.
  const files = new Map(map.files().map(file => [resolve(file), file]))
  const counts = new Map()
  let covered = 0
  let total = 0
  for (const patch of diff.split(/\n(?=diff --git )/)) {
    const hunk = patch.indexOf('\n@@ ')
    if (hunk < 0) continue
    const name = /^\+\+\+ (.+)$/m.exec(patch.slice(0, hunk))?.[1].replace(/\t$/, '')
    if (name === '/dev/null') continue
    if (!name?.startsWith('b/')) {
      throw new Error('Expected a b/ path. Use git -c core.quotePath=false diff --default-prefix')
    }
    const file = files.get(resolve(cwd, name.slice(2)))
    if (!file) continue
    const lines = map.fileCoverageFor(file).getLineCoverage()
    const added = counts.get(file) || { covered: 0, total: 0 }
    for (const row of patchCoordinates(patch)) {
      if (row.type !== 'added' || lines[row.newLine] === undefined) continue
      added.total++
      total++
      if (lines[row.newLine] > 0) {
        added.covered++
        covered++
      }
    }
    counts.set(file, added)
  }

  if (!total) console.warn('No added lines matched the coverage map')
  return {
    get: file => counts.get(file) || { covered: 0, total: 0 },
    getTotal: () => ({ covered, total })
  }
}
