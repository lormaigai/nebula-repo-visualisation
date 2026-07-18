# PRODUCT_SPEC.md — Nebula Product Specification

## Product vision

Nebula turns a public GitHub profile into an explorable universe. Every
repository becomes a star; the shape, brightness, and relationships of the
stars tell the story of what was built, when, and how the work connects.
The goal is a portfolio that is memorable and true to the underlying work —
not a generic 3D template with someone's name changed.

## Intended audience

- Hiring managers and technical recruiters scanning a body of work quickly.
- Engineers and collaborators evaluating specific projects in depth.
- Visitors on mobile, on assistive technology, or without WebGL, all of
  whom must get a complete and equally credible experience.

## Positioning

Nebula is a portfolio, not a dashboard or an admin tool. It is read-only,
public, and driven entirely by real public GitHub data plus a small set of
author-curated overrides (see `docs/DATA_MODEL.md`). It does not require
login, does not store visitor data, and does not depend on any database.

## Main visitor journey

1. Land on the homepage: project name, short introduction, an "Enter the
   Nebula" action, and a reduced-motion option.
2. Enter the galaxy (3D) or the accessible list (2D/HTML) — both are
   first-class entry points, not primary/fallback.
3. Explore: pan/zoom/rotate, search, filter, browse constellations and the
   timeline.
4. Select a repository: the camera flies toward its star (or, in the
   accessible experience, its project page loads); the URL updates so the
   selection is shareable.
5. Explore the project's "solar system" of resources: source, demo,
   README/story, screenshots, architecture, docs, releases, open PRs.
6. Return to the galaxy via Escape, Back, or an explicit close control, and
   continue exploring.

## Desktop experience

Full cinematic 3D galaxy with pointer- and keyboard-driven camera control,
hover states, constellation labels, a timeline scrubber, and smooth but
interruptible camera transitions into and out of selected projects.

## Mobile experience

Touch-first controls (pinch/drag in place of scroll-wheel/drag-to-orbit),
a capped device pixel ratio and simplified effects to protect frame rate,
and layouts that reflow rather than shrink illegibly. The mobile experience
is a full experience, not a stripped-down afterthought — see
`docs/EXPERIENCE_SPEC.md` and the performance limits in
`docs/ARCHITECTURE.md`.

## Accessible fallback

"Fallback" undersells it: the accessible 2D/HTML experience is a complete,
independently usable product surface. A semantic project list, full
keyboard access, visible focus, screen-reader labels, respect for
`prefers-reduced-motion`, and zero dependency on WebGL. Every piece of
information available in the galaxy is available here too.

## Core features

- Repository-as-star galaxy with deterministic layout.
- Constellations grouping related repositories.
- Nebula clouds indicating language/technology clusters.
- Dark stars (dormant), black holes (archived-with-influence), and
  wormholes (explicit relationships).
- Two distinct comet types: galaxy comets (experimental/new repositories)
  and PR comets (open pull requests, shown only inside a selected
  project's solar system) — see `docs/VISUAL_LANGUAGE.md`.
- A timeline scrubber showing the coding universe at earlier points in
  time (driven by real creation dates); on the accessible surface this is
  a year-grouped/date-sorted view.
- Cinematic fly-in camera journey to a selected repository.
- A per-project "solar system" of relevant links and content.
- A fully accessible two-dimensional version.
- Normal HTML project pages that work without WebGL.

## Version 1 scope

- Public GitHub repositories only, fetched server-side via the GitHub REST
  API/Octokit.
- No database — GitHub is the source of truth, plus small local override
  files (see `docs/DATA_MODEL.md`).
- Both the 3D galaxy and the 2D accessible experience ship in v1; neither
  is deferred.
- Deployed on Vercel once complete and explicitly approved.

## Non-goals (version 1)

- No Supabase or any database.
- No Claude API integration.
- No authentication or user accounts.
- No admin dashboard or CMS UI (overrides are edited as local data files).
- No private-repository support.
- No visitor analytics or tracking beyond what Vercel provides by default.

## Success criteria

- A visitor can go from landing to understanding a specific project's
  purpose and tech in under three interactions.
- The accessible experience passes keyboard-only and screen-reader
  walkthroughs with no critical issues.
- The galaxy stays responsive (no dropped frames that break usability) on
  a mid-tier mobile device.
- The same underlying GitHub data always produces the same galaxy layout.
- No feature described here is "half-built": every shipped milestone meets
  its acceptance criteria in `PROGRESS.md` before the next begins.

## Postponed rather than weakened (decision D017)

These were considered for v1 and deliberately deferred so the shipped
version stays strong instead of half-built:

- Timeline auto-play "expansion" animation — v1 ships the scrubber/filter
  only.
- Volumetric/shader nebula clouds — v1 uses restrained billboard sprites.
- Post-processing bloom — v1 uses sprite-based glow.
- Galaxy-level PR comets — PR comets appear only inside a selected
  project's solar system.
- Custom black-hole shader — v1 uses a distinct but simple treatment.
- Organization-owned repositories — v1 is the user account only.
- Commit-level activity visualizations (heatmaps, contribution graphs).
- Audio of any kind.
- Internationalization.

## Future possibilities (explicitly out of scope for now)

- Additional data sources beyond GitHub (e.g. blog posts, talks).
- Visitor-side personalization or saved views.
- Any of the version-1 non-goals above, if a real need emerges later —
  to be proposed via `docs/DECISIONS.md`, not built speculatively.
