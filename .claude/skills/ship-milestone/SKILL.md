---
name: ship-milestone
description: Implement one named Nebula milestone from PROGRESS.md end to end, verify it against its acceptance criteria, update tracking docs, and stop. Manually invoked only — pass the milestone ID as an argument, e.g. "/ship-milestone M2".
disable-model-invocation: true
---

# Ship Milestone

Implements exactly one milestone from `PROGRESS.md` — no more, no less —
and leaves the repository in a state where the next session can pick up
cleanly.

## Input

The milestone to ship is given via `$ARGUMENTS` (e.g. `M2`, or
`M2 — GitHub repository data pipeline`). If `$ARGUMENTS` is empty or does
not match a milestone heading in `PROGRESS.md`, stop and ask which
milestone to ship rather than guessing.

## Procedure

1. **Read `CLAUDE.md`.** Re-ground in the operating rules before touching
   anything: approved stack, strict TypeScript, deterministic layouts,
   accessibility, performance, secret handling, no-unrelated-refactors, and
   the commit/push/deploy permission requirement.
2. **Read `PROGRESS.md`.** Find the requested milestone's objective,
   status, acceptance criteria, dependencies, relevant files, required
   tests, and unresolved decisions. Confirm its dependencies are actually
   `completed` — if not, stop and report the blocker instead of building
   on top of an incomplete dependency.
3. **Inspect relevant specifications.** Read whichever of
   `docs/PRODUCT_SPEC.md`, `docs/EXPERIENCE_SPEC.md`,
   `docs/VISUAL_LANGUAGE.md`, `docs/DATA_MODEL.md`, `docs/ARCHITECTURE.md`,
   and `docs/DECISIONS.md` bear on this milestone's scope.
4. **Inspect the existing implementation.** Read the current state of the
   "relevant files" for this milestone (and anything they depend on)
   before writing or changing anything. Do not assume — verify what
   already exists and why.
5. **Identify the exact acceptance criteria.** Restate them concretely
   (as checkable conditions) before writing code, so "done" has a fixed
   definition going in.
6. **Implement only the requested milestone.** Build what the acceptance
   criteria require. Do not start work that belongs to a later milestone,
   even if it seems like a natural next step. Do not refactor unrelated
   code or add speculative abstractions — see `CLAUDE.md`.
7. **Run appropriate checks.** Lint, strict type-check, unit tests,
   Playwright (where relevant to this milestone), and a production build.
   Use the `/run` skill to exercise the app and the `/verify` skill to
   confirm the change actually works end-to-end, not just that it
   compiles.
8. **Invoke specialist reviewers when useful.** For 3D/rendering work, use
   `threejs-reviewer`. For anything touching UI, navigation, or content,
   use `accessibility-reviewer`. Consider `independent-verifier` for a
   fresh-context check against the acceptance criteria before calling the
   milestone done.
9. **Fix verified problems.** Address findings that are confirmed real;
   don't act on speculative or unverified findings without checking them
   first.
10. **Update `PROGRESS.md`.** Set the milestone's status accurately
    (`completed` only if every acceptance criterion is actually met and
    verified; otherwise `in progress` or `blocked` with the specific
    blocker named). Update relevant files, tests required, and unresolved
    decisions if they changed during implementation.
11. **Append to `AUDIT_LOG.md`.** Record this milestone's work as one or
    more append-only entries: timestamp, objective, context inspected,
    actions performed, files changed, commands executed (with real
    output), tests/checks performed and their actual results, decisions
    made, unresolved risks, git status, and next action.
12. **Stop after the requested milestone.** Do not silently continue into
    the next milestone. Report what was done, what was verified, what
    (if anything) failed or was skipped, and that the session is stopping
    here per `CLAUDE.md`.

## Non-negotiables

- Never commit, push, or deploy without explicit, in-the-moment permission
  — completing the milestone is not itself permission.
- Never report a check as passed without real command output behind it.
  If a check could not be run, say so explicitly, in the conversation and
  in `AUDIT_LOG.md`.
- Never move on to the next milestone in the same invocation.
