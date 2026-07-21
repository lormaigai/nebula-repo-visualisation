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
- **Unresolved decisions:** none remaining — the provisional design
  tokens and typography scale were adopted as final in M4's design pass
  and are recorded in `docs/VISUAL_LANGUAGE.md` ("Final palette and
  typography").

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
- **Status:** completed — see `AUDIT_LOG.md` Entry 8
- **Acceptance criteria:**
  - `/projects` renders a semantic, server-rendered list; browsing and
    links work with JavaScript disabled; search and filters (language,
    category, status, has-live-demo, featured) work as progressive
    enhancement; a year-grouped or date-sorted view provides the timeline
    equivalent. ✅ `app/projects/page.tsx` + `app/projects/ProjectsExplorer.tsx`;
    verified with Playwright's JS-disabled context and a full axe pass.
  - `/projects/[repository]` renders the full content checklist from
    `docs/EXPERIENCE_SPEC.md` as visible text/links: status, category,
    languages, award, relationships (linked), influencedProjects (linked,
    influence/legacy framing), experimental status, README (sanitized,
    heading-normalized, per the README rendering rules), screenshots with
    alt text, releases, and open PRs. ✅ `app/projects/[repository]/page.tsx`;
    verified field-by-field against the checklist and against a real
    repository's rendered output.
  - `/about` exists and is reachable from the site shell. ✅ `app/about/page.tsx`,
    linked from `app/layout.tsx`'s header nav on every route.
  - Per-project Open Graph/social metadata renders on detail pages. ✅
    `generateMetadata()` in `app/projects/[repository]/page.tsx`.
  - Fully keyboard-navigable with visible focus throughout; screen-reader
    labels present on all interactive elements. ✅ Playwright keyboard tests
    cover the site shell, landing CTAs, the `/projects` filter form, and a
    real populated detail page's full link set (walked via repeated Tab).
  - Functions correctly with WebGL unavailable or disabled. ✅ trivially —
    no Three.js dependency exists anywhere in the project yet (M4+ scope).
  - Passes an `accessibility-reviewer` review with no critical/high
    findings. ✅ Ran mid-milestone; it found 2 high-severity issues (focus
    lost when "Clear filters" unmounted itself; GFM task-list checkboxes
    with no accessible name) and 4 lower-severity ones — all fixed, with
    new unit/e2e test coverage added for each; see Entry 8.
- **Dependencies:** M2
- **Relevant files:** `app/projects/page.tsx`, `app/projects/ProjectsExplorer.tsx`,
  `app/projects/[repository]/page.tsx`, `app/projects/[repository]/not-found.tsx`,
  `app/about/page.tsx`, `app/layout.tsx`, `lib/github/detail.ts`,
  `lib/markdown/render.ts`, `lib/projects/filter.ts`, `lib/projects/labels.ts`,
  `playwright.config.ts`, `e2e/*.spec.ts`
- **Tests required:** Playwright accessibility pass (axe or equivalent)
  including keyboard-only traversal and a JS-disabled smoke test;
  `accessibility-reviewer` agent review. Done — 32 Playwright tests
  (desktop + mobile) including axe scans (zero violations, including on a
  real content-rich detail page), keyboard traversal, and JS-disabled
  smoke tests; 106 unit tests via `node --test`; `accessibility-reviewer`
  review completed with findings fixed. See `AUDIT_LOG.md` Entry 8.
- **Unresolved decisions:** none blocking. `docs/EXPERIENCE_SPEC.md`'s
  "nearest caption" image-alt heuristic was scoped down to "author-provided
  alt text, else badge detection, else filename fallback" — true
  caption-detection would require cross-token markdown AST analysis beyond
  a per-token renderer hook; noted as a possible future refinement, not a
  blocker.

---

## M4 — Deterministic three-dimensional galaxy

- **Objective:** Implement the React Three Fiber galaxy scene using the
  deterministic layout engine (D014), the camera architecture (D015), the
  galaxy accessibility model in `docs/EXPERIENCE_SPEC.md`, and the galaxy
  search/filter DOM controls, within the performance budgets (D016).
- **Status:** completed — see `AUDIT_LOG.md` Entry 9
- **Acceptance criteria:**
  - Identical repository data produces identical star positions across
    reloads and sessions, and adding one repository leaves prior
    positions unchanged except direct collisions (both verified by the
    layout unit tests specified in `docs/DATA_MODEL.md`). ✅
    `lib/layout/layout.ts` (mulberry32 + FNV-1a, identity-hashed category
    anchors, global spatial-hash collision resolution in ascending-id
    order, seeded nudges + deterministic spiral overflow); 19 unit tests
    in `lib/layout/*.test.ts` including both required stability tests,
    input-order independence, and no-overlap invariants over crowded
    fixtures.
  - Pan, zoom, and rotate work by mouse, touch (rotate/pan/pinch), and
    keyboard (arrows/Shift+arrows/`+`/`-`/`0`). ✅ Drei `CameraControls`
    (D015, idle state only — fly-in is M5) in
    `components/galaxy/CameraRig.tsx`; mouse/touch are the library's
    native mappings; keyboard verified by Playwright (rotate, pan, zoom,
    and `0`-reset each assert real camera movement via the
    `window.__nebula` hook).
  - Star keyboard navigation is a single-Tab-stop composite widget with a
    visible DOM focus ring synced to the star's screen position; hover
    and keyboard focus surface the same information card. ✅
    `components/galaxy/StarListbox.tsx` (`aria-activedescendant`,
    stable-order options, arrows/Home/End; Enter/Space deliberately
    swallowed — selection is M5) + per-frame focus-ring/card projection
    in `components/galaxy/Stars.tsx`; Playwright asserts one-Tab-stop
    behavior, roving active descendant, ring/card visibility, and
    hover/focus card parity.
  - Galaxy search and filter DOM controls work by mouse, touch, and
    keyboard, with no GitHub requests per keystroke. ✅
    `components/galaxy/GalaxyControls.tsx` reusing `lib/projects/filter`
    semantics; Playwright asserts filtering works and records zero
    github.com requests during search.
  - WebGL detection is client-side context creation; failure renders the
    accessible experience inline with `?repo=` resolving to the
    accessible detail; `webglcontextlost` degrades gracefully. ✅
    `use-webgl-support.ts` probes before the 3D chunk downloads;
    `GalaxyFallback` renders `ProjectsExplorer` inline;
    `CanvasLifecycle.tsx` gives one restore attempt per loss event, then
    tears down. Playwright runs a WebGL-disabled Chromium and verifies
    the inline fallback and the deep-link redirect.
  - Rendering budgets hold (D016). ✅ Measured: stars are one
    InstancedMesh — 3 draw calls total (+ glow sprite Points + seeded
    background dust); DPR `[1,2]` fine-pointer / `[1,1.5]` coarse;
    frameloop `never` when hidden/offscreen, `demand` under reduced
    motion (Playwright verifies frames stop advancing), `always`
    otherwise; 3D chunk 243.9 KB gzip lazy-loaded on `/universe` only;
    zero Three.js bytes on `/`, `/projects`, `/projects/[repository]`,
    `/about` (network-capture measurement).
  - Frame rate ≥ 30 fps sustained on mid-tier mobile emulation. ✅ 50 fps
    measured over 3 s (including a drag interaction) on Pixel 7
    emulation with 4× CPU throttling; zero console errors.
- **Dependencies:** M2, M3 (the non-WebGL fallback must already exist)
- **Relevant files:** `components/galaxy/*`, `lib/layout/*`,
  `lib/motion/motion-preference.tsx`, `app/universe/*`, `app/layout.tsx`,
  `app/globals.css`, `e2e/galaxy.spec.ts`, `e2e/galaxy-fallback.spec.ts`
- **Tests required:** all done — deterministic-layout unit tests (19; 130
  unit tests total), Playwright composite-widget keyboard test (78 e2e
  tests pass, desktop + mobile, including axe on the live galaxy with
  zero violations), `threejs-reviewer` review (no critical/high; medium
  context-loss finding fixed, low findings fixed or recorded),
  `accessibility-reviewer` review (no critical/high; both medium
  findings fixed), and a manual visual-qa pass against the budgets
  (screenshots, error/empty/loading states, console errors — see
  `AUDIT_LOG.md` Entry 9).
- **Unresolved decisions:** none. Final palette/typography recorded in
  `docs/VISUAL_LANGUAGE.md` this milestone. Noted for later milestones:
  (a) non-3D routes ship ~151 KB gzip JS vs. D016's 130 KB budget —
  dominated by the Next 16/React 19 framework baseline, re-verified in
  M7; (b) activity brightness tiers freeze at mount (`now` captured
  once) — cosmetic, only visible in very long-lived tabs; (c) filter
  checkboxes are 24 px (AA floor) — M7 owns the ≥ 44 px DOM touch-target
  pass.

---

## M5 — Repository fly-in and project solar system

- **Objective:** Camera fly-in to a selected star (per the D015 state
  machine) and a project solar system of planets (source, demo, README,
  screenshots, architecture, docs, releases) plus PR comets, with
  shareable URL state and clear return controls.
- **Status:** completed — see `AUDIT_LOG.md` Entry 11. (The
  implementation was built in a prior session that ended without logging
  or verification; Entry 11 records the close-out: the missing checks
  run against it, both required reviews, and the fixes they produced.)
- **Acceptance criteria:**
  - Selecting a star sets `?repo=<name>` on `/universe` so the project is
    directly linkable; loading that URL opens with the star selected; the
    solar system links to the canonical `/projects/[repository]` page. ✅
    URL state via pushState (replaceState when retargeting star-to-star,
    so one Back/Escape always returns to the galaxy); deep-link, canonical-
    link, and retarget-return Playwright tests in `e2e/solar-system.spec.ts`.
  - Only planets for content that actually exists are rendered; the
    selection-phase data (`languages`, `readme`, `releases`,
    `openPullRequests`) is fetched only at selection time with its own
    loading state. ✅ `components/solar-system/model.ts` (pure view model,
    unit tested field-by-field, `detail: null` while loading renders only
    list-phase-provable planets); fetch via
    `app/api/repository-detail/[repository]/route.ts` +
    `use-repository-detail.ts` with distinct loading/error/rate-limit
    states rendered honestly in the panel.
  - PR comets render from `openPullRequests` (never from
    `openIssueCount`), capped at 5, with the full PR list in the DOM
    panel. ✅ `prCometsFor()` unit tests include the openIssueCount
    negative case and the cap; `DetailPanel.tsx` lists all PRs and says
    so when more than 5 exist.
  - Surrounding stars dim via instance attributes but never disappear or
    unmount; the selected star stays anchored. ✅ `Stars.tsx`
    per-instance color attribute (`SELECTION_DIM`), no unmounting; the
    selected star stays fully visible even if filters would exclude it.
  - Escape, browser Back (popstate), and the explicit close control all
    return to the galaxy's prior state (camera pose, filters, search)
    through the same code path, and focus returns to the triggering
    element; the detail panel is a focus-trapped DOM dialog; Escape
    closes the innermost layer first. ✅ one URL-driven flight driver in
    `Galaxy.tsx`; the panel is a native `<dialog>` via `showModal()`;
    Playwright covers Escape-layering, Back, close control, focus
    return, and filter/search survival. (Escape is two-step when the
    panel is open — innermost first per spec — while Back deselects in
    one step; confirmed intentional, encoded in tests.)
  - Camera transitions are interruptible (fast-forward semantics per
    D015) and reduced motion replaces them with a ~200 ms crossfade cut.
    ✅ fast-forward on drag/wheel/keyboard with an explicit flight-
    generation guard; reduced motion uses a JS-driven ~200 ms crossfade
    (fast-forward is a no-op there — no spatial travel exists to skip);
    the cut test asserts endpoint-only camera samples on the page's rAF
    timeline (load-robust cut-vs-tween discrimination).
- **Dependencies:** M4
- **Relevant files:** `components/solar-system/*`,
  `app/api/repository-detail/[repository]/route.ts`,
  `components/galaxy/{Galaxy,CameraRig,CanvasLifecycle,Stars,StarListbox}.tsx`,
  `e2e/solar-system.spec.ts`
- **Tests required:** all done — 13 solar-system unit tests (143 total),
  16 Playwright M5 tests × desktop+mobile within a 104-test suite (axe on
  the open panel: zero violations; draw calls with a solar system open:
  within D016), `threejs-reviewer` review (1 high — retarget history
  desync — fixed with a regression test; 2 medium fixed; 2 low fixed),
  `accessibility-reviewer` review (1 high — off-frustum labels keyboard-
  focusable while invisible — fixed; 1 medium-high — `aria-selected`
  conflated cursor with open state — fixed; touch-target sizing deferred
  to M7's existing pass; comet non-interactivity recorded as D019).
  See `AUDIT_LOG.md` Entry 11 for commands and real output.
- **Unresolved decisions:** none — D019 (this milestone) records the
  DOM-pill interaction model for planets and decorative comets.
  Deferred, not unresolved: pill/panel touch-target sizing to M7 (same
  bucket as M4's filter checkboxes).

---

## M6 — Constellations, clouds, wormholes, comets and timeline

- **Objective:** Layer in constellations, nebula clouds, dark stars, black
  holes, wormholes, galaxy comets, and the timeline scrubber, all driven
  by real repository data and explicit relationship data.
- **Status:** completed — see `AUDIT_LOG.md` Entry 12.
- **Acceptance criteria:**
  - Constellations and wormholes are driven by explicit data
    (`category`, `relationships`, `influencedProjects`), never inferred at
    random; wormholes exist only for explicitly authored relationships.
    ✅ `components/galaxy/effects-model.ts` (`constellationsFor`,
    `wormholesFor`) — pure functions of override data only; unit tested
    including "never inferred from shared language/topics/category" and
    input-order independence. Live-verified: constellation lines/labels
    render correctly for the site's real language categories
    (screenshot evidence, Entry 12).
  - Dark stars render for derived-or-overridden `dormant` status; black
    holes render **only** for `archived` repos with a non-empty
    `influencedProjects` override — an archived repo without one is
    verifiably never rendered as a black hole (the negative case is
    tested). ✅ `starTreatment()` in `effects-model.ts`, unit tested
    including the required archived-without-influence negative case;
    `BlackHoles.tsx` renders the accretion ring only for `isBlackHole`
    stars. Not visually reachable against live data today — every
    current repository is `active` and `data/overrides.ts` is still
    empty (pre-existing, documented in M2) — so this is verified by unit
    test and static code review, not a live screenshot.
  - Galaxy comets render for `experimental` or ≤ 90-day-old repositories
    (per `docs/DATA_MODEL.md`); PR comets remain solar-system-only. ✅
    `galaxyCometsFor()`, unit tested including "never driven by
    open PR/issue counts"; `Comets.tsx` is a wholly separate component
    from the M5 solar-system `PrComet` rendering. Live-verified: comet
    trails render on stars in the screenshot evidence (all 17 live
    repositories are ≤ 90 days old).
  - Nebula clouds (≤ 8 billboard sprites) never obscure navigation,
    labels, or focus indicators. ✅ `MAX_CLOUDS = 8` in `effects-model.ts`
    (unit tested); `Clouds.tsx` renders `renderOrder={-1}` +
    `depthWrite: false` inside the canvas, while every label/control is a
    DOM sibling painted above the canvas by ordinary CSS stacking —
    confirmed structurally correct by the M6 accessibility review and
    visually in the screenshot evidence (labels legible over cloud tint).
  - The timeline scrubber is a labeled range input, operable by keyboard
    and covered by a Playwright test, and filters the galaxy by actual
    `createdAt` data; the `/projects` date-grouped view remains its
    non-WebGL equivalent. ✅ `Timeline.tsx`; month granularity (D020) so a
    single-year portfolio (the live case) still scrubs meaningfully;
    `e2e/galaxy.spec.ts` "timeline scrubber (M6)" test passes on desktop
    + mobile against live data (Home/ArrowRight/End, filtered count
    assertions).
  - Under reduced motion: comet trails and wormhole animation are
    disabled and the activity pulse degrades to a static brightness tier
    — information is preserved without motion. ✅ `Comets.tsx`/
    `Wormholes.tsx` gate their flow/breathing `useFrame` work behind
    `!reducedMotion`, falling back to a static shorter trail / static
    line respectively; activity brightness tiers unchanged from M4.
  - Draw-call and frame-rate budgets (D016) still hold with all effects
    enabled. ✅ measured live: 9 draw calls at rest with every M6 layer
    mounted (constellations, clouds, comets; wormholes/black holes
    render zero instances against current data but are lifecycle-correct
    per the threejs review), well inside the ≤ 100 budget; zero console
    errors on load.
- **Dependencies:** M5
- **Relevant files:**
  `components/galaxy/effects-model.ts`,
  `components/galaxy/Constellations.tsx`,
  `components/galaxy/Wormholes.tsx`,
  `components/galaxy/Comets.tsx`,
  `components/galaxy/Clouds.tsx`,
  `components/galaxy/BlackHoles.tsx`,
  `components/galaxy/Timeline.tsx`,
  `components/galaxy/{Galaxy,Stars,StarListbox,star-colors}.tsx`,
  `e2e/galaxy.spec.ts`
- **Tests required:** all done — 22 `effects-model` unit tests (165
  total) including the archived-without-influence negative case and
  determinism/input-order-independence for every layer; Playwright
  timeline keyboard test (desktop + mobile, live data, 106-test suite);
  `visual-qa`-equivalent live pass (screenshots + draw-call/console
  check against the real running app, Entry 12); `threejs-reviewer`
  review (1 medium fixed — per-frame allocation in the constellation
  label loop; 1 low fixed — clarifying comment; everything else clean);
  `accessibility-reviewer` review (1 high fixed — comet/black-hole
  status was screen-reader-only, no visible-card text for sighted
  non-screen-reader users; 1 medium fixed — no per-star text equivalent
  of constellation membership; 1 low deferred — wormhole
  relationship-vs-influence sub-type is color-only in canvas, full text
  distinction already exists on `/projects/[repository]`).
- **Unresolved decisions:** none — D020 (this milestone) records the
  timeline's month-granularity choice. The override authoring format is
  `data/overrides.ts` per `docs/DATA_MODEL.md`. Deferred, not
  unresolved: wormhole relationship-vs-influence color-only distinction
  in the canvas (low severity; text backup exists on detail pages).

---

## M7 — Mobile, accessibility, performance and visual polish

- **Objective:** Full responsive and touch pass, reduced-motion coverage,
  enforcement of the D016 performance budgets, and a final visual pass
  against `docs/VISUAL_LANGUAGE.md`'s visual-quality acceptance criteria.
- **Status:** completed — see `AUDIT_LOG.md` Entry 13. One acceptance
  criterion (JS budget) is met with a documented, accepted exception
  (D021), not a silent pass — see below.
- **Acceptance criteria:**
  - All D016 budgets verified with real measurements. ✅ mostly, with one
    documented exception: `/universe` interactive in **~1.1 s** (budget
    ≤ 4 s); **9 draw calls** at rest (budget ≤ 100); **~57 fps** on Pixel 7
    emulation + 4× CPU throttle (budget ≥ 30 fps) — all measured via the
    real running production build (CDP + the `window.__nebula` hook, not
    inferred from source). ⚠️ **JS budget**: non-3D routes measure
    **~152.7–155 KB gzip** (real wire transfer, CDP
    `encodedDataLength`, correctly excluding the `nomodule` legacy
    polyfill chunk an evergreen browser never fetches) against D016's
    130 KB target — confirmed, not fixable within the approved stack
    (Next 16 + React 19 framework baseline). Accepted as **D021** rather
    than silently passed or silently loosened. LCP/CLS/TBT could **not**
    be captured — headless Chromium in this environment returned zero
    `largest-contentful-paint`/`layout-shift`/`longtask` entries despite
    `first-paint`/`first-contentful-paint` firing normally; reported
    honestly as not measurable here rather than assumed passing.
  - `prefers-reduced-motion` **and** the manual toggle are respected
    across every animated surface; the toggle is reachable from the site
    shell on every route. ✅ verified already in place in `app/layout.tsx`
    (rendered in the persistent header, not per-route) — no gap found,
    no code change needed for this criterion.
  - In-canvas touch targets (stars, planets, comets) have ≥ 44 px
    effective hit areas; DOM touch targets meet the same minimum. ✅ Stars
    already met this (D019, M4). This milestone brought every DOM control
    to ≥ 44 px effective hit area: galaxy and `/projects` filter
    checkboxes (now wrapped in a `<label>` so the hit area grows without
    shrinking the pre-existing 24 px AA-floor glyph), the "Filters"
    disclosure summary, search/select filter fields, "Clear filters",
    solar-system planet pills and the detail panel's Close button and
    link pills (glyph kept compact via an invisible `::before` hit-pad —
    growing the pill itself caused labels to visually overlap, caught by
    `accessibility-reviewer`), the reduced-motion toggle, the
    galaxy's "Return to galaxy"/"Project details" controls (caught by
    `threejs-reviewer` — missed in the first pass), and the site-shell nav
    links/logo. All measured ≥ 44 px live against the built app, not
    just present in source.
  - Every visual-quality acceptance criterion in `docs/VISUAL_LANGUAGE.md`
    passes. ✅ spot-checked live (screenshots, both reviewer agents):
    legibility at rest, clouds behind content, calm idle state, distinct
    treatments, selection feedback, and palette/typography all held. One
    adjacent-but-distinct, pre-existing defect was found and is **not**
    an M7 criterion failure (see Unresolved decisions below).
  - `visual-qa` and `accessibility-reviewer` both pass with no critical
    or high findings. ✅ `accessibility-reviewer` found 1 high (planet-pill
    overlap regression risk — fixed) and 1 medium (stale-server
    verification caveat — resolved by rebuilding); `threejs-reviewer`
    found 1 high (missed touch targets on two frequently-used buttons —
    fixed) and 1 medium (missed the Filters summary — fixed); no
    unresolved critical/high findings remain.
- **Dependencies:** M6
- **Relevant files:** `app/layout.tsx`, `app/projects/ProjectsExplorer.tsx`,
  `components/galaxy/Galaxy.tsx`, `components/galaxy/GalaxyControls.tsx`,
  `components/solar-system/PlanetLabels.tsx`,
  `components/solar-system/DetailPanel.tsx`,
  `lib/motion/motion-preference.tsx`, `docs/DECISIONS.md` (D021)
- **Tests required:** all done — 165/165 unit tests, 106/106 Playwright
  tests (desktop + mobile, zero axe violations across every route),
  `threejs-reviewer` review (2 findings, both fixed), `accessibility-reviewer`
  review (1 high fixed, 1 medium resolved, 2 low confirmed clean), a
  manual live measurement pass (JS transfer, draw calls, `/universe`
  interactive time, mobile fps) against the real production build, and a
  screenshot-based visual-quality pass. Lighthouse itself was not
  available in this environment (no CLI, no network to install it) — CDP
  + `PerformanceObserver` were used as the equivalent instrumentation;
  LCP/CLS/TBT specifically could not be captured, reported honestly above
  rather than assumed.
- **Unresolved decisions:** D021 (this milestone) accepts the ~15–25 KB
  non-3D JS budget overage as a framework-baseline gap, re-checkable on a
  future Next.js/React upgrade. Also newly found and **out of scope** for
  this milestone (per `CLAUDE.md`'s no-unrelated-refactors rule — flagged
  here rather than fixed inline): the solar system's planet-label pills
  (`components/solar-system/PlanetLabels.tsx` /
  `components/solar-system/SolarSystem.tsx`'s per-frame projection) have
  no collision/decluttering logic between labels, so a project with
  several planets can render two labels overlapping at some
  camera/zoom states (confirmed live on `exam-dashboard`; confirmed via
  `git diff` that this session's touch-target fix did not cause it — the
  visual pill size is byte-identical to the shipped M5 code, only an
  invisible hit-pad was added). This does not violate any of
  `docs/VISUAL_LANGUAGE.md`'s 7 named criteria verbatim (criterion 5 is
  specifically about repository *names*, not per-planet resource labels),
  so it was not treated as an M7 acceptance-criterion failure, but it is a
  real legibility gap worth a dedicated look — likely needs actual
  per-frame label-collision offsetting in the projection loop, a bigger
  change than a touch-target sizing pass should make unreviewed.

---

## M8 — Production verification and deployment

- **Objective:** Run a full release-check pass and, only with explicit
  user permission, deploy to Vercel.
- **Status:** completed. All `release-check` findings (`AUDIT_LOG.md`
  Entry 14) were resolved and re-verified (Entry 15), `independent-
  verifier` reviewed the result, and the user gave explicit permission
  to commit, push, and deploy. That work is done (`AUDIT_LOG.md`
  Entry 16): commit `7772f69` (fix) merged with the remote's pre-existing
  `LICENSE` commit at `2df275d`, pushed to
  `https://github.com/lormaigai/nebula-repo-visualisation` (`main`), and
  deployed to production at **https://nebula-black-tau.vercel.app**
  (Vercel project `leah-ganon/nebula`, deployment `dpl_7tBs4RgsGkb6YMPSy6BYL5USNJsP`),
  verified live via `curl` on `/`, `/universe`, `/projects`, and
  `/about` (all `200`, correct `<title>`).
- **Acceptance criteria:**
  - `release-check` skill passes (lint, strict type-check, unit tests,
    Playwright, production build, accessibility/reduced-motion/WebGL-
    fallback checks, metadata and social previews — built in M1/M3 — and
    no accidental secrets). ✅ lint, type-check, and all 165 unit tests
    clean; production build clean (24 routes, live GitHub data,
    re-verified against a genuinely fresh non-rate-limited build);
    secret scan clean; the real Playwright suite is **80 tests** (6
    spec files — `e2e/__qa.spec.ts` was untracked debris, not part of
    the real suite; see below) and is **80/80 passing**, confirmed both
    in a plain run and repeatedly under real CPU contention; metadata
    and social-preview checks now pass for `/`, `/about`, `/universe`,
    and `/projects/[repository]` — `/projects` itself still inherits
    generic homepage Open Graph tags, a real but explicitly out-of-scope
    gap (see below); mobile behaviour, accessibility (axe: 0 violations
    on every route in both suites), reduced motion, and WebGL fallback
    all confirmed via the passing e2e suites plus a live manual spot
    check.
  - `independent-verifier` confirms milestone acceptance criteria are
    actually met, not just claimed. ✅ ran against this session's final
    state (`AUDIT_LOG.md` Entry 15): independently rebuilt from a fresh
    (non-rate-limited) production build after catching that the
    checked-in `.next` output had a stale GitHub-rate-limit error baked
    into its static HTML; re-ran the full Playwright suite (80/80) and
    the targeted reduced-motion test under harsher-than-real contention
    (6 workers × repeat-each 12, both projects) and found every failure
    happened *before* a star was ever selected — GPU/host contention
    starving test setup, not a hang in the deselect/history code path —
    supporting, not contradicting, the "test-only fix, no source bug"
    conclusion. Confirmed the OG metadata changes live via `curl` and
    confirmed `/` and `/projects/[repository]` are byte-for-byte
    unchanged. Caught one real error in this file's own prior revision
    (a wrong Playwright test count in the original Entry 14 — corrected
    in Entry 15) and one process gap (this doc update was written after,
    not before, the verifier ran — now closed by this edit).
  - Explicit user permission is recorded before any commit, push, or
    deploy occurs. ✅ the user explicitly requested "commit the verified
    M8 changes, push them to GitHub, and deploy the production release"
    — recorded in `AUDIT_LOG.md` Entry 16, which also records that
    GitHub push and Vercel auth both required the user to complete
    credential steps themselves (no stored credentials existed in this
    environment) before the push/deploy could proceed.
- **Dependencies:** M7
- **Relevant files:** none originally scoped (verification-only
  milestone); the user explicitly authorized three targeted fixes this
  session once release-check surfaced them — see below and
  `AUDIT_LOG.md` Entry 15 for the full authorization/action trail.
- **Tests required:** the full `release-check` suite, twice — see
  `AUDIT_LOG.md` Entry 14 (initial pass, findings) and Entry 15 (fixes +
  re-verification + independent-verifier) for every command and result.
- **Unresolved decisions:** production domain; whether any monitoring is
  added post-v1 (none is planned for v1 itself). Resolved this session
  (previously listed as open findings):
  - `e2e/solar-system.spec.ts:372`'s reduced-motion return-navigation
    flake: investigated by adding temporary debug instrumentation to
    `components/galaxy/Galaxy.tsx`'s selection/deselection/history/flight
    logic (fully reverted afterward — `git diff` on that file is empty),
    then stress-testing the exact Escape-press-twice sequence via custom
    Playwright scripts under CDP CPU throttling up to 40x, real
    multi-core OS-level saturation, and up to 5 concurrent real
    WebGL-rendering Chromium instances (desktop and Pixel-7-emulated).
    `deselect()` → `history.back()` → popstate → URL update fired in
    low single-digit milliseconds in every one of dozens of trials —
    never reproduced the failure directly. Concluded the production
    logic is sound; fixed the test instead, giving its one wait lacking
    an explicit timeout (`expect(page).toHaveURL(...)`, previously the
    5000ms implicit default) the same explicit `{ timeout: 10_000 }`
    already used by every neighboring wait in the same test. Re-verified:
    10/10 isolated repeats and 5/5 full-suite repeats under real CPU
    contention, all passing. `independent-verifier` reviewed this
    conclusion independently (see above) and did not disagree.
  - `/about` and `/universe` now set their own `openGraph` metadata
    (`app/about/page.tsx`, `app/universe/page.tsx`), matching the
    pattern already used by `app/projects/[repository]/page.tsx`.
    Twitter card tags derive from `openGraph` automatically (existing,
    already-relied-upon Next.js behavior — no explicit `twitter` field
    exists anywhere in this codebase). `/` and `/projects/[repository]`
    confirmed unchanged. **Newly discovered, still open and
    deliberately unfixed:** `/projects` (`app/projects/page.tsx`) has
    the identical gap — it also inherits the generic homepage Open
    Graph tags despite having its own page-specific title/description.
    This was missed in the original Entry 14 finding (which incorrectly
    implied `/projects` was already correct) and was not in this
    round's authorized scope. Flagging for a future fix.
  - `e2e/__qa.spec.ts` (untracked scratch Playwright spec left over from
    an unrelated prior `/qa` session, writing to a stale session-specific
    scratchpad path) has been **deleted**. The real Playwright suite is
    80 tests across 6 files; Entry 14's claim that it added "12 extra
    tests" to reach 106 was arithmetically wrong (`106 - 80 = 26`, not
    12) — corrected in Entry 15.
