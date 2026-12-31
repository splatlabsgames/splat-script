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
  const registered = {};
  const commands = [];
  const shown = new Map();
  const nothing = { dispose() {} };
  const on = () => nothing;
  const script = {
    languageId: "splatscript",
    version: 1,
    isClosed: false,
    isUntitled: true,
    uri: { scheme: "untitled", path: "guard", toString: () => "guard" },
    getText: () => "when I start\r\n  jump 3 blocks\r\n  juggle\r\nend",
  };
  const plain = (...names) =>
    class {
      constructor(...given) {
        names.forEach((name, at) => (this[name] = given[at]));
      }
    };
  const vscode = {
    CompletionItem: plain("label", "kind"),
    CompletionItemKind: {},
    Diagnostic: plain("range", "message", "severity"),
    DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2 },
    EventEmitter: class {
      event = on;
      fire() {}
      dispose() {}
    },
    Hover: plain("contents", "range"),
    MarkdownString: plain("value"),
    Range: plain("line", "start", "endLine", "end"),
    SnippetString: plain("value"),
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
    commands: {
      registerCommand(name) {
        commands.push(name);
        return nothing;
      },
    },
    tasks: { onDidEndTaskProcess: on },
    languages: {
      createDiagnosticCollection: () => ({
        set: (uri, problems) => shown.set(uri.toString(), problems),
        delete: (uri) => shown.delete(uri.toString()),
        dispose() {},
      }),
      registerCompletionItemProvider(selector, provider) {
        registered.completion = { selector, provider };
        return nothing;
      },
      registerDocumentSemanticTokensProvider(selector, provider, legend) {
        registered.colors = { selector, provider, legend };
        return nothing;
      },
      registerHoverProvider(selector, provider) {
        registered.hover = { selector, provider };
        return nothing;
      },
    },
    workspace: {
      createFileSystemWatcher: () => ({
        onDidChange: on,
        onDidCreate: on,
        onDidDelete: on,
        dispose() {},
      }),
      fs: { isWritableFileSystem: () => undefined },
      getConfiguration: () => ({ get: (name, usual) => usual }),
      getWorkspaceFolder: () => undefined,
      onDidChangeConfiguration: on,
      onDidChangeTextDocument: on,
      onDidCloseTextDocument: on,
      onDidOpenTextDocument: on,
      textDocuments: [script],
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(
    fs.readFileSync(path.join(inside, "dist/extension.js"), "utf8"),
    {
      module,
      exports: module.exports,
      // Browsers have these too.
      clearTimeout,
      setTimeout,
      TextDecoder,
      require: (name) => {
        assert.equal(name, "vscode");
        return vscode;
      },
    },
  );
  const subscriptions = [];
  module.exports.activate({ subscriptions });
  for (const { selector } of Object.values(registered))
    assert.equal(selector.language, "splatscript");
  // What the bundle makes is from another realm: compared as JSON.
  const same = (given, wanted) =>
    assert.equal(JSON.stringify(given), JSON.stringify(wanted));
  same(await registered.colors.provider.provideDocumentSemanticTokens(script), [
    [0, 0, 4, "splatEvent"],
    [0, 5, 1, "splatWho"],
    [0, 7, 5, "splatEvent"],
    [1, 2, 4, "splatStep"],
    [1, 7, 1, "splatNumber"],
    [1, 9, 6, "splatNumber"],
    [2, 2, 6, "splatFunction"],
    [3, 0, 3, "splatEvent"],
  ]);
  const place = { line: 0, character: 6 };
  const hover = await registered.hover.provider.provideHover(script, place);
  assert.match(hover.contents[0].value, /^```splatscript\nwhen I start\n/);
  const items = await registered.completion.provider.provideCompletionItems(
    script,
    { line: 2, character: 4 },
  );
  assert.ok(items.some((item) => item.label === "jump"));
  while (!shown.size) await new Promise((done) => setTimeout(done, 10));
  same(
    shown
      .get("guard")
      .map(({ range, severity, code }) => [range.line, severity, code]),
    [
      [1, 0, "phrase.not-understood-meant"],
      [2, 0, "phrase.unknown-word"],
    ],
  );
  for (const part of subscriptions) part.dispose();
  const { contributes } = JSON.parse(
    fs.readFileSync(path.join(inside, "package.json"), "utf8"),
  );
  assert.deepEqual(
    commands,
    contributes.commands.map((each) => each.command),
  );
  assert.deepEqual(
    [...registered.colors.legend.types],
    contributes.semanticTokenTypes.map((type) => type.id),
  );
  console.log(
    `smoke: the extension works as packaged (${Math.round(fs.statSync(vsix).size / 1024)} KB).`,
  );
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
