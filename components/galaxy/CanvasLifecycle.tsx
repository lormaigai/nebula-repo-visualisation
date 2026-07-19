"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

/**
 * Canvas-side lifecycle concerns (docs/ARCHITECTURE.md):
 *
 * - WebGL context loss: one restore attempt via `webglcontextrestored`;
 *   if restore doesn't arrive (or the context is lost a second time),
 *   tear down to the accessible experience — never a frozen canvas.
 * - Budget instrumentation: a tiny `window.__nebula` hook so Playwright and
 *   the visual-qa skill can verify draw calls, frame activity, and camera
 *   movement against D016 without any test-only rendering paths.
 */

const RESTORE_TIMEOUT_MS = 4000;

declare global {
  interface Window {
    __nebula?: {
      drawCalls: () => number;
      frame: () => number;
      cameraPosition: () => number[];
    };
  }
}

interface CanvasLifecycleProps {
  onContextLost: () => void;
  frameloop: "always" | "demand" | "never";
}

export function CanvasLifecycle({
  onContextLost,
  frameloop,
}: CanvasLifecycleProps) {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const element = gl.domElement;
    let lostOnce = false;
    let restoreTimer: number | undefined;

    const handleLost = (event: Event) => {
      // preventDefault signals the browser we want a restore attempt.
      event.preventDefault();
      if (lostOnce) {
        // Lost again while still waiting on a restore — give up now.
        onContextLost();
        return;
      }
      lostOnce = true;
      restoreTimer = window.setTimeout(onContextLost, RESTORE_TIMEOUT_MS);
    };
    const handleRestored = () => {
      window.clearTimeout(restoreTimer);
      // One restore attempt *per loss event*: a successful restore re-arms
      // recovery, so a later independent loss (realistic on mobile GPUs
      // under memory pressure) isn't treated as immediately fatal.
      lostOnce = false;
      invalidate();
    };

    element.addEventListener("webglcontextlost", handleLost);
    element.addEventListener("webglcontextrestored", handleRestored);
    return () => {
      window.clearTimeout(restoreTimer);
      element.removeEventListener("webglcontextlost", handleLost);
      element.removeEventListener("webglcontextrestored", handleRestored);
    };
  }, [gl, invalidate, onContextLost]);

  useEffect(() => {
    window.__nebula = {
      drawCalls: () => gl.info.render.calls,
      frame: () => gl.info.render.frame,
      cameraPosition: () => camera.position.toArray(),
    };
    return () => {
      delete window.__nebula;
    };
  }, [gl, camera]);

  // Render one frame whenever the loop mode changes (e.g. resuming from
  // the paused "never" state) so the scene is never left stale.
  useEffect(() => {
    if (frameloop !== "never") invalidate();
  }, [frameloop, invalidate]);

  return null;
}
