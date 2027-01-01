# Splat Script

Splat Script is a scripting language for games, written in short, plain lines:

```
when I see {Hero} within 5 blocks
  say "Stop right there!"
  chase {Hero}
end
```

It was made for [Splat Labs](https://splatlabs.games), where kids use it to
say what their enemies, villagers, levels and heroes do. This package is the
language on its own, so any game can host it. Learn the language at
[splatscript.com](https://splatscript.com). Its
[specification](https://github.com/splatlabsgames/splat-script/blob/main/packages/splat-script/spec/README.md)
says exactly how a script is read and what it does when it runs.

The language knows how a script is written: rules that start with `when`,
steps, `if` and `repeat`, `@variables`, lists, records, math, functions and
messages. Your game tells it the rest in a **vocabulary**: who can have a
script, the words they can say, and what they can ask about. From that you get
a reader that checks scripts and explains every problem in plain words, a
formatter, colors for an editor, and blocks.

The package has two halves. One **reads** scripts. The other, the **player**,
[runs them in your game](#run-scripts-in-your-game). It is the player the
Splat Labs games run on.

> **Early days.** While the version starts with `0.`, any release may change
> the API.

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
if my battery < 20
roll to the {Dock}
end
lift 2 metres
rol back 1 metre
end`;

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
//   if my battery < 20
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

Words between `"""` marks can go on over several lines, so a line of a script
is not always code, and the words a step is given can hold line breaks.
Whatever your game shows them in has to break the line there. If you take a
script apart line by line yourself, `scriptMaskedLines(lines)` gives the
lines with such words hidden: each is as long as it was, a line inside the
words is all spaces, and where they open they look like `"  "`. A `#` or a
`when` in them is then never mistaken for a comment or for code.
`scriptLongQuotes(lines)` says where on each line they are.

A list in square brackets and a record in two curly brackets go over several
lines too, and are hidden the same way: where one opens there is one
`SCRIPT_WRITTEN_MARK` and then spaces. So a name in a record, like `end: 5`,
is never mistaken for a line of code. In what `scriptLongQuotes` gives, such
a part has a `value`: its kind, where it opens and closes, and each of its
values and names.

## Imports, and errors that stop the game

`import "treasure"` lets a script use the functions of another script, a library.
It is off until you turn it on. Then you say what text each name stands for, such
as a file's.

```ts
const importing = createSplatScript(ROBOTS, { features: ["import"] });
const libraries = new Map([
  ["manners", 'learn to be polite\n  log "Excuse me!"\nend'],
]);
const sources = (name: string) => libraries.get(name);

const greeter = 'import "manners"\n\nwhen I power on\n  be polite\nend';
importing.parse(greeter, { owner: roller, sources }).problems; // []
```

Most errors leave out one line. One with `stops: "game"`, such as an import that
isn't found or is turned off, means the game must not start. Look for them in
every script first:

```ts
robots.stops(greeter)[0]?.message; // "This game has import turned off."
importing.stops(greeter, sources); // []
```

The player's [stage](#run-scripts-in-your-game) does it for you: it throws a
`ScriptStopsGameError`, which has the scripts and their problems. For a game with
imports, give `createScriptPlayer` the same `sources`.

`exit "Goodbye!"` is off until you turn it on too, with `features: ["exit"]`. It
ends the whole game from a script, so give `createScriptPlayer` an `exit`, which is
handed the words and a code: 0 when all went well.

### Files

Scripts can read JSON and text files and write JSON, once you turn on `files`:

```splatscript
@dialog = the json of "dialog.json"
@riddles = the lines of "riddles.txt"
write the json of @dialog to "progress.json"
```

This package never opens a file. You give the player the text, from wherever you keep
it, and it does the rest: the JSON, the limits, and what the log says of a broken file.

```ts
const reading = createSplatScript(ROBOTS, { features: ["files"] });
const kept = new Map([["dialog.json", '{ "hello": "Beep!" }']]);

const withFiles = createScriptPlayer(reading, {
  files: {
    read: ({ name }) => ({ text: kept.get(name) ?? null }),
    write({ name, text }) {
      kept.set(name, text);
      return { written: true };
    },
  },
});
```

- `text: null` is for a file that isn't there, which gives the script `nothing`.
- When you can't read or write one, give back `{ problem: "the disk is full" }`. The
  script goes on, and its log says why.
- When it takes a while, as from a server, give back nothing. The rule waits, and you are
  asked again in every step, with the same `token`, until you have an answer. A saved
  game that goes on also asks again, for a file it was still waiting for.
- A name is safe to use as a file's: it never leads out of your folder, never starts with
  a dot, and ends in `.json` or `.txt`. Links in the folder are yours to look out for.
- `scriptFileUses(reading, source)` lists the files a script names, so that a tool can say
  when one isn't there.

### A window

A game with a window turns on `window`, and its vocabulary says which script is the
window's. The language then has the window's words, the same in every game. The
window's own script sets `my title = "Warehouse"` and has rules like `when I resize`.
Any other script names it: `{Window} title = "Night shift"`.
[Chapter 13](https://github.com/splatlabsgames/splat-script/blob/main/packages/splat-script/spec/13-windows.md)
of the specification has them all.

```ts
import {
  SCRIPT_WINDOW_EVENTS,
  scriptWindowOpening,
} from "@splatlabsgames/splat-script";

const SCREENED = defineVocabulary({
  ...ROBOTS,
  ownerTraits: [
    {
      key: "model",
      values: {
        roller: { name: "rollers", one: "a roller" },
        lifter: { name: "lifters", one: "a lifter" },
        screen: { name: "the window", one: "the window" },
      },
    },
  ],
  // The one script that is the window's.
  window: { owner: { model: ["screen"] } },
});
const screened = createSplatScript(SCREENED, { features: ["window"] });
const screen = { traits: { model: "screen" } };

const windowScript = `my columns = 16
my rows = 12
my title = "Warehouse"

when I resize
  log my width
end`;

// How the top of the script says the window opens.
const opening = scriptWindowOpening(
  screened.parse(windowScript, { owner: screen }),
);
// { columns: 16, rows: 12, title: "Warehouse" }
```

This package never opens a window. You give the player yours: what its settings are
now, and what setting one does. What a script gives a setting has been checked by
then, so a color is one CSS knows and a number is within its limits. You also tell
the window's script what happened to its window, with `turn.fire`.

```ts
const shown: Record<string, string | number> = { ...opening, width: 512 };
let resized = false;

const withWindow = createScriptPlayer(screened, {
  starts(turn) {
    if (turn.fresh) turn.fire("when_power_on");
  },
  window: {
    // Whose title and width these are: the window's script, and {Window}.
    is: (id) => id === "Window",
    read: (_turn, what) => shown[what],
    set(_turn, setting, value) {
      resized ||= setting === "width" && shown.width !== value;
      shown[setting] = value;
    },
  },
  // What happened to the window starts its rules.
  events(turn) {
    if (turn.world.id !== "Window" || !resized) return;
    resized = false;
    turn.fire(SCRIPT_WINDOW_EVENTS.resize);
  },
});

const screenLog: string[] = [];
withWindow.log.listen(({ text }) => screenLog.push(text));
const screenStage = withWindow.stage([
  { id: "Window", owner: screen, source: windowScript },
  {
    id: "Rosie",
    owner: roller,
    source: "when I power on\n  {Window} width = 640\nend",
  },
]);
for (let tick = 0; tick < 3; tick += 1) screenStage.step();

screenLog; // ["my width is 640"]
```

- `is` is asked with the ID that `turn.whose` gives. Here the window's script has the
  ID `Window`, so one check does for `my width` and for `{Window}'s width`.
- Fire `SCRIPT_WINDOW_EVENTS.open`, `close`, `minimize`, `maximize` and `resize` on the
  window's own turn, whoever changed the window: the one playing, or a script.
- The layout (`my columns`, `my rows`, `my tile size`, `my perspective`) is only at the
  top of the script, and `scriptWindowOpening` is how you read it.

A game whose window shows things, each in a cell, says whose scripts they are with
`placed` beside `owner`: `window: { owner: { model: ["screen"] }, placed: { model:
["robot"] } }`. Those scripts then have `my picture = "goblin"`, `my column = 4`,
`my row = 3` and `my direction = "left"`, and anyone reads `{Goblin}'s column`.

- `scriptWindowPlaced(parsed)` gives what the top of a script writes out, and
  `scriptWindowPictures(parsed)` every picture the script names anywhere, so you can
  have them all ready before the game starts.
- Give the player's `window` a `placed` part: `read(turn, id, what)` for what a thing
  has now, and `set(turn, id, what, value)` for a script that changes its own.
- Which pictures there are, and which cell is column 1 and row 1, is yours to say.

## Run scripts in your game

The player is a second entry of this package. It does all that is the
language's: the order rules start in, `wait`, `repeat`, `if`, functions,
`@variables`, messages, and one script telling another what to do. You say what
your own words do.

```ts
import { createScriptPlayer } from "@splatlabsgames/splat-script/player";

// What is the robots' own, for TypeScript. Leave out what you have none of.
type Robots = {
  // What a script can see of the game.
  world: {
    batteries: ReadonlyMap<string, number>;
    docked: ReadonlySet<string>;
  };
  // The slots in its words.
  args: { metres?: number };
  // What scripts do to the game.
  effect: { kind: "roll"; metres: number } | { kind: "lift"; metres: number };
};

const player = createScriptPlayer<Robots>(robots, {
  // Which rules start as a script does.
  starts(turn) {
    if (turn.fresh) turn.fire("when_power_on");
  },
  // What each step does, by its word's id.
  steps: {
    roll(turn, { choice, metres = 0 }) {
      turn.effect({
        kind: "roll",
        metres: choice === "back" ? -metres : metres,
      });
      // The next step waits until it is there: a metre a second.
      turn.wait(metres);
    },
    lift(turn, { metres = 0 }) {
      turn.effect({ kind: "lift", metres });
      turn.wait(1);
    },
    // No telling how long this one takes: it is over when the robot is there.
    roll_to_dock: {
      going: (turn) => !turn.world.docked.has(turn.world.id ?? ""),
    },
  },
  // What each property is now: "my battery", "{Lou}'s battery".
  properties: {
    battery: {
      get: (turn, who) =>
        turn.world.batteries.get(turn.whose(who) ?? "") ?? null,
    },
  },
});
```

Then put your scripts on a **stage**, and step it from your game's loop, 20 times
a second. Each step gives every script one turn, in order, and gives back what
they did to the game.

```ts
const lifter = { traits: { model: "lifter" } };

const cast = [
  {
    id: "Rosie",
    owner: roller,
    source: `when I power on
  roll forward 3 metres
  broadcast "delivery" with @height = 2
  roll back 3 metres
end`,
  },
  {
    id: "Lou",
    owner: lifter,
    source: `when "delivery"
  lift message @height metres
  if my battery < 20
    log "Going to charge"
    roll to the {Dock}
    log "Charging"
  end
end`,
  },
];

const stage = player.stage(cast);

const batteries = new Map([
  ["Rosie", 80],
  ["Lou", 15],
]);
const docked = new Set<string>();
let metresToDock = 2;
const happened: string[] = [];
player.log.listen(({ who, text }) => happened.push(`${who} says: ${text}`));

for (let tick = 0; tick < 20 * 10; tick += 1)
  for (const turn of stage.step(() => ({ batteries, docked }))) {
    const { id, state, effects } = turn;
    // What it did this tick.
    for (const { kind, metres } of effects)
      happened.push(`${tick / 20}s ${id} ${kind} ${metres}`);
    // What it is in the middle of: a quarter of a metre nearer each tick.
    if (state.doing?.word === "roll_to_dock") {
      metresToDock -= 0.25;
      if (metresToDock <= 0) docked.add(id);
    }
  }

happened;
// ["0s Rosie roll 3", "3.05s Lou lift 2", "{Lou} says: Going to charge",
//  "{Lou} says: Charging", "4.5s Rosie roll -3"]
```

`broadcast` waited for Lou to be done before Rosie rolled back. That is the
language's doing, as [the specification](https://github.com/splatlabsgames/splat-script/blob/main/packages/splat-script/spec/09-running.md)
says it.

### Steps that take time

- **Done at once**: call `turn.effect`, and that's all.
- **A set time**, like `lift`: call `turn.wait(seconds)` too. The next step runs
  when it's over.
- **Until the game says so**, like `roll_to_dock`: give an object with `going` in
  place of a function. The player asks it each turn, and the next step runs once
  it says false. It can have a `start`, which is a step like any other. Until it's
  over, the script's state has `doing: { word, args }`, which is how your game knows
  whom to move. When something else takes over, `doing` is gone, so the robot stops.
- **Until the player answers**: a step like that which asks the player something
  can also have `asks`, so that a script's tests can answer in the player's place.
  `asks.question(turn, args)` gives the question's words, or undefined when it
  has nothing to ask this time, and
  `asks.answer(turn, args, answer)` does what the player's answer would do, and
  returns false for an answer that won't do. In a run that a
  [spy](https://github.com/splatlabsgames/splat-script/blob/main/packages/splat-script/spec/06-steps.md#answers)
  started, the player calls those and doesn't start the step.

A check on the line after a step sees the world as it was when the turn began. When
a step changes something the script may ask about at once, call `turn.nextTick()`,
and the script goes on next tick, when your game has done it.

### Checks, and things with no script

A **check** is a question your game answers. The vocabulary says how it's written,
and the player's `checks` says whether it's true. A **thing** with no script, like a
gate, is found by `things`, and then a `@variable` can hold it.

```ts
import { scriptIdKey, scriptPointer } from "@splatlabsgames/splat-script";

const yard = createSplatScript({
  ...ROBOTS,
  // The kinds of thing there are, and how messages name them.
  thingKinds: [{ id: "gate", name: ["a gate", "gates"] }],
  checks: [
    {
      id: "open",
      patterns: ["{id} is open"],
      // The same question the other way round: "is not open" is read already.
      opposite: ["{id} is shut"],
      example: "the {Gate} is open",
      help: "Whether a gate is open.",
    },
  ],
  // Words after "is" that ask about a thing: "@way is open", not a value.
  checkThingWords: ["open", "shut"],
});

const gates = new Map([
  ["Gate", true],
  ["Back gate", false],
]);

const yardPlayer = createScriptPlayer(yard, {
  starts(turn) {
    if (turn.fresh) turn.fire("when_power_on");
  },
  checks: {
    open: {
      holds: (turn, check: { id: string }) =>
        gates.get(turn.thing(check.id)) === true,
    },
  },
  things: {
    // Its kind, its ID as your game has it, and its name in words. A script
    // may write {gate} or {GATE}: scriptIdKey is the same for all of them.
    find(_turn, ref) {
      for (const id of gates.keys())
        if (scriptIdKey(id) === scriptIdKey(ref))
          return scriptPointer("gate", id, id);
      return undefined;
    },
  },
});

const yardLog: string[] = [];
yardPlayer.log.listen(({ text }) => yardLog.push(text));
yardPlayer
  .stage([
    {
      id: "Rosie",
      owner: roller,
      source: `when I power on
  @way = {back GATE}
  if @way is shut and the {gate} is open
    log "@way is shut, so I go by the other one"
  end
end`,
    },
  ])
  .step();
yardLog; // ["Back gate is shut, so I go by the other one"]

// Words, checks and properties you gave nothing for. Test that it's empty.
const left = yardPlayer.missing();
// { steps: ["roll", "roll_to_dock", "lift"], checks: [],
//   properties: ["battery"] }
```

### What you can tell the player

| Part         | What it says                                                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| `steps`      | What each step and setting does. It has the turn, and its slots with every `@variable` read.         |
| `starts`     | The rules for a script's start: `if (turn.fresh) turn.fire("when_power_on")`.                        |
| `events`     | The rules for what has just happened: `if (turn.world.bumped) turn.fire("when_bumped")`.             |
| `checks`     | Whether each of your checks is true: `docked: { holds: (turn, check) => … }`.                        |
| `properties` | What each property is now, and what setting it does.                                                 |
| `things`     | How to find things that have no script, like a door, so that `@door is {Gate}` can hold one.         |
| `onError`    | What to do when one of these throws. That script starts again, and the others go on as if it hadn't. |

The types say what else there is. `createScriptPlayer` throws when a name isn't in
your vocabulary, so a slip shows as your game starts.

A step gets a **turn**, which is one script's go in one tick:

- `turn.effect({ kind: … })` does something to the game. It comes back from
  `stage.step`.
- `turn.wait(seconds)` makes the next step wait.
- `turn.filledIn(text)` puts the values in words in quotes: `"I have @coins"`.
- `turn.whose(who)` is the ID of who a property is asked of.
- `turn.thing(id)` is the ID a check's `{Gate}` or `@door` stands for. A step's
  `id` has been through it already. On a stage you get IDs as your cast and
  `things.find` have them, however the script wrote them, and a step whose
  `@door` holds no thing is skipped.
- `turn.state` is what the script keeps. Your own fields can sit there too, like
  `turn.state.color = choice`. Name them in your type's `state`.
- `turn.nextTick()` makes the next step wait for the next tick.
- `turn.fire(event)` starts the script's rules for an event of yours. It takes the
  place of the rule that is running, which doesn't come back. A broadcast only pauses
  it. For a rule that happens at one of several things with one script, give
  what it starts with: `turn.fire("when_knocked", () => ({ at: door }))`, where
  `door` is `{ name, id, ref }`. That thing is the rule's `{message target}`.
- `starter` in the player's options says who sends a rule that the game starts
  by itself: `starter: () => ({ name: "The depot", id: "The depot" })`. With a
  `ref` it is a thing, and `{sender}` points at it. Without `starter` it is
  "The game". For owners whose rules should all run side by side, like a level, name them in
  your vocabulary's `everyRule`.
- `turn.roll(part)` is a chance from 0 to 1, the same for everyone who plays the same
  game together. Use it and not `Math.random`.

A word that starts a **mode** (`kind: "mode"`, like `follow the {Hero}`) needs no
step: it is in `stage.state(id)?.mode` until another takes its place.

### Saving

Everything a stage knows is plain JSON. A saved game goes on in the middle of a
`wait` or a `repeat`, as if it had never stopped.

```ts
const saved = JSON.parse(JSON.stringify(stage.save()));
const again = player.stage(
  [
    {
      id: "Rosie",
      owner: roller,
      source: "every 1 second\n  roll back 1 metre\nend",
    },
  ],
  { saved },
);
again.tick; // 200, where the first stage was
```

A script that says something else than when it was saved starts afresh, like Rosie's
here. Shared `@variables` stay.

### More of the stage

- `stage.variables` has the shared `@variables`, and `stage.setVariable("score", 5)`
  sets one.
- `stage.add(…)` and `stage.remove(id)` are for scripts that come and go. Adding one
  with an ID that is there changes its script.
- `stage.rest(id)` stops a script where it is, like the ones in a level the player has
  left, and `stage.wake(id)` lets it go on from there. Its waits stand still meanwhile.
- `stage.idle` is true when nothing more will happen by itself. `stage.settled` is true
  when only a timer is still to come: in a game that goes by turns, it's the player's go.
- `families: ["Guards"]` on a script lets others say `all {Guards} attack`.
- `player.stage(cast, { ticksPerSecond: 60 })` is for a faster loop, and
  `random: () => 0.5` plays the same chances each time, for a test.

Scripts with errors in them still run, without the lines that can't be read. Show a
script's `problems` (from `robots.parse`) to whoever is writing it.

A game that keeps its scripts' states itself can leave the stage out: `player.step`
gives one script one turn, from the state you hand it to the state you keep.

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
| `messageValues` | What a rule's message brings with it.                               |
| `was`           | What the game's words were before, for the converter.               |
| `limits`        | How long a script can be, and how big one variable's value.         |
| `messages`      | The game's own messages, and other words for the language's.        |
| `colors`        | Words the colors can't work out from the rest.                      |
| `hooks`         | The game's own code, for rules that data can't say.                 |

### Words

A word is one of five kinds:

| `kind`     | What it is                                     | Example                 |
| ---------- | ---------------------------------------------- | ----------------------- |
| `event`    | What starts a rule.                            | `when I power on`       |
| `step`     | Something done once.                           | `roll forward 3 metres` |
| `mode`     | Something its owner keeps doing.               | `follow the {Hero}`     |
| `look`     | A setting, which can stand outside a rule too. | `my color is red`       |
| `remember` | A step that keeps a value, for the word list.  | `@count is 0`           |

A pattern is plain words, with slots in curly brackets for what can differ. A step
gets each slot's value under its name: `{metres}` is `args.metres`. Besides those in
your `argKinds`, and the IDs of your `entities`, there are:

| Slot         | Takes                                   | A step gets                   |
| ------------ | --------------------------------------- | ----------------------------- |
| `{text}`     | Words in quotes, up to 60 letters.      | `text`, for `turn.filledIn`   |
| `{id}`       | A thing: `{Gate}`, `@door`.             | `id`                          |
| `{choice}`   | One of the word's `choices`.            | `choice`                      |
| `{seconds}`  | A time: `2 seconds`, up to 30.          | `seconds`                     |
| `{count}`    | A whole number, 1 to 99.                | `count`                       |
| `{percent}`  | A number, 1 to 99, with or without `%`. | `percent`                     |
| `{value}`    | Any value: `5`, `"red"`, `@count + 1`.  | `value`, for `turn.value`     |
| `{variable}` | A `@variable`, to set.                  | `variable`, for `setVariable` |
| `{range}`    | Two numbers: `1 to 6`.                  | `value` and `valueTo`         |
| `{answers}`  | Answers to pick from: `yes or no`.      | `answers`                     |

A pattern can have each slot once. For a second value, use `{value}`: `say {text},
{value}` reads `say "Stop!", "red"`, and a step gets `text` and `value`.

A word's `limits` change how big a number can be in it: `limits: { seconds: { min:
0, max: 120 } }`. A step can't end its pattern with `for {seconds}`, because the
language reads `for 5 seconds` itself, for modes. Leave it out, and give the word
`forIsSeconds: { min: 0, max: 10 }`.

An entity with `each: true` is the one a `repeat all` is on:
`entities: [{ id: "this one", each: true }]` lets scripts say `{this one}`.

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

const politeNote = polite.parse("when I power on\n  rol back 1 metre\nend", {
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

const carefulNote = careful.parse("when I power on\n  lift 9 metres\nend", {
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
functions and variables with (`scopes`), every broadcast in the game
(`messages`), and the types of its shared `@variables` (`variableTypes`).
With them, a script that names `{Old well}` is told when no such thing
exists, and a broadcast nobody hears gets a tip.

```ts
import { scriptMessageIndex } from "@splatlabsgames/splat-script";

// Every ID by its scriptIdKey, and where it is: messages say that.
const ids = new Map(
  cast.map(({ id, owner }) => [
    scriptIdKey(id),
    { id, owner, where: ["the warehouse"] },
  ]),
);
const messages = scriptMessageIndex(cast.map(({ source }) => source));

const lost = robots.parse("when I power on\n  {Lu} lift 2 metres\nend", {
  owner: roller,
  self: "Rosie",
  ids,
  messages,
}).problems[0]?.message;
// "Nothing in this game is called {Lu}. Did you mean {Lou}?"
```

## Math and timing

Two small pieces work on their own, with no vocabulary.

`scriptMathValue` works out a sum that a script wrote, like
`(@coins + 2) * 3`. You say what each `@variable` holds. Dividing by 0 gives
0, and never throws.

Timings say how a move speeds up and slows down. They are written the way CSS
writes them (`ease-in`, `cubic-bezier(…)`, `linear(…)`, `steps(…)`), so
anything copied from a CSS generator works. `readTimingFunction` reads one,
and `scriptTimingValue` says how far along a move is at a given time.

## Convert an older script

The explicit migration entry reads a script as an earlier syntax had it and
proposes current source. Normal parsing and playing do not invoke it. Keep the
original until you have reviewed the result in its game.

There have been three syntaxes, and `SCRIPT_SYNTAX_VERSION` is 3:

| From | What changes                                                                             |
| ---- | ---------------------------------------------------------------------------------------- |
| 1    | The grammar: `@count is 1` becomes `@count = 1`, blocks get their `end`, and more        |
| 2    | The words about messages: `trigger "alarm"` becomes `broadcast "alarm"`, and those below |

| Written in syntax 2                   | Now                                                                   |
| ------------------------------------- | --------------------------------------------------------------------- |
| `trigger "alarm"`                     | `broadcast "alarm"`                                                   |
| `trigger my family`                   | `parent`                                                              |
| `trigger @spy`                        | `do @spy`                                                             |
| `trigger @floor`, `trigger 1st value` | `message @floor`, `message 1st value`                                 |
| `trigger name`, `trigger id`          | `sender name`, `sender id`                                            |
| `{trigger id}`                        | `{sender}`, or `{message target}` in a rule that happens at one thing |
| `stop triggering`                     | `stop the message`                                                    |

`convertScript` takes a script of syntax 2 unless `from: 1` says it is older,
and then does both steps. A script with none of the old words is left as it is.

```ts
import { convertScript } from "@splatlabsgames/splat-script/migration";

const oldSource = "when I power on\n  roll forward 1 metre";
const result = convertScript(oldSource, {
  vocabulary: robots.vocabulary,
  reading: { owner: roller },
});
```

Supply the same owner, IDs and shared functions as the host. Where the game's
own words changed with the syntax, give its vocabulary as it was in `previous`
(an older release of it, installed under another name), so that the old script
is read as it was written. `was` in today's vocabulary says which runs of words
are now which: `was: { phrases: [{ was: "alarm is from", now: "message is from" }] }`.
A function whose name the new words took, like one that starts with `parent`,
is not renamed: the result needs review. `current` and
`converted`, when a context is supplied, mean the candidate passed that context's parser without errors or warnings. `verified` also confirms that a changed script has the same execution
tree as its original, apart from source locations and explicit increments.
Without an owner context, `verified` is false and the output is only a candidate. `needs-review` and `invalid` require attention; inspect `notes` and
`strictProblems`. Each note's `target` identifies which source its coordinates
refer to; an omitted target means the original source. Conversion preserves
quoted words and comments. Read every reported change before applying it.

When a script depends on other source, use `prepareMigrationContext(context,
{ shared, own, family })` before calling `convertScript`. Each shared or own
entry has `{ source, owner }`; a family has `{ source, name? }`. It converts
those dependencies first and returns separate old/current scope trees in
`context`, their conversion `results`, and a `ready` flag. Review every related
result and require `ready` before applying the dependent script. Hosts remain
responsible for supplying the real ID directory, owner traits and catalogs.

Saved execution state needs a separate migration. The player exports
`SCRIPT_COMPILER_VERSION`; old states must not resume against a new program's
instruction indexes. `migrateScriptState(state, oldProgram, newProgram)` from
the migration entry preserves variables, waits and frames only when the
captured old program matches and the instruction layouts are equivalent.
A game whose own words have new ids gives its vocabulary's `was` as a fourth
value, so a run that uses one of them still moves over.
It retains the original identity for random choices and message tokens. Active
told functions and commands must match their captured instruction; changed
layouts and unverified embedded instructions require review. The normal player
reports an incompatible save and preserves it without replaying
initializers. Capture the original source, owner, shared/family sources and
program before upgrading; never substitute a fresh state for earned progress.

The command-line tool uses the same converter:

```sh
splat-script-migrate old.splat --context ./migration-context.mjs --out converted.splat
splat-script-migrate old.splat --context ./migration-context.mjs --json
```

`--from 1` says the script is of the first syntax. The context file exports
`{ vocabulary, reading }` as its default export, and may have `previous` too. It is
a local JavaScript module, so use one you trust. Without a context, only core
language words are known. Input defaults to stdin; output defaults to stdout.
`--out` refuses to overwrite a file and writes nothing when review is needed.
Exit status 0 means a validated candidate, 2 means review is required, and 1
means the command failed. `--json` includes both source texts and diagnostics.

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
- Hosts use only what `src/index.ts` and `src/player/index.ts` export.

The tests read two games that are not Splat Labs
(`test/fixtures/robot-vocabulary.ts` and `test/fixtures/arena-vocabulary.ts`),
so a rule that only Splat Labs would pass shows up.

## License

[MIT](./LICENSE)
