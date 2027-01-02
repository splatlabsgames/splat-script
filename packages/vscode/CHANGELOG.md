# Changelog

All notable changes to the Splat Script extension for VS Code are listed here.

## Unreleased

## 0.15.0 (2027-01-02)

- **The extension has a new id: `splatlabsgames.splatscript`.** It was `splatlabsgames.splat-script`, which gets no more versions. Install this one and remove the old one.

## 0.14.1 (2027-01-01)

- Read a script with its family's, in a game for the `splat` command. `my family = {goblins}` finds `families/goblins.splatscript`, so a spy on one of the family's rules, or a step that uses one of its functions, is no longer an error.
- Say what is wrong with a line in a `window.splatscript`, like `my state = "sideways"`. It said that the line was for the window's script, which it was in.

## 0.14.0 (2027-01-01)

- Read and color Splat Script's new words, where "trigger" is gone: `broadcast "alarm"`, `do when I start`, `parent`, `message @count`, `sender name`, `{sender}`, `{message target}`, `{Family}`, `{Siblings}` and `stop the message`. A script in the old words shows errors until it is changed.
- In a script for the `splat` command, `parent`, `{Family}` and `{Siblings}` are errors where nothing can be in a family: the game's script, the hero's, a level's, and a script that is run alone.

## 0.13.1 (2026-12-31)

- Don't show an error for a property the extension doesn't know, like `my attack damage = 2` or `{Hero}'s mood`. Which there are is up to the game. The rest of the line is still checked.
- Read the scripts of a game for the `splat` command with that command's own words, like `terminal clear`. They were read with those of Splat Labs, and had errors they shouldn't. A game is a folder with a `game.splatscript` or a `levels` folder in it. For a script by itself, set `splatScript.vocabulary` to `splat`.

## 0.13.0 (2026-12-31)

- Show what is wrong with a script as it is written, in Splat Script's own words. A file doesn't say whose script it is, so a line is an error only when it is one for every kind of script. An `import` is read from the script's folder, or one above it.
- Offer the words that fit where the cursor is: rules, steps, settings, checks, functions, the script's own `@variables` and names in braces. Tab takes one. Enter always starts a new line, which `editor.acceptSuggestionOnEnter` changes.
- Show what a word, a check or a function does when it is pointed at, and whose scripts can say it.
- Add the `splatScript.vocabulary` setting: a JSON file with the words of another game, for its scripts to be colored and checked by.
- Run and test a script with the `splat` command: from the button at the top right, the right-click menus or the command palette. Running a game's script plays the game. The new setting `splatScript.splatPath` says where `splat` is, if it isn't in your `PATH`.
- Scripts' tests are in the Testing panel, with a button beside each `when testing`. A check that isn't true is marked on its line. It needs `splat` 0.10.0 or newer.

## 0.12.0 (2026-12-31)

- Know a spy on a function and a spy's answers and values, which Splat Script now has: `@spy = spy on double`, `@spy.answers = ["yes"]` and `trigger @spy with 4`. They are read without errors in a rule for testing, and colored.

## 0.11.0 (2026-12-31)

- Know a spy, which Splat Script now has for a script's tests: `@spy = spy on when I start`, and `trigger @spy` to start the rule. It is read without errors in a rule for testing, and colored.

## 0.10.0 (2026-12-31)

- Know `dump`, which Splat Script now has. It is colored as `log` is.

## 0.9.0 (2026-12-31)

- Know the rules for testing a script, which Splat Script now has: `when testing`, with its name in quotes, `before test`, `after test`, `before testing` and `after testing`. They are colored as rules, and the line under one is indented.

## 0.8.0 (2026-12-30)

- Color a list in square brackets and a record in two curly brackets, `["Larry", "Moe"]` and `{{ name: "Alice", age: 23 }}`, also over several lines. Square brackets close themselves and are matched as a pair.
- The parser inside knows the `window` feature, for games that have a window. Splat Labs has none, so its scripts read and are colored as before.

## 0.7.0 (2026-12-30)

- Color the date and time functions: `the timestamp`, `the minute`, `date parts`, `make date`, `add time`, `time between`, `format date`, `read date` and `format duration`. Color `{Game} timestamp` in the Splat Labs words.

- Color words between `"""` marks as words in quotes, over all the lines they go on over. A `#` in them is no comment, and a `@variable` in them has its color.

## 0.6.0 (2026-12-29)

- Color the functions for words: `split`, `join`, `slice`, `letter`, `find`, `trim`, `pad left`, `pad right`, `format`, `copies`, `contains`, `starts with` and `ends with`.

## 0.5.0 (2026-12-29)

- Color `the names in @prices` and `the values in @prices`.

## 0.4.0 (2026-12-29)

- Color records: `@people.@who.met`, `@doors."Mill door".open` and `remove @people.Baker`.
- Color files: `the json of "dialog.json"`, `the text of`, `the lines of` and `write the json of @dialog to "dialog.json"`.
- Color a `@variable` inside quotes as it is outside them, as in `"Hi @name"` and `"(@baker.hello)"`. One written `\@name` stays the color of the words.
- Give variables a color in themes that left them plain, such as GitHub Dark.

## 0.3.0 (2026-12-29)

- Color what is new in Splat Script 0.5.0: `import "treasure"`, `local @name = …`, `exit "Bye", 1` and `the words in`.

## 0.2.0 (2026-12-28)

- Color symbolic comparison and binding operators consistently, use bare block endings, and remove retired phrase and multiline-setting grammar rules.

- Color canonical `=` assignments and `==`, `!=`, `<`, `<=`, `>` and `>=`
  comparisons in `.splatscript` files and Markdown code blocks.
- Scripts in Markdown are colored closer to how Splat Script reads them: a line
  that carries on after a comma, settings like "my launch speed is", built-in
  functions, and negative numbers.

## 0.1.0 (2026-12-27)

- Colors `.splatscript` files, and `splatscript` code blocks in Markdown.
- Closes braces and quotes, indents, and folds rules.
