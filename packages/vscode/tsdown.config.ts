import { defineConfig } from "tsdown";

/**
 * One file with the parser and the vocabulary inside. It must be CommonJS
 * and end in `.js`: the browser's VS Code loads nothing else.
 */
export default defineConfig({
  entry: ["src/extension.ts"],
  format: "cjs",
  platform: "neutral",
  target: "es2022",
  deps: {
    neverBundle: ["vscode"],
    alwaysBundle: [/^@splatlabsgames\//, /^@splatscript\//],
  },
  outExtensions: () => ({ js: ".js" }),
  dts: false,
  sourcemap: false,
  minify: true,
  clean: true,
});
