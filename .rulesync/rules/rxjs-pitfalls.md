---
root: false
targets: ["*"]
description: "RxJS and async-generator pitfalls specific to this codebase"
globs: ["src/**/*.ts", "test/**/*.ts"]
---

# RxJS and async-generator pitfalls

Hard-earned lessons; check against these before changing operators.

## mergeMap emits in completion order

`mergeMap` with concurrency emits results as they finish, not as they arrived. Anything that
correlates two streams must match by item identity, never by index or arrival order. `zip` pairs
by index and silently corrupts data under variable latency.

## Async generator teardown is deferred

When rxjs unsubscribes `from(asyncGenerator)`, `iterator.return()` is queued: a generator suspended
at an internal `await` resumes, keeps executing until the next `yield`, and only then finalizes.
Side effects placed between an `await` and a `yield` (for example counters) can therefore run for
values that are never delivered. Keep generator bodies side-effect free or guard side effects
against torn-down runs.

## Microtask starvation

Flows made of immediately-resolving promises form one long microtask chain; `setTimeout`/
`setInterval` callbacks do not run until the chain ends. Consequences:

- Timer-based sampling or watchdogs around a running flow measure nothing; sample from inside the
  pipeline instead.
- Tests asserting exact interleavings of step logs are inherently brittle; assert ordering
  properties (first save before last generate, counts per step) instead of exact sequences.
