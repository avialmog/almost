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
    // Node by default, jsdom only where a component actually needs a document. Every test
    // file gets its own environment, so defaulting to jsdom cost 1.1 seconds of setup per
    // file — 94% of the whole suite's running time for the numerics modules, which never
    // touch the DOM.
    environment: 'node',
    environmentMatchGlobs: [['src/**/*.test.tsx', 'jsdom']],
  },
})
