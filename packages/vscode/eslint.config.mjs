import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

export default [
  { ignores: ["dist/**"] },
  ...nextTs,
  prettier,
  {
    // It also runs in the browser's VS Code, which has no Node.
    files: ["src/**/*.ts"],
    ignores: ["src/computer.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["node:*"], message: "No Node in src." }] },
      ],
    },
  },
];
