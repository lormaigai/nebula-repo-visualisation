"use client";

import { Canvas } from "@react-three/fiber";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type CameraControlsImpl from "camera-controls";
import type { NormalizedRepository } from "@/lib/github/types";
import { layoutGalaxy, type StarLayout } from "@/lib/layout/layout";
import { useMotionPreference } from "@/lib/motion/motion-preference";
import { EMPTY_FILTERS, matchesFilters } from "@/lib/projects/filter";
import type { ProjectFilters } from "@/lib/projects/filter";
import { formatProjectStatus } from "@/lib/projects/labels";
import { DetailPanel } from "../solar-system/DetailPanel";
import { PlanetLabels } from "../solar-system/PlanetLabels";
import { SolarSystem } from "../solar-system/SolarSystem";
import { planetsFor, prCometsFor } from "../solar-system/model";
import { useRepositoryDetail } from "../solar-system/use-repository-detail";
import { BackgroundDust } from "./BackgroundDust";
import { BlackHoles } from "./BlackHoles";
import { Clouds } from "./Clouds";
import { Comets } from "./Comets";
import { Constellations } from "./Constellations";
import { Timeline } from "./Timeline";
import { Wormholes } from "./Wormholes";
import {
  cloudsFor,
  constellationsFor,
  createdByEndOf,
  galaxyCometsFor,
  starTreatment,
  timelineBounds,
  wormholesFor,
  type PositionedStar,
} from "./effects-model";
import {
  CameraRig,
  HOME_CAMERA_POSITION,
  applyCameraKey,
  applyCameraPose,
  captureCameraPose,
  focusedPoseFor,
  type CameraPose,
} from "./CameraRig";
import { CanvasLifecycle } from "./CanvasLifecycle";
import { GalaxyControls } from "./GalaxyControls";
import { StarListbox } from "./StarListbox";
import { Stars } from "./Stars";
import {
  BLACK_HOLE_CORE_TONE,
  DARK_STAR_TONE,
  activityBrightness,
  isRecentlyActive,
  starTone,
} from "./star-colors";

/** One star's render-ready view model: repository + deterministic layout +
 * design-pass visual attributes. */
export interface StarView {
  repo: NormalizedRepository;
  layout: StarLayout;
  /** Hex tone keyed to primary language (docs/VISUAL_LANGUAGE.md). */
  tone: string;
  /** Static activity brightness tier from pushedAt. */
  brightness: number;
  /** In the ≤30-day tier — pulses gently when motion is allowed. */
  pulsing: boolean;
  /** Glow-sprite scale: 1 standard, reduced for dark stars, 0 for
   * black holes (the accretion ring carries their visibility). */
  glowScale: number;
}

/** D015 camera state machine. Selection flights move idle → focusing →
 * focused; deselection moves focused → returning → idle. */
type CameraPhase = "idle" | "focusing" | "focused" | "returning";

const FINE_POINTER_QUERY = "(any-pointer: fine)";

function subscribePointerType(onChange: () => void): () => void {
  const query = window.matchMedia(FINE_POINTER_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function readFinePointer(): boolean {
  return window.matchMedia(FINE_POINTER_QUERY).matches;
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function readDocumentHidden(): boolean {
  return document.hidden;
}

interface GalaxyProps {
  repos: NormalizedRepository[];
  /** WebGL context permanently lost — parent tears down to the accessible
   * experience (docs/ARCHITECTURE.md). */
  onContextLost: () => void;
}

export default function Galaxy({ repos, onContextLost }: GalaxyProps) {
  const { reducedMotion } = useMotionPreference();
  const [filters, setFilters] = useState<ProjectFilters>(EMPTY_FILTERS);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [listboxFocused, setListboxFocused] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const [controlsReady, setControlsReady] = useState(false);
  const [planetLabelsFocused, setPlanetLabelsFocused] = useState(false);
  /** Panel dismissal is per-selection: the panel is open whenever a star is
   * selected and the visitor hasn't closed it for that star. */
  const [panelDismissedFor, setPanelDismissedFor] = useState<number | null>(
    null,
  );

  const hidden = useSyncExternalStore(
    subscribeVisibility,
    readDocumentHidden,
    () => false,
  );
  // DPR budget (D016): capped at 2 with a fine pointer (desktop), 1.5 on
  // coarse-pointer-only (mobile) devices.
  const finePointer = useSyncExternalStore(
    subscribePointerType,
    readFinePointer,
    () => true,
  );
  const dpr = useMemo<[number, number]>(
    () => (finePointer ? [1, 2] : [1, 1.5]),
    [finePointer],
  );

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const focusRingRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const fadeRef = useRef<HTMLDivElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<CameraControlsImpl | null>(null);
  const planetLabelRefs = useRef<(HTMLElement | null)[]>([]);
  const instructionsId = useId();

  // Deterministic layout — pure function of repository data (D014).
  const layout = useMemo(() => layoutGalaxy(repos), [repos]);
  const now = useMemo(() => new Date(), []);

  const stars = useMemo<StarView[]>(() => {
    const repoById = new Map(repos.map((repo) => [repo.id, repo]));
    return layout.flatMap((star: StarLayout) => {
      const repo = repoById.get(star.id);
      if (!repo) return [];
      // Distinct M6 treatments (docs/VISUAL_LANGUAGE.md): dark stars go
      // cool slate with a faint glow; black-hole cores go near-black with
      // no glow (BlackHoles.tsx renders their accretion ring).
      const treatment = starTreatment(repo);
      return [
        {
          repo,
          layout: star,
          tone:
            treatment === "dark-star"
              ? DARK_STAR_TONE
              : treatment === "black-hole"
                ? BLACK_HOLE_CORE_TONE
                : starTone(repo.primaryLanguage),
          brightness: activityBrightness(repo.pushedAt, now),
          pulsing: isRecentlyActive(repo.pushedAt, now),
          glowScale:
            treatment === "black-hole"
              ? 0
              : treatment === "dark-star"
                ? 0.45
                : 1,
        },
      ];
    });
  }, [layout, repos, now]);

  // ---- M6 galaxy layers — all pure functions of repository/override
  // data via effects-model (deterministic, nothing inferred at random).
  const positionedStars = useMemo<PositionedStar[]>(
    () =>
      stars.map((star) => ({
        repo: star.repo,
        position: star.layout.position,
        size: star.layout.size,
      })),
    [stars],
  );
  const constellations = useMemo(
    () => constellationsFor(positionedStars),
    [positionedStars],
  );
  const wormholes = useMemo(
    () => wormholesFor(positionedStars),
    [positionedStars],
  );
  const galaxyComets = useMemo(
    () => galaxyCometsFor(positionedStars),
    [positionedStars],
  );
  const clouds = useMemo(() => cloudsFor(positionedStars), [positionedStars]);
  const blackHoles = useMemo(
    () => positionedStars.filter((star) => star.repo.isBlackHole),
    [positionedStars],
  );
  const timeline = useMemo(() => timelineBounds(repos), [repos]);
  const [timelineMonth, setTimelineMonth] = useState<number | null>(null);
  const constellationLabelRefs = useRef<(HTMLElement | null)[]>([]);

  // ---- Selection: ?repo=<name> on /universe is the source of truth
  // (D011/D015). pushState on select; Escape, Back, and the close control
  // all converge on a URL change, which drives one flight effect below.
  const searchParams = useSearchParams();
  const repoParam = searchParams.get("repo");
  const selectedStar = useMemo(
    () =>
      repoParam === null
        ? null
        : (stars.find((star) => star.repo.name === repoParam) ?? null),
    [stars, repoParam],
  );
  const selectedId = selectedStar?.repo.id ?? null;

  const panelOpen = selectedId !== null && panelDismissedFor !== selectedId;
  const panelOpenRef = useRef(panelOpen);
  // Layout effect, not passive: the document-level Escape handler below
  // reads this ref, and a passive effect updates it only after paint — a
  // second Escape arriving in that window (fast double-press, or a busy
  // main thread) would still see the panel as open and be swallowed
  // instead of deselecting.
  useLayoutEffect(() => {
    panelOpenRef.current = panelOpen;
  }, [panelOpen]);

  /** Element that triggered the current selection — focus returns here on
   * every deselection path (docs/EXPERIENCE_SPEC.md). */
  const selectionTriggerRef = useRef<HTMLElement | null>(null);
  /** Element that opened the panel most recently (selection trigger, a
   * planet button, or the Project details button). */
  const panelTriggerRef = useRef<HTMLElement | null>(null);
  /** How many history entries this session's selections have pushed —
   * decides between history.back() and replaceState on deselect. */
  const pushCountRef = useRef(0);

  const phaseRef = useRef<CameraPhase>("idle");
  const savedPoseRef = useRef<CameraPose | null>(null);
  const flightDestRef = useRef<CameraPose | null>(null);
  const flightIdRef = useRef(0);
  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const onPop = () => {
      if (pushCountRef.current > 0) pushCountRef.current--;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Selection-phase detail (D013): fetched only while a star is selected.
  const detailState = useRepositoryDetail(selectedStar?.repo.name ?? null);
  const detail = detailState.state === "success" ? detailState.detail : null;
  const planets = useMemo(
    () => (selectedStar ? planetsFor(selectedStar.repo, detail) : []),
    [selectedStar, detail],
  );
  const comets = useMemo(
    () => (selectedStar ? prCometsFor(selectedStar.repo, detail) : []),
    [selectedStar, detail],
  );

  // Client-side filtering over already-loaded list data — no GitHub
  // requests per keystroke (docs/ARCHITECTURE.md).
  const visibleIds = useMemo(() => {
    const ids = new Set<number>();
    for (const star of stars) {
      if (
        matchesFilters(star.repo, filters) &&
        createdByEndOf(star.repo, timelineMonth)
      ) {
        ids.add(star.repo.id);
      }
    }
    return ids;
  }, [stars, filters, timelineMonth]);

  const visibleStars = useMemo(
    () => stars.filter((star) => visibleIds.has(star.repo.id)),
    [stars, visibleIds],
  );

  // Hover/keyboard state stays *derived*-valid when filters exclude their
  // star; the selected star is the preferred keyboard default.
  const effectiveHoveredId =
    hoveredId !== null && visibleIds.has(hoveredId) ? hoveredId : null;
  const effectiveActiveId =
    activeId !== null && visibleIds.has(activeId)
      ? activeId
      : selectedId !== null && visibleIds.has(selectedId)
        ? selectedId
        : (visibleStars[0]?.repo.id ?? null);

  // ---- Reduced-motion crossfade (~200 ms total): a JS-driven overlay
  // fade, immune to the global CSS transition suppression, replacing all
  // spatial camera travel (docs/ARCHITECTURE.md).
  const runCrossfade = useCallback((jump: () => void): Promise<void> => {
    return new Promise((resolve) => {
      const fade = fadeRef.current;
      if (!fade) {
        jump();
        resolve();
        return;
      }
      const FADE_IN_MS = 90;
      const FADE_OUT_MS = 110;
      const start = performance.now();
      let jumped = false;
      const step = (nowMs: number) => {
        const elapsed = nowMs - start;
        if (elapsed < FADE_IN_MS) {
          fade.style.opacity = String(elapsed / FADE_IN_MS);
        } else if (!jumped) {
          jumped = true;
          fade.style.opacity = "1";
          jump();
        } else if (elapsed < FADE_IN_MS + FADE_OUT_MS) {
          fade.style.opacity = String(1 - (elapsed - FADE_IN_MS) / FADE_OUT_MS);
        } else {
          fade.style.opacity = "0";
          resolve();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, []);

  /** One flight primitive for focusing and returning (D015). Interruption
   * is handled by the controlstart listener below (fast-forward). */
  const flyTo = useCallback(
    async (dest: CameraPose, entering: boolean) => {
      const controls = controlsRef.current;
      if (!controls) return;
      const flightId = ++flightIdRef.current;
      phaseRef.current = entering ? "focusing" : "returning";
      flightDestRef.current = dest;
      if (reducedMotionRef.current) {
        await runCrossfade(() => {
          void applyCameraPose(controls, dest, false);
        });
      } else {
        await applyCameraPose(controls, dest, true);
      }
      if (flightIdRef.current === flightId) {
        phaseRef.current = entering ? "focused" : "idle";
        flightDestRef.current = null;
      }
    },
    [runCrossfade],
  );

  /** Fast-forward interruption (D015): any user camera input during a
   * flight immediately completes the transition to its destination. Called
   * from three input paths, because camera-controls only emits
   * `controlstart` for pointer drags — wheel zoom and the keyboard map
   * (direct method calls) never fire it (verified against the library
   * source in the M5 threejs review). */
  const fastForwardFlight = useCallback(() => {
    const controls = controlsRef.current;
    const dest = flightDestRef.current;
    if (!controls || dest === null) return;
    if (phaseRef.current !== "focusing" && phaseRef.current !== "returning") {
      return;
    }
    // Under reduced motion there is no spatial travel to fast-forward —
    // the crossfade cut completes on its own (~200 ms), and jumping early
    // here would reveal the destination before the cover is fully opaque
    // (M5 threejs-review finding).
    if (reducedMotionRef.current) return;
    // Supersede the in-flight flyTo explicitly so its completion callback
    // is a guaranteed no-op, instead of relying on camera-controls firing
    // a synchronous 'rest' for the instant setLookAt below (M5
    // threejs-review finding: that ordering is an undocumented library
    // implementation detail).
    flightIdRef.current++;
    flightDestRef.current = null;
    phaseRef.current = phaseRef.current === "focusing" ? "focused" : "idle";
    void applyCameraPose(controls, dest, false);
  }, []);

  // Pointer drags (mouse + touch) — the one path the library reports.
  useEffect(() => {
    if (!controlsReady) return;
    const controls = controlsRef.current;
    if (!controls) return;
    controls.addEventListener("controlstart", fastForwardFlight);
    return () =>
      controls.removeEventListener("controlstart", fastForwardFlight);
  }, [controlsReady, fastForwardFlight]);

  // Wheel zoom — capture phase so the flight completes before the wheel's
  // own dolly applies to the settled pose.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.addEventListener("wheel", fastForwardFlight, {
      capture: true,
      passive: true,
    });
    return () =>
      viewport.removeEventListener("wheel", fastForwardFlight, {
        capture: true,
      });
  }, [fastForwardFlight]);

  // The one selection/deselection flight driver: reacts to URL-derived
  // selection state, so click, Enter, Escape, close control, Back button,
  // and deep links all share this code path.
  useEffect(() => {
    if (!controlsReady) return;
    const controls = controlsRef.current;
    if (!controls) return;
    if (selectedStar) {
      // Pose is saved when a selection begins from idle; retargeting from
      // focused keeps the original galaxy pose for the eventual return.
      // The null check covers re-selecting mid-return (rapid cycles):
      // without it a later deselect would have no pose to fly back to.
      if (phaseRef.current === "idle" || savedPoseRef.current === null) {
        savedPoseRef.current = captureCameraPose(controls);
      }
      void flyTo(focusedPoseFor(controls, selectedStar.layout.position), true);
    } else if (
      savedPoseRef.current !== null &&
      (phaseRef.current === "focused" || phaseRef.current === "focusing")
    ) {
      // Deliberately NOT cleared here: a reselect during the returning
      // flight must still return to this original galaxy pose on its next
      // deselect (M5 threejs-review finding). The selection branch above
      // recaptures it once the camera is genuinely idle again.
      const saved = savedPoseRef.current;
      void flyTo(saved, false);
      const trigger = selectionTriggerRef.current ?? listboxRef.current;
      selectionTriggerRef.current = null;
      panelTriggerRef.current = null;
      trigger?.focus();
    }
  }, [selectedStar, controlsReady, flyTo]);

  const selectStar = useCallback(
    (id: number, trigger: HTMLElement | null) => {
      const star = stars.find((candidate) => candidate.repo.id === id);
      if (!star) return;
      selectionTriggerRef.current = trigger;
      panelTriggerRef.current = trigger;
      setPanelDismissedFor(null);
      setActiveId(id);
      if (star.repo.name === repoParam) return; // reselect just reopens the panel
      const url = new URL(window.location.href);
      url.searchParams.set("repo", star.repo.name);
      if (repoParam === null) {
        window.history.pushState(null, "", url);
        pushCountRef.current++;
      } else {
        // Retargeting star-to-star REPLACES the selection entry — at most
        // one history entry per selection session, so a single Escape /
        // Back / close always returns to the galaxy, never to a previously
        // viewed star (M5 threejs-review finding: stacked pushes made one
        // deselect pop back to the prior star's solar system instead).
        window.history.replaceState(null, "", url);
      }
    },
    [stars, repoParam],
  );

  /** The single deselection entry point: mutates history, and the flight
   * driver above reacts to the resulting URL change — identical for
   * Escape, the close control, and (natively) the browser Back button. */
  const deselect = useCallback(() => {
    if (pushCountRef.current > 0) {
      window.history.back();
    } else {
      // Deep-link entry: there is no in-app history entry to pop.
      const url = new URL(window.location.href);
      url.searchParams.delete("repo");
      window.history.replaceState(null, "", url);
    }
  }, []);

  // Escape closes the innermost layer first (docs/EXPERIENCE_SPEC.md):
  // while the panel is open the native <dialog> consumes Escape; this
  // handler only acts once the panel is already closed — and never steals
  // Escape from form controls (search, filters), where it has native
  // meaning (M5 accessibility review).
  useEffect(() => {
    if (selectedId === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (panelOpenRef.current) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.closest("form[role='search']") !== null ||
          /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName))
      ) {
        return;
      }
      deselect();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedId, deselect]);

  const handlePanelClose = useCallback(() => {
    if (selectedId !== null) setPanelDismissedFor(selectedId);
    // Focus returns to whatever opened the panel — unless that element is
    // gone or hidden (offsetParent null), in which case the star listbox
    // is the fallback so focus is never dropped to <body>.
    const trigger = panelTriggerRef.current;
    const focusTarget =
      trigger !== null && trigger.isConnected && trigger.offsetParent !== null
        ? trigger
        : listboxRef.current;
    focusTarget?.focus();
  }, [selectedId]);

  const openPanel = useCallback((trigger: HTMLElement | null) => {
    panelTriggerRef.current = trigger;
    setPanelDismissedFor(null);
  }, []);

  // Animation loop pauses when the tab is hidden or the canvas is offscreen
  // (D016); frameloop="demand" under reduced motion.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[0];
      if (entry) setOffscreen(!entry.isIntersecting);
    });
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  const paused = hidden || offscreen;
  const frameloop = paused ? "never" : reducedMotion ? "demand" : "always";

  const anchorId =
    effectiveHoveredId ?? (listboxFocused ? effectiveActiveId : null);
  const anchorStar =
    anchorId === null
      ? null
      : (stars.find((star) => star.repo.id === anchorId) ?? null);

  const selectedTitle = selectedStar
    ? (selectedStar.repo.customTitle ?? selectedStar.repo.name)
    : null;

  return (
    <div
      ref={wrapperRef}
      className="relative min-h-[70vh] flex-1 overflow-hidden"
      data-testid="galaxy"
    >
      {/* Search/filter controls come first in DOM (and tab) order; the
          canvas viewport and the star listbox follow. */}
      <GalaxyControls
        repos={repos}
        filters={filters}
        onFiltersChange={setFilters}
        matchCount={visibleStars.length}
        totalCount={stars.length}
      />

      {/* role="application" is deliberate and documented in
          docs/ARCHITECTURE.md ("Galaxy keyboard surfaces"): it hands raw
          arrow keys to the camera. Constraint: the canvas must remain
          this element's ONLY child — accessible content added inside
          would vanish from screen-reader browse mode. */}
      <div
        ref={viewportRef}
        role="application"
        tabIndex={0}
        aria-label="Galaxy view"
        aria-describedby={instructionsId}
        onKeyDown={(event) =>
          applyCameraKey(
            event,
            controlsRef.current,
            reducedMotion,
            fastForwardFlight,
          )
        }
        className="absolute inset-0"
        data-testid="galaxy-viewport"
      >
        <Canvas
          frameloop={frameloop}
          dpr={dpr}
          camera={{
            fov: 55,
            near: 0.5,
            far: 500,
            position: [...HOME_CAMERA_POSITION],
          }}
          gl={{
            antialias: true,
            alpha: false,
            powerPreference: "high-performance",
          }}
        >
          <color attach="background" args={["#05070d"]} />
          <CanvasLifecycle
            onContextLost={onContextLost}
            frameloop={frameloop}
            controlsRef={controlsRef}
          />
          <CameraRig
            reducedMotion={reducedMotion}
            controlsRef={controlsRef}
            onReady={() => setControlsReady(true)}
          />
          <BackgroundDust />
          <Clouds clouds={clouds} dimmed={selectedId !== null} />
          <Constellations
            constellations={constellations}
            visibleIds={visibleIds}
            dimmed={selectedId !== null}
            labelRefs={constellationLabelRefs}
          />
          <Wormholes
            wormholes={wormholes}
            visibleIds={visibleIds}
            reducedMotion={reducedMotion}
            dimmed={selectedId !== null}
          />
          <Comets
            comets={galaxyComets}
            visibleIds={visibleIds}
            reducedMotion={reducedMotion}
            dimmed={selectedId !== null}
          />
          <BlackHoles
            blackHoles={blackHoles}
            visibleIds={visibleIds}
            dimmed={selectedId !== null}
          />
          <Stars
            stars={stars}
            visibleIds={visibleIds}
            hoveredId={effectiveHoveredId}
            activeId={effectiveActiveId}
            selectedId={selectedId}
            anchorId={anchorId}
            showFocusRing={listboxFocused && effectiveActiveId !== null}
            reducedMotion={reducedMotion}
            onHover={setHoveredId}
            onSelect={(id) => selectStar(id, viewportRef.current)}
            focusRingRef={focusRingRef}
            cardRef={cardRef}
          />
          {selectedStar && (
            <SolarSystem
              star={selectedStar}
              planets={planets}
              comets={comets}
              reducedMotion={reducedMotion}
              frozen={panelOpen || planetLabelsFocused}
              labelRefs={planetLabelRefs}
            />
          )}
        </Canvas>
      </div>
      {/* Constellation labels — real DOM text, legible at rest and never
          canvas glyphs (docs/EXPERIENCE_SPEC.md). Hidden from assistive
          tech: they duplicate positioning info only, not the category
          fact itself — each star's listbox option carries its own
          "<category> constellation" text (M6 accessibility-review
          finding), so a screen-reader user isn't dependent on this
          visual-only layout aid to know a star's constellation. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
      >
        {constellations.map((constellation, index) => (
          <div
            key={constellation.category}
            ref={(element) => {
              constellationLabelRefs.current[index] = element;
            }}
            className="text-foreground/85 absolute top-0 left-0 text-xs font-medium tracking-[0.2em] uppercase"
            style={{
              display: "none",
              textShadow: "0 1px 4px rgba(5, 7, 13, 0.95)",
            }}
          >
            {constellation.category}
          </div>
        ))}
      </div>

      {/* Timeline scrubber (M6) — a labeled DOM range input filtering by
          real createdAt data; /projects' date-grouped view is the
          non-WebGL equivalent. Hidden while a star is selected: it is a
          galaxy-level control, and on small viewports it would overlap
          the selection's bottom-center controls. Its state survives the
          selection round-trip. */}
      {timeline && !selectedStar && (
        <div className="pointer-events-none absolute bottom-4 left-4 z-20">
          <Timeline
            bounds={timeline}
            value={timelineMonth}
            onChange={setTimelineMonth}
          />
        </div>
      )}

      <p id={instructionsId} className="sr-only">
        Interactive three-dimensional galaxy. Drag or use the arrow keys to
        rotate, hold Shift with the arrow keys to pan, press plus or minus to
        zoom, and press zero to reset the view. A list of all stars follows this
        view for keyboard navigation.
      </p>

      {selectedStar && (
        // Focus tracking freezes orbital motion while a label holds
        // keyboard focus, so its position (and focus outline) never
        // drifts (M5 accessibility review). React focus events bubble.
        <div
          onFocus={() => setPlanetLabelsFocused(true)}
          onBlur={() => setPlanetLabelsFocused(false)}
        >
          <PlanetLabels
            planets={planets}
            projectTitle={selectedTitle ?? ""}
            labelRefs={planetLabelRefs}
            onOpenPanel={(event) => openPanel(event.currentTarget)}
          />
        </div>
      )}

      {selectedStar && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 gap-2">
          <button
            type="button"
            onClick={deselect}
            data-testid="return-to-galaxy"
            className="border-border bg-surface/85 text-foreground hover:border-accent pointer-events-auto inline-flex min-h-11 items-center rounded-full border px-4 text-sm backdrop-blur"
          >
            ← Return to galaxy
          </button>
          {/* Always mounted while selected — unmounting on click would
              drop keyboard focus (the M3 lesson, AUDIT_LOG.md Entry 8). */}
          <button
            type="button"
            onClick={(event) => openPanel(event.currentTarget)}
            data-testid="open-details"
            className="border-border bg-surface/85 text-foreground hover:border-accent pointer-events-auto inline-flex min-h-11 items-center rounded-full border px-4 text-sm backdrop-blur"
          >
            Project details
          </button>
        </div>
      )}

      <StarListbox
        stars={visibleStars}
        activeId={effectiveActiveId}
        onActiveIdChange={setActiveId}
        onFocusChange={setListboxFocused}
        selectedId={selectedId}
        onSelect={(id) => selectStar(id, listboxRef.current)}
        listboxRef={listboxRef}
      />

      {selectedStar && (
        <DetailPanel
          open={panelOpen}
          star={selectedStar}
          detailState={detailState}
          onClose={handlePanelClose}
        />
      )}

      {/* Keyboard focus ring, synced per-frame to the active star's
          projected screen position (docs/EXPERIENCE_SPEC.md). */}
      <div
        ref={focusRingRef}
        aria-hidden="true"
        data-testid="star-focus-ring"
        className="border-accent pointer-events-none absolute top-0 left-0 rounded-full border-2"
        style={{ display: "none" }}
      />

      {/* Shared hover/keyboard-focus information card. aria-hidden: its
          content is announced through the listbox options instead. */}
      <div
        ref={cardRef}
        aria-hidden="true"
        data-testid="star-card"
        className="border-border bg-surface/90 pointer-events-none absolute top-0 left-0 z-10 w-64 rounded-lg border p-3 backdrop-blur"
        style={{ display: anchorStar ? undefined : "none" }}
      >
        {anchorStar && (
          <>
            <p className="text-foreground text-sm font-semibold">
              {anchorStar.repo.customTitle ?? anchorStar.repo.name}
            </p>
            <p className="text-muted mt-0.5 text-xs">
              {anchorStar.repo.primaryLanguage ?? "No language detected"} ·{" "}
              {formatProjectStatus(anchorStar.repo.projectStatus)} ·{" "}
              {anchorStar.repo.category}
            </p>
            {/* isComet/isBlackHole are independent of projectStatus (a
                repo can be "active" and isComet, or archived without
                being isBlackHole) — the canvas tone alone can't carry
                this for sighted non-screen-reader users, so it needs its
                own text here too, matching the listbox's sr-only cues
                (M6 accessibility-review finding). */}
            {(anchorStar.repo.isComet || anchorStar.repo.isBlackHole) && (
              <p className="text-accent mt-0.5 text-xs font-medium">
                {anchorStar.repo.isBlackHole
                  ? "Influential archived project"
                  : "New or experimental"}
              </p>
            )}
            {(anchorStar.repo.customSummary ?? anchorStar.repo.description) && (
              <p className="text-muted mt-1.5 line-clamp-3 text-xs leading-relaxed">
                {anchorStar.repo.customSummary ?? anchorStar.repo.description}
              </p>
            )}
          </>
        )}
      </div>

      {/* Reduced-motion crossfade cover — JS-driven opacity, aria-hidden. */}
      <div
        ref={fadeRef}
        aria-hidden="true"
        className="bg-background pointer-events-none absolute inset-0 z-40"
        style={{ opacity: 0 }}
      />
    </div>
  );
}
