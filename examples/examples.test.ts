import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import * as labs from "@splatlabsgames/splat-labs-vocabulary";
import { createSplatScript } from "@splatlabsgames/splat-script";

const OWNERS = {
  PLATFORMER_ENEMY: labs.PLATFORMER_ENEMY,
  ADVENTURE_VILLAGER: labs.ADVENTURE_VILLAGER,
};
const EXAMPLE = /<!-- owner: (\w+) -->\s*```splatscript\n([\s\S]*?)```/g;

const splat = createSplatScript(labs.SPLAT_LABS);
const readme = fs.readFileSync(new URL("README.md", import.meta.url), "utf8");
const examples = [...readme.matchAll(EXAMPLE)];

test("every script in the README is an example with an owner", () => {
  assert.ok(examples.length > 0);
  assert.equal(readme.split("```splatscript").length - 1, examples.length);
});

for (const [, name, source] of examples) {
  const first = source!.split("\n", 1)[0];
  test(`${name}: "${first}" reads without a problem`, () => {
    const known = OWNERS[name as keyof typeof OWNERS];
    assert.ok(known, `${name} is an owner this test knows`);
    const owner = labs.splatLabsOwner(known);
    assert.deepEqual(splat.parseStrict(source!, { owner }).problems, []);
    assert.equal(splat.format(source!, owner).trimEnd(), source!.trimEnd());
  });
}

test("the front page's script reads without a problem", () => {
  const front = fs.readFileSync(
    new URL("../README.md", import.meta.url),
    "utf8",
  );
  const script = /```splatscript\n([\s\S]*?)```/.exec(front)?.[1];
  assert.ok(script);
  const owner = labs.splatLabsOwner(labs.PLATFORMER_ENEMY);
  assert.deepEqual(splat.parseStrict(script, { owner }).problems, []);
});
