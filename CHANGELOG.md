# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0](https://github.com/pedrokehl/caminho/compare/1.7.8...2.0.0) (2026-12-15)


### ⚠ BREAKING CHANGES

* Flows with inferred types now produce closed ValueBag types instead of `any`: accessing undeclared bag properties or passing undeclared keys to `reduce({ keep })` is a compile error, unannotated 1-arg `fromGenerator`/`fromFn` callbacks now infer `unknown` under `--strict`, and flows whose `fromGenerator`/`fromFn` declares a required `initialBag` parameter (or uses `.withInitialBag<T>()`) now require a matching argument in `run(initialBag)`. Annotate the entry-point parameter as `ValueBag` or call `.withInitialBag<ValueBag>()` to opt out and keep a flow untyped. `getNumberOfItemsFlowing()` is now internal and no longer part of the public `Caminho` type.
* Node ESM consumers now receive native ESM (`dist/index.mjs`) instead of CJS; use named imports (`import { fromArray } from 'caminho'`) instead of default imports. Deep type imports (e.g. `caminho/Caminho`) are no longer supported. Requires Node >= 18 and TypeScript >= 4.7.

### build

* overhaul build, packaging, e2e smoke tests, and CI ([4798158](https://github.com/pedrokehl/caminho/commit/47981587c60e3a88fd57cc70ffe32e26e169153f))


### Features

* add compile-time typed ValueBag inference across flow steps ([392443f](https://github.com/pedrokehl/caminho/commit/392443fdb8e3685427b06a30a24f2c88153c2959))

## [1.7.8](https://github.com/pedrokehl/caminho/compare/1.7.7...1.7.8) (2026-12-15)


### Performance Improvements

* replace per-item Date/logger allocations with performance.now() and no-op stubs (~6% higher throughput across pipe, reduce, and nested flows) ([c7b5979](https://github.com/pedrokehl/caminho/commit/c7b597998d3dfb29e7788a4a11780fbbb618b6e1))
* replace RxJS bufferTime with custom bufferSizeOrTimeout operator (~10% faster batching, no idle timers) ([c7b5979](https://github.com/pedrokehl/caminho/commit/c7b597998d3dfb29e7788a4a11780fbbb618b6e1))

## [1.7.7](https://github.com/pedrokehl/caminho/compare/1.7.6...1.7.7) (2026-12-15)


### Bug Fixes

* enforce atomic promise-based backpressure and close generators on teardown ([#69](https://github.com/pedrokehl/caminho/issues/69)) ([ed4ebd6](https://github.com/pedrokehl/caminho/commit/ed4ebd60f8acab570c4ba89011c57b044483277c))
* make filter() interface name optional and replace deprecated substr ([#70](https://github.com/pedrokehl/caminho/issues/70)) ([8b289b0](https://github.com/pedrokehl/caminho/commit/8b289b0aecd79c307d6360134a4525c5c702293b))
* prevent parallel() from mixing values across items when branches emit out of order ([#65](https://github.com/pedrokehl/caminho/issues/65)) ([2dc7f5f](https://github.com/pedrokehl/caminho/commit/2dc7f5f2136b5ed909bb222e5f7d39bb9f15d8b0))
* prevent reduce() keep values from leaking between concurrent runs ([#68](https://github.com/pedrokehl/caminho/issues/68)) ([50785f2](https://github.com/pedrokehl/caminho/commit/50785f2455c9e35dbb2ddead7140a70c44d6fedd))

## [1.7.6] - 2026-08-20

### Changed

- Update all dependencies and remove ESM5 build (#51).
- Adjust examples in `README.md` (#52).
- Use trusted publishing (OIDC) for npm releases (#53).

## [1.7.4] - 2025-03-03

### Fixed

- Add necessary `jsr.json` changes for JSR version releases.

## [1.7.3] - 2025-03-03

### Changed

- Bump `rxjs` from `7.8.1` to `7.8.2`.
- Bump all `devDependencies` to latest.
- Migrate ESLint configuration to flat config format.
- Bump `actions/checkout` to v4.

## [1.7.2] - 2024-08-19

### Fixed

- Track backpressure accounting per `runId` (`OperatorApplierWithRunId`) so errors during concurrent runs on a reused `Caminho` instance reset all pending items for the failed run instead of leaking ghost items until `maxItemsFlowing` stalls.

## [1.7.1] - 2024-08-08

### Fixed

- Prevent errors in `pipe()` from corrupting `maxItemsFlowing` backpressure accounting and stalling future runs.

### Changed

- Bump `braces` from `3.0.2` to `3.0.3`.

## [1.7.0] - 2024-03-18

### Added

- Support logging for `filter()` steps and forward filter errors to the `onStepFinished` callback.

### Fixed

- Prevent `reduce()` from decrementing backpressure counts to `-1`.

## [1.6.0] - 2024-03-13

### Added

- Invoke `onStepFinished` on step errors and pass the `error` to the callback.

### Changed

- **Breaking**: Remove the `keepLastValues` parameter from `run()`.

### Fixed

- Clone the `reduce()` `seed` per run (`structuredClone`) so mutating `acc` inside a reducer does not leak across runs.

## [1.5.0] - 2024-03-10

### Added

- Full web browser compatibility in addition to Node.js, Deno, and Bun, with ESM, ESM5, and CJS build outputs.

## [1.4.2] - 2024-03-10

### Fixed

- Remove base types that caused issues with JSR documentation generation.

## [1.4.1] - 2024-03-10

### Changed

- Improve method documentation and `README.md`.
- Remove unnecessary `@types/node` and `engines.node` requirements.
- Replace `prepublish` with `prepublishOnly`.
- Ensure `node_modules` is present when publishing to JSR.

## [1.4.0] - 2024-03-08

### Changed

- Rename `from` to `fromGenerator`.
- Update `rxjs` from `7.5.7` to `7.8.1` and update `devDependencies`.
- Select files for publishing to JSR and improve types and naming conventions.

## [1.3.3] - 2024-03-07

### Added

- Add publishing workflow for JSR (`@pedrokehl/caminho`).

## [1.3.2] - 2024-03-05

### Added

- Initial GitHub release with Concurrency, Batching, Parallelism, Backpressure, Filtering, Reduce, and Logging.
