import assert from "node:assert/strict";
import test from "node:test";

import { familyFile, familyFrom, familyNamed } from "../src/families";
import { splatFor } from "../src/language";
import { fileProblems } from "../src/problems";
import { WINDOWED } from "../src/terminal/vocabulary";

const splat = splatFor(WINDOWED);

const GOBLINS = `my @awake = no\r
\r
when "wake"\r
  @awake = yes\r
end\r
\r
learn to cheer\r
  say "Hooray!"\r
end\r
`;

const member = (rule: string) => `my family = {goblins}

when testing "it wakes"
  @spy = spy on when "${rule}"
  do @spy
  test "it is awake" if @awake
  cheer
end
`;

const brief = (script: string, family = true) =>
  fileProblems(
    splat,
    script,
    undefined,
    family ? familyFrom(splat, "goblins", GOBLINS) : undefined,
  ).map(({ line, code }) => `${line + 1} ${code}`);

test("a script's family is the one it names", () => {
  assert.equal(familyNamed(splat, member("wake")), "goblins");
  assert.equal(familyNamed(splat, 'when I start\n  say "Hi"\nend'), undefined);
  assert.equal(familyNamed(splat, "# my family = {goblins}"), undefined);
});

test("a family's rules and functions are its members' too", () => {
  assert.deepEqual(brief(member("wake")), []);
  // One that neither of them has is still said.
  assert.deepEqual(brief(member("wkae")), ["4 spy.no-rule"]);
});

test("what the rules of a family that isn't found are can't be known", () => {
  assert.ok(!brief(member("wake"), false).includes("4 spy.no-rule"));
  const alone = member("wake").replace(/^my family.*/, "");
  assert.ok(brief(alone, false).includes("4 spy.no-rule"));
});

test("a family's file is found as splat finds it", () => {
  const names = [
    ".goblins.splatscript",
    "old",
    "goblins.txt",
    "Cave_goblins.splatscript",
    "goblins.splatscript",
  ];
  assert.equal(familyFile("Goblins", names), "goblins.splatscript");
  assert.equal(familyFile("cave goblins", names), "Cave_goblins.splatscript");
  assert.equal(familyFile("trolls", names), undefined);
});
