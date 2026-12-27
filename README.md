# Splat Script

Splat Script is a scripting language for games that reads like plain English:

```splatscript
when I start
  patrol

  attack

when I see the {Hero}
  say "Stop right there!"
  chase the {Hero}
```

It was made for [Splat Labs](https://splatlabs.games), where kids use it to
tell the characters in their games what to do. The language itself doesn't
belong to one game: any game can bring its own words and host it.

Learn the language at [splatscript.com](https://splatscript.com). The
[specification](./packages/splat-script/spec/README.md) says exactly how a script is
read and what it does when it runs.

## Packages

| Package                                                                       | What it is                                                                                                                                    |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@splatlabsgames/splat-script`](./packages/splat-script)                     | The language: a parser that explains every problem in plain words, a formatter, colors for an editor, and scripts as blocks. No dependencies. |
| [`@splatlabsgames/splat-labs-vocabulary`](./packages/splat-labs-vocabulary)   | The words of the Splat Labs games. Use it to read Splat Labs scripts, or as a full-size example of a vocabulary.                              |
| [`@splatlabsgames/splat-script-highlight`](./packages/splat-script-highlight) | Colors for scripts on web pages, with highlight.js or Shiki.                                                                                  |

For an editor, there is a [VS Code extension](./packages/vscode) that colors
`.splatscript` files.

## Try it

```bash
npm install @splatlabsgames/splat-script @splatlabsgames/splat-labs-vocabulary
```

```ts
import { createSplatScript } from "@splatlabsgames/splat-script";
import {
  PLATFORMER_ENEMY,
  SPLAT_LABS,
  splatLabsOwner,
} from "@splatlabsgames/splat-labs-vocabulary";

const splat = createSplatScript(SPLAT_LABS);
const script = splat.parse("when I see the {Hero}\n  chase the {Hero}", {
  owner: splatLabsOwner(PLATFORMER_ENEMY),
});

script.problems; // []
script.rules.length; // 1
```

To host Splat Script in your own game, start with the
[quick start](./packages/splat-script/README.md#quick-start). There are more
scripts in [`examples`](./examples).

## Where it is now

These packages **read** scripts. **Running** them is still part of the Splat
Labs game engine, and moves here next. The
[specification](./packages/splat-script/spec/README.md) covers both, so you could
write a player of your own today. While versions start with `0.`, any release may
change the API, and the specification is a draft.

## Contributing

Bug reports and ideas are welcome in
[issues](https://github.com/splatlabsgames/splat-script/issues). See
[CONTRIBUTING.md](./CONTRIBUTING.md) to work on the code.

## License

[MIT](./LICENSE)
