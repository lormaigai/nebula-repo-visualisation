# PROGRESS.md — Nebula Milestones

Status values: `not started`, `in progress`, `blocked`, `completed`.

This file is updated whenever a milestone's status, scope, or open
questions change. See `AUDIT_LOG.md` for the step-by-step history behind
these updates.

---

## M0 — Project operating system and specifications

- **Objective:** Establish the project's governance layer — operating
  rules, progress tracking, audit logging, product/experience/visual/data/
  architecture specs, decision log, invocable skills, and reviewer
  subagents — before any application code exists.
- **Status:** completed (spec set subsequently revised pre-M1 — see
  `AUDIT_LOG.md` Entry 3 and decisions D011–D017; the revision fixed
  contradictions and ownership gaps found by an independent spec audit)
- **Acceptance criteria:**
  - `CLAUDE.md`, `PROGRESS.md`, `AUDIT_LOG.md` exist at the repo root.
  - `docs/PRODUCT_SPEC.md`, `docs/EXPERIENCE_SPEC.md`,
    `docs/VISUAL_LANGUAGE.md`, `docs/DATA_MODEL.md`, `docs/ARCHITECTURE.md`,
    `docs/DECISIONS.md` all exist.
  - `.claude/skills/ship-milestone/SKILL.md`,
    `.claude/skills/visual-qa/SKILL.md`,
    `.claude/skills/github-data-audit/SKILL.md`,
    `.claude/skills/release-check/SKILL.md` exist with valid frontmatter.
  - `.claude/agents/threejs-reviewer.md`,
    `.claude/agents/accessibility-reviewer.md`,
    `.claude/agents/independent-verifier.md` exist with valid frontmatter.
  - No `package.json`, no Next.js scaffold, no application source code, no
    external service calls, no commits.
- **Dependencies:** none
- **Relevant files:** `CLAUDE.md`, `PROGRESS.md`, `AUDIT_LOG.md`, `docs/*.md`,
  `.claude/skills/*/SKILL.md`, `.claude/agents/*.md`
- **Tests required:** none automatable pre-scaffold; verified by manual
  frontmatter validation and a file-existence check (see `AUDIT_LOG.md`).
- **Unresolved decisions:** none remaining — the route structure,
  revalidation interval, PRNG/collision algorithm, override file format,
  fork policy, and numeric performance budgets were all finalized in the
  pre-M1 spec revision (D011–D017).

---

## M1 — Next.js foundation and design-system shell

- **Objective:** Scaffold the Next.js App Router project with strict
  TypeScript, Tailwind CSS, base layout, typography, design tokens, and
  site-level metadata. No GitHub data integration yet — static shell only.
- **Status:** completed — see `AUDIT_LOG.md` Entry 4
- **Acceptance criteria:**
  - `next build` completes with no errors.
  - `tsconfig.json` is strict (`strict: true` plus the additional checks
    named in `CLAUDE.md`).
  - Route shell renders: landing page (`/`), empty `/universe`, and a
    stub `/projects` route, per the finalized routes in
    `docs/ARCHITECTURE.md` (D011).
  - Site-level metadata scaffolding exists: page titles, description, and
    base Open Graph tags (per-project OG comes in M3).
  - Lint and formatting are configured and pass.
  - Only approved-stack dependencies are installed.
- **Dependencies:** M0
- **Relevant files:** `package.json`, `tsconfig.json`, `next.config.ts`,
  `postcss.config.mjs` (Tailwind v4 has no separate `tailwind.config.*`),
  `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`,
  `app/layout.tsx`, `app/page.tsx`, `app/globals.css`,
  `app/universe/page.tsx`, `app/projects/page.tsx`
- **Tests required:** type-check, lint, production build — all run with
  real output; see `AUDIT_LOG.md` Entry 4. (Playwright is not required
  until M3.)
- **Unresolved decisions:** exact design tokens and typography scale
  remain provisional (palette direction is set in
  `docs/VISUAL_LANGUAGE.md`; the CSS custom properties added in
  `app/globals.css` for this milestone are explicitly placeholder values;
  final values are fixed and recorded in `docs/VISUAL_LANGUAGE.md` during
  M4's design pass).

---

## M2 — GitHub repository data pipeline

- **Objective:** Fetch public GitHub repositories server-side via Octokit,
  normalize them per `docs/DATA_MODEL.md` (including derived fields and
  the fork policy), and implement caching, revalidation, pagination, and
  an optional server-only token.
- **Status:** completed — see `AUDIT_LOG.md` Entry 6
- **Acceptance criteria:**
  - Repository list loads with full pagination (not just the first page)
    as exactly one paginated call series — no per-repo calls in the list
    phase (`languages`, `readme`, `releases`, `openPullRequests` are
    selection-phase only, per `docs/DATA_MODEL.md`). ✅ `getRepositories()`
    calls `client.paginate(client.rest.repos.listForUser, ...)` exactly
    once; no other GitHub endpoint is called anywhere in `lib/github/*`.
  - Normalized fields populate per `docs/DATA_MODEL.md`, including the
    derived fields (`projectStatus` default, comet eligibility,
    black-hole gating, `hasLiveDemo`, category fallback chain ending in
    `"uncharted"`). ✅ implemented in `lib/github/normalize.ts`, unit
    tested field-by-field including the required black-hole negative
    case.
  - Fork policy implemented: `fork: true` repos excluded unless
    `includeFork: true` (D012). ✅ `lib/github/filter.ts`, unit tested
    both directions; the special `.github` repo is also excluded per
    `docs/DATA_MODEL.md`'s route-param note.
  - Override merge implemented from `data/overrides.ts` / `data/site.ts`,
    with a build-time warning for override keys matching no repository.
    ✅ `warnUnmatchedOverrides()` in `lib/github/repositories.ts`, unit
    tested (warns / does not warn).
  - Revalidation is 3600 s for list and detail data (D013). ✅ implemented
    via a custom `request.fetch` wrapper in `lib/github/client.ts`
    injecting `next: { revalidate }` — required because Octokit's fetch
    wrapper does not pass arbitrary `request` options through to `fetch`
    (confirmed by reading `@octokit/request`'s source). Detail-data
    fetching itself (`languages`/`readme`/`releases`) is out of scope for
    M2 (selection-phase, owned by M3/M5) — only the list-phase
    revalidation configuration is built and tested here.
  - No token or secret is ever sent to the client. ✅ token read only from
    `process.env.GITHUB_TOKEN` server-side; unit tested that it never
    appears in `FetchRepositoriesResult`'s serialized output.
  - Loading, genuinely-empty, and request-failed are **three distinct,
    honest states** (rate-limit failures detected specifically), per
    `docs/ARCHITECTURE.md` — not one generic degradation. ✅
    `FetchRepositoriesResult` is a `success | empty | error` discriminated
    union; rate-limit (429, and 403 via either `x-ratelimit-remaining: 0`
    or `retry-after`) is classified separately from generic `api`/`network`
    errors. "Loading" itself is a UI-layer concern with no consuming page
    yet (M3+); this pipeline's contract supports it (an in-flight
    `Promise`).
- **Dependencies:** M1
- **Relevant files:** `lib/github/types.ts`, `lib/github/client.ts`,
  `lib/github/normalize.ts`, `lib/github/filter.ts`, `lib/github/sort.ts`,
  `lib/github/errors.ts`, `lib/github/repositories.ts`,
  `lib/github/*.test.ts`, `lib/github/test-fixtures.ts`,
  `data/overrides.ts`, `data/site.ts`
- **Tests required:** unit tests for normalization, override merging,
  derived fields, and fork policy; integration test against fixture/mock
  GitHub responses covering error/empty/rate-limit cases; a
  `github-data-audit` skill run. All done — 57 tests via Node's built-in
  `node:test` runner (no new test-framework dependency added; see
  `AUDIT_LOG.md` Entry 6), plus a `github-data-audit` pass (Entry 6) that
  additionally ran the real pipeline against the live GitHub API for
  `lormaigai`.
- **Unresolved decisions:** none blocking. `data/site.ts`'s
  `topicCategoryMap` is intentionally empty pending real author curation
  (every repository currently falls through to `primaryLanguage` /
  `"uncharted"`) — not a defect, just uncurated content for a later pass.
  D018 (added this milestone) documents disabling Octokit's built-in
  retry/throttling in favor of immediate, honest error classification.

---

## M3 — Accessible two-dimensional portfolio

- **Objective:** Build the non-WebGL, fully accessible experience:
  `/projects` (semantic list with search, filters, and date-grouped
  timeline equivalent), `/projects/[repository]` detail pages, and
  `/about` — all working with no 3D rendering at all.
- **Status:** not started
- **Acceptance criteria:**
  - `/projects` renders a semantic, server-rendered list; browsing and
    links work with JavaScript disabled; search and filters (language,
    category, status, has-live-demo, featured) work as progressive
    enhancement; a year-grouped or date-sorted view provides the timeline
    equivalent.
  - `/projects/[repository]` renders the full content checklist from
    `docs/EXPERIENCE_SPEC.md` as visible text/links: status, category,
    languages, award, relationships (linked), influencedProjects (linked,
    influence/legacy framing), experimental status, README (sanitized,
    heading-normalized, per the README rendering rules), screenshots with
    alt text, releases, and open PRs.
  - `/about` exists and is reachable from the site shell.
  - Per-project Open Graph/social metadata renders on detail pages.
  - Fully keyboard-navigable with visible focus throughout; screen-reader
    labels present on all interactive elements.
  - Functions correctly with WebGL unavailable or disabled.
  - Passes an `accessibility-reviewer` review with no critical/high
    findings.
- **Dependencies:** M2
- **Relevant files:** `app/projects/*`, `app/about/*`, accessible
  list/detail components
- **Tests required:** Playwright accessibility pass (axe or equivalent)
  including keyboard-only traversal and a JS-disabled smoke test;
  `accessibility-reviewer` agent review.
- **Unresolved decisions:** none — route naming resolved by D011.

---

## M4 — Deterministic three-dimensional galaxy

- **Objective:** Implement the React Three Fiber galaxy scene using the
  deterministic layout engine (D014), the camera architecture (D015), the
  galaxy accessibility model in `docs/EXPERIENCE_SPEC.md`, and the galaxy
  search/filter DOM controls, within the performance budgets (D016).
- **Status:** not started
- **Acceptance criteria:**
  - Identical repository data produces identical star positions across
    reloads and sessions, and adding one repository leaves prior
    positions unchanged except direct collisions (both verified by the
    layout unit tests specified in `docs/DATA_MODEL.md`).
  - Pan, zoom, and rotate work by mouse, touch (rotate/pan/pinch), and
    keyboard (arrows/Shift+arrows/`+`/`-`/`0`), per
    `docs/ARCHITECTURE.md`.
  - Star keyboard navigation is a single-Tab-stop composite widget
    (roving tabindex / `aria-activedescendant`) with a visible DOM focus
    ring synced to the star's screen position; hover and keyboard focus
    surface the same information card.
  - Galaxy search and filter DOM controls work by mouse, touch, and
    keyboard, filtering over already-loaded list data with no GitHub
    requests per keystroke.
  - WebGL detection is client-side context creation; failure renders the
    accessible experience inline (with `?repo=` deep links resolving to
    the project's accessible detail), and `webglcontextlost` degrades
    gracefully — no blank/frozen canvas.
  - Rendering budgets hold (D016): stars as one InstancedMesh, ≤ 100 draw
    calls, DPR capped 2/1.5, loops pause when hidden, 3D chunk
    lazy-loaded on `/universe` only and ≤ 400 KB gzip, non-3D routes ship
    no Three.js.
  - Frame rate ≥ 30 fps sustained on mid-tier mobile emulation; degrades
    gracefully, never crashes the tab.
- **Dependencies:** M2, M3 (the non-WebGL fallback must already exist)
- **Relevant files:** `components/galaxy/*`, `lib/layout/*`
- **Tests required:** deterministic-layout unit tests (reproducibility +
  add-a-repo stability), Playwright keyboard-navigation test for the
  composite widget, `threejs-reviewer` agent review, `visual-qa` skill
  run against the budgets.
- **Unresolved decisions:** none — PRNG and collision approach resolved
  by D014; budgets by D016. Final palette/typography values are fixed in
  this milestone's design pass and recorded in
  `docs/VISUAL_LANGUAGE.md`.

---

## M5 — Repository fly-in and project solar system

- **Objective:** Camera fly-in to a selected star (per the D015 state
  machine) and a project solar system of planets (source, demo, README,
  screenshots, architecture, docs, releases) plus PR comets, with
  shareable URL state and clear return controls.
- **Status:** not started
- **Acceptance criteria:**
  - Selecting a star sets `?repo=<name>` on `/universe` so the project is
    directly linkable; loading that URL opens with the star selected; the
    solar system links to the canonical `/projects/[repository]` page.
  - Only planets for content that actually exists are rendered; the
    selection-phase data (`languages`, `readme`, `releases`,
    `openPullRequests`) is fetched only at selection time with its own
    loading state.
  - PR comets render from `openPullRequests` (never from
    `openIssueCount`), capped at 5, with the full PR list in the DOM
    panel.
  - Surrounding stars dim via instance attributes but never disappear or
    unmount; the selected star stays anchored.
  - Escape, browser Back (popstate), and the explicit close control all
    return to the galaxy's prior state (camera pose, filters, search)
    through the same code path, and focus returns to the triggering
    element; the detail panel is a focus-trapped DOM dialog; Escape
    closes the innermost layer first.
  - Camera transitions are interruptible (fast-forward semantics per
    D015) and reduced motion replaces them with a ~200 ms crossfade cut.
- **Dependencies:** M4
- **Relevant files:** `components/solar-system/*`,
  `app/projects/[repository]/*`
- **Tests required:** Playwright interaction tests for selection/return
  (mouse and keyboard, including Back-button focus return and reduced-
  motion mode), `threejs-reviewer` review, `accessibility-reviewer`
  review of the dialog/URL-state interaction.
- **Unresolved decisions:** none — camera library, state machine, and
  interruption semantics resolved by D015 (exact easing curve values are
  an implementation detail within it).

---

## M6 — Constellations, clouds, wormholes, comets and timeline

- **Objective:** Layer in constellations, nebula clouds, dark stars, black
  holes, wormholes, galaxy comets, and the timeline scrubber, all driven
  by real repository data and explicit relationship data.
- **Status:** not started
- **Acceptance criteria:**
  - Constellations and wormholes are driven by explicit data
    (`category`, `relationships`, `influencedProjects`), never inferred at
    random; wormholes exist only for explicitly authored relationships.
  - Dark stars render for derived-or-overridden `dormant` status; black
    holes render **only** for `archived` repos with a non-empty
    `influencedProjects` override — an archived repo without one is
    verifiably never rendered as a black hole (the negative case is
    tested).
  - Galaxy comets render for `experimental` or ≤ 90-day-old repositories
    (per `docs/DATA_MODEL.md`); PR comets remain solar-system-only.
  - Nebula clouds (≤ 8 billboard sprites) never obscure navigation,
    labels, or focus indicators.
  - The timeline scrubber is a labeled range input, operable by keyboard
    and covered by a Playwright test, and filters the galaxy by actual
    `createdAt` data; the `/projects` date-grouped view remains its
    non-WebGL equivalent.
  - Under reduced motion: comet trails and wormhole animation are
    disabled and the activity pulse degrades to a static brightness tier
    — information is preserved without motion.
  - Draw-call and frame-rate budgets (D016) still hold with all effects
    enabled.
- **Dependencies:** M5
- **Relevant files:**
  `components/galaxy/constellations.tsx`,
  `components/galaxy/clouds.tsx`,
  `components/galaxy/wormholes.tsx`,
  `components/galaxy/comets.tsx`,
  `components/galaxy/timeline.tsx`
- **Tests required:** unit tests for dark-star/black-hole/comet
  eligibility (including the archived-without-influence negative case),
  Playwright timeline keyboard test, `visual-qa` skill run,
  `threejs-reviewer` review, validation of relationship/override data
  against `docs/DATA_MODEL.md`.
- **Unresolved decisions:** none — the override authoring format is
  `data/overrides.ts` per `docs/DATA_MODEL.md`.

---

## M7 — Mobile, accessibility, performance and visual polish

- **Objective:** Full responsive and touch pass, reduced-motion coverage,
  enforcement of the D016 performance budgets, and a final visual pass
  against `docs/VISUAL_LANGUAGE.md`'s visual-quality acceptance criteria.
- **Status:** not started
- **Acceptance criteria:**
  - All D016 budgets verified on mid-tier mobile emulation with real
    measurements: LCP ≤ 2.5 s, CLS < 0.1, TBT < 200 ms on HTML routes;
    `/universe` interactive ≤ 4 s; ≥ 30 fps sustained; JS budgets held.
  - `prefers-reduced-motion` **and** the manual toggle are respected
    across every animated surface; the toggle is reachable from the site
    shell on every route (deep links included), per
    `docs/ARCHITECTURE.md`.
  - In-canvas touch targets (stars, planets, comets) have ≥ 44 px
    effective hit areas; DOM touch targets meet the same minimum.
  - Every visual-quality acceptance criterion in
    `docs/VISUAL_LANGUAGE.md` passes (label contrast at rest, clouds
    behind content, calm idle, distinct treatments, no obscured names,
    obvious selection feedback).
  - `visual-qa` and `accessibility-reviewer` both pass with no critical
    or high findings.
- **Dependencies:** M6
- **Relevant files:** cross-cutting; touches most of `app/` and
  `components/`
- **Tests required:** `visual-qa` skill run, `accessibility-reviewer`
  review, Lighthouse (or equivalent) performance measurement against
  D016.
- **Unresolved decisions:** none — numeric budgets resolved by D016.

---

## M8 — Production verification and deployment

- **Objective:** Run a full release-check pass and, only with explicit
  user permission, deploy to Vercel.
- **Status:** not started
- **Acceptance criteria:**
  - `release-check` skill passes (lint, strict type-check, unit tests,
    Playwright, production build, accessibility/reduced-motion/WebGL-
    fallback checks, metadata and social previews — built in M1/M3 — and
    no accidental secrets).
  - `independent-verifier` confirms milestone acceptance criteria are
    actually met, not just claimed.
  - Explicit user permission is recorded before any commit, push, or
    deploy occurs.
- **Dependencies:** M7
- **Relevant files:** none (verification-only milestone)
- **Tests required:** the full `release-check` suite.
- **Unresolved decisions:** production domain; whether any monitoring is
  added post-v1 (none is planned for v1 itself).
