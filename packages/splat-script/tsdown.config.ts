import { defineConfig } from "tsdown";

/**
 * Builds what npm gets: an ESM file and its types for each public entry, the
 * language and its player.
 */
export default defineConfig({
  entry: {
    index: "src/index.ts",
    player: "src/player/index.ts",
    "migration/index": "src/migration/index.ts",
    "migration/cli": "cli/migrate.ts",
  },
  deps: {
    alwaysBundle: ["@splatlabsgames/splat-script-legacy"],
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
