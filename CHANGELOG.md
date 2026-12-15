# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `LICENSE` file (ISC).
- `CHANGELOG.md` following Keep a Changelog format.
- Documentation for `fromArray`, `fromValue`, `fromFn`, error handling, emission order, and shared `maxItemsFlowing` semantics in `README.md`.
- AI-assistant guidelines in `AGENTS.md` (with `CLAUDE.md` pointer).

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
