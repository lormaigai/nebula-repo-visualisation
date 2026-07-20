# VISUAL_LANGUAGE.md — Nebula Visual Language

This document is the single source of truth for what each visual element
means. If a new visual is introduced, it is defined here before (or in the
same change as) it is built.

## Mappings

| Concept | Visual representation |
|---|---|
| Repository | Star |
| Category or related theme | Constellation |
| Primary language | Star colour |
| Technology family | Subtle nebula cloud |
| Recent activity | Brightness tier; a gentle pulse when motion is allowed |
| Repository scale | Star size |
| Featured project (`featured` override only) | Ring |
| Has live demo | Badge/label and filter — **not** the ring |
| Dormant repository | Dark star |
| Archived project with an explicit influence relationship | Black hole |
| Explicit relationship between projects | Wormhole |
| Experiment or new repository (galaxy level) | Galaxy comet |
| Open pull request (inside a selected project only) | PR comet |
| Selected project's resources | Orbiting planets |

Each mapping is driven by real data (see `docs/DATA_MODEL.md`) — never by
arbitrary or random assignment. "Recent activity," for example, is derived
from `pushedAt`/`updatedAt`, not an animation applied for visual variety.

**Two kinds of comet, deliberately distinct:**

- A **galaxy comet** marks an experimental or recently created repository
  (`experimental` override, or `createdAt` within 90 days). It exists at
  galaxy level and is owned by M6.
- A **PR comet** represents one open pull request and exists **only
  inside a selected project's solar system** (owned by M5, capped at 5
  rendered, full list in the DOM panel). PR comets never appear at galaxy
  level.

**Black-hole gating:** only `archived` repositories with a non-empty
`influencedProjects` override become black holes. An archived repository
without an authored influence relationship renders as a dark
star/archived entry — never a black hole.

## Restrictions

- **Nebula clouds must never obscure navigation or project labels.**
  Clouds render behind interactive and textual elements, at an opacity and
  layout that keeps every label legible at rest.
- **Black holes must not imply failure.** An archived repository that
  explicitly influenced later work is framed as historical significance
  ("influence," "legacy"), not as something that went wrong. Copy and
  iconography must avoid failure/death framing — in the galaxy and on the
  accessible pages alike.
- **Wormholes must be meaningful rather than connecting everything.** A
  wormhole exists only for an explicitly authored relationship
  (`relationships` in the local override data). Do not auto-generate
  wormholes from shared language or topics — that is what constellations
  and clouds are for.
- **Animation must never prevent reading or navigation.** No animation may
  block, delay, or visually interfere with reading a label, using a
  control, or completing a keyboard action.
- **Reduced motion removes motion, not information.** Every animated
  signal has a static equivalent: the activity pulse degrades to a static
  brightness tier, comet trails to a static comet glyph, wormhole flow to
  a static link line. See `docs/EXPERIENCE_SPEC.md`.
- **Do not autoplay audio.** Nebula has no audio requirement in v1; if
  audio is ever added, it must be opt-in and start muted.
- **Avoid a generic neon-purple template aesthetic.** The palette,
  typography, and effects should read as considered and specific to this
  portfolio's content, not as an unmodified "space UI kit."
- **Visual effects must support the project story rather than covering
  weak UX.** If a feature only works because of a distracting effect, the
  underlying UX is the thing to fix, not the effect to lean on harder.
- **Text-heavy content should use accessible HTML overlays, not tiny WebGL
  text.** READMEs, descriptions, and any substantial copy render as real
  DOM text (selectable, zoomable, screen-reader-readable), positioned over
  or alongside the 3D scene rather than drawn as canvas/WebGL glyphs.

## Palette direction

Deep near-black blues and greys for space; warm, differentiated star
tones keyed to language; a single restrained accent for interactive
states. No saturated neon-purple wash, no rainbow gradients.

## Final palette and typography (fixed in M4's design pass)

The provisional M1 tokens were adopted as final: they had already shipped
across M3's accessible surfaces, match the palette direction, and pass
contrast checks — churning them would restyle finished surfaces for no
informational gain.

### UI tokens (`app/globals.css`)

| Token | Value | Role |
|---|---|---|
| `--color-background` | `#05070d` | Space / page background (also the WebGL clear color) |
| `--color-surface` | `#0c1120` | Panels, cards, overlays (85–90% opacity + blur over canvas) |
| `--color-foreground` | `#e7eaf3` | Primary text (≈ 16.5:1 on background) |
| `--color-muted` | `#8b93ab` | Secondary text (≈ 6.3:1 on background) |
| `--color-border` | `#1c2333` | Hairlines, control borders |
| `--color-accent` | `#6ea8fe` | Interactive states, focus rings, the star focus ring (≈ 7.6:1 on background — well over the 3:1 non-text minimum) |

### Star tones (`components/galaxy/star-colors.ts`)

Warm, stellar-spectrum tones with two cool counterpoints. Curated pins
for common languages; every other language hashes deterministically onto
the same eight-tone set. Color is always an enhancement — language is
also text in the info card, listbox options, and accessible pages.

| Tone | Hex | Pinned to |
|---|---|---|
| Warm white | `#f6eedd` | Shell |
| Pale gold | `#f3dfae` | Python |
| Gold | `#eec98a` | JavaScript |
| Amber | `#e8ae7e` | Rust |
| Coral | `#e39a83` | HTML |
| Dust | `#d5bfa4` | — |
| Blue-white | `#cfdaf0` | CSS, Go |
| Soft blue | `#a9c3ef` | TypeScript |
| Neutral (no language) | `#b9c0cf` | — |

Background dust sprites use `#46557a` at 55% opacity — visibly dimmer
than any repository star.

### Planet tones (`components/solar-system/SolarSystem.tsx`, M5)

Planets reuse the same eight-tone set, deliberately quieter than stars
(smaller, no glow): source `#cfdaf0`, demo `#eec98a`, story/README
`#f6eedd`, screenshots `#e39a83`, architecture `#a9c3ef`, documentation
`#d5bfa4`, releases `#f3dfae`. Orbit lines are `#2a3450` at 70% — visible
against space, dimmer than any label. PR comets are warm white
`#f6eedd`. Meaning is never color-only: every planet carries a DOM text
label, and the full PR list lives in the detail panel.

While a star is selected, surrounding stars dim to 16% brightness via
instance attributes (they never disappear); a filtered-out galaxy star
dims to 7%.

### Galaxy layers (M6)

All M6 layers are deterministic functions of repository/override data
(`components/galaxy/effects-model.ts`) — nothing is inferred or random.

- **Constellation lines** (`Constellations.tsx`): members of a category
  chained in stable order, `#2a3450` at 45% opacity (10% while a star is
  selected), one batched draw call. Labels are DOM text (uppercase,
  tracked, `--color-foreground` at 85% with a dark text shadow) at the
  members' centroid — visible at rest, hidden only when off-frustum.
- **Dark stars** (dormant, or archived without influence): core tone
  `#5d6675` (cool slate, outside the warm stellar set), glow at 45%
  scale. Status remains text in the listbox/card/pages.
- **Black holes** (`BlackHoles.tsx`; archived + authored influence
  only): near-black core `#141926` with no glow, plus a billboarded
  accretion ring in warm dust `#d5bfa4` (85% opacity) — legacy framing,
  never failure iconography. Listbox text: "Influential archived
  project."
- **Wormholes** (`Wormholes.tsx`; authored `relationships` /
  `influencedProjects` only): quadratic arcs over the disc, one batched
  line draw call — relationship links `#cfdaf0`, influence links
  `#d5bfa4`, 50% opacity. Motion allowed: 3 additive flow particles per
  link (one Points draw call). Reduced motion: the static line alone.
- **Galaxy comets** (`Comets.tsx`; `experimental` or ≤ 90-day repos):
  additive tapered trails in warm white `#f6eedd` pointing away from the
  galaxy core, one batched draw call. Motion allowed: gentle tail-length
  breathing. Reduced motion: a static 70%-length trail glyph, zero
  per-frame work. Listbox text: "New or experimental."
- **Nebula clouds** (`Clouds.tsx`): at most 8 billboard sprites (largest
  categories, count-then-name deterministic), tinted by the members'
  dominant language tone at 14% additive opacity (4% while selected),
  `renderOrder -1` + no depth write so they always paint behind stars —
  and every label/control is a DOM overlay above the canvas, so clouds
  can never obscure navigation, labels, or focus indicators.
- **Timeline** (`Timeline.tsx`): a labeled DOM range input (bottom
  left, galaxy view only), one step per creation month — month
  granularity keeps a single-year portfolio scrubbable; filtering
  reuses the star visibility pipeline (hidden stars dim to the
  filtered brightness).

### Activity brightness tiers (`star-colors.ts`)

Recent activity (from `pushedAt`) maps to a static brightness multiplier:
`≤ 30 days → 1.0` (plus the gentle pulse when motion is allowed),
`≤ 180 days → 0.82`, `≤ 540 days → 0.62`, `older → 0.45`. Under reduced
motion the static tier alone carries the signal.

### Typography scale

Geist Sans (UI/body) and Geist Mono (code), via `next/font`. Fixed
scale as used across the shipped surfaces: page titles
`text-4xl`/`text-5xl` (landing), section headings `text-2xl`, subsection
`text-xl`, card titles `text-lg`, body `text-base`, UI controls/labels
`text-sm`, metadata and counts `text-xs`. Weights: `font-semibold` for
headings, `font-medium` for labels/links, regular body.

## Visual-quality acceptance criteria

Checked by the `visual-qa` skill and the reviewer agents; a milestone
touching visuals does not pass while any of these fail:

1. **Legibility at rest:** every label (star names on hover/focus,
   constellation labels, UI controls) meets ≥ 4.5:1 contrast against its
   actual rendered background, without requiring motion or interaction to
   become readable.
2. **Clouds behind content:** nebula clouds never render above text,
   focus indicators, or interactive targets.
3. **Calm idle state:** at rest, the galaxy has at most slow, low-
   amplitude motion (no constant camera movement, no flicker, nothing
   that pulls attention from labels); with reduced motion, the idle scene
   is fully static.
4. **Distinct treatments stay distinct:** dark star, black hole, comet,
   ring, and wormhole are visually distinguishable from one another and
   from ordinary stars at default zoom — and each also carries a text
   label in its DOM/accessible representation (no meaning by color or
   shape alone).
5. **No effect obscures a repository name** at any supported viewport.
6. **Selection feedback is obvious:** hover, keyboard focus, and selected
   states are each clearly visible and mutually distinguishable.
7. **No generic-template look:** typography and palette follow this
   document, not a stock "space UI" preset.
