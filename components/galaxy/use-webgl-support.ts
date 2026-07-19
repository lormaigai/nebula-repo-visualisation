"use client";

import { useSyncExternalStore } from "react";

export type WebglSupport = "unknown" | "supported" | "unsupported";

/**
 * WebGL detection by actually creating a context (docs/ARCHITECTURE.md) —
 * the only reliable signal; UA sniffing misses disabled WebGL, GPU
 * blocklists, and flags. Runs before the 3D chunk is requested, so
 * unsupported visitors never download Three.js.
 */
export function detectWebglSupport(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!context) return false;
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Cached per page load — support cannot change without a reload, and the
 * snapshot must be referentially stable. */
let cachedSupport: WebglSupport | null = null;

function readSupport(): WebglSupport {
  cachedSupport ??= detectWebglSupport() ? "supported" : "unsupported";
  return cachedSupport;
}

const subscribeNever = () => () => {};

/** "unknown" on the server and during hydration, then resolved client-side. */
export function useWebglSupport(): WebglSupport {
  return useSyncExternalStore(subscribeNever, readSupport, () => "unknown");
}
