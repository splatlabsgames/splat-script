# Changelog

All notable changes to `@splatscript/language` are listed here. While the
version starts with `0.`, any release may change the API.

## Unreleased

## 0.17.1 (2027-01-02)

- Nothing in the package changed. This is the first version published from GitHub since the repository was renamed `splatscript-language`.

## 0.17.0 (2027-01-02)

- **The package has a new name: `@splatscript/language`.** It was `@splatlabsgames/splat-script`, which gets no more versions. Install the new name and change the imports to it. Everything it exports is the same, and so are its `./migration`, `./player` and `./spec` paths.

## 0.16.1 (2027-01-01)

- **A thing a window shows says what it looks like and where it is.** A game's vocabulary says whose scripts are such things, with `placed` beside the window's `owner`. Those scripts have four new lines, each a setting at the top or a step in a rule: `my picture = "goblin"`, `my column = 4`, `my row = 3` and `my direction = "left"`. Each reads back as a property, `my column` or `{Baker}'s column`. A picture is always written out, so a game knows every one before it starts. New errors: `window.no-direction` and `window.no-picture`, and `window.written-out` for a picture with a variable in it. See [chapter 13](spec/13-windows.md#things-in-the-window).
- New for a game: `scriptWindowPlaced(parsed)` gives what the top of a script writes out, and `scriptWindowPictures(parsed)` every picture it names anywhere. `SCRIPT_WINDOW_DIRECTIONS`, `SCRIPT_WINDOW_PLACED`, `SCRIPT_WINDOW_PICTURE_LETTERS`, `scriptWindowDirection` and `scriptWindowPicture` are what they are checked with. The player's `window` option has `placed`, with `read` and `set`: a player for a game with placed things is refused without it.
- The tips about a `when "alarm"` that nothing starts read right again: "No script broadcasts "alarm" yet, so this never happens."

## 0.16.0 (2027-01-01)

- **The word "trigger" is gone from the language.** The syntax number, `SCRIPT_SYNTAX_VERSION`, is 3, and a script written in the old words no longer reads. The converter changes one: see below. What each old word is now:

  | Was                                                            | Now                                                                |
  | -------------------------------------------------------------- | ------------------------------------------------------------------ |
  | `trigger "alarm"`                                              | `broadcast "alarm"`, with `with …` and `and go` as before          |
  | `trigger my family`                                            | `parent`                                                           |
  | `trigger @spy`                                                 | `do @spy`                                                          |
  | `trigger @floor`, `trigger 1st value`, a game's `trigger crop` | `message @floor`, `message 1st value`, `message crop`              |
  | `trigger name`, `trigger id`                                   | `sender name`, `sender id`                                         |
  | `{trigger id}`                                                 | `{sender}`, or `{message target}` for the thing a rule happened at |
  | `stop triggering`                                              | `stop the message`                                                 |

- **Every rule has a sender and a message,** not only a `when` with a name. `sender name`, `sender id` and `{sender}` read in any rule. A rule the game starts by itself is sent by the game: the player's new option `starter(turn)` says who that is, and without it the name and id are "The game". Where it has no `ref`, `{sender}` is nothing.

- **`do` starts one of a script's own rules, by its first line:** `do when I start`, `do every 3 seconds`, `do when @coins >= 3`. The line names the rule and nothing in it is worked out. The rule runs there and then, as a function does, and the line waits for it. Values after `with` are its message, and its sender is the script's own thing. New errors: `do.no-rule`, `do.and-go`, `do.rule-test` and `do.needs-rule`. Any other line that starts with `do` is read as before, so `do a flip` calls a function of that name.

- **`parent` reaches a family's script.** Alone, it runs the family's rule for the event its line is in, as `trigger my family` did. `parent when I start` starts another of the family's rules, and `parent cheer` calls the family's function, also when the member has its own. New errors: `family.whole-line` and `parent.not-a-function`.

- **`{Family}` and `{Siblings}`,** read for the thing whose script is running, as `{me}` is. `{Siblings}` is the list of the others in its family, and goes wherever a family's ID goes. `{Family}` only goes after `is in`. New errors: `family.use-parent`, `family.not-a-list` and `family.not-a-value`.

- **`{message target}`** is the one thing a rule happened at, where several things share a script. A word of a vocabulary says so with `target: true`, and the game gives the thing when it starts the rule: `turn.fire("when_knocked", () => ({ at }))`. New errors: `message.target-outside` and `message.target-needs-braces`.

- No thing can have the ID `sender`, `message target`, `family` or `siblings` (`id.family-taken`), no function's name can start with `broadcast` or `parent`, or be `do` alone or `do` and a word a rule starts with, and `defineVocabulary` refuses a game's word that starts with `broadcast` or `parent`. `SCRIPT_TAKEN_IDS` has the four IDs.

- In quotes, `\message` and `\sender` keep those words plain in front of what would make them a message's value, as `\shared` does: `"The secret \message @code"`.

- **The problem codes that said "trigger" have new names:** `trigger.needs-name`, `.name-one-line`, `.values-named`, `.values-after-with`, `.no-when` and `.no-when-meant` start with `broadcast.`; `when.no-trigger` is `when.no-broadcast`; `trigger.read-only`, `.brought-only`, `.brought-only-like`, `.value-not-sent` and `-meant` are `message.read-only`, `.brought-only`, `.brought-only-like`, `.not-sent` and `.not-sent-meant`; `trigger.value-outside-heard` is `message.in-function`; `trigger.id-outside-heard` is `sender.in-function`; `stop-triggering.outside-heard` is `stop-message.outside-heard`; and `spy.trigger-alone` is `spy.do-alone`.

- **The names in the code changed with the words.** A vocabulary's `triggerValues` is `messageValues`, the core words `trigger` and `stop_triggering` are `broadcast` and `stop_message`, what a script is read against has `messages` where it had `triggers`, and every exported name with "trigger" in it has "message", "broadcast" or "sender" there. `SCRIPT_COMPILER_VERSION` is 3. With it, the same seed gives a script other chances than it had.

- **The converter has a second step,** for the words above: `convertScript` takes a script of syntax 2, and `from: 1` says a script is of the first syntax, which then gets both steps. A script with none of the old words is left alone. `previous` in its context is the game's vocabulary as syntax 2 had it, and a vocabulary's new `was` says which runs of the game's own words are now which. `migrateScriptState` takes a state saved by compiler version 2. `splat-script-migrate` has `--from`.
- `{Siblings}` and `is in {Siblings}` find the script's own thing by the ref its game gives for "me" (`things.named`), so a game with refs of its own leaves the right one out.
- `migrationExecutionMatches` comes from `@splatlabsgames/splat-script/migration`: it says whether two trees run alike, with lines and the like left out.
- `migrateScriptState` takes a fourth value, the game's `was`, so a saved run moves over a word whose id the game renamed. Without it such a run was refused. Words in quotes that said `trigger id` now line up with `sender id`.
- The converter keeps a capital letter when it checks a line's words that are said with no quotes, so `say trigger @words` is confirmed and not left for review.

- A spy's rule takes values whatever starts it, as `do` gives them, and its sender is the script's own thing. Only a function can now have the `error` `"Wrong values"`.

- `{me}` in braces is the script's own thing when it runs, as the reader has it: `if {me} is in {Guards}` was never true.

- A message's value in math beside another variable no longer stops the reader: `@n = @n + message 1st value` gave `script.unreadable`.

- The specification's examples can have a family: `# The {Guards} family's script`, and `# {Captain}'s script, in the {Guards} family`. `specScripts` gives the families' scripts in `families`, and each member's `family`. A game that plays the examples gives each member its family's script.

## 0.15.0 (2026-12-31)

- A spy answers the questions that its run asks the player. The test sets the spy's `answers`, a list, and each question takes the first one, which leaves the list: `@spy.answers = ["Sean"]`. The spy's `asked` has the words of each question. With no answer left the run is stopped and the spy's `error` is `"No answer"`, and an answer the game won't take stops it with `"Wrong answer"`. A question outside a spy's run is the game's to ask, as before.

- A game says which of its steps ask: a step that lasts until the game says so can have `asks`, with `question(turn, args)` for the question's words, or undefined when it has nothing to ask this time, and `answer(turn, args, answer)`, which does what the player's answer would do and says whether it will do. In a spy's run the player calls those in place of starting the step. A step without `asks` runs as before.

- A spy can be on a function: `@spy = spy on double`, by the function's name alone. Such a spy holds the name in `learned` in place of `rule`, and what the function's `give back` gave in `gave`. The function is one the script can call. The new errors are `spy.no-function` and `spy.function-values`, for values on that line, and a line that was read has the name in `learned`. When `learned` names no function, the spy's `error` is `"No such function"`.

- `trigger @spy` takes values after `with`, in order or by name: `trigger @spy with 4`, `trigger @spy with @count = 4`. A function gets them as a call gives them. A `when "alarm"` gets them as what a trigger brought, where it got nothing before. Values that a function doesn't take, or values for a rule that no trigger starts, start nothing: the spy's `error` is `"Wrong values"`. `spy.trigger-alone` is now only for `and go` and for what can't be read after the variable, and its message and that of `spy.needs-rule` changed.

- A program has the functions its lines can call in `learned`, by name, and a run that a spy started for a function has the rule `SCRIPT_SPIED_RULE`. The specification has it all in chapter 6, under Spies.

## 0.14.0 (2026-12-31)

- A test can start one of the script's other rules, with a spy on it. `@spy = spy on when I start` makes the spy, a record that names the rule by its first line, and `trigger @spy` starts the rule and waits until it is over. Both go only in the five rules for testing. The new word is `set_spy`, a line that was read has the rule's key in `spies`, and a trigger that starts a spy has the variable in `spy`. The errors are `spy.outside-test`, `spy.needs-rule`, `spy.no-rule`, `spy.test-rule` and `spy.trigger-alone`.

- A spy holds `rule`, `timeout`, `happy`, `error` and `tests`. After `trigger @spy`, `happy` says whether the rule came to its end, `error` says why it didn't (`"Timed out"`, `"Stopped"` or `"No such rule"`), and `tests` has a record for each `test if` line the rule came to, with `happy`, `words` and `line`. A rule that is still going after `timeout` seconds of the game's time is stopped: 10, until the test sets it. The specification has it all in chapter 6, under Spies.

- A rule that is spied on runs for real, and is not one of the five rules, so it doesn't see what they made `local`. In a script that runs one rule at a time the test is paused while it runs, as for a trigger. Side by side it runs beside the test. The player keeps what a waiting rule waits for in the script's state, under `spying`, and exports `SCRIPT_SPY_SECONDS` and `SCRIPT_SPY_ERRORS`.

- A word can say that it puts a record in its variable: `variableType` can be `"record"`.

## 0.13.0 (2026-12-31)

- Add `dump`, a step that writes what a value holds the way a script writes it: words in their quotes, words with a line break between `"""` marks, a list in square brackets and a record in two curly brackets. One that takes more than 60 letters has a value to a line, as Format lays it out. It takes any value, `dump @room.exits` or `dump @name then upper case`, and writes to the script's log, as `log` does. Its word is `dump`. A function's name can no longer start with `dump`.

- Add `scriptValueDumped`, which gives that text for a value. `scriptRoles` colors `dump` as it colors `log`.

## 0.12.0 (2026-12-31)

- `local` goes in a rule as it does in a function: `local @count = 0` makes `@count` the rule's own, from that line until the rule ends. A function the rule calls doesn't see it, and nor does another rule. It was the error `local.outside-function` there, which is now only for a `local` outside any rule or function. A rule that was read has its `locals`, as a function has.

- In the five rules for testing, a variable that one of them makes `local` is all five's, and stays from one to the next: `before test` can make what `when testing` reads and `after test` takes away. No other rule and no function sees it. The player keeps them in the script's state, under `tests`.

- The message of `local.taken` says whether the variable belongs to the function or to the rule already, with a new part `where`.

## 0.11.0 (2026-12-31)

- A script can test itself. Add `when testing`, a rule that is a test, with its `test if` lines as what it checks. A game never starts it: it starts only when a tool tests the script. With a name in quotes, `when testing "a meal heals"`, it is one test of several, as rules with different names are different rules. Its word is `testing`.

- Add the four rules around a script's tests: `before testing` and `after testing`, once before its first test and after its last, and `before test` and `after test`, around each one. Their words are `before_testing`, `after_testing`, `before_test` and `after_test`. Like a test, they start only when a script is tested. The specification says in what order, in chapter 6. `SCRIPT_TEST_RULES` has the ids of all five.

- `before` starts a rule, as `when`, `every` and `after` do. A line that begins with it and is neither `before test` nor `before testing` is an error, so a function's name can no longer begin with `before`.

- A library may have tests and the rules around them. They don't get the `import.only-functions` warning.

## 0.10.0 (2026-12-30)

- Add a list written in square brackets: `["Larry", "Moe"]`, `["up"]`, `[]`. It is a value, so it goes after `=` and `give back`, as a function's value, after `add … to`, as a side of `==`, and inside a list or a record. A list in a list stays a list, `[[1, 0], [0, 1]]`, and is shown in words with its brackets. A comma may follow the last value. `@list[2]` is the error `list.place-dot`: a place is written `@list.2`.

- Add a record written in two curly brackets: `{{ name: "Alice", age: 23, met: no }}`. A name is one plain word or words in quotes, and a value is any value but a thing. `{{}}` is a record with nothing in it. The errors are `record.needs-name`, `record.name-twice`, and `record.no-things` for a thing's ID. One curly bracket is still an ID, and `{ name: "Alice" }` gets the tip `record.two-braces`.

- A list or a record goes over several lines, from its opening bracket to its closing one, and a comment can end a line inside it. One that is never closed is the error `strict.open-written` (`lex.open-written`). In a line that starts with `if`, `else` or `repeat` it closes on its line, `strict.written-one-line`, and it can't be in a `when` line: `written.not-here`. More than 10 inside each other is `written.too-deep`.

- In a list or a record, a value that is missing is the error `written.needs-value`, two with no comma between them are `written.one-value`, and `true`, `false` and `null` are `written.yes-no`, with `yes`, `no` or `nothing` to put there.

- A list can hold yes and no. `[yes, no]` is a list, and `add yes to @flags` adds to one. `list.no-yes-no` and `type.list-no-yes-no` are gone. A list still holds one kind of value, and `nothing` still can't be added to one.

- At the top of a script a list or a record holds only what is written out: numbers, words, yes, no, nothing, and lists and records of those.

- The list with bare commas, `@v = "Larry", "Moe"`, reads and runs exactly as it did, with its own rules: two values or more, and a list in it adds its values. It is no longer in the specification, and the messages that showed one now show square brackets.

- Format lays lists and records out. One written on a line stays on it, with a space after each comma and colon. One written over several lines, or too long for its line, gets a value on each line, a comma after the last, and its closing bracket under the line it opens on. Format changes no words, so a list with bare commas stays one.

- `scriptRoles` colors a record's names as `property`, and each value as it is colored outside one.

- A token can be `written`: a list or a record, with its `parts`. `scriptLongQuotes` and `scriptMaskedLines` now hide lists and records as they hide words over several lines, with `SCRIPT_WRITTEN_MARK` where one opens, and a part has a `value` that says what was written. A host that takes a script apart line by line and already uses them keeps a record's lines together without a change.

- When a variable brings a thing into a record that is written out, its name holds nothing, and the script's log says so.

- The specification says that a JSON file's `true`, `false` and `null` are `yes`, `no` and `nothing` once it is read, so a script never checks against `true`.

- Add a fourth feature, `window`, for a game that has a window. With it on, and a `window` in the vocabulary that says whose script is the window's, the language has the window's words, the same in every game. The window's own script sets its layout at the top (`my columns`, `my rows`, `my tile size`, `my perspective`) and its settings anywhere: `my title`, `my icon`, `my background`, `my width`, `my height`, `my x`, `my y` and `my state`. Any other script sets them by name, `{Window} title = "Bakery"`, and every script can read them: `my width`, `{Window}'s width`. Chapter 13 of the specification is new, and says it all.

- Add five rules to the window's script: `when I open`, `when I close`, `when I minimize`, `when I maximize` and `when I resize`. A game starts them with `turn.fire` and `SCRIPT_WINDOW_EVENTS`. The window's rules run side by side.

- Add `window` to the player's options, for a game with the feature on: `is`, `read` and `set`, and `show` if it has a use for it. What a script gives a setting is checked before the game gets it. `scriptWindowOpening` gives what the top of the window's script says the window is as it opens. `scriptWindowColor`, `scriptWindowState`, `scriptWindowTitle` and `isScriptWindowIcon` are the checks, and `scriptWindowWords` the words.

- Add the errors `window.no-color`, `window.no-state`, `window.icon-png` and `window.no-perspective` for what a setting can't be, and `window.written-out` and `window.at-top` for a layout that a game can't read before it starts. A script that sets something of the `{Window}` in a game with the feature off has `feature.off`, which stops the game.

- With the feature on, `splat.vocabulary` of a game with a window has the window's words, its `{Window}` and its properties in it too. A game's own words, slots, properties, entities and kinds of thing can't have the names those have: `createSplatScript` says which is there twice.

- Add `@splatlabsgames/splat-script/spec`, for a game that checks its own player against the specification: `SPEC_FOLDER`, `specPages`, `specScripts` and `RUNNING_RULES`. It reads the pages from the disk, so it is for tests in Node. The package now has the specification's pages in it, in `spec/`.

- `@splatlabsgames/splat-script/migration` exports `legacyMigrationLanguage`, the language as scripts were read before 0.4.0, with a game's vocabulary.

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
