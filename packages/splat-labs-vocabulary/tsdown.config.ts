import { defineConfig } from "tsdown";

/** Builds what npm gets: one ESM file and its types, from the public entry. */
export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "neutral",
  target: "es2022",
  dts: true,
  sourcemap: true,
  clean: true,
});
