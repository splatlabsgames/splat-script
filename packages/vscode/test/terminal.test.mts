import assert from "node:assert/strict";
import test from "node:test";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";

import { splatFor } from "../src/language";
import { fileProblems } from "../src/problems";
import { TERMINAL, WINDOWED } from "../src/terminal/vocabulary";

const terminal = splatFor(WINDOWED);

const errors = (splat: typeof terminal, script: string) =>
  fileProblems(splat, script)
    .filter(({ severity }) => severity === "error")
    .map(({ line }) => line + 1);

const HERO = `my health = 5
my attack damage = 2

when I get hurt
  @left = the {Hero}'s health
  say "Ow! @left", "red"
end
`;

test("a script for the splat command has no errors with its words", () => {
  assert.deepEqual(errors(terminal, HERO), []);
  // Splat Labs has no color after "say". That it has no "attack damage" either
  // is no error.
  assert.deepEqual(errors(splatFor(SPLAT_LABS), HERO), [6]);
});

test("lines that only the command's code can read are read", () => {
  for (const step of [
    "{Game} give 10 coins to the {Hero}",
    'if the {Hero} has "Map"\n    say "Found"\n  end',
    '@bread = the number of "Bread" in the {Hero}\'s bag',
  ])
    assert.deepEqual(
      errors(terminal, `when I start\n  ${step}\nend`),
      [],
      step,
    );
  // And what that code finds wrong is still found.
  assert.deepEqual(
    errors(terminal, 'when I start\n  say "Hi", "pink"\nend'),
    [2],
  );
});

test("the example of every word is right in some script", () => {
  for (const { kind, example } of TERMINAL.words ?? []) {
    const script =
      kind === "event"
        ? `${example}\n  say "Hi"\nend`
        : `when I start\n  ${example}\nend`;
    const top = `${example}\n`;
    assert.ok(
      !errors(terminal, script).length || !errors(terminal, top).length,
      example,
    );
  }
});

test("a bad line in a window's script says what is wrong with it", () => {
  const codes = (script: string) =>
    fileProblems(terminal, script).map(({ code }) => code);
  assert.deepEqual(codes('my perspective = "sideways"'), [
    "window.no-perspective",
  ]);
  assert.deepEqual(codes('when I start\n  my state = "sideways"\nend'), [
    "window.no-state",
  ]);
  assert.deepEqual(codes('when I start\n  my state = "normal"\nend'), []);
});
