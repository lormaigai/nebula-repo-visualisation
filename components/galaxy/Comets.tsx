"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { GalaxyCometView } from "./effects-model";

/**
 * Galaxy comet trails (docs/VISUAL_LANGUAGE.md: experimental or ≤ 90-day
 * repositories — never PR data, which is solar-system-only). All trails
 * batch into ONE additive LineSegments draw call, tapering to black so
 * the additive blend fades them out. With motion allowed the tail length
 * breathes gently; under reduced motion the trail is a shorter static
 * glyph with no per-frame work ("comet trails to a static comet glyph").
 */

const SEGMENTS_PER_TRAIL = 6;
const TRAIL_TONE = new THREE.Color("#f6eedd");
/** Static (reduced-motion) trails render at this fraction of full length. */
const STATIC_LENGTH_FACTOR = 0.7;
const BREATHE_AMPLITUDE = 0.16;
const BREATHE_SPEED = 1.1;
const DIMMED_OPACITY = 0.12;

interface CometsProps {
  comets: GalaxyCometView[];
  visibleIds: Set<number>;
  reducedMotion: boolean;
  dimmed: boolean;
}

/** Writes one comet's tapered trail vertices; returns the array offset
 * after the trail. Taper comes from vertex colors sliding to black. */
function writeTrail(
  positions: Float32Array,
  offset: number,
  comet: GalaxyCometView,
  lengthFactor: number,
): number {
  const [x, y, z] = comet.position;
  const [dx, dy, dz] = comet.tailDirection;
  const length = comet.tailLength * lengthFactor;
  for (let s = 0; s < SEGMENTS_PER_TRAIL; s++) {
    const t0 = s / SEGMENTS_PER_TRAIL;
    const t1 = (s + 1) / SEGMENTS_PER_TRAIL;
    positions[offset++] = x + dx * length * t0;
    positions[offset++] = y + dy * length * t0;
    positions[offset++] = z + dz * length * t0;
    positions[offset++] = x + dx * length * t1;
    positions[offset++] = y + dy * length * t1;
    positions[offset++] = z + dz * length * t1;
  }
  return offset;
}

export function Comets({
  comets,
  visibleIds,
  reducedMotion,
  dimmed,
}: CometsProps) {
  const visible = useMemo(
    () => comets.filter((comet) => visibleIds.has(comet.id)),
    [comets, visibleIds],
  );

  const geometry = useMemo(() => {
    const vertexCount = visible.length * SEGMENTS_PER_TRAIL * 2;
    const positions = new Float32Array(vertexCount * 3);
    const colors = new Float32Array(vertexCount * 3);
    let offset = 0;
    let colorOffset = 0;
    for (const comet of visible) {
      offset = writeTrail(
        positions,
        offset,
        comet,
        reducedMotion ? STATIC_LENGTH_FACTOR : 1,
      );
      for (let s = 0; s < SEGMENTS_PER_TRAIL; s++) {
        for (const t of [s / SEGMENTS_PER_TRAIL, (s + 1) / SEGMENTS_PER_TRAIL]) {
          const fade = 1 - t;
          colors[colorOffset++] = TRAIL_TONE.r * fade;
          colors[colorOffset++] = TRAIL_TONE.g * fade;
          colors[colorOffset++] = TRAIL_TONE.b * fade;
        }
      }
    }
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage),
    );
    trailGeometry.setAttribute(
      "color",
      new THREE.BufferAttribute(colors, 3),
    );
    return trailGeometry;
  }, [visible, reducedMotion]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Dimming recreates the material (opacity set at construction) — the
  // repo's lint forbids mutating memoized GPU state in effects, and the
  // swap is cheap and auto-invalidates under the demand loop.
  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: dimmed ? DIMMED_OPACITY : 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [dimmed],
  );
  useEffect(() => () => material.dispose(), [material]);

  const breatheActive = !reducedMotion && !dimmed && visible.length > 0;
  const scratchOffset = useRef(0);
  useFrame((state) => {
    if (!breatheActive) return;
    const positionAttr = geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const positions = positionAttr.array as Float32Array;
    const time = state.clock.elapsedTime;
    scratchOffset.current = 0;
    visible.forEach((comet, index) => {
      const factor =
        1 + BREATHE_AMPLITUDE * Math.sin(time * BREATHE_SPEED + index * 1.7);
      scratchOffset.current = writeTrail(
        positions,
        scratchOffset.current,
        comet,
        factor,
      );
    });
    positionAttr.needsUpdate = true;
    state.invalidate();
  });

  if (visible.length === 0) return null;
  return (
    <lineSegments geometry={geometry} material={material} frustumCulled={false} />
  );
}
