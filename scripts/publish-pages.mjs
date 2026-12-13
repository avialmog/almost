// Publishes the built site to GitHub Pages on this repository's gh-pages branch.
//
//   npm run publish
//
// Site: https://avialmog.github.io/almost/
//
// Why a branch and not a GitHub Actions workflow: a workflow file cannot be pushed with a token
// that lacks the `workflow` scope, and the token here has `repo` only. Building locally and
// pushing the output needs no extra scope, and it has the side benefit that what is published is
// exactly what was tested on this machine rather than a rebuild in a different environment.
//
// The gh-pages branch holds only generated files and its history is replaced on every publish
// (force push, one commit). Never edit it by hand, and never merge it into main.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BRANCH = 'gh-pages'
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts })
const out = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...opts }).trim()

const remote = out('git', ['remote', 'get-url', 'origin'], { cwd: root })
const sourceCommit = out('git', ['rev-parse', '--short', 'HEAD'], { cwd: root })
const dirty = out('git', ['status', '--porcelain'], { cwd: root }) !== ''

// The build runs `tsc -b` first, so a type error stops the publish rather than shipping past it.
// npm is a .cmd script on Windows, which needs a shell.
run('npm', ['run', 'build'], { cwd: root, shell: process.platform === 'win32' })

const dist = join(root, 'dist')
// Without this, Pages runs the output through Jekyll, which silently drops any file or directory
// whose name starts with an underscore — which is most asset-hashing schemes.
writeFileSync(join(dist, '.nojekyll'), '')

const work = mkdtempSync(join(tmpdir(), 'epsilon-pages-'))
try {
  cpSync(dist, work, { recursive: true })
  run('git', ['init', '-q', '-b', BRANCH], { cwd: work })
  run('git', ['add', '-A'], { cwd: work })
  const message = `Publish ${sourceCommit}${dirty ? ' (with uncommitted changes)' : ''}`
  run('git', ['commit', '-q', '-m', message], { cwd: work })
  run('git', ['push', '-q', '--force', remote, BRANCH], { cwd: work })
  console.log(`\nPublished ${message} to ${BRANCH}`)
  if (dirty) {
    console.log('NOTE: the working tree had uncommitted changes, so the site is ahead of main.')
  }
  console.log('GitHub Pages usually updates within a minute.')
} finally {
  rmSync(work, { recursive: true, force: true })
}
