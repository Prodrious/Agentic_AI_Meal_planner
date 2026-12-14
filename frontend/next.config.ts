import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import path from "node:path";

export default function nextConfig(phase: string): NextConfig {
  return {
    // Keep dev (.next) and build (.next-build) isolated so running `npm run build`
    // never corrupts a live `npm run dev` server's webpack vendor chunks.
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next" : ".next-build",
    outputFileTracingRoot: path.join(__dirname),
  };
}
