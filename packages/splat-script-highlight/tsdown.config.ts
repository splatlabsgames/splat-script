import { defineConfig } from "tsdown";

/**
 * Builds what npm gets. The two ready-made languages have files of their
 * own, so a page that uses one doesn't load the parser.
 */
export default defineConfig({
  entry: ["src/index.ts", "src/highlightjs.ts", "src/shiki.ts"],
  format: "esm",
  platform: "neutral",
  target: "es2022",
  dts: true,
  sourcemap: true,
  clean: true,
});
