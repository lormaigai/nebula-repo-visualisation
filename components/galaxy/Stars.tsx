"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { StarView } from "./Galaxy";

/**
 * Every repository star renders through one InstancedMesh (D016 — one draw
 * call at any repository count), with hover/focus/filter states applied as
 * per-instance attribute updates, never separate meshes or unmounts. Glow
 * is a single additive Points layer with a generated sprite texture — the
 * documented no-bloom strategy (docs/ARCHITECTURE.md).
 */

/** Extra instance capacity so a revalidation-driven change in repository
 * count never requires reallocating the mesh (docs/ARCHITECTURE.md). */
const SPARE_CAPACITY = 32;
const HIGHLIGHT_SCALE = 1.3;
const HIGHLIGHT_BRIGHTNESS = 1.35;
/** Filtered-out stars dim toward the background but never unmount. */
const FILTERED_BRIGHTNESS = 0.07;
/** While a star is selected, its neighbours dim via instance attributes —
 * they never disappear or unmount (docs/EXPERIENCE_SPEC.md). */
const SELECTION_DIM = 0.16;
/** Minimum screen-space hit radius — ~44px effective touch/click target
 * (docs/EXPERIENCE_SPEC.md), independent of the rendered glyph size. */
const HIT_RADIUS_PX = 22;
const GLOW_WORLD_SCALE = 5.5;
const PULSE_AMPLITUDE = 0.13;
const PULSE_SPEED = 1.6;

interface StarsProps {
  stars: StarView[];
  visibleIds: Set<number>;
  hoveredId: number | null;
  activeId: number | null;
  /** Currently selected star (M5) — everything else dims. */
  selectedId: number | null;
  /** Star the info card anchors to (hover, or keyboard focus). */
  anchorId: number | null;
  showFocusRing: boolean;
  reducedMotion: boolean;
  onHover: (id: number | null) => void;
  /** Click/tap selection (docs/EXPERIENCE_SPEC.md "Star selection"). */
  onSelect: (id: number) => void;
  focusRingRef: React.RefObject<HTMLDivElement | null>;
  cardRef: React.RefObject<HTMLDivElement | null>;
}

function makeGlowTexture(): THREE.Texture {
  const size = 64;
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
    gradient.addColorStop(0, "rgba(255,255,255,0.85)");
    gradient.addColorStop(0.35, "rgba(255,255,255,0.28)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const GLOW_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  uniform float uScale;
  varying vec3 vColor;
  void main() {
    vColor = color;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (uScale / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const GLOW_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  void main() {
    vec4 sprite = texture2D(uMap, gl_PointCoord);
    gl_FragColor = vec4(vColor, 1.0) * sprite;
  }
`;

export function Stars({
  stars,
  visibleIds,
  hoveredId,
  activeId,
  selectedId,
  anchorId,
  showFocusRing,
  reducedMotion,
  onHover,
  onSelect,
  focusRingRef,
  cardRef,
}: StarsProps) {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);

  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  /** Base (non-pulse) per-star colors, reused by the pulse loop. */
  const baseColorsRef = useRef<THREE.Color[]>([]);

  // Shared geometry/material — created once, disposed on unmount.
  const geometry = useMemo(() => new THREE.SphereGeometry(1, 20, 14), []);
  const material = useMemo(() => new THREE.MeshBasicMaterial(), []);
  const glowTexture = useMemo(() => makeGlowTexture(), []);
  const glowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GLOW_VERTEX_SHADER,
        fragmentShader: GLOW_FRAGMENT_SHADER,
        uniforms: {
          uMap: { value: glowTexture },
          uScale: { value: 600 },
        },
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [glowTexture],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      glowMaterial.dispose();
      glowTexture.dispose();
    },
    [geometry, material, glowMaterial, glowTexture],
  );

  // Over-allocated instance capacity, rounded up to a coarse bucket: a
  // revalidation-driven change in repository count stays inside the bucket
  // and never reallocates the mesh (docs/ARCHITECTURE.md). Pure function of
  // the count, so renders stay idempotent.
  const capacity = useMemo(
    () => Math.ceil((stars.length + SPARE_CAPACITY) / 64) * 64,
    [stars.length],
  );

  const glowGeometry = useMemo(() => {
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    glowGeo.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    glowGeo.setAttribute(
      "aSize",
      new THREE.BufferAttribute(new Float32Array(capacity), 1).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    return glowGeo;
  }, [capacity]);
  useEffect(() => {
    return () => glowGeometry.dispose();
  }, [glowGeometry]);

  // The frame loop mutates GPU-state handles (uniform values); reach them
  // through the scene-object ref so render stays pure.
  const glowPointsRef = useRef<THREE.Points | null>(null);

  // Instance matrices, colors, and glow attributes — updated only when the
  // data or interaction state changes, not per frame.
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const positionAttr = glowGeometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const colorAttr = glowGeometry.getAttribute(
      "color",
    ) as THREE.BufferAttribute;
    const sizeAttr = glowGeometry.getAttribute(
      "aSize",
    ) as THREE.BufferAttribute;
    const baseColors: THREE.Color[] = [];

    stars.forEach((star, index) => {
      const [x, y, z] = star.layout.position;
      const isSelected = star.repo.id === selectedId;
      const highlighted =
        star.repo.id === hoveredId || star.repo.id === activeId || isSelected;
      // The selected star is always fully visible, even if a filter change
      // would exclude it; everything else dims while a selection is active.
      const visible = visibleIds.has(star.repo.id) || isSelected;
      const selectionDim =
        selectedId !== null && !isSelected ? SELECTION_DIM : 1;
      const scale = star.layout.size * (highlighted ? HIGHLIGHT_SCALE : 1);
      matrix.makeScale(scale, scale, scale);
      matrix.setPosition(x, y, z);
      mesh.setMatrixAt(index, matrix);

      color.set(star.tone);
      color.multiplyScalar(
        star.brightness *
          (visible ? 1 : FILTERED_BRIGHTNESS) *
          selectionDim *
          (highlighted ? HIGHLIGHT_BRIGHTNESS : 1),
      );
      mesh.setColorAt(index, color);
      baseColors.push(color.clone());

      positionAttr.setXYZ(index, x, y, z);
      colorAttr.setXYZ(index, color.r * 0.8, color.g * 0.8, color.b * 0.8);
      sizeAttr.setX(index, star.layout.size * GLOW_WORLD_SCALE * star.glowScale);
    });

    // Hide unused over-allocated instances.
    matrix.makeScale(0, 0, 0);
    for (let index = stars.length; index < capacity; index++) {
      mesh.setMatrixAt(index, matrix);
      positionAttr.setXYZ(index, 0, -10_000, 0);
      sizeAttr.setX(index, 0);
    }

    mesh.count = stars.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    positionAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    glowGeometry.setDrawRange(0, stars.length);
    baseColorsRef.current = baseColors;
    invalidate();
  }, [
    stars,
    visibleIds,
    hoveredId,
    activeId,
    selectedId,
    capacity,
    glowGeometry,
    invalidate,
    // Re-baseline colors when motion preference flips, so a star is never
    // left frozen mid-pulse after switching to reduced motion.
    reducedMotion,
  ]);

  // Screen-space picking with a guaranteed minimum hit radius — cheaper and
  // more predictable than raycast padding at portfolio scale, and it gives
  // exact ~44px effective touch targets.
  const pickingState = useRef({ stars, visibleIds, hoveredId, onSelect });
  useEffect(() => {
    pickingState.current = { stars, visibleIds, hoveredId, onSelect };
  }, [stars, visibleIds, hoveredId, onSelect]);
  useEffect(() => {
    const element = gl.domElement;
    const worldPosition = new THREE.Vector3();
    const viewPosition = new THREE.Vector3();

    const pick = (offsetX: number, offsetY: number): number | null => {
      const current = pickingState.current;
      const width = element.clientWidth;
      const height = element.clientHeight;
      const halfHeight = height / 2;
      const fovScale =
        halfHeight /
        Math.tan(
          THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2),
        );
      let bestId: number | null = null;
      let bestDistance = Infinity;
      for (const star of current.stars) {
        if (!current.visibleIds.has(star.repo.id)) continue;
        worldPosition.set(...star.layout.position);
        const viewZ = viewPosition
          .copy(worldPosition)
          .applyMatrix4(camera.matrixWorldInverse).z;
        if (viewZ >= 0) continue; // behind the camera
        worldPosition.project(camera);
        if (worldPosition.z > 1) continue;
        const x = (worldPosition.x * 0.5 + 0.5) * width;
        const y = (-worldPosition.y * 0.5 + 0.5) * height;
        const projectedRadius = (star.layout.size * fovScale) / -viewZ;
        const hitRadius = Math.max(HIT_RADIUS_PX, projectedRadius);
        const dx = x - offsetX;
        const dy = y - offsetY;
        const distance = Math.hypot(dx, dy);
        if (distance <= hitRadius && distance < bestDistance) {
          bestDistance = distance;
          bestId = star.repo.id;
        }
      }
      return bestId;
    };

    let downX = 0;
    let downY = 0;
    const onPointerMove = (event: PointerEvent) => {
      const picked = pick(event.offsetX, event.offsetY);
      if (picked !== pickingState.current.hoveredId) onHover(picked);
    };
    const onPointerDown = (event: PointerEvent) => {
      downX = event.offsetX;
      downY = event.offsetY;
      // Tap-to-inspect on touch: surface the same info card as hover.
      if (event.pointerType === "touch") {
        onHover(pick(event.offsetX, event.offsetY));
      }
    };
    const onClick = (event: MouseEvent) => {
      // A camera drag also ends in a click on the same element — only a
      // near-stationary press counts as selecting a star.
      if (Math.hypot(event.offsetX - downX, event.offsetY - downY) > 6) return;
      const picked = pick(event.offsetX, event.offsetY);
      if (picked !== null) pickingState.current.onSelect(picked);
    };
    const onPointerLeave = () => onHover(null);

    element.addEventListener("pointermove", onPointerMove);
    element.addEventListener("pointerdown", onPointerDown);
    element.addEventListener("click", onClick);
    element.addEventListener("pointerleave", onPointerLeave);
    return () => {
      element.removeEventListener("pointermove", onPointerMove);
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("click", onClick);
      element.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [gl, camera, onHover]);

  // Per-frame work: glow scale uniform, activity pulse (motion allowed
  // only), and syncing the DOM focus ring / info card to projected star
  // positions. All direct DOM/attribute writes — no React state per frame.
  const projection = useRef({
    vector: new THREE.Vector3(),
    view: new THREE.Vector3(),
    color: new THREE.Color(),
  });
  useFrame((state) => {
    const fov = (camera as THREE.PerspectiveCamera).fov;
    const halfHeight = size.height / 2;
    const fovScale = halfHeight / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const glowSceneMaterial = glowPointsRef.current?.material;
    if (glowSceneMaterial instanceof THREE.ShaderMaterial) {
      const uScale = glowSceneMaterial.uniforms["uScale"];
      if (uScale) uScale.value = fovScale * 2;
    }

    const mesh = meshRef.current;
    if (mesh && !reducedMotion) {
      const time = state.clock.elapsedTime;
      const { color } = projection.current;
      let needsUpdate = false;
      stars.forEach((star, index) => {
        if (!star.pulsing || !visibleIds.has(star.repo.id)) return;
        const base = baseColorsRef.current[index];
        if (!base) return;
        const factor =
          1 +
          PULSE_AMPLITUDE *
            Math.sin(time * PULSE_SPEED + (star.repo.id % 100) * 0.63);
        color.copy(base).multiplyScalar(factor);
        mesh.setColorAt(index, color);
        needsUpdate = true;
      });
      if (needsUpdate && mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }

    const { vector, view } = projection.current;
    const syncOverlay = (
      element: HTMLDivElement | null,
      starId: number | null,
      place: (
        element: HTMLDivElement,
        x: number,
        y: number,
        radius: number,
      ) => void,
    ) => {
      if (!element) return;
      const star =
        starId === null
          ? undefined
          : stars.find((candidate) => candidate.repo.id === starId);
      if (!star) {
        element.style.display = "none";
        return;
      }
      vector.set(...star.layout.position);
      const viewZ = view.copy(vector).applyMatrix4(camera.matrixWorldInverse).z;
      vector.project(camera);
      if (viewZ >= 0 || vector.z > 1) {
        element.style.display = "none";
        return;
      }
      const x = (vector.x * 0.5 + 0.5) * size.width;
      const y = (-vector.y * 0.5 + 0.5) * size.height;
      const radius = Math.max(6, (star.layout.size * fovScale) / -viewZ);
      element.style.display = "block";
      place(element, x, y, radius);
    };

    syncOverlay(
      focusRingRef.current,
      showFocusRing ? activeId : null,
      (element, x, y, radius) => {
        const ringRadius = radius + 7;
        element.style.width = `${ringRadius * 2}px`;
        element.style.height = `${ringRadius * 2}px`;
        element.style.transform = `translate(${x - ringRadius}px, ${y - ringRadius}px)`;
      },
    );

    syncOverlay(cardRef.current, anchorId, (element, x, y, radius) => {
      const cardWidth = element.offsetWidth || 256;
      const cardHeight = element.offsetHeight || 90;
      const left = Math.min(
        Math.max(8, x + radius + 14),
        Math.max(8, size.width - cardWidth - 8),
      );
      const top = Math.min(
        Math.max(8, y - cardHeight / 2),
        Math.max(8, size.height - cardHeight - 8),
      );
      element.style.transform = `translate(${left}px, ${top}px)`;
    });
  });

  return (
    <>
      {/* dispose={null}: the shared geometry/material are owned and
          disposed by this component's own cleanup, not by R3F object
          reconstruction (which would otherwise depend on InstancedMesh
          disposal internals if capacity ever re-buckets). */}
      <instancedMesh
        ref={meshRef}
        args={[geometry, material, capacity]}
        frustumCulled={false}
        dispose={null}
      />
      <points
        ref={glowPointsRef}
        geometry={glowGeometry}
        material={glowMaterial}
        frustumCulled={false}
      />
    </>
  );
}
