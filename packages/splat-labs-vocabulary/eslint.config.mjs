import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

export default [
  { ignores: ["dist/**"] },
  ...nextTs,
  prettier,
  {
    // The vocabulary is what the Splat Labs games tell Splat Script about
    // themselves: plain data and a few functions. It is public, so it can't
    // reach into the private game engine, a browser, or a UI framework.
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@splat-lab/*", "**/game-engine/**", "**/apps/**"],
              message:
                "The vocabulary can't import from the game: the game imports the vocabulary.",
            },
            {
              group: ["react", "react-dom", "next", "next/*", "node:*"],
              message:
                "The vocabulary runs anywhere JavaScript does: no framework or Node modules in src.",
            },
          ],
        },
      ],
    },
  },
];
