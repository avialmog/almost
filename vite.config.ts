import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/**
 * The base path is the repository name, because the site is served from GitHub Pages at
 * /almost/ rather than at a domain root. Getting this wrong does not produce an error: the
 * HTML loads and every asset 404s, which looks like a broken site rather than a one-word
 * configuration mistake.
 */
export default defineConfig({
  base: '/almost/',
  plugins: [react()],
  test: {
    // Node by default, and jsdom only where a component actually needs a document. Every test
    // file gets its own environment, so defaulting to jsdom cost 1.1 seconds of setup per
    // file — 94% of the whole suite's running time for the numerics modules, which never
    // touch the DOM.
    //
    // A component test opts in with a docblock at the top of its own file:
    //
    //     // @vitest-environment jsdom
    //
    // which is where this belongs now. The `environmentMatchGlobs` option that used to do it
    // from here was removed in Vitest 4, and it failed loudly in the type-check rather than
    // quietly at run time — the better of the two ways for a removed option to go.
    environment: 'node',
    // The default reporter, plus one that writes the test count the About page displays. See
    // scripts/count-tests.ts for why the count has to come from the run rather than the source.
    reporters: ['default', new URL('./scripts/count-tests.ts', import.meta.url).pathname],
  },
})
