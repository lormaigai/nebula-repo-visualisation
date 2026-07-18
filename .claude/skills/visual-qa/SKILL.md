---
name: visual-qa
description: Manually invoked visual and interaction QA pass on the running Nebula app — desktop and mobile layouts, loading/empty/error states, mouse/touch/keyboard interaction, reduced motion, console errors, and project selection/return navigation. Makes only targeted fixes and re-verifies them.
disable-model-invocation: true
---

# Visual QA

A hands-on QA pass against the real, running Nebula application — not a
read of the source code. If the app cannot actually be launched and
exercised, say so plainly instead of inspecting code and calling it QA.

## Procedure

1. **Launch or verify the real application.** Use the `/run` skill (or
   confirm a dev/preview server is already running) before doing anything
   else. If the app cannot be launched, stop and report that as the
   result — do not substitute a static code read.
2. **Inspect desktop and mobile layouts.** Check at least one desktop
   viewport and one mobile viewport (real device emulation, not just a
   narrowed desktop window) for both the galaxy and the accessible views.
3. **Inspect loading, empty, and error states.** Force or observe: the
   initial repository-list loading state, a genuinely empty result (if
   reachable), and a request-failure state. Confirm each is a distinct,
   honest state per `docs/ARCHITECTURE.md`, not a blank screen.
4. **Test mouse, touch, and keyboard interactions.** Pan/rotate/zoom by
   mouse and touch; full keyboard traversal (tab order, activation,
   Escape) for search, filters, star selection, and the solar system.
5. **Test reduced motion.** With `prefers-reduced-motion` enabled (and via
   the in-app reduced-motion option from the landing page), confirm camera
   fly-throughs, pulses, and transitions are suppressed or replaced per
   `docs/EXPERIENCE_SPEC.md`.
6. **Inspect browser console errors.** Note any errors or warnings that
   appear during normal use, not just at load.
7. **Inspect text overflow.** Check long repository names, descriptions,
   and README content in both the galaxy overlays and the accessible
   pages for clipping or unreadable overflow.
8. **Inspect project selection and return navigation.** Confirm URL
   updates on selection, that surrounding stars dim rather than
   disappear, and that Escape, Back, and the explicit close control all
   correctly return to the prior galaxy state.
9. **Take screenshots when supported.** Capture evidence for any finding
   that benefits from a visual record, and for the overall pass if the
   tooling available supports it.
10. **Make only targeted fixes.** Fix what was actually found — don't use
    a QA pass as license to refactor or restyle unrelated areas.
11. **Re-run verification after fixes.** Re-check each fixed item against
    the real running app; don't assume a code change fixed the visible
    problem without observing it again.
12. **Append findings to `AUDIT_LOG.md`.** Record what was tested, what
    was found, what was fixed, what was re-verified, and what (if
    anything) remains open, with real command/observation evidence.

## Non-negotiables

- Every finding reported must be something actually observed in the
  running app, not inferred from reading source.
- If a step above couldn't be performed (no mobile emulation available, no
  screenshot tool, etc.), say so explicitly rather than skipping it
  silently.
