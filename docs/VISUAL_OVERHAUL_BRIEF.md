# Nebula Visual Overhaul Brief

## Status

Approved visual redesign. This is a dedicated art-direction milestone after M8. Preserve the existing data pipeline, routes, camera state machine, solar-system interaction, accessibility, reduced-motion behavior, WebGL fallback, and automated tests unless a visual change requires a small compatible adjustment.

## Why this overhaul exists

The current implementation is technically strong but visually reads as a sparse engineering star map. It has too much empty near-black space, repository objects are literal small spheres, the language-derived clusters feel generic, and the controls read like an admin dashboard.

The redesign must create an immediate emotional reaction: the first frame should feel like a premium interactive artwork and a living galaxy, not a data visualization with dots.

## Reference mood

Use the supplied reference image only as art-direction inspiration, not as a copied asset:

- a large tilted spiral galaxy occupying most of the viewport
- a luminous cream-white and amber core
- sweeping blue, indigo, periwinkle, and pale-cyan arms
- restrained rose and violet haze
- painterly density, volumetric depth, star dust, and light rays
- a strong focal point and cinematic composition
- readable glass UI floating over the artwork

Do not use a copyrighted image as the production background. Build the visual procedurally with Three.js particles, shaders, generated textures, additive layers, and reusable geometry.

## Core concept correction

The galaxy itself is the hero.

Repositories are not merely plain stars. They are distinct celestial beacons embedded in the galaxy:

- featured repositories: radiant suns or miniature systems with a halo/ring
- active repositories: luminous stars with a corona and subtle diffraction flare
- standard repositories: bright beacons with meaningful size and color
- new or experimental repositories: comets with a visible trail
- dormant repositories: cooler, dimmer stars
- influential archived repositories: black-hole treatment only when the existing data rules allow it

The existing fly-in and project solar system remain the detailed interaction after selection.

## Non-negotiable visual outcome

1. **Cinematic spiral galaxy**
   - The galaxy fills roughly 70–85% of the first desktop viewport.
   - A bright warm core provides an obvious focal point.
   - Three or four sweeping arms create motion and depth.
   - Dense dust and layered haze prevent the page from reading as mostly empty black.
   - The background remains dark enough for text, but it must contain visible color and structure.

2. **Spiral-arm repository layout**
   - Replace separated circular language islands with a deterministic spiral-arm layout.
   - Preserve reproducibility and add-a-repository stability.
   - Hash categories to an arm and stable angular region, then place repositories along that arm with seeded depth offsets and collision avoidance.
   - Featured projects may sit nearer the core; experiments may occupy outer tails.
   - Categories should read as parts of one galaxy rather than disconnected mini clusters.

3. **Semantic constellations**
   - Populate `data/overrides.ts` after inspecting repository descriptions and READMEs.
   - Use human project categories such as `AI & Learning`, `Productivity & Focus`, `Wellbeing & Lifestyle`, `Trust & Safety`, and `Experiments & Meta` rather than raw language names.
   - Use `featured`, `projectScale`, `customTitle`, `customSummary`, `relationships`, and `visualVariant` where genuinely supported by the repository.
   - Do not invent awards, deployments, relationships, or impact claims.

4. **Repository beacons, not plain balls**
   - Increase visual hierarchy and screen-space presence.
   - Add a layered corona, soft bloom-like glow, and optional subtle diffraction spikes.
   - Featured stars receive a distinct ring or orbiting particles.
   - Hover/focus should make the object visibly come alive without causing a layout jump.
   - Keep large accessible hit areas independent of rendered size.

5. **Premium HUD**
   - Replace the large permanent search form with a compact glass command panel or collapsible search/filter control.
   - Add a concise title treatment such as `ANGELA'S CODE UNIVERSE` and a one-line descriptor.
   - Rework timeline into an elegant bottom-center scrubber.
   - Use translucent navy glass, warm highlights, thin luminous borders, and readable typography.
   - Controls must support the artwork rather than dominate it.

6. **Cinematic motion**
   - On entry, use a short restrained reveal: core glow, arm parallax, and gentle camera settling.
   - Idle motion should be slow and calm.
   - Hover/focus should increase corona intensity and reveal project information.
   - Selection must preserve the existing camera state machine, URL behavior, Back/Forward, Escape, focus restoration, and project solar system.
   - Reduced motion replaces travel/reveal motion with immediate or crossfade transitions while preserving the complete visual composition.

7. **Mobile**
   - Keep the focal galaxy visible rather than collapsing to an empty black field.
   - Use fewer particles and simpler haze layers, but preserve the warm core and colored arms.
   - Controls become compact bottom sheets or icon-triggered glass panels.
   - Touch targets remain at least 44px.

## Suggested implementation direction

- Add a procedural `CinematicGalaxyBackdrop` R3F component with:
  - seeded spiral-arm particle geometry
  - warm-to-cool radial color ramp
  - layered point sizes and opacity
  - a generated radial sprite texture or custom point shader
  - central core sprites / light rays
  - a subtle elliptical haze plane or sprite layers
- Rework `Clouds.tsx` from faint single sprites into richer multi-layer haze with bounded draw calls.
- Rework `Stars.tsx` to improve corona, flare, ring, and hierarchy while keeping instancing and accessible picking.
- Rework `lib/layout/layout.ts` into a deterministic spiral-arm layout and update layout tests.
- Rework `GalaxyControls`, `Timeline`, and the universe route shell into a cinematic glass HUD.
- Update palette tokens in `app/globals.css` without harming non-universe routes.
- Avoid adding a large static background image.
- A selective bloom dependency is acceptable only if the measured 3D chunk remains within a reasonable production budget and mobile performance stays healthy; custom additive glow is preferred when it achieves the same result.

## Visual palette direction

- background: deep navy-black, not flat pure black
- core: cream, warm white, amber, soft gold
- arms: pale cyan, periwinkle, cobalt, indigo
- accent haze: restrained violet and rose
- UI glass: translucent navy with blurred backdrop and subtle luminous edge
- text: warm white with muted blue-gray secondary text

## Acceptance criteria

The visual overhaul is not complete until all of these are true:

- At 1440×900, the first frame is dominated by a visible luminous spiral galaxy, not empty black space.
- The warm core and colored arms are visible without interacting.
- Repository objects have visibly distinct coronas and hierarchy; they do not read as identical plain spheres.
- Category labels are semantic project themes, not merely programming languages.
- The search/filter UI no longer dominates the upper-left quarter of the canvas.
- Timeline and controls look intentionally integrated into the cinematic composition.
- Hover, keyboard focus, selection, Back/Forward, Escape, direct `?repo=` links, reduced motion, mobile, and WebGL fallback still work.
- No accessibility information is communicated only through glow or color.
- Desktop and mobile screenshots are captured and reviewed against this brief.
- Lint, strict type-check, unit tests, Playwright, and production build pass.
- Performance measurements and any honest exceptions are recorded in `AUDIT_LOG.md`.

## Visual QA loop

Run the app and capture at minimum:

- desktop `/universe` at 1440×900
- mobile `/universe` at 390×844
- one hovered/focused repository state
- one selected project solar-system state
- reduced-motion state

Iterate up to three focused visual passes. Do not stop after merely changing colors. The first-frame composition, galaxy density, repository hierarchy, and HUD must all be visibly transformed.

## Branch and release rule

Implement on `visual-wow-overhaul`. Do not merge to `main` or replace the current production deployment until the preview has been visually approved.