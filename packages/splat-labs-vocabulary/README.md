# The Splat Labs vocabulary

The words of the [Splat Labs](https://splatlabs.games) games, for
[Splat Script](https://splatscript.com).

Splat Script is a language any game can host. The language itself knows how a
script is written. A _vocabulary_ tells it what one game's scripts can say:
who can have a script, the words they can use, and what they can ask about.
This package is the vocabulary of the Splat Labs games, the Platformer and
the Adventure: about 280 words, from `chase the {Hero}` to
`my weather = raining`.

Use it to read, check, format and color a Splat Labs script outside the
game: in an editor extension, a linter, or a tool of your own.

> **Early days.** While the version starts with `0.`, any release may change
> the API.

## Install

```bash
npm install @splatlabsgames/splat-script @splatlabsgames/splat-labs-vocabulary
```

## Use

The code blocks in this README run one after another as one program, and the
release check runs them against the package as npm gets it.

```ts
import { createSplatScript } from "@splatlabsgames/splat-script";
import {
  ADVENTURE_VILLAGER,
  PLATFORMER_ENEMY,
  SPLAT_LABS,
  splatLabsOwner,
} from "@splatlabsgames/splat-labs-vocabulary";

const splat = createSplatScript(SPLAT_LABS);

// Whose script it is: an enemy in a Platformer game.
const enemy = splatLabsOwner(PLATFORMER_ENEMY);

const script = `when I see the {Hero}
say "Stop right there!"
chase the {Hero}
wait 2 seconds
jump left 30 blocks
end`;

const read = splat.parse(script, { owner: enemy });

read.problems;
// [{ line: 5, start: 10, end: 19, severity: "warning",
//    code: "amount.a-lot",
//    message: "30 blocks is a lot. I'll use 12 blocks.", … }]

read.rules[0]?.event; // { word: "see_hero", args: {}, line: 1 }
read.rules[0]?.body[3];
// { type: "command", word: "jump_direction",
//   args: { choice: "left", blocks: 12 }, line: 5 }

const tidy = splat.format(script, enemy);
// when I see the {Hero}
//   say "Stop right there!"
//   chase the {Hero}
//
//   wait 2 seconds
//
//   jump left 30 blocks
```

### Owners

Every script belongs to someone, and the words it can say depend on who. A
Splat Labs owner is a game and a kind of character, with a few extras (the
poses its art has, the parts of its boss, the kind of object it is).
`splatLabsOwner` turns one into the owner Splat Script reads a script for.

```ts
const villager = splatLabsOwner(ADVENTURE_VILLAGER);
const greeting = 'when the {Hero} talks to me\n  say "Hello!"\nend';

const forVillager = splat.parse(greeting, { owner: villager }).problems;
// []
const forEnemy = splat.parse(greeting, { owner: enemy }).problems[0]?.message;
// '"when the {Hero} talks to me" is for villagers, not enemies.'

// An owner of your own: a Platformer enemy whose art has a "windup" pose.
const boxer = splatLabsOwner({
  game: "platformer",
  character: "enemy",
  poses: ["windup"],
});
const boxerNotes = splat.parse('when I start\n  my pose = "windup"\nend', {
  owner: boxer,
}).problems; // []
```

The owners that come ready-made: `PLATFORMER_ENEMY`, `PLATFORMER_HERO`,
`PLATFORMER_LEVEL`, `PLATFORMER_GAME`, `ADVENTURE_ENEMY`, `ADVENTURE_VILLAGER`,
`ADVENTURE_HERO`, `ADVENTURE_LEVEL` and `ADVENTURE_GAME`.

### What a script can say

```ts
// The words an owner can say, in the order the game's word list shows them.
const words = splat.wordsFor(villager).map((word) => word.example);
// ['when "alarm"', "when I start", …]
```

`SCRIPT_WORDS` is every word, `SCRIPT_CONDITION_WORDS` what an `if` can ask,
and `SCRIPT_WEAPON_NAMES`, `SCRIPT_ITEM_NAMES` and `SCRIPT_WEATHER_NAMES` the
names a script can use.

What a script can't be checked against here is the game it is in: the IDs
its things have, its pictures and its sounds. Pass what you know of them to
`parse` (see Splat Script's README), and the rest goes unchecked.

## Working on it

The package lives beside `@splatlabsgames/splat-script` in
[one repository](https://github.com/splatlabsgames/splat-script), and is built
and released the same way (see that package's README).

```bash
pnpm --filter @splatlabsgames/splat-labs-vocabulary test
pnpm --filter @splatlabsgames/splat-labs-vocabulary smoke
```

One rule keeps it public, and a test holds it: nothing in `src` imports from
anywhere but `src` and `@splatlabsgames/splat-script`.

The game engine's own names for what a script says (its weapons, items and
weather) are tied to the names here by a test in the engine, so the two
can't drift apart.

## License

[MIT](./LICENSE)
