# Splat Script for VS Code

Colors for [Splat Script](https://splatscript.com), the game scripting
language that reads like plain English.

Splat Script comes from [Splat Labs](https://splatlabs.games), where kids use
it to tell the characters in their games what to do:

```splatscript
when I see the {Hero} within 5 blocks
  say "Stop right there!"
  chase the {Hero} for 2 seconds
end
```

![A guard's script, colored in VS Code's dark theme](https://raw.githubusercontent.com/splatlabsgames/splat-script/main/packages/vscode/images/example.png)

## What it does

- Colors files that end in `.splatscript`.
- Colors ` ```splatscript ` code blocks in Markdown files.
- Closes `{` and `"` for you, indents as you type, and folds rules.

The colors come from the theme you already use, light or dark.

It reads scripts with Splat Script's own parser, so a word is colored by what
it does on that line, just like in the Splat Labs script editor. It knows every
word of the Splat Labs games.

It works in VS Code on your computer and in the browser at
[vscode.dev](https://vscode.dev). It has no settings, and sends nothing
anywhere.

## Something looks wrong?

Tell us in the
[issues](https://github.com/splatlabsgames/splat-script/issues), with the line
that has the wrong color.

## License

MIT
