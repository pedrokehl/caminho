# Caminho

Caminho is an npm/jsr library for building efficient data pipelines in JavaScript environments.
It wraps RxJS to offer concurrency, batching, parallelism, and lossless backpressure behind a
small fluent API. Published as `caminho` on npm and `@pedrokehl/caminho` on jsr.

## Core concepts

- A flow starts from one of the `from*` entry points (`fromGenerator`, `fromArray`, `fromValue`, `fromFn`)
  and is defined by chaining steps: `pipe`, `parallel`, `batch` (a pipe option), `filter`, `reduce`.
- Each item travels through the flow inside a **ValueBag**: an object accumulating the values that
  steps declare via `provides`. Step functions receive the bag (or an array of bags for batch steps).
- `run(initialBag?)` executes the flow and resolves when the generator is done and every item has
  been processed by every step. A single Caminho instance can have multiple concurrent runs.
- `maxItemsFlowing` caps how many items exist in the flow at once (backpressure). The budget is
  shared between concurrent runs of the same instance.

## Repository layout

- `src/Caminho.ts` - the class chaining operators and executing runs
- `src/from.ts` - flow entry points
- `src/types.ts` - public types
- `src/operators/` - one file per operator, plus `helpers/`
- `src/utils/` - ValueBag helpers, `PendingDataControl` (backpressure accounting), loggers
- `test/unit`, `test/integration`, `test/property`, `test/types` - jest suites (ts-jest, fast-check, expect-type)
- `test/e2e` - packs the npm tarball and verifies CJS, ESM, and `nodenext` TypeScript consumers
- `benchmark/` - tinybench micro-benchmarks and end-to-end scripts

## Development workflow

- `npm test` runs jest with coverage; **coverage thresholds are 100%** on every metric and must stay there.
- `npm run lint` uses eslint with `complexity: max 4` per function; keep functions small.
- Keep comments succinct and only add them when necessary to explain non-obvious behavior or
  reasons (avoid restating what the code already says).
- `npm run build` bundles CJS, ESM, and per-format `.d.cts`/`.d.mts` declarations into `dist/` via `tsdown`.
- `npm run typecheck` runs `tsc --noEmit` against both `tsconfig.base.json` (`src/`) and `tsconfig.test.json` (`test/`), since `ts-jest` skips full type-checking under `isolatedModules: true`.
- `npm run test:e2e` packs the tarball and verifies CJS, ESM, and `nodenext` `.mts`/`.cts` consumers in an isolated scratch project.
- `npm run benchmark:micro` runs the tinybench micro-benchmark suite; CI runs `base` and PR
  back-to-back on the same runner and posts a comparison table on the PR.
- Bug fixes follow TDD: add a failing regression test first, then fix. Commit messages follow
  Conventional Commits (`fix:`, `feat:`, `perf:`, `chore:`, `test:`, `docs:`).

## Flow engine invariants

Violating any of these is a bug, even if all current tests pass. Add a regression test when you
find code that breaks one.

- **Streaming, never buffering**: Caminho must never hold the whole generated dataset in memory.
  With `maxItemsFlowing` set, at most that many items exist in the flow at once; any operator or
  join logic must hold at most O(maxItemsFlowing) items, not O(total items).
- **Item integrity**: Values from different items must never be mixed into the same ValueBag.
  `parallel()` tags each bag with a `PARALLEL_ITEM_ID` symbol and joins branch outputs by that id —
  never join concurrent branches by emission index, because concurrent steps emit in completion
  order. Steps receive a defensive copy of the bag: mutating a bag inside a step must not leak
  into other steps.
- **Emission order**: Steps emit in **completion order**, not generator order. This is consistent
  across pipe, batch, and parallel, and maximizes throughput. Do not "fix" ordering without an
  explicit design change.
- **Per-run isolation**: One Caminho instance supports concurrent `run()` calls. Any mutable state
  for a run must live inside the `operatorApplierWithRunId` closure, never in the operator's outer
  closure, which is shared by all runs.
- **Backpressure accounting (`PendingDataControl`)**: Admission is **atomic** via `acquireSlot`
  (counted synchronously before a waiter resolves) and acquired **before** pulling the next value
  from the generator. Unused slots on generator exhaustion are released via `releaseSlot` (which is
  a no-op if the bucket was already torn down). Decrements happen in the final tap of `run()` and
  in `filter`/`reduce` when they drop items. `run()` destroys the run's bucket in a `finally`,
  settling that run's queued waiters as canceled (`false`) so its generator closes cleanly and
  handing freed capacity to other runs. After any run finishes (success or error),
  `getNumberOfItemsFlowing()` must be 0, and the peak across concurrent runs must never exceed
  `maxItemsFlowing`.
- **Public API & typing invariants**: `ValueBag` defaults to `any` so explicitly untyped flows
  stay untyped (`SeededBag` preserves `ValueBag` when `I` is `any`). Typed bags are closed:
  `provides` overwrites existing keys via `Omit<Bag, P>`, `reduce({ keep })` constrains keys to
  `keyof Bag` on closed bags, and `Caminho<Bag, InitialBag>` enforces `run(initialBag)` whenever
  `fromGenerator`/`fromFn` declares a required `initialBag` parameter or `.withInitialBag<T>()` is
  used on `fromArray`/`fromValue`/0-arg flows. Entry points return the exported `InitialCaminho` /
  `Caminho` interfaces (never the unexported class with `private` fields) so downstream
  `declaration: true` builds don't hit `TS4094`. Every step function referenced in logs falls back
  to `fn.name`; keep step wrappers named functions.

## RxJS & async-generator pitfalls

- **`mergeMap` emits in completion order**: `mergeMap` with concurrency emits results as they
  finish, not as they arrived. Anything that correlates two streams must match by item identity,
  never by index or arrival order. `zip` pairs by index and silently corrupts data under variable
  latency.
- **`bufferTime` runs a permanent timer**: `bufferTime` keeps a timer running for the entire
  subscription and emits empty buffers. Use `bufferSizeOrTimeout` (`src/operators/helpers/`)
  instead: timer armed only when non-empty, measured from the first buffered item.
- **Async generator teardown is deferred**: When RxJS unsubscribes `from(asyncGenerator)`,
  `iterator.return()` is queued: a generator suspended at an internal `await` resumes, keeps
  executing until the next `yield`, and only then finalizes. Side effects placed between an `await`
  and a `yield` (for example counters) can therefore run for values that are never delivered. Keep
  generator bodies side-effect free or guard side effects against torn-down runs.
- **Microtask starvation**: Flows made of immediately-resolving promises form one long microtask
  chain; `setTimeout`/`setInterval` callbacks do not run until the chain ends. Sample memory from
  inside the pipeline rather than timers, and avoid timing-sensitive assertions on exact step-log
  interleavings.

## Testing & releasing

- Coverage thresholds are **100%** for statements, branches, functions, and lines. Prefer unit
  tests for helper branches and integration tests for flow behavior.
- Timing-sensitive assertions are banned; assert ordering properties and counts, not exact
  interleavings of step logs. Real-clock sleeps in tests should stay in the low milliseconds.
- Property-based tests live in `test/property/` (`fast-check`, keep `numRuns` around 15 so the suite
  stays fast).
- Releasing is automated via `release-please` (`.github/workflows/release-please.yml`, configured in
  `.github/release-please-config.json` and `.github/.release-please-manifest.json`):
  1. Commit messages (and squash-merged PR titles) must follow **Conventional Commits**, which
     directly control versioning and `CHANGELOG.md`:
     - `fix:` → patch release (*Bug Fixes*)
     - `perf:` → patch release (*Performance Improvements*)
     - `feat:` → minor release (*Features*)
     - `feat!:` / `fix!:` or `BREAKING CHANGE:` footer → major release
     - `docs:`, `chore:`, `refactor:`, `test:`, `ci:` → no release (hidden from changelog)
     - When a squash-merged PR warrants multiple or richer changelog bullets (e.g., perf numbers),
       use a `BEGIN_COMMIT_OVERRIDE` / `END_COMMIT_OVERRIDE` block in the PR description.
  2. Merging release-triggering commits to `master` automatically opens/updates a Release PR that
     bumps **both** `package.json` and `jsr.json` and updates `CHANGELOG.md`.
  3. Merging the Release PR creates the GitHub Release and tag, then publishes to npm (OIDC trusted
     publishing) and JSR (`src/` is published directly, so `src` must compile standalone).
