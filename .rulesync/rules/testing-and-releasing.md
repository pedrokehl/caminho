---
root: false
targets: ["*"]
description: "Testing conventions and the release process"
globs: ["test/**/*.ts", "package.json", "jsr.json", ".github/**/*"]
---

# Testing

- Coverage thresholds are **100%** for statements, branches, functions, and lines. New branches
  need tests in the same change; prefer unit tests for helper branches and integration tests for
  flow behavior.
- Bug fixes follow TDD: write the failing regression test first, verify it fails, then fix.
- Timing-sensitive assertions are banned; assert ordering properties and counts, not exact
  interleavings of step logs. Real-clock sleeps in tests should stay in the low milliseconds.

# AI rules

- `.rulesync/rules/` is the only committed source of truth for agent rules. The generated configs
  (`AGENTS.md`, `CLAUDE.md`, `.agents/`, `.claude/`, `.cursor/`) are gitignored; regenerate them
  locally with `npx rulesync generate --targets agentsmd,claudecode,cursor`.

# Releasing

1. Bump the version in **both** `package.json` and `jsr.json`.
2. Update `CHANGELOG.md`, moving entries from Unreleased to the new version.
3. Publishing to npm and jsr happens via the `publish-npm.yml` and `publish-jsr.yml` workflows
   (npm uses trusted publishing; jsr publishes `src/` directly, so `src` must compile standalone).
