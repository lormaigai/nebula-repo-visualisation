# EXPERIENCE_SPEC.md — Nebula Experience Specification

This document describes the complete experience, screen by screen and
interaction by interaction. It complements `docs/PRODUCT_SPEC.md` (why)
and `docs/VISUAL_LANGUAGE.md` (what things mean visually). Routes are
finalized in `docs/ARCHITECTURE.md` (D011).

## Landing (`/`)

- Project name and a short introduction (who this is, what Nebula is).
- A primary "Enter the Nebula" action that leads to `/universe`, and an
  **equally prominent** link to the accessible experience at `/projects`
  — neither hidden behind the other.
- A visible reduced-motion toggle, presented before any motion-heavy
  experience begins, persisted for the rest of the visit
  (`localStorage`), and combined with `prefers-reduced-motion` (either
  one enables reduced motion). Because deep links bypass this page, the
  same toggle is also available persistently in the site shell on
  `/universe` and `/projects`.
- The reduced-motion toggle appears early in the tab sequence (before
  "Enter the Nebula"), and any decorative landing animation is
  `aria-hidden` and outside the tab order.

## Galaxy (`/universe`)

- **Pan, rotate, zoom:** mouse-drag to rotate, scroll to zoom,
  secondary-drag to pan. Touch: one-finger drag rotates, two-finger drag
  pans, pinch zooms. Keyboard: arrows rotate, Shift+arrows pan, `+`/`-`
  zoom, `0` resets. (Camera state machine: `docs/ARCHITECTURE.md`.)
- **Keyboard star navigation (composite widget):** the starfield is one
  Tab stop, not dozens. A DOM proxy list (roving tabindex /
  `aria-activedescendant`) mirrors the stars in stable order; arrow keys
  and Home/End move the active star, Enter/Space selects it, and Tab
  moves past the whole galaxy widget in one step. Focusing a star this
  way surfaces the same information card as hover.
- **Visible focus:** keyboard focus on a star renders a positioned DOM
  focus ring and label synced to the star's projected screen position —
  a real, contrast-compliant indicator (≥ 3:1 against the rendered
  scene), not only a shader glow that can vanish against nebula clouds.
- **Hover and keyboard focus parity:** hovering or focusing a star
  surfaces the same information (name, primary language, one-line
  description) as a DOM element with the same visual treatment — keyboard
  focus is never a degraded hover.
- **Search:** a visible, keyboard-reachable DOM search field over the
  canvas that filters stars by name, description, language, or topic in
  real time (client-side, over already-loaded list data).
- **Filters:** DOM controls for language, category/constellation, status
  (active, dormant, archived, experimental), has-live-demo, and featured.
- **View modes:** the galaxy links clearly to `/projects` (the 2D
  accessible experience) from its shell; both are first-class.
- **Constellation labels:** legible at rest, not just on hover, and never
  obscured by nebula clouds (see `docs/VISUAL_LANGUAGE.md` restrictions).
- **Timeline controls:** a labeled `<input type="range">` scrubber (DOM,
  fully keyboard-operable) that filters the universe to how it looked at
  an earlier date, driven by real `createdAt` data. The non-WebGL
  equivalent is the year-grouped/date-sorted view on `/projects`.
- **Touch targets:** interactive canvas objects — stars — have a minimum
  effective hit area of ~44 px via raycast/screen-space padding; the
  visual glyph may be smaller than its hit area. Planets and PR comets
  are not canvas targets: planet interaction happens through their
  projected DOM label pills, and comets are decorative, with the full
  open-PR list (and links) in the DOM detail panel (D019).

## Star selection

- Selecting a star (click, tap, or Enter on the focused star) sets
  `?repo=<name>` on `/universe` and moves the camera toward that star;
  the motion is smooth but interruptible (any input fast-forwards to the
  destination) and respects reduced motion (a ~200 ms crossfade cut
  replaces the fly-through).
- Surrounding stars dim via instance attributes — they never disappear or
  unmount — so context and a sense of place are preserved.
- The selected star remains visually anchored (it does not drift or get
  recentered unexpectedly while its detail is open).
- The URL updates so the exact view is shareable and deep-linkable:
  loading `/universe?repo=<name>` directly opens straight to that
  project. The canonical, crawlable page remains
  `/projects/[repository]`, linked from the solar system as
  "Open full page."
- Escape, the browser Back button, and an explicit on-screen close
  control all return the visitor to the galaxy in its prior state
  (camera pose, filters, search) **through the same code path**,
  including identical focus management: focus returns to the element
  that triggered the selection.

## Project solar system

Selecting a repository opens its solar system: the selected star
centered, with "planets" on fixed-radius orbits ordered by content type,
each orbit phase seeded deterministically. Planets rendered:

- **Source-code planet** — link to the repository.
- **Live-demo planet** — link to a validated demo URL
  (`customDemoUrl ?? homepageUrl`).
- **Story or README planet** — rendered README/description content.
- **Screenshots planet** — project screenshots, if provided via override.
- **Architecture planet** — architecture documentation/diagram, if linked.
- **Documentation planet** — external docs, if linked.
- **Releases planet** — GitHub releases, if any exist.
- **Pull-request comets** — open pull requests as comets passing through
  the system, **capped at 5 rendered comets**; the full list (and any
  "+N more") lives in the DOM detail panel.

**Only display planets for content that actually exists.** A repository
with no homepage, no releases, and no screenshots shows only the planets
that apply — never an empty or placeholder planet.

Interaction rules:

- Planet labels and all textual content are DOM overlays — never WebGL
  text (see `docs/VISUAL_LANGUAGE.md`).
- The detail panel is a DOM dialog: focus moves into it on open, is
  trapped while open, returns to the trigger on close, and Escape closes
  it. Escape closes the innermost layer first: open panel → solar system
  → deselection.
- An "Open full page" link leads to `/projects/[repository]`.

## Accessible experience (`/projects` and `/projects/[repository]`)

- `/projects` is a normal semantic project list (a real list or table of
  project entries), server-rendered, independent of any 3D rendering.
  Browsing and links work with JavaScript disabled; search and filters
  (language, category, status, has-live-demo, featured) are progressive
  enhancements. A year-grouped or date-sortable view provides the
  timeline's non-WebGL equivalent.
- `/projects/[repository]` pages are ordinary server-rendered HTML,
  reachable by direct URL, containing everything the solar system shows.

**Content checklist — every one of these appears as visible text/links on
the accessible pages** (this is what "every piece of information available
in the galaxy is available here" concretely means):

- Title (custom or repository name), summary, and description.
- Rendered README.
- Source, demo, documentation, architecture, and devlog links (only those
  that exist).
- Screenshots with meaningful alt text.
- Releases and open pull requests (with links).
- `projectStatus` (active/dormant/archived/experimental) as a text label.
- `category`/constellation membership as text.
- Primary language and (on detail pages) the full language breakdown.
- `award`, when present.
- `relationships` — rendered as links to the related projects' pages
  (the wormholes' accessible equivalent).
- `influencedProjects` — rendered as links with influence/legacy framing
  (the black hole's accessible equivalent; never failure framing).
- Experimental/new status (the comet's accessible equivalent).

Accessibility requirements for this surface:

- Complete keyboard access: every interactive element reachable and
  operable via keyboard alone, in a sensible tab order.
- Visible focus indicators on every focusable element, meeting contrast
  requirements.
- Full support for `prefers-reduced-motion` and the manual toggle,
  disabling non-essential animation and transitions.
- No information communicated only by color (status, language, and
  category all carry a text label or icon alongside any color coding).
- No dependency on WebGL anywhere in this path — it must work with WebGL
  entirely unavailable or disabled.

## README rendering rules

- READMEs are rendered server-side to sanitized HTML.
- Heading levels are normalized so a README's `<h1>` does not compete
  with the page's own `<h1>` (README headings are demoted one level).
- Images receive contextual alt fallbacks (nearest caption or filename);
  clearly decorative badges get `alt=""` rather than a generic
  placeholder string.
- Code blocks that scroll horizontally are focusable (`tabindex="0"`)
  with an accessible name, so keyboard users can scroll them.

## Reduced motion (all surfaces)

When `motionPreference` is reduced (OS setting OR manual toggle):

- Camera fly-in/fly-back become ~200 ms crossfade cuts.
- Idle star drift, comet trails, and wormhole animation are disabled.
- The recent-activity pulse degrades to a **static brightness tier** — the
  information (recent activity) is preserved, only its motion is removed.
- UI transitions become opacity fades or instant changes.
- The timeline scrubber still works as a filter; any animated "playback"
  is disabled.

## WebGL unavailable or lost

- If WebGL context creation fails on `/universe`, the accessible
  experience renders inline with an honest notice — never a blank or
  broken canvas.
- If the failing URL includes `?repo=<name>`, the visitor lands on that
  project's accessible detail (`/projects/[repository]`) — a shared link
  never silently loses its target.
- Runtime context loss degrades the same way (see
  `docs/ARCHITECTURE.md`).
