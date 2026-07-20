"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { ConstellationView } from "./effects-model";

/**
 * Constellation chain lines (docs/VISUAL_LANGUAGE.md: category →
 * constellation), batched into ONE LineSegments draw call regardless of
 * constellation count, plus per-frame projection sync for the DOM
 * category labels (rendered by Galaxy — real text, legible at rest,
 * never WebGL glyphs). Driven purely by explicit `category` data via
 * effects-model — nothing inferred.
 */

const LINE_TONE = "#2a3450";
const LINE_OPACITY = 0.45;
/** While a star is selected the galaxy recedes — lines dim with it. */
const DIMMED_OPACITY = 0.1;

interface ConstellationsProps {
  constellations: ConstellationView[];
  /** Stars currently matching filters/timeline — segments touching a
   * hidden star are dropped (the chain thins rather than pointing at
   * invisible stars). */
  visibleIds: Set<number>;
  dimmed: boolean;
  /** DOM label wrappers, index-aligned with `constellations`. */
  labelRefs: React.RefObject<(HTMLElement | null)[]>;
}

export function Constellations({
  constellations,
  visibleIds,
  dimmed,
  labelRefs,
}: ConstellationsProps) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);

  // Dimming recreates the material (opacity is part of construction) —
  // mutation of memoized GPU state in effects is disallowed here, and a
  // material swap is cheap and auto-invalidates under the demand loop.
  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: LINE_TONE,
        transparent: true,
        opacity: dimmed ? DIMMED_OPACITY : LINE_OPACITY,
        depthWrite: false,
      }),
    [dimmed],
  );
  const geometry = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  // Rebuild segment positions when data or visibility changes — never per
  // frame. Segments are only drawn between two currently-visible members.
  useEffect(() => {
    const positions: number[] = [];
    for (const constellation of constellations) {
      constellation.segments.forEach((segment, index) => {
        const fromId = constellation.starIds[index];
        const toId = constellation.starIds[index + 1];
        if (
          fromId === undefined ||
          toId === undefined ||
          !visibleIds.has(fromId) ||
          !visibleIds.has(toId)
        ) {
          return;
        }
        positions.push(...segment[0], ...segment[1]);
      });
    }
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.computeBoundingSphere();
    invalidate();
  }, [geometry, constellations, visibleIds, invalidate]);

  // DOM label projection — same pattern as the solar-system planet
  // labels, including the off-frustum hide on every axis.
  const scratch = useRef({
    world: new THREE.Vector3(),
    view: new THREE.Vector3(),
  });
  useFrame(() => {
    const { world, view } = scratch.current;
    constellations.forEach((constellation, index) => {
      const label = labelRefs.current[index];
      if (!label) return;
      // Counting loop, not .filter() — this runs per constellation per
      // frame, and the codebase keeps per-frame paths allocation-free.
      let visibleMembers = 0;
      for (const id of constellation.starIds) {
        if (visibleIds.has(id) && ++visibleMembers >= 2) break;
      }
      if (visibleMembers < 2) {
        label.style.display = "none";
        return;
      }
      world.set(...constellation.labelPosition);
      const viewZ = view.copy(world).applyMatrix4(camera.matrixWorldInverse).z;
      world.project(camera);
      if (
        viewZ >= 0 ||
        world.z > 1 ||
        Math.abs(world.x) > 1 ||
        Math.abs(world.y) > 1
      ) {
        label.style.display = "none";
        return;
      }
      const x = (world.x * 0.5 + 0.5) * size.width;
      const y = (-world.y * 0.5 + 0.5) * size.height;
      label.style.display = "block";
      label.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      label.style.opacity = dimmed ? "0.25" : "1";
    });
  });

  return (
    <lineSegments
      geometry={geometry}
      material={material}
      frustumCulled={false}
    />
  );
}
