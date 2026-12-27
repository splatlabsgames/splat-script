/**
 * Checks what the Marketplace would get: packages the extension, looks at
 * the files inside, and runs the bundle with a stand-in for VS Code.
 *
 *   pnpm --filter ./packages/vscode smoke
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const FILES = [
  "CHANGELOG.md",
  "LICENSE.txt",
  "README.md",
  "dist/extension.js",
  "icon.png",
  "language-configuration.json",
  "package.json",
  "syntaxes/markdown.tmLanguage.json",
  "syntaxes/splatscript.tmLanguage.json",
];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "splat-vscode-"));
const run = (command, args) =>
  execFileSync(command, args, { cwd: root, encoding: "utf8" });

try {
  const vsix = path.join(temp, "splat-script.vsix");
  run("pnpm", ["exec", "vsce", "package", "--no-dependencies", "--out", vsix]);
  run("unzip", ["-q", vsix, "-d", temp]);
  const inside = path.join(temp, "extension");
  const files = fs
    .readdirSync(inside, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(inside, path.join(entry.parentPath, entry.name)),
    )
    .sort();
  // vsce writes these two names in small letters.
  const small = (names) => names.map((name) => name.toLowerCase()).sort();
  assert.deepEqual(small(files), small(FILES));

  // As the browser's VS Code runs it: no Node, only `require("vscode")`.
  let registered;
  const vscode = {
    SemanticTokensLegend: class {
      constructor(types) {
        this.types = types;
      }
    },
    SemanticTokensBuilder: class {
      constructor(legend) {
        this.legend = legend;
        this.pushed = [];
      }
      push(line, start, length, type) {
        this.pushed.push([line, start, length, this.legend.types[type]]);
      }
      build() {
        return this.pushed;
      }
    },
    languages: {
      registerDocumentSemanticTokensProvider(selector, provider, legend) {
        registered = { selector, provider, legend };
        return { dispose() {} };
      },
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(
    fs.readFileSync(path.join(inside, "dist/extension.js"), "utf8"),
    {
      module,
      exports: module.exports,
      require: (name) => {
        assert.equal(name, "vscode");
        return vscode;
      },
    },
  );
  const subscriptions = [];
  module.exports.activate({ subscriptions });
  assert.equal(subscriptions.length, 1);
  assert.equal(registered.selector.language, "splatscript");
  const tokens = registered.provider.provideDocumentSemanticTokens({
    getText: () => "when I start\r\n  jump 3 blocks",
  });
  assert.equal(
    JSON.stringify(tokens),
    JSON.stringify([
      [0, 0, 4, "splatEvent"],
      [0, 5, 1, "splatWho"],
      [0, 7, 5, "splatEvent"],
      [1, 2, 4, "splatStep"],
      [1, 7, 1, "splatNumber"],
      [1, 9, 6, "splatNumber"],
    ]),
  );
  const { contributes } = JSON.parse(
    fs.readFileSync(path.join(inside, "package.json"), "utf8"),
  );
  assert.deepEqual(
    [...registered.legend.types],
    contributes.semanticTokenTypes.map((type) => type.id),
  );
  console.log(
    `smoke: the extension works as packaged (${Math.round(fs.statSync(vsix).size / 1024)} KB).`,
  );
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
