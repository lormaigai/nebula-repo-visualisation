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
states. No saturated neon-purple wash, no rainbow gradients. The final
palette and typography scale are fixed in M4's design pass and recorded
here when chosen.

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
