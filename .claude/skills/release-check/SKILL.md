---
name: release-check
description: Manually invoked pre-release verification pass — git status, secret scan, lint, strict type-check, unit tests, Playwright, production build, mobile/accessibility/reduced-motion/WebGL-fallback checks, metadata and social previews, and documentation currency. Never deploys, commits, pushes, or publishes.
disable-model-invocation: true
---

# Release Check

A full, honest verification pass before Nebula could be released. This
skill only checks and reports — it never commits, pushes, deploys, or
publishes anything, under any circumstance, even if everything passes.

## Procedure

1. **Inspect git status.** Confirm what's staged, unstaged, and untracked,
   and understand the actual diff being verified.
2. **Scan for accidental secrets.** Check for tokens, keys, or `.env`
   contents that might have been committed or staged.
3. **Run lint.** Full-project lint, not a partial/staged-files-only run.
4. **Run strict type checking.** The full TypeScript check per the
   `strict` configuration required by `CLAUDE.md`.
5. **Run unit tests.** The full unit test suite.
6. **Run Playwright tests.** The full end-to-end suite, across the
   viewports configured for the project.
7. **Run the production build.** A real `next build` (or equivalent),
   not just dev-mode.
8. **Use `/verify`.** Exercise the actual built/running app end-to-end to
   confirm real behavior matches expectations, beyond what the automated
   suites cover.
9. **Inspect mobile behaviour.** Confirm the app behaves correctly on a
   mobile viewport/emulation, not just desktop.
10. **Inspect accessibility.** Keyboard traversal, focus visibility,
    screen-reader labels, and color-independence per
    `docs/EXPERIENCE_SPEC.md`.
11. **Inspect reduced-motion behaviour.** Confirm `prefers-reduced-motion`
    and the in-app reduced-motion option both work as specified.
12. **Inspect WebGL fallback.** Confirm the app degrades to the accessible
    2D experience when WebGL is unavailable, rather than breaking.
13. **Inspect project metadata.** Titles, descriptions, favicons, and any
    other per-page metadata are correct and complete.
14. **Inspect social previews.** Open Graph/Twitter card content renders
    correctly for the landing page and, if applicable, project pages.
15. **Update documentation.** Bring `docs/*.md`, `PROGRESS.md`, and any
    other affected documentation up to date with the actual, verified
    state of the app.
16. **Append to `AUDIT_LOG.md`.** Record every check run in this pass with
    its real command and real result — pass, fail, or not-run-and-why.

## Non-negotiables

- **Never deploy, commit, push, or publish**, regardless of how many
  checks pass. This skill's job ends at "here is the verified state" —
  the decision and action to ship belongs to the user, per `CLAUDE.md`.
- Report every failed or skipped check honestly. A check that could not be
  run (missing tool, no network, etc.) is reported as not run — never
  implied to have passed.
