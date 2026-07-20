"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { StarView } from "../galaxy/Galaxy";
import type { Planet, PrComet } from "./model";
import { MAX_ORBIT_RADIUS } from "./model";

/**
 * In-canvas project solar system (docs/EXPERIENCE_SPEC.md): planets on
 * fixed-radius orbits around the selected star, plus PR comets passing
 * through the system. All textual content is DOM overlay (PlanetLabels /
 * the detail panel) — never WebGL text. Orbit motion is disabled under
 * reduced motion; positions then rest at their seeded phases.
 *
 * Draw-call cost: ≤ 7 planet meshes + ≤ 7 orbit lines + ≤ 5 comets —
 * bounded and well inside the D016 budget.
 */

/** Muted planet tones keyed by content type (docs/VISUAL_LANGUAGE.md —
 * planets represent a project's resources; tones stay quieter than stars). */
const PLANET_TONES: Record<Planet["type"], string> = {
  source: "#cfdaf0",
  demo: "#eec98a",
  readme: "#f6eedd",
  screenshots: "#e39a83",
  architecture: "#a9c3ef",
  documentation: "#d5bfa4",
  releases: "#f3dfae",
};

const PLANET_RADIUS = 0.16;
const COMET_RADIUS = 0.07;
/** Comet ellipse half-axes: long axis crosses the whole system. */
const COMET_MAJOR = MAX_ORBIT_RADIUS + 1.6;
const COMET_MINOR = 1.1;

interface SolarSystemProps {
  star: StarView;
  planets: Planet[];
  comets: PrComet[];
  reducedMotion: boolean;
  /** Freezes orbital motion (positions hold, camera still works): true
   * while the detail panel is open or a planet label has keyboard focus,
   * so a focused label never drifts and a panel's trigger can never orbit
   * out of view before focus returns to it (M5 accessibility review). */
  frozen: boolean;
  /** DOM label wrappers, index-aligned with `planets`; positions are
   * written per frame by this component. */
  labelRefs: React.RefObject<(HTMLElement | null)[]>;
}

function planetPosition(
  planet: Planet,
  elapsed: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  // Inner orbits move slightly faster; all speeds are gentle (calm idle).
  const speed = 0.22 / Math.sqrt(planet.orbitRadius);
  const angle = planet.phase + elapsed * speed;
  out.set(
    Math.cos(angle) * planet.orbitRadius,
    Math.sin(angle) * planet.orbitRadius * Math.sin(planet.tilt),
    Math.sin(angle) * planet.orbitRadius,
  );
  return out;
}

function cometPosition(
  comet: PrComet,
  elapsed: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const angle = comet.phase + elapsed * 0.3;
  // Each comet's ellipse is rotated by its seeded phase so five comets
  // cross the system on distinct paths.
  const x = Math.cos(angle) * COMET_MAJOR;
  const z = Math.sin(angle) * COMET_MINOR;
  const rotation = comet.phase;
  out.set(
    x * Math.cos(rotation) - z * Math.sin(rotation),
    Math.sin(angle + comet.phase) * 0.5,
    x * Math.sin(rotation) + z * Math.cos(rotation),
  );
  return out;
}

export function SolarSystem({
  star,
  planets,
  comets,
  reducedMotion,
  frozen,
  labelRefs,
}: SolarSystemProps) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);

  const planetMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const cometMeshRefs = useRef<(THREE.Mesh | null)[]>([]);

  const planetGeometry = useMemo(() => new THREE.SphereGeometry(1, 16, 12), []);
  const ringGeometry = useMemo(() => {
    // Unit circle in the orbital plane, scaled per orbit radius.
    const points: THREE.Vector3[] = [];
    const segments = 96;
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)));
    }
    return new THREE.BufferGeometry().setFromPoints(points);
  }, []);
  const ringMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: "#2a3450",
        transparent: true,
        opacity: 0.7,
      }),
    [],
  );
  const cometMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#f6eedd" }),
    [],
  );
  // One material per content type for the component's lifetime — planets
  // appearing as detail loads reuse these instead of recreating/disposing
  // materials for planets that didn't change (M5 threejs-review finding).
  const materialByType = useMemo(() => {
    const map = new Map<Planet["type"], THREE.MeshBasicMaterial>();
    for (const [type, tone] of Object.entries(PLANET_TONES)) {
      map.set(
        type as Planet["type"],
        new THREE.MeshBasicMaterial({ color: tone }),
      );
    }
    return map;
  }, []);
  useEffect(
    () => () => {
      planetGeometry.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
      cometMaterial.dispose();
      for (const material of materialByType.values()) material.dispose();
    },
    [planetGeometry, ringGeometry, ringMaterial, cometMaterial, materialByType],
  );

  // Re-render a frame when the system's composition changes (planets appear
  // as detail data loads) — required under the reduced-motion "demand" loop.
  useEffect(() => {
    invalidate();
  }, [planets, comets, invalidate]);

  const scratch = useRef({
    local: new THREE.Vector3(),
    world: new THREE.Vector3(),
    view: new THREE.Vector3(),
  });
  /** Accumulated orbital time: advances only while motion is allowed and
   * not frozen, so unfreezing resumes smoothly instead of snapping. */
  const orbitalTimeRef = useRef(0);

  useFrame((state, delta) => {
    if (!reducedMotion && !frozen) orbitalTimeRef.current += delta;
    const elapsed = reducedMotion ? 0 : orbitalTimeRef.current;
    const { local, world, view } = scratch.current;
    const [starX, starY, starZ] = star.layout.position;
    const halfHeight = size.height / 2;
    const fov = (camera as THREE.PerspectiveCamera).fov;
    const fovScale = halfHeight / Math.tan(THREE.MathUtils.degToRad(fov / 2));

    planets.forEach((planet, index) => {
      planetPosition(planet, elapsed, local);
      const mesh = planetMeshRefs.current[index];
      if (mesh) mesh.position.copy(local);

      // Project to the DOM label.
      const label = labelRefs.current[index];
      if (label) {
        world.set(starX + local.x, starY + local.y, starZ + local.z);
        const viewZ = view
          .copy(world)
          .applyMatrix4(camera.matrixWorldInverse).z;
        world.project(camera);
        // Off-frustum on ANY axis hides the label: an anchor outside the
        // canvas leaves the pill clipped by the wrapper's overflow-hidden
        // but still in the tab order — keyboard focus on an invisible
        // control (M5 accessibility-review finding; reachable by zooming
        // in until outer orbits exceed the field of view).
        if (
          viewZ >= 0 ||
          world.z > 1 ||
          Math.abs(world.x) > 1 ||
          Math.abs(world.y) > 1
        ) {
          label.style.display = "none";
        } else {
          const x = (world.x * 0.5 + 0.5) * size.width;
          const y = (-world.y * 0.5 + 0.5) * size.height;
          const offset = (PLANET_RADIUS * fovScale) / -viewZ + 6;
          label.style.display = "block";
          label.style.transform = `translate(${x + offset}px, ${y + offset}px)`;
        }
      }
    });

    comets.forEach((comet, index) => {
      const mesh = cometMeshRefs.current[index];
      if (mesh) {
        cometPosition(comet, elapsed, local);
        mesh.position.copy(local);
      }
    });

    // Keep animating while motion is allowed and orbits aren't frozen.
    if (!reducedMotion && !frozen) state.invalidate();
  });

  return (
    <group position={[...star.layout.position]}>
      {planets.map((planet, index) => (
        <mesh
          key={planet.type}
          ref={(mesh) => {
            planetMeshRefs.current[index] = mesh;
          }}
          geometry={planetGeometry}
          material={materialByType.get(planet.type)}
          scale={PLANET_RADIUS}
        />
      ))}
      {planets.map((planet) => (
        <lineLoop
          key={`orbit-${planet.type}`}
          geometry={ringGeometry}
          material={ringMaterial}
          scale={planet.orbitRadius}
        />
      ))}
      {comets.map((comet, index) => (
        <mesh
          key={comet.pullRequest.number}
          ref={(mesh) => {
            cometMeshRefs.current[index] = mesh;
          }}
          geometry={planetGeometry}
          material={cometMaterial}
          scale={COMET_RADIUS}
        />
      ))}
    </group>
  );
}
