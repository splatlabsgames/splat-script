# Changelog

## Unreleased

## 0.15.1 (2027-01-02)

- Nothing in the package changed. This is the first version published from GitHub since the repository was renamed `splatscript-language`.

## 0.15.0 (2027-01-02)

- **The package has a new name: `@splatscript/highlight`.** It was `@splatlabsgames/splat-script-highlight`, which gets no more versions. Install the new name and change the imports to it. It uses `@splatscript/language`, the language's new name.

## 0.14.0 (2027-01-01)

- Color Splat Script's new words: `broadcast "alarm"`, `stop the message`, `do when I start` and `parent when I start` (the rule's first line as a rule's), `parent cheer`, `do @spy`, `message @count`, `message 1st value` and `sender name`. The old words with "trigger" are no longer colored.

## 0.13.0 (2026-12-31)

- Color a spy on a function, which Splat Script now has: in `@spy = spy on sum up`, the function's name is colored as a function, as `spy on` is.

## 0.12.0 (2026-12-31)

- Color a spy, which Splat Script now has for a script's tests: in `@spy = spy on when I start`, `spy on` is colored as a function and the rule's first word as a rule's.

## 0.11.0 (2026-12-31)

- Color `dump` as `log` is colored.

## 0.10.0 (2026-12-31)

- Uses `@splatlabsgames/splat-script` 0.12.0, in which `local` goes in a rule. It is colored as it was.

## 0.9.0 (2026-12-31)

- Color the rules for testing a script: `when testing`, with its name in quotes, `before test`, `after test`, `before testing` and `after testing`. `before` starts a rule, as `when`, `every` and `after` do.

## 0.8.0 (2026-12-30)

- Color a list in square brackets and a record in two curly brackets: `["Larry", "Moe"]` and `{{ name: "Alice", age: 23 }}`. What they hold has its own colors, a record's names are colored as properties, and both go on over lines until they close. `{{ }}` is no longer taken for a thing's ID.
- Color the window's words for a game that has a window: `my title`, `{Window} width = 640`, `when I resize`, `show` and the rest. `highlightjsLanguage` and `shikiLanguage` take them from a vocabulary whose `window` says whose script the window's is. The ready-made languages are for Splat Labs, which has no window, and are as they were.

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
- Give variables a color in themes that left them plain, such as Shiki's GitHub ones. They ask a TextMate theme for `variable.parameter` first, and then for `variable.other.readwrite`.

## 0.3.0 (2026-12-29)

- Color what is new in Splat Script 0.5.0: `import "treasure"`, `local @name = …`, `exit "Bye", 1` and `the words in`.

## 0.2.0 (2026-12-28)

- Color symbolic comparison and binding operators consistently, use bare block endings, and remove retired phrase and multiline-setting grammar rules.

## 0.1.3 (2026-12-27)

- Highlight canonical `=` assignment and symbolic comparison operators in
  both generated grammars.

## 0.1.2 (2026-12-27)

- Uses `@splatlabsgames/splat-script` 0.3.0, so a project with both gets one copy.

## 0.1.1 (2026-12-27)

- The README shows what a colored script looks like.

## 0.1.0 (2026-12-27)

- The first version: Splat Script for highlight.js and for Shiki, with the
  words of the Splat Labs games or of your own.
