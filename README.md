# Splat Script

Splat Script is a scripting language for games that reads like plain English:

```splatscript
when I start
  patrol

  attack
end

when I see the {Hero}
  say "Stop right there!"
  chase the {Hero}
end
```

It was made for [Splat Labs](https://splatlabs.games), where kids use it to
tell the characters in their games what to do. The language itself doesn't
belong to one game: any game can bring its own words and host it.

Learn the language at [splatscript.com](https://splatscript.com). The
[specification](./packages/language/spec/README.md) says exactly how a script is
read and what it does when it runs.

## Packages

| Package                                                                  | What it is                                                                                                                                                                            |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@splatscript/language`](./packages/language)                           | The language: a parser that explains every problem in plain words, a formatter, colors for an editor, scripts as blocks, and the player that runs scripts in a game. No dependencies. |
| [`@splatscript/splat-labs-vocabulary`](./packages/splat-labs-vocabulary) | The words of the Splat Labs games. Use it to read Splat Labs scripts, or as a full-size example of a vocabulary.                                                                      |
| [`@splatscript/highlight`](./packages/highlight)                         | Colors for scripts on web pages, with highlight.js or Shiki.                                                                                                                          |

For an editor, there is a [VS Code extension](./packages/vscode) that colors
`.splatscript` files.

## Try it

```bash
npm install @splatscript/language @splatscript/splat-labs-vocabulary
```

```ts
import { createSplatScript } from "@splatscript/language";
import {
  PLATFORMER_ENEMY,
  SPLAT_LABS,
  splatLabsOwner,
} from "@splatscript/splat-labs-vocabulary";

const splat = createSplatScript(SPLAT_LABS);
const script = splat.parse("when I see the {Hero}\n  chase the {Hero}", {
  owner: splatLabsOwner(PLATFORMER_ENEMY),
});

script.problems; // []
script.rules.length; // 1
```

To host Splat Script in your own game, start with the
[quick start](./packages/language/README.md#quick-start), then
[run scripts in your game](./packages/language/README.md#run-scripts-in-your-game).
[`examples`](./examples) has more scripts, and [a whole small
game](./examples/castle) that plays in a terminal.

## Where it is now

These packages **read** scripts and **run** them. The Splat Labs games run on this
same player. What the Splat Labs words themselves do (`patrol`, `chase`) is part of
those games, and isn't here: your game says what its own words do. While versions
start with `0.`, any release may change the API, and the
[specification](./packages/language/spec/README.md) is a draft.

## Contributing

Bug reports and ideas are welcome in
[issues](https://github.com/splatlabsgames/splatscript-language/issues). See
[CONTRIBUTING.md](./CONTRIBUTING.md) to work on the code.

## License

[MIT](./LICENSE)
