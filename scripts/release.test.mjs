import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { datedChangelog, nextVersion, release } from "./release.mjs";

const today = "2027-01-02";
const NOTES =
  "# Changelog\n\n## Unreleased\n\n- New.\n\n## 0.2.0 (then)\n\n- Old.\n";
const NO_NOTES = "# Changelog\n\n## Unreleased\n\n## 0.1.0 (then)\n\n- Old.\n";

/** A throwaway repo of both packages, with splat-script's release tagged. */
function repo(t, { language = NOTES, vocabulary = NOTES } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "release-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync("git", args, { cwd: root, stdio: "ignore" });
  const at = (file) => path.join(root, "packages", file);
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(at(file)), { recursive: true });
    fs.writeFileSync(at(file), text);
  };
  const read = (file) => fs.readFileSync(at(file), "utf8");
  const manifest = (name, version) =>
    `{\n  "name": "@x/${name}",\n  "version": "${version}"\n}\n`;
  write("splat-script/package.json", manifest("splat-script", "0.2.0"));
  write("splat-script/CHANGELOG.md", language);
  write("splat-script/src/index.ts", "export {};\n");
  write(
    "splat-labs-vocabulary/package.json",
    manifest("splat-labs-vocabulary", "0.1.0"),
  );
  write("splat-labs-vocabulary/CHANGELOG.md", vocabulary);
  write(
    "splat-script-highlight/package.json",
    manifest("splat-script-highlight", "0.1.0"),
  );
  write("splat-script-highlight/CHANGELOG.md", NOTES);
  write("vscode/package.json", manifest("splat-script", "0.0.0"));
  write("vscode/CHANGELOG.md", NOTES);
  git("init", "-q");
  git("config", "user.email", "test@example.test");
  git("config", "user.name", "Test");
  git("add", ".");
  git("commit", "-q", "-m", "start");
  git("tag", "splat-script@0.2.0");
  return {
    read,
    write,
    release: (choice, bump) => release({ root, choice, bump, today }),
  };
}

test("each bump raises its own part and clears the ones after", () => {
  assert.equal(nextVersion("0.2.3", "patch"), "0.2.4");
  assert.equal(nextVersion("0.2.3", "minor"), "0.3.0");
  assert.equal(nextVersion("0.2.3", "major"), "1.0.0");
  assert.throws(() => nextVersion("0.2.3", "huge"), /isn't one of/);
  assert.throws(() => nextVersion("0.2.3-beta", "patch"), /plain x\.y\.z/);
});

test("Unreleased notes become the version's, under a new empty Unreleased", () => {
  assert.equal(
    datedChangelog(NOTES, { version: "0.2.1", today }),
    "# Changelog\n\n## Unreleased\n\n## 0.2.1 (2027-01-02)\n\n- New.\n\n## 0.2.0 (then)\n\n- Old.\n",
  );
  assert.equal(
    datedChangelog("# Changelog\n\n## Unreleased\n\n- First.\n", {
      version: "0.1.0",
      today,
    }),
    "# Changelog\n\n## Unreleased\n\n## 0.1.0 (2027-01-02)\n\n- First.\n",
  );
  assert.equal(
    datedChangelog(NO_NOTES, { version: "0.1.1", today }),
    undefined,
  );
});

test("both: the vocabulary without notes says which Splat Script it uses", (t) => {
  const { read, release } = repo(t, { vocabulary: NO_NOTES });
  assert.deepEqual(
    release("both", "minor").releases.map((each) => each.tag),
    ["splat-script@0.3.0", "splat-labs-vocabulary@0.2.0"],
  );
  assert.match(read("splat-script/package.json"), /"version": "0\.3\.0"/);
  assert.match(
    read("splat-labs-vocabulary/CHANGELOG.md"),
    /## 0\.2\.0 \(2027-01-02\)\n\n- Uses `@x\/splat-script` 0\.3\.0\.\n\n## 0\.1\.0/,
  );
});

test("no notes stops the release, and nothing is changed", (t) => {
  const { read, release } = repo(t, { language: NO_NOTES });
  assert.throws(() => release("both", "patch"), /no notes under/);
  assert.match(read("splat-script/package.json"), /0\.2\.0/);
  assert.match(read("splat-labs-vocabulary/package.json"), /0\.1\.0/);
});

test("the vocabulary alone waits for Splat Script's own changes", (t) => {
  const { write, release } = repo(t);
  write("splat-script/src/index.ts", "export const added = 1;\n");
  assert.throws(
    () => release("splat-labs-vocabulary", "patch"),
    /Release both/,
  );
  write("splat-script/src/index.ts", "export {};\n");
  assert.equal(
    release("splat-labs-vocabulary", "patch").releases[0].version,
    "0.1.1",
  );
});

test("the highlighter waits for Splat Script's own changes too", (t) => {
  const { write, release } = repo(t);
  write("splat-script/src/index.ts", "export const added = 1;\n");
  assert.throws(
    () => release("splat-script-highlight", "patch"),
    /Release splat-script first/,
  );
  write("splat-script/src/index.ts", "export {};\n");
  assert.deepEqual(
    release("splat-script-highlight", "minor").releases.map((each) => each.tag),
    ["splat-script-highlight@0.2.0"],
  );
});

test("a new Splat Script warns of each package left behind", (t) => {
  const warnings = (choice, bump) =>
    repo(t)
      .release(choice, bump)
      .warnings.map((warning) => /^The (\S+)/.exec(warning)[1]);
  assert.deepEqual(warnings("splat-script", "patch"), []);
  assert.deepEqual(warnings("splat-script", "minor"), [
    "splat-labs-vocabulary",
    "splat-script-highlight",
  ]);
  assert.deepEqual(warnings("both", "minor"), ["splat-script-highlight"]);
  assert.throws(() => repo(t).release("everything", "patch"), /isn't one of/);
});

test("the VS Code extension is released on its own", (t) => {
  const { read, release } = repo(t);
  assert.deepEqual(release("vscode", "minor"), {
    releases: [
      {
        folder: "vscode",
        name: "Splat Script for VS Code",
        version: "0.1.0",
        tag: "vscode@0.1.0",
      },
    ],
    warnings: [],
  });
  assert.match(read("splat-script/package.json"), /0\.2\.0/);
});
