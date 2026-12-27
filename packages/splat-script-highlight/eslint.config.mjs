import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

export default [
  { ignores: ["dist/**"] },
  ...nextTs,
  prettier,
  {
    // It colors scripts for any game, on a server or in a page.
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@splatlabsgames/splat-labs-vocabulary"],
              message:
                "src gets a game's words from its caller, and those of Splat Labs from src/splat-labs.ts.",
            },
            {
              group: ["highlight.js", "highlight.js/*", "shiki", "shiki/*"],
              message:
                "People bring one or the other, so src can't need either.",
            },
            {
              group: ["node:*"],
              message: "It runs in browsers too: no Node modules in src.",
            },
          ],
        },
      ],
    },
  },
];
