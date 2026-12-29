import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";
import {
  createSplatScript,
  SCRIPT_FEATURES,
} from "@splatlabsgames/splat-script";

import {
  grammar,
  markdownGrammar,
  tokenContributions,
} from "../scripts/grammar.mts";
import { SCRIPTS } from "./support/scripts.mts";
import { loadGrammar, roleOf } from "./support/textmate.mts";

const splat = createSplatScript(SPLAT_LABS, { features: SCRIPT_FEATURES });
const json = (file: string) =>
  JSON.parse(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));

test("the committed grammar is what `pnpm grammar` writes", () => {
  const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
  assert.deepEqual(
    json("syntaxes/splatscript.tmLanguage.json"),
    plain(grammar()),
  );
  assert.deepEqual(
    json("syntaxes/markdown.tmLanguage.json"),
    plain(markdownGrammar()),
  );
  const { contributes } = json("package.json");
  for (const [key, value] of Object.entries(tokenContributions()))
    assert.deepEqual(contributes[key], plain(value), key);
});

test("the grammar reads quotes, notes, {IDs} and @variables as the parser does", async () => {
  const read = await loadGrammar("source.splatscript");
  let words = 0;
  let same = 0;
  for (const script of SCRIPTS) {
    const parsed = splat.roles(script);
    const guessed = read(script);
    script.split("\n").forEach((line, at) => {
      for (const { 0: word, index } of line.matchAll(/\S+/g)) {
        const role = parsed[at]![index]!;
        const guess = roleOf(guessed[at]![index]!);
        words++;
        if (role === guess) same++;
        if (
          role === "text" ||
          role === "comment" ||
          (role === "variable" && word.startsWith("@")) ||
          (role === "id" && word.startsWith("{"))
        )
          assert.equal(guess, role, `"${word}" in: ${line}`);
      }
    });
  }
  // The rest is a good guess, which the parser puts right.
  assert.ok(same / words > 0.88, `${same} of ${words} words are the same`);
});

test("a quote left open ends with its line", async () => {
  const read = await loadGrammar("source.splatscript");
  const [, second] = read('say "Hello\nwhen I start');
  assert.equal(roleOf(second![0]!), "event");
});

test("a ```splatscript block in Markdown is colored, and only that", async () => {
  const read = await loadGrammar("markdown.splatscript.codeblock");
  const lines = read(
    "when I start\n```splatscript\nwhen I start\n  jump\n```\nwhen I start\n```js\nwhen\n```",
  );
  assert.equal(roleOf(lines[2]![0]!), "event");
  assert.equal(roleOf(lines[3]![2]!), "step");
  for (const at of [0, 5, 7]) assert.equal(roleOf(lines[at]![0]!), "plain");
});
