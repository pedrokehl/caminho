import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const e2eDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(e2eDir, '..', '..')
const skipBuild = process.argv.includes('--skip-build')

class E2EError extends Error {
  constructor(message, exitCode) {
    super(message)
    this.exitCode = exitCode
  }
}

function fail(step, result) {
  if (result.error) {
    console.error(result.error)
  }
  throw new E2EError(`E2E FAILED at: ${step}`, result.status ?? 1)
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: ['ignore', 'inherit', 'inherit'], ...options })
  if (result.status !== 0) {
    fail(`${command} ${args.join(' ')}`, result)
  }
  return result
}

function packTarball(destination) {
  const result = spawnSync('npm', ['pack', '--pack-destination', destination], {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  if (result.status !== 0) {
    fail('npm pack', result)
  }
  const tarballName = result.stdout.toString().trim().split('\n').pop()
  return path.join(destination, tarballName)
}

function assertCleanDeclarations(packageDir) {
  for (const dtsFile of ['dist/index.d.mts', 'dist/index.d.cts']) {
    const content = fs.readFileSync(path.join(packageDir, dtsFile), 'utf8')
    if (content.includes('sourceMappingURL=')) {
      throw new E2EError(`E2E FAILED: dangling sourceMappingURL in ${dtsFile}`, 1)
    }
  }
}

function setupScratchProject(tmpDir, tarballPath) {
  const scratchDir = path.join(tmpDir, 'app')
  const nodeModules = path.join(scratchDir, 'node_modules')
  const installedPkg = path.join(nodeModules, 'caminho')
  fs.mkdirSync(nodeModules, { recursive: true })

  run('tar', ['xzf', tarballPath, '-C', tmpDir])
  fs.renameSync(path.join(tmpDir, 'package'), installedPkg)
  assertCleanDeclarations(installedPkg)

  // Reuse runtime dependencies from the workspace instead of hitting the registry
  for (const dependency of ['rxjs', 'tslib']) {
    fs.symlinkSync(path.join(repoRoot, 'node_modules', dependency), path.join(nodeModules, dependency), 'dir')
  }

  for (const consumer of ['consumer.cjs', 'consumer.mjs']) {
    fs.copyFileSync(path.join(e2eDir, consumer), path.join(scratchDir, consumer))
  }
  for (const extension of ['mts', 'cts']) {
    fs.copyFileSync(path.join(e2eDir, 'consumer-types.ts'), path.join(scratchDir, `consumer-types.${extension}`))
  }
  return scratchDir
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caminho-e2e-'))
try {
  if (!skipBuild) {
    console.log('e2e: building')
    run('npm', ['run', 'build'], { cwd: repoRoot })
  }

  console.log('e2e: packing')
  const tarballPath = packTarball(tmpDir)
  const scratchDir = setupScratchProject(tmpDir, tarballPath)

  console.log('e2e: running CJS consumer')
  run('node', ['consumer.cjs'], { cwd: scratchDir })

  console.log('e2e: running ESM consumer')
  run('node', ['consumer.mjs'], { cwd: scratchDir })

  console.log('e2e: type-checking nodenext consumers (.mts and .cts)')
  const tscBin = path.join(repoRoot, 'node_modules', '.bin', 'tsc')
  run(tscBin, [
    '--declaration', '--emitDeclarationOnly', '--strict',
    '--module', 'nodenext', '--moduleResolution', 'nodenext',
    'consumer-types.mts', 'consumer-types.cts',
  ], { cwd: scratchDir })

  console.log('e2e: OK')
} catch (error) {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = error instanceof E2EError ? error.exitCode : 1
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true })
}
