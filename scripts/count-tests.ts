import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Reporter, TestModule } from 'vitest/node'

/**
 * A reporter that writes down how many tests ran.
 *
 * The About page states the size of both test suites, and a number on a page is a claim like
 * any other: unverified, it is the first thing in a project to go stale and the one a reader is
 * least able to check. Two routes to keeping it true were tried before this one.
 *
 * Counting test declarations in the source does not work. A `.each` block is one declaration
 * and many tests, and a loop around `it` — which is how fourteen lessons are rendered in two
 * languages — is one declaration and twenty-eight tests. A scanner that handles the first still
 * reported 440 when the suite ran 472.
 *
 * `vitest list --json` does not work either: it collects without running and returned 431
 * against the same 472, because the loop that generates the tests has not executed yet.
 *
 * So the count comes from the run. This reporter writes `src/pages/test-count.json`, the page
 * imports it, and the number cannot drift because nobody maintains it. The file is committed,
 * so a reader cloning the repository sees the count of the last run rather than a zero, and a
 * change to it in a diff is a real change in the suite.
 *
 * The C# count is taken from the source, which is sound there in a way it is not here: xUnit
 * has no loop-generated tests in that project, so a [Fact] is one test and a [Theory] is one
 * per [InlineData] row, and those two patterns are exactly countable.
 */

const OUTPUT = join(import.meta.dirname, '..', 'src', 'pages', 'test-count.json')
const CSHARP = join(import.meta.dirname, '..', 'csharp')

function everyFileUnder(directory: string, suffix: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) out.push(...everyFileUnder(path, suffix))
    else if (entry.name.endsWith(suffix)) out.push(path)
  }
  return out
}

function countCSharpTests(): number {
  let total = 0
  for (const path of everyFileUnder(CSHARP, 'Tests.cs')) {
    const source = readFileSync(path, 'utf8')
    total += source.match(/\[Fact\]/g)?.length ?? 0
    total += source.match(/\[InlineData/g)?.length ?? 0
  }
  return total
}

export default class CountTests implements Reporter {
  onTestRunEnd(modules: readonly TestModule[]) {
    let typescript = 0
    for (const module of modules) {
      for (const _test of module.children.allTests()) typescript += 1
    }

    // Only a whole-suite run knows the whole suite. A filtered run — one file, one test name —
    // would otherwise overwrite the count with its own fragment, which is worse than not
    // writing at all, because the number would look maintained and be wrong.
    const files = everyFileUnder(join(import.meta.dirname, '..', 'src'), '.test.ts').length
    const tsx = everyFileUnder(join(import.meta.dirname, '..', 'src'), '.test.tsx').length
    if (modules.length < files + tsx) return

    const counts = { typescript, csharp: countCSharpTests(), files: modules.length }
    writeFileSync(OUTPUT, `${JSON.stringify(counts, null, 2)}\n`)
  }
}
