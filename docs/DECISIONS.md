# DECISIONS.md — Nebula Decision Log

Format per decision:

- **ID**
- **Date**
- **Status** (proposed, accepted, superseded)
- **Context**
- **Decision**
- **Alternatives considered**
- **Consequences**

Decisions are appended, not rewritten. A later decision that changes an
earlier one marks the earlier one `superseded` and references the new ID.

---

## D001 — Use Next.js App Router

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** Nebula needs server-side data fetching (GitHub API, secret
  token handling), a mix of static and dynamic routes, and good defaults
  for caching/revalidation, without hand-rolling a backend.
- **Decision:** Build on Next.js using the App Router.
- **Alternatives considered:** Plain Vite/React SPA with a separate API
  layer (rejected: would require hand-building server-only secret handling
  and routing that Next.js provides natively); Remix (rejected: team
  familiarity and Vercel-native deployment favor Next.js).
- **Consequences:** Server components and route handlers are the default
  place for GitHub calls; the client bundle stays free of API tokens.

---

## D002 — Use React Three Fiber for the 3D galaxy

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** The galaxy needs a maintainable, React-idiomatic way to
  build a Three.js scene with component-level state (selection, hover,
  camera) rather than an imperative Three.js scene managed outside React.
- **Decision:** Use React Three Fiber, with Drei for common helpers, as the
  3D rendering layer.
- **Alternatives considered:** Raw Three.js with manual React bridging
  (rejected: more boilerplate, harder to keep in sync with React state);
  a 2D canvas/SVG-only galaxy (rejected: doesn't meet the cinematic 3D
  requirement, though the 2D accessible view remains a first-class mode).
- **Consequences:** Scene lifecycle, geometry/material reuse, and cleanup
  follow R3F conventions; the `threejs-reviewer` agent audits this layer
  specifically.

---

## D003 — Use the GitHub REST API via Octokit

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** Repository metadata, languages, topics, releases, and
  README content are all needed, sourced from public GitHub data only.
- **Decision:** Use the GitHub REST API through Octokit for all GitHub
  data access.
- **Alternatives considered:** GitHub GraphQL API (viable alternative;
  REST chosen for simplicity and because the required data maps cleanly
  onto REST endpoints without needing GraphQL's query flexibility for v1).
- **Consequences:** Data normalization (`docs/DATA_MODEL.md`) is written
  against REST response shapes; revisiting this decision would mean
  rewriting the normalization layer, not the whole data model.

---

## D004 — Fetch GitHub data server-side only

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** An optional GitHub token may be used to raise rate limits,
  and it must never reach the client.
- **Decision:** All GitHub API calls happen in server-side code (server
  components, route handlers, server actions); the client never calls
  GitHub directly.
- **Alternatives considered:** Client-side fetching with a public,
  unauthenticated rate limit only (rejected: caps how much data can be
  fetched reliably and forecloses ever adding a token safely later).
- **Consequences:** All caching/revalidation strategy lives server-side;
  see `docs/ARCHITECTURE.md`.

---

## D005 — No database in version 1

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** GitHub is already the durable source of truth for
  repository data; curation needs are small and author-only.
- **Decision:** No database (and specifically no Supabase) in v1. Local
  overrides live in version-controlled data files instead.
- **Alternatives considered:** Supabase or another hosted Postgres
  (rejected for v1: adds infrastructure, auth surface, and operational
  cost with no clear v1 requirement it uniquely solves).
- **Consequences:** Curation changes ship as code changes (a PR to the
  override data file), not through an admin UI. Revisit only if a real,
  demonstrated need for dynamic/non-technical editing emerges.

---

## D006 — Local project overrides as versioned data files

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** Some curation (featured flag, category, custom summary,
  relationships) cannot come from GitHub and needs an author-controlled
  home.
- **Decision:** Store overrides as versioned data file(s) in the repo,
  merged with GitHub-derived data in the normalization layer (see
  `docs/DATA_MODEL.md` for the full field list).
- **Alternatives considered:** A database-backed admin dashboard
  (rejected — see D005 and the explicit non-goal in `docs/PRODUCT_SPEC.md`);
  inline comments/config scattered across the codebase (rejected: no
  single source of truth).
- **Consequences:** Overrides are reviewable in normal code review and
  version history; the exact file format is finalized in M2.

---

## D007 — Deterministic, seeded galaxy positioning

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** A portfolio whose layout reshuffles on every visit feels
  unstable and breaks shareable links to "that one star."
- **Decision:** Galaxy positions are a pure, seeded function of stable
  repository IDs and category anchors, with deterministic collision
  avoidance (full strategy in `docs/DATA_MODEL.md`).
- **Alternatives considered:** Physics-simulation/force-directed layout
  recomputed per session (rejected: not reproducible run-to-run without
  extra work to seed and freeze it); fully manual hand-placed positions
  (rejected: doesn't scale as repositories are added).
- **Consequences:** Layout logic must stay a pure function with no
  client-side `Math.random()`; covered by a same-input/same-output unit
  test starting in M4.

---

## D008 — Accessible HTML project pages as a first-class surface

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** WebGL cannot be a requirement to use the site, for both
  accessibility and reach (older devices, assistive tech, WebGL disabled).
- **Decision:** Every project has a real server-rendered HTML page at
  `/projects/[repository]`, and a full semantic project list exists
  independent of the 3D galaxy.
- **Alternatives considered:** A WebGL-only experience with a static
  "unsupported browser" message as the fallback (rejected: fails
  accessibility requirements and the explicit non-WebGL scope item).
- **Consequences:** Every feature in the galaxy needs an accessible
  equivalent considered from the start, per `CLAUDE.md`.

---

## D009 — Expensive per-repository detail loads on demand

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** README and release content is expensive to fetch for every
  repository up front and is only needed once a visitor selects one.
- **Decision:** The initial repository list fetch excludes `readme` and
  `releases`; these load only when a specific repository is selected (see
  `docs/DATA_MODEL.md`).
- **Alternatives considered:** Fetching everything up front (rejected: far
  more GitHub API calls than needed, slower first load, wasted work for
  repositories nobody selects).
- **Consequences:** Project detail views (galaxy solar system and
  accessible detail page) need their own loading state, distinct from the
  initial galaxy/list loading state.

---

## D010 — Restrained use of WebGL effects

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** Cinematic effects are a core part of the pitch, but must not
  become a substitute for legible UX or a drag on performance/accessibility.
- **Decision:** WebGL effects (clouds, wormholes, comets, pulses) are used
  only where they encode real information per `docs/VISUAL_LANGUAGE.md`,
  never purely decoratively, and never in a way that obscures navigation,
  text, or blocks reduced-motion visitors.
- **Alternatives considered:** A maximalist effects-first approach
  (rejected: directly conflicts with the accessibility and "avoid generic
  neon-purple template" requirements in `docs/VISUAL_LANGUAGE.md`).
- **Consequences:** Every new visual effect is checked against
  `docs/VISUAL_LANGUAGE.md`'s restrictions before being added, and against
  performance budgets in `docs/ARCHITECTURE.md`.

---

## D011 — Finalized route architecture: `?repo=` selection on `/universe`, canonical pages at `/projects/[repository]`

- **Date:** 2026-07-18
- **Status:** accepted (partially supersedes the route wording that
  accompanied D008: `/projects/[repository]` is no longer "the target of
  the galaxy's fly-in" as a navigation destination)
- **Context:** The original `docs/ARCHITECTURE.md` made
  `/projects/[repository]` both the accessible HTML page and the galaxy's
  selection URL. Navigating there from the galaxy would unmount the R3F
  canvas (breaking "surrounding stars dim but never disappear"), and the
  alternative — Next.js intercepting/parallel routes — adds meaningful
  complexity and risk around canvas persistence. Flagged by the
  threejs-reviewer during the pre-M1 spec review.
- **Decision:** Routes are `/`, `/universe` (3D galaxy; selection is
  `?repo=<name>` via router pushState), `/projects` (accessible list,
  server-rendered, JS-optional), `/projects/[repository]` (canonical
  server-rendered project page carrying OG metadata), and `/about`. The
  solar system links to the canonical page ("Open full page"). WebGL
  failure with `?repo=` present resolves to `/projects/[repository]`.
  Leaving `/universe` unmounts the canvas (accepted simplification).
- **Alternatives considered:** Intercepting/parallel routes so
  `/projects/[repository]` is the selection URL with the canvas persisting
  underneath (rejected for v1: highest-complexity option, easy to get
  subtly wrong with an active WebGL canvas); selection state held only in
  memory (rejected: breaks shareable/deep-linkable selection).
- **Consequences:** Two URLs can show one project (galaxy context vs.
  canonical page); the canonical page owns SEO/social metadata. M3's
  "route naming" open question is closed.

---

## D012 — Forks excluded by default

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** No document stated whether forked repositories appear in
  the galaxy; the `github-data-audit` skill requires a deliberate policy.
- **Decision:** Repositories with `fork: true` are excluded by default; a
  per-repo `includeFork: true` override re-includes one deliberately.
- **Alternatives considered:** Include all forks (rejected: buries
  original work under forks that are mostly not the author's story);
  include but visually distinguish (rejected for v1: adds a visual
  mapping with little narrative value).
- **Consequences:** The normalization layer filters forks before layout;
  `docs/DATA_MODEL.md` documents the policy and override.

---

## D013 — One-hour revalidation; expensive detail fetched on selection via one route handler

- **Date:** 2026-07-18
- **Status:** accepted (closes M2's open revalidation question)
- **Context:** The revalidation interval was an open M2 decision, and the
  spec review found the original data model loaded the full `languages`
  breakdown in the initial list — one extra API call per repository,
  contradicting the "cheap initial load" rule and the unauthenticated
  60 req/hr budget.
- **Decision:** Repository list and per-repo detail both revalidate at
  3600 s. The initial load is exactly one paginated
  `GET /users/{user}/repos` series. `languages`, `readme`, `releases`,
  and the new `openPullRequests` field are fetched only on selection —
  in the server render of `/projects/[repository]` and via a single
  route handler for the galaxy's solar-system panel.
- **Alternatives considered:** Eager per-repo prefetch (rejected: breaks
  the rate-limit budget with no token); much longer revalidation
  (rejected: staleness visible in "recent activity" signals); on-demand
  revalidation webhooks (deferred: infrastructure v1 doesn't need).
- **Consequences:** Rate-limit math is documented in
  `docs/DATA_MODEL.md`; the app works with no token configured.

---

## D014 — Deterministic layout algorithm: mulberry32 + identity-hashed category anchors + global collision resolution

- **Date:** 2026-07-18
- **Status:** accepted (closes M4's open PRNG/collision questions)
- **Context:** The layout strategy needed a concrete algorithm. The
  threejs-reviewer found that anchoring categories by their index in a
  sorted list would move every constellation whenever a category is added
  — violating the "consistent region across visits" requirement.
- **Decision:** mulberry32 PRNG seeded by FNV-1a hashes of stable
  identities. Category anchors derive angle and radius band from
  `hash(categoryName)` — never from ordinal position. Star offsets are
  seeded polar samples in a fixed-radius disc. Collision avoidance runs
  over a global spatial hash in ascending-id order with seeded nudge
  directions and a deterministic outward-spiral overflow rule. Category
  fallback chain: override → curated topic map → `primaryLanguage` →
  `"uncharted"`. Full specification in `docs/DATA_MODEL.md`.
- **Alternatives considered:** Ordinal golden-angle anchor placement
  (rejected: unstable under category addition); per-category-only
  collision scoping (rejected: allows cross-constellation overlap);
  member-count-scaled disc radius (rejected: adding a repo would shift
  its siblings).
- **Consequences:** M4's unit tests must assert both same-input
  reproducibility and add-a-repo positional stability.

---

## D015 — Camera: Drei `CameraControls`, four-state machine, fast-forward interruption

- **Date:** 2026-07-18
- **Status:** accepted (closes M5's easing/timing open question at the
  architectural level)
- **Context:** "Smooth but interruptible" camera transitions were
  underspecified, and hand-rolling tweens on top of `OrbitControls`
  invites two control systems fighting over the camera.
- **Decision:** Use Drei's `CameraControls` (`camera-controls` library).
  States: `idle` → `focusing` → `focused` → `returning`. Any user input
  during a transition fast-forwards it to its destination (no mid-flight
  blend). Reduced motion replaces tweens with ~200 ms crossfade cuts.
  Keyboard camera map: arrows rotate, Shift+arrows pan, `+`/`-` zoom,
  `0` reset. Camera pose saved at selection, restored on return. URL
  (`?repo=`) is the source of truth; popstate shares the deselection and
  focus-return code path with Escape/close.
- **Alternatives considered:** Hand-rolled tween + `OrbitControls`
  (rejected: state-fighting risk); mid-flight blend into free orbit on
  interrupt (rejected for v1: much harder, little visitor value).
- **Consequences:** WebGL context-loss handling and client-side-only
  WebGL detection are documented alongside in `docs/ARCHITECTURE.md`.

---

## D016 — Numeric performance budgets fixed before M1

- **Date:** 2026-07-18
- **Status:** accepted (closes the "budgets set at start of M4/M7"
  inconsistency — the numbers now exist and M4/M7 verify them)
- **Context:** `docs/ARCHITECTURE.md` promised numeric budgets "set at
  the start of M4 and M7," but M4 never scheduled that, leaving its
  frame-rate criterion unverifiable.
- **Decision:** Budgets (in `docs/ARCHITECTURE.md`): ≤ 100 draw calls in
  the galaxy; DPR capped 2 desktop / 1.5 mobile; loops pause when hidden;
  ≤ 130 KB gzip JS on non-3D routes with no Three.js; 3D chunk ≤ 400 KB
  gzip, lazy-loaded on `/universe` only; LCP ≤ 2.5 s, CLS < 0.1,
  TBT < 200 ms on HTML routes (mid-tier mobile emulation); `/universe`
  interactive ≤ 4 s; 60 fps desktop target, ≥ 30 fps sustained mobile.
- **Alternatives considered:** Deferring numbers to M4/M7 as originally
  written (rejected: unverifiable acceptance criteria until then).
- **Consequences:** M4 adopts the rendering budgets as acceptance
  criteria; M7 re-verifies all budgets with Lighthouse/`visual-qa`.

---

## D017 — Features postponed rather than weakened in v1

- **Date:** 2026-07-18
- **Status:** accepted
- **Context:** Several pitched effects would either blow the performance
  budgets, dilute accessibility, or ship half-built.
- **Decision:** Postponed from v1: timeline auto-play "expansion"
  animation (scrubber only), volumetric cloud shaders (billboard sprites
  instead), post-processing bloom (sprite glow instead), galaxy-level PR
  comets (solar-system only), custom black-hole shader (simple distinct
  treatment), organization-owned repositories, commit-level activity
  visualizations, audio, i18n. Listed in `docs/PRODUCT_SPEC.md`.
- **Alternatives considered:** Shipping reduced versions of each
  (rejected: v1 quality bar is "not half-built" per
  `docs/PRODUCT_SPEC.md` success criteria).
- **Consequences:** Any of these returning later starts as a new
  proposal in this log.

---

## D018 — Octokit's built-in retry/throttling plugins disabled; immediate error classification instead

- **Date:** 2026-07-18
- **Status:** accepted (M2)
- **Context:** The `octokit` batteries-included package retries 429/5xx
  responses up to 3 times with exponential backoff by default. In testing
  this made a single simulated rate-limit or server error take ~14
  seconds to resolve, and meant the pipeline's error state only reflected
  the outcome *after* silent retries — in tension with `ARCHITECTURE.md`'s
  requirement that rate-limit responses be "detected specifically" as an
  honest, immediate state rather than a masked, delayed one.
- **Decision:** Disable both plugins (`retry: { enabled: false }`,
  `throttle: { enabled: false }`) in `lib/github/client.ts`. A failed or
  rate-limited request is classified and returned immediately as
  `{state: "error", reason: ...}`. Resilience against a single transient
  failure comes from Next.js's 3600 s revalidation window (D013) — a
  failed `fetch` is not cached, so the next request naturally retries —
  rather than from in-process retry logic.
- **Alternatives considered:** Leaving Octokit's default retry/throttle
  behavior enabled (rejected: masks the specific rate-limit signal behind
  a multi-second delay, and a bounded local retry adds complexity for a
  server-side call that already re-runs on the next revalidation).
- **Consequences:** A single transient 5xx from GitHub during one
  revalidation cycle surfaces as a visible "request failed" state for
  that cycle rather than being silently absorbed; the next revalidation
  (or next visitor request after cache expiry) retries naturally. If this
  proves too aggressive in practice, a narrow bounded retry for plain
  5xx (while still fast-failing on 429/secondary-rate-limit) is the
  documented fallback to revisit here.

## D019 — Solar-system interaction lives in DOM pills; canvas planet/comet meshes are decorative

- **Date:** 2026-07-19
- **Status:** accepted (M5)
- **Context:** `EXPERIENCE_SPEC.md`'s touch-target rule grouped "stars,
  planets, PR comets" as interactive canvas objects needing ~44 px
  effective hit areas via raycast padding. M5's implementation renders
  planet and comet meshes with no canvas pointer handlers at all: every
  planet's real control is its projected DOM pill (a genuine `<a>` or
  `<button>` in `PlanetLabels.tsx`), and PR comets have no per-comet
  interaction — the full open-PR list, with links, lives in the DOM
  detail panel. The M5 accessibility review flagged the divergence.
- **Decision:** Keep the DOM-pill model and record it as intentional.
  Real DOM controls are focusable, labelled, and screen-reader-visible
  for free — canvas raycast targets would need a parallel DOM shadow
  anyway to be accessible, duplicating what the pills already are.
  Comets stay non-interactive because their information (the PR list) is
  fully available in the panel; a per-comet canvas target would add hit-
  testing cost and an accessibility surface with no unique information.
  The canvas 44 px raycast-padding rule continues to apply to stars,
  where it is implemented (`Stars.tsx`, 22 px screen-space radius).
- **Alternatives considered:** Raycast-padded canvas hit areas for
  planets/comets mirroring the star implementation (rejected: duplicates
  the DOM pills' role while being invisible to assistive tech).
- **Consequences:** `EXPERIENCE_SPEC.md`'s touch-target wording is
  updated to scope raycast padding to stars and route planet/comet
  interaction through DOM controls. The pills and panel controls are
  currently ~24–28 px tall — at or above the WCAG 2.5.8 AA floor but
  under the project's own ~44 px bar; M7's DOM touch-target pass (which
  already owns the same gap for M4's filter checkboxes) owns bringing
  them to ≥ 44 px effective size.

## D020 — Timeline scrubber granularity is calendar months, not years

- **Date:** 2026-07-20
- **Status:** accepted (M6)
- **Context:** `docs/EXPERIENCE_SPEC.md` specifies the timeline as
  filtering "how it looked at an earlier date." A year-step scrubber
  collapses to a single, useless position for a portfolio whose
  repositories all share one creation year — true of this site's live
  data today (all 17 repositories created in 2026). Both the acceptance
  criterion (a real Playwright keyboard test) and the everyday
  usefulness of the control depend on it having more than one position.
- **Decision:** `timelineBounds()`/`createdByEndOf()` in
  `components/galaxy/effects-model.ts` operate on a month index
  (`year * 12 + month`) rather than a bare year. The scrubber still
  collapses (renders nothing) if every repository shares one calendar
  month, but that is a much narrower, more honest case than "shares one
  year."
- **Alternatives considered:** Year granularity as originally drafted
  (rejected: dead control against real data); day granularity (rejected:
  needless precision — the product intent is "how the universe looked,"
  not an exact diary; also harder to label legibly on a compact DOM
  scrubber).
- **Consequences:** `TimelineBounds` is `{ minMonth, maxMonth }`, not
  `{ minYear, maxYear }`; the caption reads "Universe as of July 2026"
  rather than a bare year. No change to `docs/DATA_MODEL.md` — this is
  presentation granularity over the existing `createdAt` field, not a
  new field.

## D021 — Non-3D-route JS budget accepted over D016's 130 KB at the Next 16 + React 19 framework baseline

- **Date:** 2026-07-20
- **Status:** accepted (M7)
- **Context:** M4 flagged (Entry 9, unresolved risk) that `/`, `/projects`,
  and `/projects/[repository]` shipped ~151 KB gzip JS against D016's
  130 KB budget, and deferred confirming/resolving it to M7's budget
  verification. M7 re-measured with Chrome DevTools Protocol
  `Network.loadingFinished` `encodedDataLength` (real wire bytes actually
  fetched by an evergreen browser — the built-in Next.js legacy polyfill
  chunk is served with the `nomodule` attribute and is never requested by
  any browser that runs the app's ES module bundles, so it is correctly
  excluded from this measurement, matching what a real visitor's network
  panel would show). Measured: `/` 152.7 KB, `/projects` 155.0 KB,
  `/projects/[repository]` 152.7 KB, `/about` 148.7 KB — all across 7-9
  shared framework chunks (Next.js/React runtime, routing, the site shell,
  `MotionPreferenceProvider`), zero Three.js bytes. A `browserslist` field
  was tried as a possible lever (narrower target, smaller legacy-facing
  output) and produced a byte-for-byte identical build — Turbopack's
  chunking for this Next.js version does not appear to consult it — so it
  was not kept. No sanitize-html/marked/octokit/three code was found
  leaking into the shared chunks; the overage is the framework baseline
  itself, not app code, and not fixable within the approved stack (D001,
  D002) without downgrading Next.js/React or ejecting from the App
  Router — both out of scope for a portfolio project and contrary to
  D017's "postpone, don't weaken" principle applied in the other
  direction (weakening the stack to hit a number is the same mistake as
  weakening a feature).
- **Decision:** Accept the ~15-25 KB (12-19%) overage on non-3D routes as
  a known, measured, framework-driven gap rather than continuing to defer
  it. D016's 130 KB figure was set before Next 16/React 19 were installed
  and did not anticipate their baseline size. The budget is not deleted or
  silently loosened — future framework upgrades or App Router changes
  that shrink the baseline should be re-measured against the original
  130 KB target, since closing the gap remains desirable.
- **Alternatives considered:** Downgrading Next.js/React to a smaller
  baseline (rejected: contradicts D001/D002's approved-stack decisions
  for a marginal, moving-target byte count, and risks losing
  already-shipped features built against Next 16/React 19 APIs); ejecting
  select routes from the App Router to hand-roll a smaller runtime
  (rejected: far larger effort/risk than the byte count justifies, and
  contradicts D001); raising D016's number to exactly match current
  output (rejected: that would stop being a budget — it would just be
  "whatever the framework happens to weigh," with no pressure to improve
  it later).
- **Consequences:** M8's `release-check` inherits this as a documented,
  accepted exception rather than a fresh failure to chase. Real-user
  impact is smaller than the raw number suggests: this framework baseline
  is fetched once per browser (HTTP-cached across `/`, `/projects`, and
  `/projects/[repository]`, which all share the identical chunk set), so
  only a visitor's very first page load pays it — confirmed by a
  same-context, same-browser navigation test where the second and later
  routes fetched 0 additional JS bytes.
