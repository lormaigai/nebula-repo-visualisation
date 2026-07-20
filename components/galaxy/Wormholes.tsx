"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { WormholeView } from "./effects-model";

/**
 * Wormholes (docs/VISUAL_LANGUAGE.md): one curved link line per
 * explicitly authored relationship — never inferred. Rendered as ONE
 * LineSegments draw call for every static curve, plus ONE additive
 * Points draw call for the flow particles when motion is allowed.
 * Under reduced motion the flow is disabled and the static link line
 * alone carries the relationship ("wormhole flow to a static link
 * line").
 */

const CURVE_SAMPLES = 24;
const PARTICLES_PER_WORMHOLE = 3;
const FLOW_SPEED = 0.11;
/** Relationship links: cool blue-white. Influence (black-hole legacy)
 * links: warm dust — historical significance, not failure. */
const RELATIONSHIP_TONE = new THREE.Color("#cfdaf0");
const INFLUENCE_TONE = new THREE.Color("#d5bfa4");
const LINE_OPACITY = 0.5;
const DIMMED_OPACITY = 0.12;

interface WormholesProps {
  wormholes: WormholeView[];
  /** Both endpoints must be visible for the link to show. */
  visibleIds: Set<number>;
  reducedMotion: boolean;
  dimmed: boolean;
}

function curveFor(wormhole: WormholeView): THREE.QuadraticBezierCurve3 {
  const from = new THREE.Vector3(...wormhole.from);
  const to = new THREE.Vector3(...wormhole.to);
  const mid = from
    .clone()
    .add(to)
    .multiplyScalar(0.5);
  // Lift the midpoint so links arc over the disc instead of cutting
  // through stars; lift grows with span so short links stay subtle.
  mid.y += 1.2 + from.distanceTo(to) * 0.18;
  return new THREE.QuadraticBezierCurve3(from, mid, to);
}

function makeParticleTexture(): THREE.Texture {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, "rgba(255,255,255,0.9)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function Wormholes({
  wormholes,
  visibleIds,
  reducedMotion,
  dimmed,
}: WormholesProps) {
  const visible = useMemo(
    () =>
      wormholes.filter(
        (wormhole) =>
          visibleIds.has(wormhole.fromId) && visibleIds.has(wormhole.toId),
      ),
    [wormholes, visibleIds],
  );
  const curves = useMemo(() => visible.map(curveFor), [visible]);

  const lineGeometry = useMemo(() => {
    const positions: number[] = [];
    const colors: number[] = [];
    visible.forEach((wormhole, index) => {
      const curve = curves[index];
      if (!curve) return;
      const tone = wormhole.influence ? INFLUENCE_TONE : RELATIONSHIP_TONE;
      const points = curve.getPoints(CURVE_SAMPLES);
      for (let i = 0; i < points.length - 1; i++) {
        positions.push(
          points[i]!.x,
          points[i]!.y,
          points[i]!.z,
          points[i + 1]!.x,
          points[i + 1]!.y,
          points[i + 1]!.z,
        );
        colors.push(tone.r, tone.g, tone.b, tone.r, tone.g, tone.b);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  }, [visible, curves]);
  useEffect(() => () => lineGeometry.dispose(), [lineGeometry]);

  // Dimming recreates the line material (opacity set at construction) —
  // mutating memoized GPU state in effects is disallowed here, and the
  // swap is cheap and auto-invalidates under the demand loop.
  const lineMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: dimmed ? DIMMED_OPACITY : LINE_OPACITY,
        depthWrite: false,
      }),
    [dimmed],
  );
  const particleTexture = useMemo(() => makeParticleTexture(), []);
  const particleMaterial = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: particleTexture,
        vertexColors: true,
        size: 0.55,
        sizeAttenuation: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [particleTexture],
  );
  useEffect(() => () => lineMaterial.dispose(), [lineMaterial]);
  useEffect(
    () => () => {
      particleMaterial.dispose();
      particleTexture.dispose();
    },
    [particleMaterial, particleTexture],
  );

  const particleGeometry = useMemo(() => {
    const count = visible.length * PARTICLES_PER_WORMHOLE;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    const colors = new Float32Array(count * 3);
    visible.forEach((wormhole, index) => {
      const tone = wormhole.influence ? INFLUENCE_TONE : RELATIONSHIP_TONE;
      for (let p = 0; p < PARTICLES_PER_WORMHOLE; p++) {
        const offset = (index * PARTICLES_PER_WORMHOLE + p) * 3;
        colors[offset] = tone.r;
        colors[offset + 1] = tone.g;
        colors[offset + 2] = tone.b;
      }
    });
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geometry;
  }, [visible]);
  useEffect(() => () => particleGeometry.dispose(), [particleGeometry]);

  const scratch = useRef(new THREE.Vector3());
  const flowActive = !reducedMotion && !dimmed && curves.length > 0;
  useFrame((state) => {
    if (!flowActive) return;
    const positionAttr = particleGeometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const time = state.clock.elapsedTime;
    const point = scratch.current;
    curves.forEach((curve, index) => {
      for (let p = 0; p < PARTICLES_PER_WORMHOLE; p++) {
        const t =
          (time * FLOW_SPEED + index * 0.37 + p / PARTICLES_PER_WORMHOLE) % 1;
        curve.getPoint(t, point);
        positionAttr.setXYZ(
          index * PARTICLES_PER_WORMHOLE + p,
          point.x,
          point.y,
          point.z,
        );
      }
    });
    positionAttr.needsUpdate = true;
    state.invalidate();
  });

  if (visible.length === 0) return null;
  return (
    <>
      <lineSegments
        geometry={lineGeometry}
        material={lineMaterial}
        frustumCulled={false}
      />
      {flowActive && (
        <points
          geometry={particleGeometry}
          material={particleMaterial}
          frustumCulled={false}
        />
      )}
    </>
  );
}
