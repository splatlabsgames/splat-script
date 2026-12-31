import assert from "node:assert/strict";
import test from "node:test";

import { isLibraryName, libraryFolders, loadLibraries } from "../src/libraries";
import { fileProblems } from "../src/problems";
import { splat } from "./support/words.mts";

const library = (imports: string, name: string) =>
  `${imports}learn to ${name}\n  jump\nend\n`;

test("a script's libraries are read, and theirs, each once", async () => {
  const files: Record<string, string> = {
    moves: library('import "more/steps"\r\n', "skip about"),
    "more/steps": library("", "shuffle about"),
    other: library('import "more/steps"\n', "twirl about"),
  };
  const asked: string[] = [];
  const script =
    'import "moves"\r\nimport "other"\r\nwhen I start\r\n  skip about\r\nend';
  const sources = await loadLibraries(splat, script, async (name) => {
    asked.push(name);
    return files[name];
  });
  assert.deepEqual(asked.sort(), ["more/steps", "moves", "other"]);
  assert.deepEqual(fileProblems(splat, script, sources), []);
});

test("libraries that import each other end", async () => {
  const sources = await loadLibraries(splat, 'import "a"', async (name) =>
    library(`import "${name === "a" ? "b" : "a"}"\n`, "skip about"),
  );
  const problems = fileProblems(splat, 'import "a"', sources);
  assert.equal(problems[0]?.severity, "error");
});

test("a script with none asks for nothing", async () => {
  await loadLibraries(splat, "when I start\n  jump\nend", async () => {
    throw new Error("asked");
  });
});

test("a name is never a file outside the folder", async () => {
  for (const name of ["treasure", "lib/treasure", "my moves"])
    assert.ok(isLibraryName(name), name);
  for (const name of ["../x", "a/../../x", "/etc/x", "a//b", "c:\\x", "..", ""])
    assert.ok(!isLibraryName(name), name);
  await loadLibraries(splat, 'import "../secret"', async () => {
    throw new Error("asked");
  });
});

test("libraries are looked for up to the workspace's folder", () => {
  assert.deepEqual(libraryFolders("/game/scripts/cave", "/game"), [
    "/game/scripts/cave",
    "/game/scripts",
    "/game",
  ]);
  assert.deepEqual(libraryFolders("/game", "/game/"), ["/game"]);
  assert.deepEqual(libraryFolders("/", "/"), [""]);
  assert.deepEqual(libraryFolders("/games", "/game"), ["/games"]);
});
