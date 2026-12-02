import { defineConfig } from 'vite'
import { builtinModules } from 'node:module'

export default defineConfig({
  build: {
    ssr: 'src/server/index.ts',
    outDir: 'dist/api',
    rollupOptions: {
      external: ['express', 'better-sqlite3', ...builtinModules, ...builtinModules.map((name) => `node:${name}`)],
      output: { entryFileNames: 'index.js' },
    },
  },
})
