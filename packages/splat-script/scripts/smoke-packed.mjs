/**
 * Uses Splat Script as npm would give it (see packed.mjs): the README's
 * own program, and the math and timing that need no vocabulary.
 *
 *   pnpm --filter @splatlabsgames/splat-script smoke
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import { readmeProgram, smokePacked } from "./packed.mjs";

const packageDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const NAME = JSON.stringify("@splatlabsgames/splat-script");
const PLAYER = JSON.stringify("@splatlabsgames/splat-script/player");
const readme = readmeProgram(packageDir);

/** What the README says its program makes. */
const readmeChecks = `
  import assert from "node:assert/strict";
  assert.deepEqual(
    read.problems.map((problem) => [problem.line, problem.code]),
    [[6, "word.wrong-owner"], [7, "phrase.read-as"]],
  );
  assert.equal(read.problems[1].suggestion, "roll back 1 metre");
  assert.equal(read.rules[0].body[0].args.metres, 3);
  assert.equal(tidy.split("\\n")[1], "  roll forward 3 metres");
  assert.equal(colors[1][2], "step");
  assert.equal(examples.at(-1), "roll to the {Dock}");
  assert.equal(politeNote, 'Did you mean "roll"? I read it that way.');
  assert.equal(ceiling, "The ceiling is 3 metres up.");
  assert.equal(carefulNote, "The ceiling is 3 metres up. Lift less.");
  assert.equal(same, true);
  assert.equal(happened.length, 5);
  assert.equal(happened.at(-1), "4.5s Rosie roll -3");
  assert.equal(again.tick, 200);
`;

/** The player on its own, with only the language's words. */
const playing = `
  {
    const toy = api.createSplatScript({ name: "toy" });
    const stage = playerApi.createScriptPlayer(toy).stage([
      { id: "Top", owner: { traits: {} }, source: "every 1 second\\n  @n = @n + 1\\nend" },
    ]);
    while (stage.tick <= 60) stage.step();
    if (stage.variables.n !== 3) throw new Error("the player counted " + stage.variables.n);
  }
`;

const mathAndTiming = `
  const sum = { math: "*", left: { math: "+", left: { variable: "coins" }, right: 2 }, right: 3 };
  const value = api.scriptMathValue(sum, (read) => ("variable" in read ? 4 : 0));
  if (value !== 18) throw new Error("math gave " + value + ", not 18");
  const eased = api.scriptTimingValue(api.SCRIPT_TIMING_KEYWORDS["ease-in"], 0.5);
  if (Math.abs(eased - 0.3154) > 0.001) throw new Error("ease-in gave " + eased);
  const toy = api.createSplatScript({ name: "toy" });
  const made = toy.parse('when "go"\\n  wait 1 second\\nend', { owner: { traits: {} } });
  if (made.problems.length || made.rules.length !== 1)
    throw new Error("a script of the language's own words didn't read");
  for (const retired of [
    'when "go"\\n  @count is 1\\nend',
    'when "go"\\n  @count = 1',
    'when "go"\\n  if @count is 1\\n    wait 1 second\\n  end\\nend',
    'when "go"\\n  trigger "alarm"\\nend',
    'when "go"\\n  stop triggering\\nend',
  ]) {
    if (!toy.parse(retired, { owner: { traits: {} } }).problems.length)
      throw new Error("the default packed parser accepted retired syntax");
  }
`;

const migration = `
  import { spawnSync } from "node:child_process";
  import { fileURLToPath } from "node:url";
  import { readFileSync } from "node:fs";
  const manifestUrl = import.meta.resolve("@splatlabsgames/splat-script/package.json");
  const manifest = JSON.parse(readFileSync(fileURLToPath(manifestUrl), "utf8"));
  const executable = fileURLToPath(new URL(manifest.bin["splat-script-migrate"], manifestUrl));
  // A script of the first syntax gets both steps, and one of the second
  // only the new words.
  for (const [from, input, converted] of [
    ["1", 'when "go"\\n  @count is 1\\n  trigger "alarm"', 'when "go"\\n  @count = 1\\n  broadcast "alarm"\\nend'],
    ["2", 'when "go"\\n  stop triggering\\nend', 'when "go"\\n  stop the message\\nend'],
  ]) {
    const migrationRun = spawnSync(process.execPath, [executable, "--from", from, "--json"], {
      input, encoding: "utf8", timeout: 10000,
    });
    assert.equal(migrationRun.status, 0, migrationRun.stderr);
    const migrationReport = JSON.parse(migrationRun.stdout);
    assert.equal(migrationReport.verified, true);
    assert.equal(migrationReport.converted, converted);
  }
`;

/** The specification, as a game's tests get it. */
const specification = `
  {
    const spec = await import("@splatlabsgames/splat-script/spec");
    const pages = spec.specPages(spec.SPEC_FOLDER);
    if (pages.size < 10)
      throw new Error("the specification's pages weren't published");
    const scripts = [...pages].flatMap(([file, page]) => spec.specScripts(file, page));
    if (scripts.length < 50 || !spec.RUNNING_RULES.length)
      throw new Error("the specification's scripts weren't read");
  }
`;

smokePacked({
  packageDir,
  folders: ["spec"],
  esm: `${readme}\n${readmeChecks}\nimport * as api from ${NAME};\nimport * as playerApi from ${PLAYER};\n${mathAndTiming}${playing}${migration}${specification}`,
  cjs: `const api = require(${NAME});\nconst playerApi = require(${PLAYER});\n${mathAndTiming}${playing}`,
  types: [
    readme,
    `import { scriptMathValue, readTimingFunction, type ScriptMath, type ScriptToken } from ${NAME};`,
    `const sum: ScriptMath = { math: "+", left: 1, right: { variable: "x" } };`,
    `const value: number = scriptMathValue(sum, () => 2);`,
    `const token: ScriptToken = { type: "word", value: "say", line: 1, start: 0, end: 3 };`,
    `// @ts-expect-error a word token isn't a function token`,
    `readTimingFunction(token);`,
    `// @ts-expect-error an owner needs its traits`,
    `robots.parse("", { owner: {} });`,
    `// @ts-expect-error the robots have no such effect`,
    `createScriptPlayer<Robots>(robots, { steps: { roll: (turn) => turn.effect({ kind: "fly" }) } });`,
    `// @ts-expect-error the robots' scripts see a world`,
    `stage.step();`,
    `export { value };`,
    "",
  ].join("\n"),
});
