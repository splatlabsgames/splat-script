import { defineConfig } from "tsdown";

/**
 * Builds what npm gets: an ESM file and its types for each public entry, the
 * language and its player.
 */
export default defineConfig({
  entry: {
    index: "src/index.ts",
    migration: "src/migration/index.ts",
    player: "src/player/index.ts",
  },
  format: "esm",
  platform: "neutral",
  target: "es2022",
  dts: true,
  sourcemap: true,
  clean: true,
});
