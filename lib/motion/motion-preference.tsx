"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";

/**
 * Single motionPreference source (docs/ARCHITECTURE.md): reduced motion is
 * `prefers-reduced-motion` OR the manual toggle, persisted in localStorage.
 * The toggle lives in the site shell so deep links that bypass `/` still
 * reach it (docs/EXPERIENCE_SPEC.md).
 *
 * Both inputs are read as external stores, so the server render and the
 * first client render agree (`false`) and real values arrive without
 * effect-driven state cascades.
 */

const STORAGE_KEY = "nebula:reduced-motion";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeSystemPreference(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function readSystemPreference(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/** Same-tab notifications for localStorage writes (the "storage" event only
 * fires in other tabs). */
const manualListeners = new Set<() => void>();

function subscribeManualPreference(onChange: () => void): () => void {
  manualListeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    manualListeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readManualPreference(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    // Storage unavailable (private-mode restrictions) — OS preference
    // still applies; the toggle just won't persist.
    return false;
  }
}

function writeManualPreference(value: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // Non-persistent storage; listeners still won't see a change, and the
    // OS-level preference keeps working.
  }
  for (const listener of manualListeners) listener();
}

interface MotionPreferenceValue {
  /** Effective preference: OS setting OR manual toggle. */
  reducedMotion: boolean;
  manualReducedMotion: boolean;
  setManualReducedMotion: (value: boolean) => void;
}

const MotionPreferenceContext = createContext<MotionPreferenceValue>({
  reducedMotion: false,
  manualReducedMotion: false,
  setManualReducedMotion: () => {},
});

export function useMotionPreference(): MotionPreferenceValue {
  return useContext(MotionPreferenceContext);
}

export function MotionPreferenceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const systemReducedMotion = useSyncExternalStore(
    subscribeSystemPreference,
    readSystemPreference,
    () => false,
  );
  const manualReducedMotion = useSyncExternalStore(
    subscribeManualPreference,
    readManualPreference,
    () => false,
  );

  const setManualReducedMotion = useCallback((value: boolean) => {
    writeManualPreference(value);
  }, []);

  const reducedMotion = systemReducedMotion || manualReducedMotion;

  // Mirror the effective preference onto <html> so CSS transitions and
  // animations can respect the manual toggle, not only the media query.
  useEffect(() => {
    document.documentElement.toggleAttribute(
      "data-reduced-motion",
      reducedMotion,
    );
  }, [reducedMotion]);

  return (
    <MotionPreferenceContext.Provider
      value={{ reducedMotion, manualReducedMotion, setManualReducedMotion }}
    >
      {children}
    </MotionPreferenceContext.Provider>
  );
}

/** The site-shell reduced-motion switch, present on every route. */
export function MotionToggle() {
  const { manualReducedMotion, setManualReducedMotion } = useMotionPreference();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={manualReducedMotion}
      onClick={() => setManualReducedMotion(!manualReducedMotion)}
      className="border-border text-muted hover:text-foreground hover:border-accent flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-xs"
    >
      <span>Reduce motion</span>
      <span
        aria-hidden="true"
        className={`inline-block h-2 w-2 rounded-full ${
          manualReducedMotion ? "bg-accent" : "bg-border"
        }`}
      />
      <span className="sr-only">
        {manualReducedMotion ? "on" : "off"} — also follows your system
        reduced-motion setting
      </span>
    </button>
  );
}
