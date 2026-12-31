import assert from "node:assert/strict";
import test from "node:test";

import {
  commandFrom,
  gameAround,
  isMissingCommand,
  isSafeName,
  jobFor,
  wordOf,
} from "../src/command-line";

const FOLDERS: Record<string, string[]> = {
  "/": ["home"],
  "/home": ["maths.splatscript", "castle", "cellar"],
  "/home/castle": ["Game.splatscript", "hero.splatscript", "families"],
  "/home/castle/families": ["goblins.splatscript"],
  "/home/cellar": ["levels", ".old"],
  "/home/cellar/levels": ["kitchen"],
};
const namesIn = async (folder: string) => FOLDERS[folder] ?? [];

test("a script by itself runs from its own folder", async () => {
  assert.deepEqual(await jobFor("run", "/home/maths.splatscript", namesIn), {
    folder: "/home",
    args: ["run", "maths.splatscript"],
  });
  assert.deepEqual(await jobFor("run", "/top.splatscript", namesIn), {
    folder: "/",
    args: ["run", "top.splatscript"],
  });
});

test("a game's script runs the game", async () => {
  for (const [path, folder] of [
    ["/home/castle/hero.splatscript", "/home/castle"],
    ["/home/castle/families/goblins.splatscript", "/home/castle"],
    ["/home/cellar/levels/kitchen/cook.splatscript", "/home/cellar"],
  ] as const)
    assert.deepEqual(await jobFor("run", path, namesIn), {
      folder,
      args: ["run"],
    });
});

test("a game reads nothing that starts with a dot", async () => {
  assert.deepEqual(
    await jobFor("run", "/home/cellar/.old/cook.splatscript", namesIn),
    { folder: "/home/cellar/.old", args: ["run", "cook.splatscript"] },
  );
});

test("a script is in a game when a folder above it has one", async () => {
  assert.equal(
    await gameAround("/home/castle/families/goblins.splatscript", namesIn),
    "/home/castle",
  );
  assert.equal(await gameAround("/home/maths.splatscript", namesIn), undefined);
});

test("test names the script, in a game too", async () => {
  assert.deepEqual(
    await jobFor("test", "/home/castle/hero.splatscript", namesIn),
    { folder: "/home/castle", args: ["test", "hero.splatscript"] },
  );
});

test("a name isn't mistaken for an option", async () => {
  assert.deepEqual(
    (await jobFor("test", "/home/-x.splatscript", namesIn)).args,
    ["test", "--", "-x.splatscript"],
  );
});

test("the setting is a name, a path, or one in the project", () => {
  const inProject = (path: string) => `/project/${path}`;
  for (const [setting, command] of [
    ["", "splat"],
    ["  ", "splat"],
    ["splat", "splat"],
    ["/usr/bin/splat", "/usr/bin/splat"],
    ["~/bin/splat", "~/bin/splat"],
    ["C:\\Tools\\splat.exe", "C:\\Tools\\splat.exe"],
    ["${workspaceFolder}/bin/splat", "/project/./bin/splat"],
    ["bin/splat", "/project/bin/splat"],
    ["../cli/bin/splat", "/project/../cli/bin/splat"],
  ] as const)
    assert.equal(commandFrom(setting, inProject), command);
});

test("a word has quotes only when it needs them", () => {
  for (const plain of ["run", "--", "~/bin/splat", "C:\\Tools\\splat.exe"])
    assert.equal(wordOf(plain).quote, false, plain);
  for (const odd of ["my dog.splatscript", "a$(b).splatscript", "a;b", "é"])
    assert.equal(wordOf(odd).quote, true, odd);
});

test("a name that would end its quotes is refused", () => {
  for (const name of ["run", "my dog.splatscript", "a$(b).splatscript"])
    assert.ok(isSafeName(name), name);
  for (const name of [
    "Bob's.splatscript",
    "Bob’s",
    'a"b',
    "a\nb",
    "${x}",
    "%x%",
  ])
    assert.ok(!isSafeName(name), name);
});

test("shells say that there is no such command", () => {
  assert.ok(isMissingCommand(127));
  assert.ok(isMissingCommand(9009));
  for (const code of [0, 1, 2, 130, undefined])
    assert.ok(!isMissingCommand(code));
});
