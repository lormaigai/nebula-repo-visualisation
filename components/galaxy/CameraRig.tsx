"use client";

import { CameraControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type CameraControlsImpl from "camera-controls";

/**
 * Camera per decision D015: Drei's CameraControls (camera-controls library),
 * no hand-rolled second control system. M4 uses the `idle` free-orbit state;
 * the focusing/focused/returning states arrive with M5's fly-in.
 *
 * Built-in input map already matches docs/EXPERIENCE_SPEC.md: mouse drag
 * rotates, secondary drag pans, scroll zooms; touch one-finger rotates,
 * two-finger pans, pinch zooms. Keyboard is handled by `applyCameraKey`.
 */

/** Single source of truth for the home pose — also used as the Canvas's
 * initial camera position so mount and reset can never diverge. */
export const HOME_CAMERA_POSITION = [0, 34, 62] as const;
export const HOME_CAMERA_TARGET = [0, 0, 0] as const;

const HOME_POSITION = new THREE.Vector3(...HOME_CAMERA_POSITION);
const HOME_TARGET = new THREE.Vector3(...HOME_CAMERA_TARGET);
const ROTATE_STEP = THREE.MathUtils.degToRad(12);
const PAN_STEP = 4;
const DOLLY_STEP = 6;

interface CameraRigProps {
  reducedMotion: boolean;
  controlsRef: React.RefObject<CameraControlsImpl | null>;
}

export function CameraRig({ reducedMotion, controlsRef }: CameraRigProps) {
  const invalidate = useThree((state) => state.invalidate);
  const initialized = useRef(false);

  const setControls = (instance: CameraControlsImpl | null) => {
    controlsRef.current = instance;
    if (instance && !initialized.current) {
      initialized.current = true;
      instance.setLookAt(
        HOME_POSITION.x,
        HOME_POSITION.y,
        HOME_POSITION.z,
        HOME_TARGET.x,
        HOME_TARGET.y,
        HOME_TARGET.z,
        false,
      );
      instance.saveState();
    }
  };

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    // Reduced motion: no smoothing tails — camera moves are immediate.
    controls.smoothTime = reducedMotion ? 0 : 0.25;
    controls.draggingSmoothTime = reducedMotion ? 0 : 0.08;
  }, [reducedMotion, controlsRef]);

  return (
    <CameraControls
      ref={setControls}
      makeDefault
      minDistance={8}
      maxDistance={160}
      onChange={() => invalidate()}
    />
  );
}

/**
 * Keyboard camera map (docs/ARCHITECTURE.md): arrows rotate, Shift+arrows
 * pan, `+`/`-` zoom, `0` resets to the home view. Attached to the focusable
 * galaxy viewport element, so it never competes with the star listbox's
 * arrow keys.
 */
export function applyCameraKey(
  event: React.KeyboardEvent,
  controls: CameraControlsImpl | null,
  reducedMotion: boolean,
): void {
  if (!controls) return;
  const animate = !reducedMotion;
  switch (event.key) {
    case "ArrowLeft":
      if (event.shiftKey) controls.truck(-PAN_STEP, 0, animate);
      else controls.rotate(-ROTATE_STEP, 0, animate);
      break;
    case "ArrowRight":
      if (event.shiftKey) controls.truck(PAN_STEP, 0, animate);
      else controls.rotate(ROTATE_STEP, 0, animate);
      break;
    case "ArrowUp":
      if (event.shiftKey) controls.truck(0, -PAN_STEP, animate);
      else controls.rotate(0, -ROTATE_STEP * 0.6, animate);
      break;
    case "ArrowDown":
      if (event.shiftKey) controls.truck(0, PAN_STEP, animate);
      else controls.rotate(0, ROTATE_STEP * 0.6, animate);
      break;
    case "+":
    case "=":
      controls.dolly(DOLLY_STEP, animate);
      break;
    case "-":
    case "_":
      controls.dolly(-DOLLY_STEP, animate);
      break;
    case "0":
      controls.reset(animate);
      break;
    default:
      return;
  }
  event.preventDefault();
}
