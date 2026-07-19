"use client";

import { Canvas } from "@react-three/fiber";
import {
  useEffect,
  useId,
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
import { BackgroundDust } from "./BackgroundDust";
import { CameraRig, HOME_CAMERA_POSITION, applyCameraKey } from "./CameraRig";
import { CanvasLifecycle } from "./CanvasLifecycle";
import { GalaxyControls } from "./GalaxyControls";
import { StarListbox } from "./StarListbox";
import { Stars } from "./Stars";
import { activityBrightness, isRecentlyActive, starTone } from "./star-colors";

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
}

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
  const focusRingRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<CameraControlsImpl | null>(null);
  const instructionsId = useId();

  // Deterministic layout — pure function of repository data (D014).
  const layout = useMemo(() => layoutGalaxy(repos), [repos]);
  const now = useMemo(() => new Date(), []);

  const stars = useMemo<StarView[]>(() => {
    const repoById = new Map(repos.map((repo) => [repo.id, repo]));
    return layout.flatMap((star: StarLayout) => {
      const repo = repoById.get(star.id);
      if (!repo) return [];
      return [
        {
          repo,
          layout: star,
          tone: starTone(repo.primaryLanguage),
          brightness: activityBrightness(repo.pushedAt, now),
          pulsing: isRecentlyActive(repo.pushedAt, now),
        },
      ];
    });
  }, [layout, repos, now]);

  // Client-side filtering over already-loaded list data — no GitHub
  // requests per keystroke (docs/ARCHITECTURE.md).
  const visibleIds = useMemo(() => {
    const ids = new Set<number>();
    for (const star of stars) {
      if (matchesFilters(star.repo, filters)) ids.add(star.repo.id);
    }
    return ids;
  }, [stars, filters]);

  const visibleStars = useMemo(
    () => stars.filter((star) => visibleIds.has(star.repo.id)),
    [stars, visibleIds],
  );

  // Hover/keyboard state stays *derived*-valid when filters exclude their
  // star: the raw ids persist, the effective ids fall back.
  const effectiveHoveredId =
    hoveredId !== null && visibleIds.has(hoveredId) ? hoveredId : null;
  const effectiveActiveId =
    activeId !== null && visibleIds.has(activeId)
      ? activeId
      : (visibleStars[0]?.repo.id ?? null);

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
        role="application"
        tabIndex={0}
        aria-label="Galaxy view"
        aria-describedby={instructionsId}
        onKeyDown={(event) =>
          applyCameraKey(event, controlsRef.current, reducedMotion)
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
          />
          <CameraRig reducedMotion={reducedMotion} controlsRef={controlsRef} />
          <BackgroundDust />
          <Stars
            stars={stars}
            visibleIds={visibleIds}
            hoveredId={effectiveHoveredId}
            activeId={effectiveActiveId}
            anchorId={anchorId}
            showFocusRing={listboxFocused && effectiveActiveId !== null}
            reducedMotion={reducedMotion}
            onHover={setHoveredId}
            focusRingRef={focusRingRef}
            cardRef={cardRef}
          />
        </Canvas>
      </div>
      <p id={instructionsId} className="sr-only">
        Interactive three-dimensional galaxy. Drag or use the arrow keys to
        rotate, hold Shift with the arrow keys to pan, press plus or minus to
        zoom, and press zero to reset the view. A list of all stars follows this
        view for keyboard navigation.
      </p>

      <StarListbox
        stars={visibleStars}
        activeId={effectiveActiveId}
        onActiveIdChange={setActiveId}
        onFocusChange={setListboxFocused}
      />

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
              {formatProjectStatus(anchorStar.repo.projectStatus)}
            </p>
            {(anchorStar.repo.customSummary ?? anchorStar.repo.description) && (
              <p className="text-muted mt-1.5 line-clamp-3 text-xs leading-relaxed">
                {anchorStar.repo.customSummary ?? anchorStar.repo.description}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
