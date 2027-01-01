import { defineConfig } from "tsdown";

/**
 * Builds what npm gets: an ESM file and its types for each public entry, the
 * language, its player, and the specification for a game's tests.
 */
export default defineConfig({
  entry: {
    index: "src/index.ts",
    player: "src/player/index.ts",
    spec: "spec-tools/index.ts",
    "migration/index": "src/migration/index.ts",
    "migration/cli": "cli/migrate.ts",
  },
  deps: {
    alwaysBundle: [
      "@splatlabsgames/splat-script-legacy",
      "@splatlabsgames/splat-script-2",
    ],
    onlyBundle: ["@splatlabsgames/splat-script"],
  },
  format: "esm",
  platform: "neutral",
  external: [/^node:/],
  target: "es2022",
  dts: true,
  sourcemap: true,
  clean: true,
});
