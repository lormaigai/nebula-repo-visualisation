"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BLACK_HOLE_RING_TONE } from "./star-colors";
import type { PositionedStar } from "./effects-model";

/**
 * Black-hole accretion rings (docs/VISUAL_LANGUAGE.md): ONLY for
 * `archived` repositories with an authored `influencedProjects` override
 * (`isBlackHole` — derived and negative-case-tested in the normalization
 * layer and effects-model). The near-black core renders through the
 * shared star InstancedMesh; this component adds one billboarded ring
 * line per black hole (bounded by the authored data, not repo count).
 * Warm dust tone — legacy framing, never failure iconography.
 */

const RING_SEGMENTS = 48;
const RING_SCALE = 2.6;
const RING_OPACITY = 0.85;
const DIMMED_OPACITY = 0.2;

interface BlackHolesProps {
  blackHoles: PositionedStar[];
  visibleIds: Set<number>;
  dimmed: boolean;
}

export function BlackHoles({ blackHoles, visibleIds, dimmed }: BlackHolesProps) {
  const camera = useThree((state) => state.camera);

  const visible = useMemo(
    () => blackHoles.filter((star) => visibleIds.has(star.repo.id)),
    [blackHoles, visibleIds],
  );

  const ringGeometry = useMemo(() => {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < RING_SEGMENTS; i++) {
      const angle = (i / RING_SEGMENTS) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0));
    }
    return new THREE.BufferGeometry().setFromPoints(points);
  }, []);
  // Dimming recreates the material (opacity set at construction) — the
  // repo's lint forbids mutating memoized GPU state in effects, and the
  // swap is cheap and auto-invalidates under the demand loop.
  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: BLACK_HOLE_RING_TONE,
        transparent: true,
        opacity: dimmed ? DIMMED_OPACITY : RING_OPACITY,
        depthWrite: false,
      }),
    [dimmed],
  );
  useEffect(() => () => ringGeometry.dispose(), [ringGeometry]);
  useEffect(() => () => material.dispose(), [material]);

  // Billboard the rings so they always read as rings, not edge-on lines.
  const ringRefs = useRef<(THREE.Object3D | null)[]>([]);
  useFrame(() => {
    for (const ring of ringRefs.current) {
      ring?.quaternion.copy(camera.quaternion);
    }
  });

  if (visible.length === 0) return null;
  return (
    <>
      {/* No frustumCulled={false} here, unlike the batched effect layers:
          those bake world-space vertices at the identity transform (their
          auto bounds would be wrong), while each ring is a unit circle
          with a real per-object position/scale, so default culling is
          both correct and desirable. */}
      {visible.map((star, index) => (
        <lineLoop
          key={star.repo.id}
          ref={(ring) => {
            ringRefs.current[index] = ring;
          }}
          geometry={ringGeometry}
          material={material}
          position={[...star.position]}
          scale={star.size * RING_SCALE}
        />
      ))}
    </>
  );
}
