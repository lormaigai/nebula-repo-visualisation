"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { fnv1a, mulberry32 } from "@/lib/layout/hash";

/**
 * Distant seeded background dust for depth — one Points draw call, fully
 * static, and deterministic (fixed seed, per the no-unseeded-randomness
 * rule). Purely a depth cue; it carries no data meaning, renders behind
 * everything, and never overlaps labels (docs/VISUAL_LANGUAGE.md).
 */

const DUST_COUNT = 700;
const MIN_RADIUS = 90;
const MAX_RADIUS = 190;

export function BackgroundDust() {
  const geometry = useMemo(() => {
    const rng = mulberry32(fnv1a("nebula:background-dust"));
    const positions = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      // Seeded point on a spherical shell, flattened vertically so the
      // dust reads as a distant galactic plane.
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const radius = MIN_RADIUS + rng() * (MAX_RADIUS - MIN_RADIUS);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi) * 0.35;
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const dust = new THREE.BufferGeometry();
    dust.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return dust;
  }, []);

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: "#46557a",
        size: 0.7,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  return (
    <points geometry={geometry} material={material} frustumCulled={false} />
  );
}
