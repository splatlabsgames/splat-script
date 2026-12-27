# Splat Script

Splat Script is a scripting language for games, written in short, plain lines:

```
when I see {Hero} within 5 blocks
  say "Stop right there!"
  chase {Hero}
```

It was made for [Splat Labs](https://splatlabs.games), where kids use it to
say what their enemies, villagers, levels and heroes do. This package is the
language on its own, so any game can host it. Learn the language at
[splatscript.com](https://splatscript.com). Its
[specification](https://github.com/splatlabsgames/splat-script/blob/main/packages/splat-script/spec/README.md)
says exactly how a script is read and what it does when it runs.

The language knows how a script is written: rules that start with `when`,
steps, `if` and `repeat`, `@variables`, lists, math, functions and triggers.
Your game tells it the rest in a **vocabulary**: who can have a script, the
words they can say, and what they can ask about. From that you get a reader
that checks scripts and explains every problem in plain words, a formatter,
colors for an editor, and blocks.

> **Early days.** This version reads scripts. Running them is still in the
> Splat Labs game engine, and moves here next. While the version starts with
> `0.`, any release may change the API.

## Install

```bash
npm install @splatlabsgames/splat-script
```

It has no dependencies, and runs anywhere JavaScript does: Node 20 or newer, a
browser, or a worker. It is an ES module, with TypeScript types included.

To read the scripts of the Splat Labs games, add
[`@splatlabsgames/splat-labs-vocabulary`](https://www.npmjs.com/package/@splatlabsgames/splat-labs-vocabulary).

## Quick start

This is a whole game: robots in a warehouse. The code blocks in this README
run one after another as one program, and the release check runs them against
the package as npm gets it.

```ts
import {
  createSplatScript,
  defineVocabulary,
  vocabularyData,
} from "@splatlabsgames/splat-script";

const ROBOTS = defineVocabulary({
  name: "robots",
  // How the game tells the owners of scripts apart.
  ownerTraits: [
    {
      key: "model",
      values: {
        roller: { name: "rollers", one: "a roller" },
        lifter: { name: "lifters", one: "a lifter" },
      },
    },
  ],
  // Things every script can name.
  entities: [{ id: "Dock", word: "dock" }],
  // The game's own kinds of slot: "{metres}" in a word's pattern.
  argKinds: {
    metres: {
      type: "number",
      units: ["metre", "metres", "m"],
      unit: ["metre", "metres"],
      limits: { min: 0, max: 50 },
      needs: "how many metres",
    },
  },
  // What a script can read about its owner: "my battery".
  properties: [{ key: "battery", words: ["battery"] }],
  words: [
    {
      id: "when_power_on",
      kind: "event",
      patterns: ["when I power on"],
      example: "when I power on",
      help: "When I am switched on.",
    },
    {
      id: "roll",
      kind: "step",
      patterns: ["roll {choice} {metres}"],
      example: "roll forward 3 metres",
      help: "Roll forward or back.",
      choices: ["forward", "back"],
      beat: true,
    },
    {
      id: "roll_to_dock",
      kind: "step",
      patterns: ["roll to the {Dock}"],
      example: "roll to the {Dock}",
      help: "Go and charge.",
      beat: true,
    },
    {
      id: "lift",
      kind: "step",
      patterns: ["lift {metres}"],
      example: "lift 2 metres",
      help: "Raise my fork.",
      // Only lifters have a fork.
      owners: { model: ["lifter"] },
    },
  ],
});

const robots = createSplatScript(ROBOTS);
```

Now read a script. Every script belongs to an owner, and the owner decides
which words it can say.

```ts
const roller = { traits: { model: "roller" } };

const script = `when I power on
roll forward 3 metres
if my battery is under 20
roll to the {Dock}
end
lift 2 metres
rol back 1 metre`;

const read = robots.parse(script, { owner: roller });

read.problems;
// [
//   { line: 6, start: 0, end: 13, severity: "error",
//     code: "word.wrong-owner",
//     message: '"lift 2 metres" is for lifters, not rollers.', … },
//   { line: 7, start: 0, end: 3, severity: "warning",
//     code: "phrase.read-as",
//     message: 'I read "rol" as "roll".',
//     suggestion: "roll back 1 metre", … },
// ]

read.rules[0]?.event; // { word: "when_power_on", args: {}, line: 1 }
read.rules[0]?.body[0];
// { type: "command", word: "roll",
//   args: { choice: "forward", metres: 3 }, line: 2 }
```

A script never throws, however broken it is: it only ever has problems. A
line with an error is left out, and the rest of the script still reads. A
warning says what was read instead, and a tip changes nothing.

## What you get

| Call                           | Gives                                                        |
| ------------------------------ | ------------------------------------------------------------ |
| `robots.parse(source, {…})`    | The script's rules and steps, and every problem with it.     |
| `robots.format(source, owner)` | The script laid out the standard way.                        |
| `robots.roles(source)`         | What each letter of each line is, for coloring it.           |
| `robots.blocks.read(…)`        | The script as blocks that can be dragged about, and `write`. |
| `robots.wordsFor(owner)`       | The words an owner can say, for a word list or a help page.  |
| `robots.lex(source)`           | The script's tokens, line by line.                           |
| `robots.message(code, data)`   | A message's words, by its code.                              |

```ts
const tidy = robots.format(script, roller);
// when I power on
//   roll forward 3 metres
//
//   if my battery is under 20
//     roll to the {Dock}
//   end
//   lift 2 metres
//   rol back 1 metre

// One role for each letter of each line: "event", "step", "number", …
const colors = robots.roles(tidy);
colors[1]?.slice(2, 6); // ["step", "step", "step", "step"]: "roll"

// The words a roller can say: the language's own, then the game's.
const examples = robots.wordsFor(roller).map((word) => word.example);
// ['when "alarm"', "every 3 seconds", …, "roll forward 3 metres",
//  "roll to the {Dock}"]
```

Everything else is a function that takes the instance first, like
`blockSegments(robots, line)` and `scriptVariables(robots, source)`. The
TypeScript types say what each one is for.

## Host your own game

A vocabulary is plain data. Each part is optional, and `defineVocabulary`
checks the whole of it: a slot nobody defined, two words with one id, a
pattern with no words. It throws with every problem it found, in one go.

| Part            | What it says                                                        |
| --------------- | ------------------------------------------------------------------- |
| `ownerTraits`   | How owners differ: by game, by kind of character.                   |
| `words`         | The steps, rules and settings: patterns, an example, help, owners.  |
| `argKinds`      | The game's kinds of slot: numbers with units, names from a catalog. |
| `entities`      | Things every script can name: `{Dock}`, `{Hero}`.                   |
| `properties`    | What a script can read: `my battery`, `the {Dock}'s row`.           |
| `checks`        | What an `if` can ask in the game's words: `if I am docked`.         |
| `thingKinds`    | The kinds of thing an ID can name.                                  |
| `triggerValues` | What a rule's trigger brings with it.                               |
| `limits`        | How long a script can be.                                           |
| `messages`      | The game's own messages, and other words for the language's.        |
| `colors`        | Words the colors can't work out from the rest.                      |
| `hooks`         | The game's own code, for rules that data can't say.                 |

### Owners

An owner is `{ traits, tags?, names?, grants? }`. A word lists the owners it
is for, trait by trait. A script that says a word that isn't its owner's
gets a message naming who it is for, as `lift` did above. So adding a new
kind of owner to a game changes no word that doesn't name it.

### Messages have codes

Every problem has a `code` that never changes and the `data` its message was
made from, so a game can say it another way, or in another language. Give a
vocabulary its own words for any code:

```ts
const polite = createSplatScript({
  ...ROBOTS,
  messages: {
    "phrase.read-as": 'Did you mean "${read}"? I read it that way.',
    // A message of the game's own: its code starts with the game's name.
    "robots/ceiling": "The ceiling is ${metres} metres up.",
  },
});

const politeNote = polite.parse("when I power on\n  rol back 1 metre", {
  owner: roller,
}).problems[0]?.message; // 'Did you mean "roll"? I read it that way.'
const ceiling = polite.message("robots/ceiling", { metres: 3 });
// "The ceiling is 3 metres up."
```

`SCRIPT_MESSAGES` lists every code the language has, with its words.

### Hooks

A few rules are too particular to a game to be data. They go in `hooks`, as
functions: `phrases` (as a line is read against the words), `checks` (as an
`if` is read), `lines` (whole lines with a grammar of their own), `property`,
`retired` (old wordings, each with the fix to the new one) and `review` (the
game's own checks on a script once it's read).

```ts
const careful = createSplatScript({
  ...ROBOTS,
  messages: { "robots/ceiling": "The ceiling is 3 metres up. Lift less." },
  hooks: {
    phrases: {
      matched(match) {
        if (
          match.word.id === "lift" &&
          typeof match.args.metres === "number" &&
          match.args.metres > 3
        )
          return { code: "robots/ceiling", suggestion: "lift 3 metres" };
        return undefined;
      },
    },
  },
});

const lifter = { traits: { model: "lifter" } };
const carefulNote = careful.parse("when I power on\n  lift 9 metres", {
  owner: lifter,
}).problems[0]?.message; // "The ceiling is 3 metres up. Lift less."
```

### Tools that hold only the data

`vocabularyData` gives a vocabulary without its hooks: plain JSON, which can
be saved to a file or sent to an editor extension. An instance made from it
formats and colors scripts exactly as the full one does.

```ts
const data = JSON.parse(JSON.stringify(vocabularyData(ROBOTS)));
const tools = createSplatScript(data);
const same = tools.format(script, roller) === tidy; // true
```

### What a script is read against

`parse` takes what is known of the owner's game, all of it optional: the
game's IDs (`ids`), the owner's own ID (`self`), the scripts it shares
functions and variables with (`scopes`), every trigger in the game
(`triggers`), and the types of its shared `@variables` (`variableTypes`).
With them, a script that names `{Old well}` is told when no such thing
exists, and a trigger nobody hears gets a tip.

## Math and timing

Two small pieces work on their own, with no vocabulary.

`scriptMathValue` works out a sum that a script wrote, like
`(@coins + 2) * 3`. You say what each `@variable` holds. Dividing by 0 gives
0, and never throws.

Timings say how a move speeds up and slows down. They are written the way CSS
writes them (`ease-in`, `cubic-bezier(…)`, `linear(…)`, `steps(…)`), so
anything copied from a CSS generator works. `readTimingFunction` reads one,
and `scriptTimingValue` says how far along a move is at a given time.

## Working on it

In the [repository](https://github.com/splatlabsgames/splat-script), packages
use each other's TypeScript source directly (`exports` in `package.json`). npm
gets the built `dist` folder instead (`publishConfig`).

```bash
pnpm --filter @splatlabsgames/splat-script test    # unit tests
pnpm --filter @splatlabsgames/splat-script build   # dist/
pnpm --filter @splatlabsgames/splat-script smoke   # packs it, installs the
                                                  # tarball and uses it
```

Releases are made by a GitHub workflow. See
[CONTRIBUTING.md](https://github.com/splatlabsgames/splat-script/blob/main/CONTRIBUTING.md).

The smoke check runs the `ts` code blocks of this README, in order, as one
program, and checks what they make. Keep them that way: each block may use
what the ones above it made.

The build tool, tsdown, is pinned to 0.21.10: the last version that runs on
Node 22.12. Newer ones need Node 22.18 or later, so move to the current
version when the Splat Labs games' Node does.

Two rules keep the language free of any one game, and tests hold them:

- Nothing in `src` imports from outside `src`.
- Hosts use only what `src/index.ts` exports.

The tests read two games that are not Splat Labs
(`test/fixtures/robot-vocabulary.ts` and `test/fixtures/arena-vocabulary.ts`),
so a rule that only Splat Labs would pass shows up.

## License

[MIT](./LICENSE)
