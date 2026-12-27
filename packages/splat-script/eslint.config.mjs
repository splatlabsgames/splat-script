import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

export default [
  { ignores: ["dist/**"] },
  ...nextTs,
  prettier,
  {
    // Splat Script is a language any game can host: nothing in it may know
    // about one game, a browser, or a UI framework.
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@splat-lab/*", "**/game-engine/**", "**/apps/**"],
              message:
                "Splat Script can't import from a game. The host passes in what it needs.",
            },
            {
              group: ["react", "react-dom", "next", "next/*", "node:*"],
              message:
                "Splat Script runs anywhere JavaScript does: no framework or Node modules in src.",
            },
          ],
        },
      ],
    },
  },
];
