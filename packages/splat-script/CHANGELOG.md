# Changelog

All notable changes to `@splatlabsgames/splat-script` are listed here. While the
version starts with `0.`, any release may change the API.

## Unreleased

## 0.9.0 (2026-12-30)

- Add words over several lines, between `"""` marks. They are words in quotes wherever those go, and can hold line breaks and plain `"` marks. A `#` in them is no comment and a line that looks like code is words. The line break after the opening mark and the one before the closing mark are left out, and so are the spaces all their lines start with and the spaces at the ends of their lines. Format and the blocks view move their lines together and keep what they say. A text token of them has `long`. `"""` was the error `lex.open-quote` before, so no script that read has it.

- Add `scriptLongQuotes`, `scriptMaskedLines`, `scriptMaskedSource` and `scriptLongQuoteIndents`, for a host that takes a script apart line by line. They say which parts of which lines are such words, and give the lines with those parts hidden. `commentStart` and `scriptQuotedParts` know the marks when they are on one line. A line that is given to them alone, out of words that go over several, has to be a hidden one.

- Add the errors `strict.open-long-quote` and `lex.open-long-quote` for such words that are never closed, on their first line, and `trigger.name-one-line` and `test.name-one-line` for a trigger's or a test's name with a line break in it.

- Add `the timestamp`, which gives this moment as one number: the seconds since the start of 1970 at Greenwich, with thousandths. Add `the minute`, from 0 to 59. A function of a script's own can no longer have a name that starts with `minute` or `timestamp`.

- Add seven built-in functions for dates and times, which work on a timestamp: `date parts`, `make date`, `add time`, `time between`, `format date`, `read date` and `format duration`. They get their values as the functions for words do, with commas, by place or by name: `add time @party, 2, "weeks"`. `format date` takes a pattern of letters, like `"dddd D MMMM YYYY [at] HH:mm"`. A date is read in the game's time zone, as `the hour` is. A function of a script's own can no longer be named exactly as one of them: `make date night` is fine, and `make date` is the error `learn.name-is-builtin`.

- A number a variable keeps now goes from -9000000000 to 9000000000, and no longer from -999999999 to 999999999, so that it can hold a timestamp. So do the ends of a random number. Six decimals are exact up to about 4000000000. Past that the sixth may be one out.

- `builtin.given` is now also the error for one of the language's own functions that take no values, like `the date`, when it starts the name of one that takes them and the values are wrong: `date parts` with nothing after it.

## 0.8.0 (2026-12-29)

- Add thirteen built-in functions for words: `split`, `join`, `slice`, `letter`, `find`, `trim`, `pad left`, `pad right`, `format`, `copies`, `contains`, `starts with` and `ends with`. They get their values as a function of a script's own does, with commas, by place or by name, and with no `with` before them: `split @line, ","` and `split @line = "a,b", @char = ","`. `contains`, `find` and `slice` work on a list too. A function of a script's own can no longer be named exactly as one of them: `find the key` is fine, and `find` is the new error `learn.name-is-builtin`.

- A function that gives back yes or no can be a check on its own: `if contains @answer, "lamp"`. `call.check-needs-is` is gone. A function in a check needs no brackets after `repeat until`, `whether` and `test … if` either, as it already didn't after `if`.

- Words in quotes keep the spaces at their ends where they are a value of one of the new functions, so `join @parts, ", "` puts a comma and a space between the parts. Everywhere else they are left out as before. A text token says what was left out, in `spaces`.

- Add the error `builtin.given` for one of the new functions written with `with`, or with a value too few or too many.

- Warn with `type.check-not-yes-no` when a function that is a check on its own is known to give back a number or words, and with `type.in-words` for `"lamp" is in @answer` when `@answer` holds words. `is in` never looks inside words, and `contains` does.

## 0.7.0 (2026-12-29)

- Add `the names in @prices` and `the values in @prices`, which give a record's names and its values as lists. Only a `@variable` or a path goes after them. A function of a script's own can no longer have a name that starts with `names in` or `values in`.

- Add the error `record.says-names` for `the keys in @prices`. Its suggestion says `the names in @prices`.

- Warn with `type.no-names` and `type.no-values` when the variable is known to hold something else.

## 0.6.0 (2026-12-29)

- Add records, which hold values by name: `@people.Baker.met = yes`. A path of dots reads and changes what is inside one: a name, `@people.Baker`, the name a variable holds, `@people.@who`, a name in quotes, `@doors."Mill door"`, or a place in a list, `@months.2` and `@months.(@n + 1)`. It goes wherever a variable can. In quotes it needs round brackets, `"(@people.@who.hello)"`. `empty record` makes one with nothing in it, `repeat for @name, @value in @prices` goes through one, and `"Bread" is in @prices`, `is empty` and `the number of` work on one too.

- Add the tip `words.path-plain`, for a path in quotes without its brackets: `"@baker.hello"` shows all of `@baker`, and then `.hello`. Its suggestion puts them in.

- Fix `say "(@name)"`, which wrote its brackets and not the value when `scriptToBlocks` had read the same line before.

- Fix a variable for the words of a step that has more after them. `exit @why, 1` asked for quotes, and now says what `@why` holds. It works for a game's own steps too, with a pattern like `say {text}, {value}`.

- Fix `say my health`, which said the words "My health" and not the number. It is so for every property with no quotes around it, in every step that takes words. A game whose step already reads it from the line, in its line hooks, gives the word `readsValue: true`.

- Fix `{Baker} say "I have (@coins + 1)"`: what is in the brackets was left out when another script was told to say it.

- A vocabulary's pattern with the same slot twice, like `say {text}, {text}`, is a mistake that `createSplatScript` names. Before, the second value took the first one's place.

- Warn about a line that tries to change a property as if it were a variable, like `add 2 to my health` or `the {Hero}'s coins = 5`. It changes nothing. `property.set-with` says how to write it when the game has a step for it, and `property.not-set` is for the rest.

- Give the tip `words.function-plain` for a property in brackets in quotes too: `"(my health) left"` shows its brackets.

- Say more in two errors. `{Baker}'s health = 3` is `tell.their-property`, as only the Baker's own script can set it. A line that begins like one of the game's own, `@x = the answer to "Fish?" with bread`, is `remember.like`, with an example of that word.

- Add `remove @people.Baker` and `remove @months.2`, which take out a name or a place.

- A list can hold records.

- Add files: `@dialog = the json of "dialog.json"`, `@story = the text of "story.txt"`, `@riddles = the lines of "riddles.txt"` and `write the json of @dialog to "progress.json"`. They are off unless the game turns on the `files` feature, and then `createScriptPlayer` needs a `files` option, which gives and keeps their text. A rule waits until the game has answered. A setting at the top of a script can read a file too, and the script then starts when the file is there. `scriptFileUses` lists the files a script names.

- A list that came from JSON can hold anything JSON can: many kinds of value at once, yes, no, nothing and other lists. `ScriptListItem` says so, so code that goes through a list should ask what each value is.

- A stage's save has `broken`, the JSON files that couldn't be read, when there are any.

- Add `stage.rest(id)` and `stage.wake(id)`, for a level the player leaves and comes back to. A script that rests stops where it is: its waits and timers stand still, and it hears no triggers and nothing it is told. A stage's save has `resting` and `rested` when any has.

- Add `stage.settled`, which is true when nothing is under way and only a timer, or your game, can start something. In a game that goes by turns it is the player's go then.

- `ScriptValue` has one more kind, `{ record: [["met", true]] }`, and so does `ScriptListItem`: code that takes any object in a list for a thing should ask `isScriptPointer`. A script that uses none of this compiles and plays as it did, and saved games go on.

- `scriptRoles` and the rest that say what each letter is give a @variable in quotes the role it has outside them: `variable` in `"Hi @name"`, and `id` for the `{Guard}'s` of `"{Guard}'s @coins"`. Before, they were `text`. One written `\@name` still is.

- Messages about a variable that stands for a thing write it as the script does, `@door` and not `{door}`.

## 0.5.0 (2026-12-29)

- Add `local @name = …`, a variable that belongs to its function. The functions it calls don't see it, and any other variable with that name is left alone.

- Add `import "treasure"`, which lets a script use the functions of another script, a library. It is off unless the game turns it on: `createSplatScript(VOCABULARY, { features: ["import"] })`. Reading a script then takes `sources`, which gives a library's text by its name, and so does `createScriptPlayer`.

- Add `exit "It broke", 1`, which ends the game from a script, with words to say and a code. It is off unless the game turns on the `exit` feature. Its player then needs an `exit` option, which is given the words and code, and a stage has them in `stage.ended`.

- Add `stage.idle`, which is true when no rule is running and no timer is still to come. A game with no events of its own is over then.

- Mark the log lines a script asked for: `said` is true on what `log` writes, and absent on what the player says about a step.

- Add errors that stop the whole game. A problem with `stops: "game"` means no script may run: an import that can't be found, goes in a circle, isn't written right or is turned off, or an `exit` in a game without it. `splat.stops(source, sources)` finds them before a game starts, and a stage throws `ScriptStopsGameError`, which has the scripts and their problems.

- Add `the words in`, which splits words at their spaces into a list: `@parts = the words in "take lamp"`.

- Raise the limits. A variable holds a number from -999,999,999 to 999,999,999 (was 9,999 either way), words of up to 1000 letters (was 60) and a list of up to 1000 values (was 200), and functions can be 16 deep inside each other (was 4).

- Limit the size of one variable's value to 100,000 letters, written as JSON. A list that is too big is cut to fit when it is put in a variable. Any other change past the limit isn't made. The log says so either way. A game can set `limits.value` lower.

- Fix `give back nothing`, which gave back empty words.

## 0.4.0 (2026-12-28)

- Keep literal game events such as `when the game is over` distinct from value comparison operators.

- Breaking: every normal parser and player entry now requires the canonical grammar and explicit block endings. `parseStrict` is an alias, and legacy reading remains confined to the migration entry.

- Correct the function-placement diagnostic to suggest a current assignment.

- Convert family-count comparisons in challenge tests while verifying their original execution tree.

- Preserve saved random choices and trigger identity during explicit state migration; validate active told continuations before resuming. Convert grouped-call comparisons and preserve unnamed test labels.

- Preserve existing symbolic comparison operators when conversion lacks context or encounters another invalid line.

- Read own-variable types from canonical assignments and keep setting colors and retired-syntax suggestions consistent with the new grammar.

- Version compiled continuations and preserve incompatible saves until explicit migration; verify instruction layouts before upgrading saved frames.

- Use the vocabulary-aware condition reader and player for all checks; remove the separate experimental `parseStrictCondition` parser.

- Add the optional migration entry and `splat-script-migrate` CLI with owner-aware validation, explicit review states, and non-overwriting file output.

- Correct migration of logged checks and text comparisons, preserving game direction predicates and quoted text.
- Align the specification examples and operator reference with canonical bindings and comparisons.

## 0.3.1 (2026-12-27)

- Added `SCRIPT_SYNTAX_VERSION` and `SplatScript.syntaxVersion` so saved
  content and compiler caches can carry a grammar-generation boundary.
- Added `parseStrict` and `strictSyntaxProblems` as an explicit strict-runtime
  boundary; retired phrase spellings are rejected before the legacy reader runs.
- The reader now accepts canonical symbolic assignment and comparison forms
  (`=`, `==`, `!=`, `<=`, and `>=`) alongside the migration converter.
- Added the strict condition parser used by syntax migration work. It keeps
  comparison operators symbolic (`==`, `!=`, `<`, `<=`, `>`, `>=`), parses
  `not`/`and`/`or` with fixed precedence, and reports source spans for invalid
  conditions.
- Added `convertScript`, a deterministic first migration pass for comparison
  aliases, simple variable assignments and labeled block endings. Ambiguous
  predicates remain marked for review instead of being guessed.

## 0.3.0 (2026-12-27)

- **A player.** `@splatlabsgames/splat-script/player` runs scripts, for any
  game: `createScriptPlayer(splat, { … })` takes what the game's own steps,
  events, checks and properties do, and does the rest. It is the player the
  Splat Labs games run on.
- A word can say `secret: true` beside `own: true`: its `{variable}` is the
  script's own, and no other script can read or change it.
- `defineVocabulary` says so when a step's pattern ends in `for {seconds}`, which
  could never be matched: the language reads that itself (`forIsSeconds`).
- The specification said a trigger's values can be read in a function the rule
  calls. They can't: hand them to the function.

## 0.2.2 (2026-12-27)

- The language now has a written
  [specification](https://github.com/splatlabsgames/splat-script/blob/main/packages/splat-script/spec/README.md).
  It is in the repository, not in the package.
- A function in brackets in quotes, `"It is (double with 2)"`, now gets a tip,
  `words.function-plain`. Only brackets that start with a `@variable` or an `{ID}`
  are code there, so it shows just as it's written, and nothing said so.
- The help for `when "alarm"` named `trigger who`, which doesn't exist. It is
  `trigger name`.
- The help for `stop triggering` said it skips the rest of its own rule. It
  doesn't: it keeps the trigger from the scripts that haven't heard it yet, and
  now says so.

## 0.2.1 (2026-12-27)

- Published by GitHub Actions from now on, with a signed record of the code it
  was built from.

## 0.2.0 (2026-12-26)

Splat Script reads scripts, for any game. Everything that reads a script
without running it moved out of the Splat Labs game engine: the lexer, the
reader and its checks, the formatter, the colors and the blocks.

- **Vocabularies.** A game says what its scripts can say with
  `defineVocabulary`: its owners, words, slots, entities, properties, checks
  and messages, as plain data, plus `hooks` for the few rules data can't say.
  `createSplatScript(vocabulary)` makes the language for that game. Two games
  can be read side by side: nothing is kept outside the instance.
- **Reading.** `splat.parse(source, { owner, … })` gives a script's rules and
  steps and every problem with it. It never throws.
- **Messages with codes.** Every problem has a `code` that never changes and
  the `data` its words were made from. A vocabulary's `messages` can give any
  code other words, or another language.
- **Editor tools.** `splat.format`, `splat.roles` (colors), `splat.blocks`,
  and the functions that change a script block by block (`moveBlock`,
  `addWords`, `withSlot` and the rest).
- **Data only.** `vocabularyData` gives a vocabulary without its hooks, as
  JSON. An instance made from it formats and colors the same.
- The language's own words (`@count is 0`, `when "alarm"`, `trigger`, `wait`,
  `log`, lists and functions) need no vocabulary: `SCRIPT_CORE_WORDS`.
- Values, types and the built-in functions (`scriptValueType`,
  `SCRIPT_BUILTINS`, `scriptTypeFits` and the rest).

## 0.1.0 (not published)

The first pieces of Splat Script, moved out of the Splat Labs game engine:

- Token types: `ScriptToken`, `ScriptRawToken`, `ScriptSymbolToken`,
  `FunctionArg`, `ScriptLexProblem`.
- Math: `foldScriptMath` reads the sums in a line's tokens, and
  `scriptMathValue` works one out.
- Timing: `readTimingFunction` and `scriptTimingValue`, for timings written the
  way CSS writes them (`ease-in`, `cubic-bezier(…)`, `linear(…)`, `steps(…)`).
