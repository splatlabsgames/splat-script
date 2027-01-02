# Splat Script for VS Code

Colors, error checks, autocomplete and help for
[Splat Script](https://splatscript.com), the game scripting language that reads
like plain English.

Splat Script comes from [Splat Labs](https://splatlabs.games), where kids use
it to tell the characters in their games what to do:

```splatscript
when I see the {Hero} within 5 blocks
  say "Stop right there!"
  chase the {Hero} for 2 seconds
end
```

![A guard's script, colored in VS Code's dark theme](https://raw.githubusercontent.com/splatlabsgames/splatscript-language/main/packages/vscode/images/example.png)

## What it does

- Colors files that end in `.splatscript`.
- Colors ` ```splatscript ` code blocks in Markdown files.
- Underlines what's wrong as you type, and says how to put it right.
- Offers the words that fit where you are. Press Tab to take one, and Tab again
  to go to the next part to fill in.
- Tells you what a word does, and who can say it, when you point at it.
- Runs and tests a script, with the [`splat` command](#run-and-test).
- Closes `{` and `"` for you, indents as you type, and folds rules.

The colors come from the theme you already use, light or dark.

It reads scripts with Splat Script's own parser, so a word is colored by what
it does on that line, just like in the Splat Labs script editor. It knows every
word of the Splat Labs games, and of the [`splat` command](#whose-words).

It works in VS Code on your computer and in the browser at
[vscode.dev](https://vscode.dev), and sends nothing anywhere. Run and Test need
your computer.

## Run and Test

Install the [`splat` command](https://github.com/splatlabsgames/splatscript#install):

```bash
npm install --global splatscript
```

Then open a script and pick **Run** or **Test** from the button at the top right,
or right-click the script. What it says is shown in the terminal.

- **Run** runs the script. If it is part of a game, it plays the game.
- **Test** runs the script's `when testing` rules.

Tests are in VS Code's **Testing** panel too, once you have opened a script. Each has a
button beside its `when testing`, and a check that isn't true is marked on its line. This
needs `splat` 0.10.0 or newer.

All of these save your scripts first. If `splat` isn't in your `PATH`, say where it is in
the setting `splatScript.splatPath`.

## What it can't know

A file doesn't say whose script it is, or what else is in the game. So:

- A line is only an error when it is one for every kind of script. An enemy's
  word in a villager's script isn't underlined.
- Which properties there are is up to the game. So `my attack damage = 2` isn't an
  error when the words don't have that property. The rest of its line is still
  checked, so `my attack damage = 2 +` is one.
- `import "treasure"` looks for `treasure.splatscript` in the script's folder,
  then in the ones above it, up to the folder you opened.
- A function that is only in the game's own script can't be found, so a step that
  uses it is an error here.
- Scripts in Markdown files get their colors, and nothing more.

## Whose words

Each game adds words of its own to the language. A script in a folder that `splat run`
can play, with a `game.splatscript` or a `levels` folder in it, is read with the words of
the `splat` command. Any other is read with those of the Splat Labs games.

To choose for yourself, as for a script you run without a game around it, set
`splatScript.vocabulary` to `splat` or `splat-labs` in your folder's
`.vscode/settings.json`:

```json
{ "splatScript.vocabulary": "splat" }
```

## Scripts for another game

For a game with
[words of its own](https://github.com/splatlabsgames/splatscript-language/tree/main/packages/language#host-your-own-game),
save its vocabulary as a JSON file:

```js
import { writeFileSync } from "node:fs";
import { vocabularyData } from "@splatscript/language";

writeFileSync("vocabulary.json", JSON.stringify(vocabularyData(MY_GAME)));
```

Then name the file in the same setting:

```json
{ "splatScript.vocabulary": "vocabulary.json" }
```

The file can't hold the vocabulary's `hooks`, which are code. A line that only a
hook can read is an error here. Colors in Markdown stay those of Splat Labs.

## Something looks wrong?

Tell us in the
[issues](https://github.com/splatlabsgames/splatscript-language/issues), with the line
that has the wrong color, or an error it shouldn't have.

## License

MIT
