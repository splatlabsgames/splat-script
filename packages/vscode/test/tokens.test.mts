import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";
import {
  createSplatScript,
  SCRIPT_FEATURES,
  type ScriptPartRole,
} from "@splatlabsgames/splat-script";

import { COLORED_ROLES } from "../src/roles";
import { roleTokens } from "../src/tokens";
import { SCRIPTS } from "./support/scripts.mts";

const splat = createSplatScript(SPLAT_LABS, { features: SCRIPT_FEATURES });

/** Each line's letters by role, put back together from the tokens. */
function painted(source: string): ScriptPartRole[][] {
  const lines = source
    .split(/\r?\n/)
    .map((line) => Array.from(line.split(""), (): ScriptPartRole => "plain"));
  for (const { line, start, length, role } of roleTokens(splat, source)) {
    assert.ok(
      start + length <= lines[line]!.length,
      "a token ends in its line",
    );
    lines[line]!.fill(role, start, start + length);
  }
  return lines;
}

test("tokens give every letter the role Splat Script gives it", () => {
  for (const script of SCRIPTS)
    assert.deepEqual(painted(script), splat.roles(script), script);
});

test("Windows line endings and emoji don't move a color", () => {
  const script =
    'when I start\n  say "Hi 😀!" # 🎉 note\n  jump 😀 @count times\n';
  assert.deepEqual(painted(script), splat.roles(script));
  assert.deepEqual(
    roleTokens(splat, script.replace(/\n/g, "\r\n")),
    roleTokens(splat, script),
  );
});

test("tokens are in order, don't touch their own kind, and are never empty", () => {
  for (const script of SCRIPTS) {
    let last = { line: 0, start: 0, length: 0, role: "" };
    for (const token of roleTokens(splat, script)) {
      assert.ok(token.length > 0);
      if (token.line === last.line) {
        const end = last.start + last.length;
        assert.ok(
          token.start > end ||
            (token.start === end && token.role !== last.role) ||
            last.length === 0,
        );
      } else assert.ok(token.line > last.line);
      last = token;
    }
  }
  assert.deepEqual(roleTokens(splat, ""), []);
});

test("the scripts here use every role a file can have", () => {
  const seen = new Set(
    SCRIPTS.flatMap((script) => roleTokens(splat, script)).map(
      (token) => token.role,
    ),
  );
  // "unknown" needs the functions of the game's other scripts, which a file
  // doesn't have.
  assert.deepEqual(
    COLORED_ROLES.filter((role) => !seen.has(role)),
    ["unknown"],
  );
});

test("the extension's own code uses no Node", () => {
  const src = new URL("../src/", import.meta.url);
  // It loads Node only as it is used, which the smoke test tries.
  const files = fs
    .readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && file !== "computer.ts");
  assert.ok(files.includes("extension.ts"));
  for (const file of files)
    assert.doesNotMatch(
      fs.readFileSync(new URL(file, src), "utf8"),
      /\bprocess\b|\brequire\(|from "node:/,
      file,
    );
});
