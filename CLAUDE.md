# CLAUDE.md — Nebula Operating Rules

Nebula is an interactive portfolio that visualizes public GitHub repositories
as a living universe: every repository is a star, related repositories form
constellations, and the galaxy is explorable in both a cinematic 3D mode and
a fully accessible 2D/HTML mode. Full product intent lives in
`docs/PRODUCT_SPEC.md` and `docs/EXPERIENCE_SPEC.md`.

This file governs how work gets done in this repository. It applies to every
milestone, every skill, and every agent.

## Approved stack

- Next.js (App Router)
- TypeScript, strict mode, no exceptions
- React
- Tailwind CSS
- React Three Fiber + Three.js + Drei
- Motion
- GitHub REST API via Octokit
- Playwright
- Vercel (deployment target only, not used pre-M8)

Version 1 uses **public GitHub repositories only**. Do not add a database, do
not add Supabase, do not add a Claude API integration, do not add
authentication, do not add an admin dashboard. If a future need for any of
these appears, record it in `docs/DECISIONS.md` as a proposal — do not build
it speculatively.

## Strict TypeScript

- `strict: true` (and friends: `noUncheckedIndexedAccess`,
  `noImplicitOverride`, etc.) once the project is scaffolded in M1. Never
  loosen strictness to unblock a build.
- No `any` used to paper over a modeling problem. No `@ts-ignore` /
  `@ts-expect-error` without a comment naming the underlying issue.
- Types for GitHub API data and local overrides must match
  `docs/DATA_MODEL.md`. If the model needs to change, update the doc in the
  same change.

## Inspect before editing

Before creating or changing any file: read what is already there. Never
overwrite existing work — application code, docs, config, or in-progress
scratch files — without first examining it and understanding why it exists.
If something looks stale or wrong, say so and ask rather than silently
replacing it.

## One milestone at a time

Work proceeds milestone by milestone as defined in `PROGRESS.md`. A session
implements the milestone it was asked to ship and stops — it does not drift
into the next milestone's scope, even if the next steps seem obvious. Use the
`ship-milestone` skill to drive this. Never silently start the next milestone
after finishing the requested one.

## Deterministic visual layouts

The galaxy layout must be a pure function of repository data: the same
repositories in the same state always produce the same star positions,
sizes, and constellation groupings across sessions and reloads. No
unseeded randomness. See `docs/DATA_MODEL.md` for the layout strategy
(stable ID, category anchor, seeded offset, collision avoidance, stable
ordering).

## Accessibility is core, not an add-on

Every feature ships with its accessible path considered from the start:
semantic HTML equivalents, full keyboard access, visible focus, reduced
motion, screen-reader labels, and no information conveyed by color alone.
The 2D accessible experience is a first-class product surface (see
`docs/EXPERIENCE_SPEC.md`), not a fallback bolted on later. WebGL must never
be a hard requirement to use the site.

## Performance requirements

- The galaxy scene must stay usable on mid-tier mobile GPUs: bounded draw
  calls, shared/reused geometries and materials, capped device pixel ratio,
  and animation loops that pause when not visible.
- Respect `prefers-reduced-motion` everywhere motion is used.
- Initial repository list load must be cheap; expensive per-repo detail
  (README, releases, languages breakdown) loads only on selection, per
  `docs/DATA_MODEL.md`.
- Concrete budgets are set per milestone in `PROGRESS.md` and checked with
  the `visual-qa` and `release-check` skills.

## Server-only secret handling

Any GitHub token used to raise API rate limits is read only in server-side
code (route handlers, server components, server actions) and is never sent
to the client, embedded in client bundles, or logged. Public, unauthenticated
GitHub REST API access is the default; a token is an optional enhancement.

## Testing and verification

- Every milestone runs the checks relevant to what changed: lint, strict
  type-check, unit tests, Playwright, and a production build, using `/run`
  or `/verify` where appropriate.
- Use the specialist reviewer agents (`threejs-reviewer`,
  `accessibility-reviewer`, `independent-verifier`) when the milestone
  touches their domain.
- A check that wasn't run is not a check that passed. Report failed or
  skipped checks honestly, with the actual command and output — never claim
  a test or command ran without real output to back it up.

## Documentation stays in sync

If a change affects product behavior, architecture, data model, visual
language, or a prior decision, update the relevant doc in `docs/` in the
same change. Documentation drift is treated as a bug.

## PROGRESS.md and AUDIT_LOG.md

- `PROGRESS.md` tracks every milestone's objective, status, acceptance
  criteria, dependencies, relevant files, required tests, and unresolved
  decisions. Update it whenever a milestone's status or scope changes.
- `AUDIT_LOG.md` is append-only. Record every meaningful work step:
  timestamp, objective, context inspected, actions performed, files
  touched, commands executed, tests/checks performed, results, decisions
  made, unresolved risks, git status, and next action. Never edit or
  delete a past entry — append corrections as new entries.

## Commit, push, and deploy discipline

Never commit, push, or deploy without explicit, in-the-moment permission
from the user. Completing a milestone is not itself permission. When
permission is given, state clearly what will be committed/pushed/deployed
before doing it.

## No unrelated refactors, no speculative abstraction

Fix and build only what the current milestone or task requires. Do not
refactor adjacent code, rename things "while we're in here," or introduce
abstractions for hypothetical future milestones. Three similar lines beat a
premature abstraction. If you notice unrelated issues, note them in
`PROGRESS.md` or `AUDIT_LOG.md` instead of fixing them inline.

## Honesty about failures

If a check fails, can't be run, or was skipped (missing tool, no browser,
no network), say so plainly in the conversation and in `AUDIT_LOG.md`.
Do not mark a milestone complete, or imply verification happened, based on
a check that didn't actually run.
