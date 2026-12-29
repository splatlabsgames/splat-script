import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../bin/splatscript.js", import.meta.url));
const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

const run = (...args) =>
  spawnSync(process.execPath, [bin, ...args], { encoding: "utf8" });

test("says the command is on its way", () => {
  for (const args of [[], ["help"], ["--help"], ["-h"]]) {
    const { status, stdout, stderr } = run(...args);
    assert.equal(status, 0);
    assert.match(stdout, /on its way/);
    assert.equal(stderr, "");
  }
});

test("gives its version", () => {
  for (const word of ["version", "--version"]) {
    const { status, stdout } = run(word);
    assert.equal(status, 0);
    assert.equal(stdout, `${version}\n`);
  }
});

test("fails when asked to run a game, which it can't do yet", () => {
  const { status, stdout, stderr } = run("run", "my-game");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /can't run scripts yet/);
});
