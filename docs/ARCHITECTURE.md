# ARCHITECTURE.md — Nebula Architecture

## Route structure (finalized — decision D011 in `docs/DECISIONS.md`)

- `/` — landing page: intro, a primary "Enter the Nebula" action leading
  to `/universe`, an **equally prominent** link to `/projects`, and the
  reduced-motion toggle (persisted in `localStorage`, combined with
  `prefers-reduced-motion` — see "Reduced-motion handling").
- `/universe` — the 3D galaxy. The selected repository is URL state:
  `?repo=<name>` (router pushState). A deep link to
  `/universe?repo=<name>` opens the galaxy with that star selected.
- `/projects` — the accessible 2D experience: a server-rendered semantic
  list of all repositories with search, filters (language, category,
  status, has-live-demo, featured), and a year-grouped/date-sortable view
  that serves as the timeline's non-WebGL equivalent. Browsing and links
  work with JavaScript disabled; search and filters are progressive
  enhancements.
- `/projects/[repository]` — the **canonical** server-rendered HTML page
  for one repository: title, summary, README, links, screenshots,
  releases, open PRs, and all curated metadata as text (see
  `docs/EXPERIENCE_SPEC.md` for the full content checklist). Per-project
  Open Graph/social metadata lives here.
- `/about` — author bio/context page (owned by M3).

The galaxy's solar-system view and `/projects/[repository]` are two
renderings of the same normalized data. The galaxy does **not** navigate
to `/projects/[repository]` on selection (that would unmount the canvas);
instead it sets `?repo=` on `/universe` and offers an explicit
"Open full page" link to the canonical page. Leaving `/universe` entirely
(e.g. to `/about`) unmounts the canvas and remounts it on return — an
accepted, deliberate simplification at portfolio scale.

## Server-side GitHub data fetching

All GitHub REST API calls happen in server-side code (route handlers,
server components, or server actions) via Octokit. The client never talks
to the GitHub API directly. See `docs/DATA_MODEL.md` for exactly which
fields load in the initial fetch versus on repository selection, and for
the rate-limit budget math.

## Caching and revalidation (finalized — decision D013)

- The repository list is fetched with a **1-hour revalidation window**
  (`revalidate: 3600` via Next.js fetch caching/ISR).
- Per-repository detail (README, releases, languages breakdown, open PRs)
  is fetched in the server render of `/projects/[repository]` and via a
  single route handler consumed by the galaxy's solar-system panel — both
  with the same 3600-second revalidation.
- Normal traffic therefore costs GitHub requests per revalidation window,
  not per visitor.

## Optional server-only GitHub token

A GitHub token, if configured, is read from a server-only environment
variable and used only inside server-side Octokit calls to raise rate
limits. It is never included in any response sent to the client, never
logged, and the app must work correctly (just at the lower unauthenticated
rate limit) with no token configured at all.

## Normalized data layer

A single normalization module maps raw GitHub API responses onto the
GitHub-derived model in `docs/DATA_MODEL.md`, merges local overrides,
computes derived fields (status defaults, category fallback chain,
`hasLiveDemo`, comet/black-hole eligibility), and applies the fork policy
— so the rest of the app never depends on GitHub's raw response shape.

## Local project overrides

Local overrides live in `data/overrides.ts` (typed
`Record<fullName, RepoOverride>`) with site-level configuration in
`data/site.ts` — see `docs/DATA_MODEL.md` for the format. The normalized
data layer merges GitHub-derived data with overrides before anything
downstream (layout, rendering, accessible pages) sees it.

## Deterministic layout engine

A pure, seeded layout function (full specification in
`docs/DATA_MODEL.md`) takes the merged, normalized repository list and
returns stable positions, sizes, and constellation groupings. It has no
side effects and no dependency on render timing, so it is unit tested
directly, including the layout-stability tests required by M4.

## Two-dimensional interface

The accessible list/detail views are ordinary server-rendered React
components using semantic HTML, styled with Tailwind, with no dependency
on the React Three Fiber rendering layer. They read from the same
normalized data layer as the galaxy.

## React Three Fiber rendering layer

The 3D galaxy, solar systems, and effects (constellations, clouds,
wormholes, comets, timeline) live in a distinct rendering layer built on
React Three Fiber, Three.js, and Drei, consuming the same normalized data
and the deterministic layout engine's output. This layer is lazy-loaded
only on `/universe` — `/`, `/projects`, and `/about` ship no Three.js
code. It must be excludable/skippable without breaking the rest of the
app (see "WebGL detection and fallback" below).

Rendering strategy (budget-driven — see "Performance budgets"):

- All stars render as a **single `InstancedMesh`** with per-instance
  color/size attributes; hover, focus, dimming, and selection states are
  instance-attribute updates, never separate meshes or unmounts. Instance
  capacity is over-allocated (unused instances hidden) so a
  revalidation-driven change in repository count never requires
  reallocating the mesh.
- Constellation lines are one merged fat-line geometry (`Line2` /
  `LineMaterial` or equivalent — plain `LineSegments` render as ~1px
  hairlines on most WebGL implementations and would fail the
  legible-at-rest requirement).
- Nebula clouds are a small set (≤ 8) of pre-authored billboard sprites —
  no volumetric shaders, no thousand-particle systems.
- Wormholes and comets use shared geometries and materials with capped
  counts.
- No post-processing bloom in v1; glow is achieved with sprite textures.

## Camera state machine (finalized — decision D015)

Camera control uses Drei's `CameraControls` (the `camera-controls`
library), which provides interruptible `setLookAt` tweens and constrained
orbit natively — no hand-rolled second control system competing with it.

States and transitions:

- **`idle`** — free orbit/pan/zoom of the galaxy.
- **`focusing`** — fly-in tween toward the selected star. Entered from
  `idle` or `focused` (retargeting to another star is allowed).
- **`focused`** — constrained orbit around the selected star; the solar
  system is mounted; surrounding stars dim via instance attributes.
- **`returning`** — tween back to the camera pose saved at selection
  time, then `idle`.

Rules:

- **Interruption is fast-forward:** any user camera input during
  `focusing` or `returning` immediately completes the transition to its
  destination state. There is no mid-flight blend into free orbit — this
  is the intended, documented simplification of "smooth but
  interruptible."
- **Reduced motion** replaces both tweens with a ~200 ms crossfade cut at
  the destination — no spatial camera travel.
- **Keyboard camera controls:** arrow keys rotate, Shift+arrows pan,
  `+`/`-` zoom, `0` resets to the home view. These work alongside mouse
  (drag/scroll) and touch (one-finger drag = rotate, two-finger drag =
  pan, pinch = zoom).
- The camera pose is saved when a selection begins and restored on
  return, so Escape/Back/close all land the visitor exactly where they
  were.

## Galaxy keyboard surfaces (M4)

The galaxy exposes two separate keyboard tab stops, deliberately kept on
separate elements so their arrow-key semantics never conflict:

- **The camera viewport** — the element wrapping the canvas is focusable
  and carries `role="application"`, so screen readers hand raw arrow-key
  events to the camera controls instead of consuming them for virtual-
  buffer navigation. This is a deliberate, contained use of an otherwise
  sparingly-used role: the element's only child is the WebGL `<canvas>`
  (which has no accessible content of its own), so application mode hides
  nothing from assistive technology. **Constraint: no accessible content
  may ever be added inside this element** — labels, cards, and the star
  list are siblings layered above it, never children.
- **The star listbox** — a single-Tab-stop composite widget
  (`role="listbox"` + `aria-activedescendant`, see
  `docs/EXPERIENCE_SPEC.md`) whose options mirror the visible stars in
  stable order. Screen-reader users browse repositories here; the
  viewport exists for spatial camera control.

## URL and selected-project state

Selecting a repository sets `?repo=<name>` on `/universe` via router
pushState, so the selection is shareable and reload-safe. `popstate`
(browser Back) drives deselection through the same code path as Escape
and the explicit close control — including the same focus-return logic
(focus returns to the triggering element; see
`docs/EXPERIENCE_SPEC.md`). Camera pose and filter state are not encoded
in the URL; which repository is selected is. The canonical, crawlable URL
for a project remains `/projects/[repository]`.

## Search and filtering

Search and filters (language, category, status, has-live-demo, featured)
operate over the initial (cheap) repository list fields only,
client-side, so results are instant and never trigger GitHub requests per
keystroke. The same filter semantics apply on `/projects` (server-
rendered defaults, progressively enhanced) and in the galaxy's DOM
control layer (owned by M4).

## Error handling

Every server-side GitHub call has explicit error handling with **three
distinct states**: "loading" (request in flight), "genuinely empty"
(e.g. zero public repositories), and "request failed" (network/API
error, with rate-limit responses detected specifically rather than
treated as a generic failure). Each renders a distinct, honest UI state —
never a blank screen or a silent fallback that looks like empty data.
"Genuinely empty" means the final, policy-applied list has nothing to
show — whether because the account truly has zero public repositories, or
because every fetched repository was excluded by the fork/hidden policy —
since both present the same honest "nothing to render" state to a
visitor; it is not conflated with "request failed."

## Loading states

Both the galaxy and the accessible list show real loading states while
the initial repository fetch is in flight, and per-project loading states
while expensive detail (README, releases, languages, PRs) is being
fetched on selection.

## Reduced-motion handling

A single `motionPreference` value is derived from
`prefers-reduced-motion` OR the manual toggle (persisted in
`localStorage`). The toggle is available persistently in the site shell —
not only on the landing page — because deep links to
`/universe?repo=<name>` and `/projects/[repository]` bypass `/` entirely.
The preference is threaded through the R3F layer (no camera fly-throughs,
no idle drift, pulses replaced by static brightness tiers) and all
CSS/Motion-driven transitions in the accessible and 2D UI.

## WebGL detection and fallback

- Detection is **client-side context creation** — actually attempting to
  create a WebGL context is the only reliable signal (UA sniffing misses
  disabled WebGL, GPU blocklists, and flags). There is no server-side
  WebGL detection.
- If context creation fails on `/universe`, the accessible experience
  renders inline with an honest notice — never a dead canvas. If
  `?repo=<name>` is present, the visitor is taken to that project's
  accessible detail (`/projects/[repository]`) rather than dropped on a
  generic list — a shared link never loses its target.
- **Runtime context loss** (`webglcontextlost`, realistic on mobile GPUs
  under memory pressure) is handled: one restore attempt via
  `webglcontextrestored`, and failing that, teardown to the accessible
  experience — never a frozen or black canvas.

## Performance budgets (finalized — decision D016)

Measured with the `visual-qa` and `release-check` skills; adopted as
acceptance criteria in M4 and verified again in M7:

- **Draw calls:** ≤ 100 in the galaxy view at any repository count
  (instancing strategy above keeps star cost at one draw call).
- **Device pixel ratio:** capped at 2 on desktop, 1.5 on mobile.
- **Animation loops:** paused when the tab is hidden or the canvas is
  offscreen; `frameloop="demand"` under reduced motion.
- **JavaScript:** `/`, `/projects`, and `/projects/[repository]` ship
  ≤ 130 KB gzipped JS and no Three.js; the lazy 3D chunk for `/universe`
  is ≤ 400 KB gzipped.
- **Web vitals** (mid-tier mobile emulation): LCP ≤ 2.5 s and CLS < 0.1
  on `/`, `/projects`, and `/projects/[repository]`; TBT < 200 ms.
  `/universe` is interactive within 4 s.
- **Frame rate:** 60 fps target on desktop; ≥ 30 fps sustained on
  mid-tier mobile.

## Unit testing

Pure logic — data normalization, override merging, derived-field
computation, the deterministic layout engine (including the
layout-stability tests specified in `docs/DATA_MODEL.md`), and
filtering/search logic — is covered by unit tests, since none of it
depends on a browser or GitHub network access at test time.

## Playwright testing

Playwright covers end-to-end user flows: landing → galaxy/accessible list
→ project selection → return navigation, keyboard-only traversal
(including the galaxy's composite-widget star navigation and the timeline
scrubber), reduced-motion behavior, and the WebGL-unavailable fallback,
across at least one desktop and one mobile viewport.

## Vercel deployment

Vercel is the deployment target for the finished app (M8 only). No
deployment happens before then, and no deployment happens at any point
without explicit user permission, per `CLAUDE.md`.
