"use client";

import { CameraControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type CameraControlsImpl from "camera-controls";
import { MAX_ORBIT_RADIUS } from "../solar-system/model";

/**
 * Camera per decision D015: Drei's CameraControls (camera-controls library),
 * no hand-rolled second control system. The idle free-orbit state shipped
 * in M4; the focusing/focused/returning fly-in states (M5) are driven by
 * Galaxy through the pose helpers below — all through this one controls
 * instance, so there is never a second system fighting over the camera.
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
  /** Fired once the controls instance exists — selection flights (deep
   * links especially) must wait for it. */
  onReady?: () => void;
}

export function CameraRig({
  reducedMotion,
  controlsRef,
  onReady,
}: CameraRigProps) {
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
      onReady?.();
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

/** A camera pose: position plus orbit target. */
export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/** Camera distance from a selected star — frames the outermost orbit. */
export const FOCUSED_VIEW_DISTANCE = MAX_ORBIT_RADIUS * 2.4;

/** Snapshot of the current pose, saved when a selection begins so
 * Escape/Back/close all restore exactly where the visitor was (D015). */
export function captureCameraPose(controls: CameraControlsImpl): CameraPose {
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  controls.getPosition(position);
  controls.getTarget(target);
  return { position, target };
}

/**
 * Destination pose for the fly-in: orbit target locked to the star, camera
 * approaching along its current line of sight (with a minimum elevation so
 * the orbital plane stays readable).
 */
export function focusedPoseFor(
  controls: CameraControlsImpl,
  starPosition: readonly [number, number, number],
): CameraPose {
  const star = new THREE.Vector3(...starPosition);
  const direction = new THREE.Vector3();
  controls.getPosition(direction);
  direction.sub(star);
  if (direction.lengthSq() < 1e-6) direction.set(0, 0.5, 1);
  direction.normalize();
  direction.y = Math.max(direction.y, 0.35);
  direction.normalize();
  return {
    position: star.clone().addScaledVector(direction, FOCUSED_VIEW_DISTANCE),
    target: star,
  };
}

/** Drives the camera to a pose through the one shared controls instance.
 * Resolves when the transition (or instant jump) has completed.
 *
 * `setLookAt(..., false)` updates camera-controls' internal target/spherical
 * state immediately, but only *applies* that state to the actual
 * `camera.position` inside `update(delta)` — which drei's `<CameraControls>`
 * runs from a `useFrame` tied to the R3F render loop. Under reduced motion
 * the loop is `frameloop="demand"`, so with no pending render already
 * scheduled, `update()` would never run and the pose would silently never
 * reach the camera. Calling `controls.update(0)` here flushes it
 * synchronously regardless of frameloop mode (and its resulting `"update"`
 * event still triggers drei's own invalidate for the visible repaint). */
export function applyCameraPose(
  controls: CameraControlsImpl,
  pose: CameraPose,
  animate: boolean,
): Promise<void> {
  const result = controls
    .setLookAt(
      pose.position.x,
      pose.position.y,
      pose.position.z,
      pose.target.x,
      pose.target.y,
      pose.target.z,
      animate,
    )
    .then(() => undefined);
  if (!animate) controls.update(0);
  return result;
}

const CAMERA_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "+",
  "=",
  "-",
  "_",
  "0",
]);

/**
 * Keyboard camera map (docs/ARCHITECTURE.md): arrows rotate, Shift+arrows
 * pan, `+`/`-` zoom, `0` resets to the home view. Attached to the focusable
 * galaxy viewport element, so it never competes with the star listbox's
 * arrow keys.
 *
 * `onCameraInput` fires before the key is applied — Galaxy uses it to
 * fast-forward an in-flight selection transition (D015), since direct
 * method calls never emit camera-controls' `controlstart` event.
 */
export function applyCameraKey(
  event: React.KeyboardEvent,
  controls: CameraControlsImpl | null,
  reducedMotion: boolean,
  onCameraInput?: () => void,
): void {
  if (!controls) return;
  if (!CAMERA_KEYS.has(event.key)) return;
  onCameraInput?.();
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
  // Reduced motion: flush the instant pose synchronously — see the
  // matching comment on applyCameraPose above for why this can't just
  // wait for the next render under frameloop="demand".
  if (!animate) controls.update(0);
  event.preventDefault();
}
