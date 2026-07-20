"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mulberry32, fnv1a } from "@/lib/layout/hash";
import type { CloudView } from "./effects-model";

/**
 * Nebula clouds (docs/VISUAL_LANGUAGE.md: technology family → subtle
 * cloud): at most MAX_CLOUDS billboard sprites (effects-model caps the
 * data), one draw call each, sharing a single generated texture. Clouds
 * are pure backdrop: depthWrite off and renderOrder −1 put them behind
 * every star in draw order, and all labels/controls are DOM overlays
 * above the canvas — so clouds can never obscure navigation, labels, or
 * focus indicators (visual-quality criterion "clouds behind content").
 * Static by design: no per-frame work in any motion mode.
 */

const CLOUD_OPACITY = 0.14;
const DIMMED_OPACITY = 0.04;

/** Soft blotchy texture built from seeded overlapping radial blobs —
 * deterministic (fixed seed), never Math.random. */
function makeCloudTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const random = mulberry32(fnv1a("nebula-cloud-texture"));
    for (let blob = 0; blob < 9; blob++) {
      const x = size * (0.25 + random() * 0.5);
      const y = size * (0.25 + random() * 0.5);
      const radius = size * (0.16 + random() * 0.22);
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, "rgba(255,255,255,0.34)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, size, size);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

interface CloudsProps {
  clouds: CloudView[];
  dimmed: boolean;
}

export function Clouds({ clouds, dimmed }: CloudsProps) {
  const texture = useMemo(() => makeCloudTexture(), []);
  // One material per cloud for its tint/rotation — bounded at MAX_CLOUDS
  // by the data model, recreated only when the cloud set changes.
  const materials = useMemo(
    () =>
      clouds.map(
        (cloud) =>
          new THREE.SpriteMaterial({
            map: texture,
            color: cloud.tone,
            rotation: cloud.rotation,
            transparent: true,
            // Dimming recreates the materials (bounded at MAX_CLOUDS) —
            // memoized GPU state is never mutated in effects here.
            opacity: dimmed ? DIMMED_OPACITY : CLOUD_OPACITY,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
      ),
    [clouds, texture, dimmed],
  );
  useEffect(
    () => () => {
      for (const material of materials) material.dispose();
    },
    [materials],
  );
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <>
      {clouds.map((cloud, index) => (
        <sprite
          key={cloud.category}
          material={materials[index]}
          position={[...cloud.position]}
          scale={[cloud.scale, cloud.scale * 0.62, 1]}
          renderOrder={-1}
        />
      ))}
    </>
  );
}
