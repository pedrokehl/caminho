import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'tsdown'

// rolldown-plugin-dts deletes .d.{m,c}ts.map assets when dts.sourcemap is false
// without removing the trailing sourceMappingURL footer added by sourcemap: true
function stripDanglingDtsSourcemapComments(outDir: string) {
  for (const file of fs.readdirSync(outDir)) {
    if (!/\.d\.[mc]?ts$/.test(file)) continue
    const filePath = path.join(outDir, file)
    const content = fs.readFileSync(filePath, 'utf8')
    const cleaned = content.replace(/\n\/\/# sourceMappingURL=.*\n?$/, '\n')
    if (cleaned !== content) fs.writeFileSync(filePath, cleaned)
  }
}

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  tsconfig: './tsconfig.base.json',
  hooks: {
    'build:done'(ctx) {
      stripDanglingDtsSourcemapComments(ctx.options.outDir)
    },
  },
  // target is read from engines.node; dependencies (rxjs) stay external by default
})
