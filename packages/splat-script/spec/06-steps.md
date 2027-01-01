# 6. Steps

These are the words the language has itself. Every game has them, written like
this, and they do the same thing in each. Only [`exit`](#exit) and
[`write_json`](#files) are ones a game can have turned off.

<!-- table: words -->

| Name               | Written                                                                                                                                            | Kind          | Example                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------- |
| `heard`            | `when {text}`                                                                                                                                      | starts a rule | `when "alarm"`                               |
| `every`            | `every {seconds}`                                                                                                                                  | starts a rule | `every 3 seconds`                            |
| `after`            | `after {seconds}`, `when {seconds} pass`, `when {seconds} passes`, `when {seconds} have passed`, `when {seconds} elapse`, `when {seconds} elapses` | starts a rule | `after 3 seconds`                            |
| `becomes_true`     | `when check`                                                                                                                                       | starts a rule | `when @apples >= 3`                          |
| `testing`          | `when testing`, `when testing {text}`                                                                                                              | starts a rule | `when testing "the sword hurts more"`        |
| `before_testing`   | `before testing`                                                                                                                                   | starts a rule | `before testing`                             |
| `before_test`      | `before test`                                                                                                                                      | starts a rule | `before test`                                |
| `after_test`       | `after test`                                                                                                                                       | starts a rule | `after test`                                 |
| `after_testing`    | `after testing`                                                                                                                                    | starts a rule | `after testing`                              |
| `wait`             | `wait {seconds}`, `wait for {seconds}`                                                                                                             | step          | `wait 1 second`                              |
| `broadcast`        | `broadcast {text}`                                                                                                                                 | step          | `broadcast "alarm"`                          |
| `stop_message`     | `stop the message`                                                                                                                                 | step          | `stop the message`                           |
| `log`              | `log {text}`, `debug {text}`                                                                                                                       | step          | `log "I got here"`                           |
| `log_value`        | `log value`                                                                                                                                        | step          | `log @count`                                 |
| `dump`             | `dump {value}`                                                                                                                                     | step          | `dump @count`                                |
| `test`             | `test if check`, `test {text} if check`                                                                                                            | step          | `test if @count > 3`                         |
| `set_variable`     | `{variable} = {value}`                                                                                                                             | step          | `@count = 0`                                 |
| `add_to_list`      | `add {value} to {variable}`                                                                                                                        | step          | `add "May" to @months`                       |
| `remove_from_list` | `remove {value} from {variable}`                                                                                                                   | step          | `remove "Jan" from @months`                  |
| `set_item`         | `set item {count} of {variable} to {value}`                                                                                                        | step          | `set item 2 of @months to "Feb"`             |
| `remove_item`      | `remove {variable}`                                                                                                                                | step          | `remove @months.2`                           |
| `set_whether`      | `{variable} = whether check`                                                                                                                       | step          | `@big = whether @count > 3`                  |
| `set_spy`          | `{variable} = spy on rule`, `{variable} = spy on function`                                                                                         | step          | `@spy = spy on when I start`                 |
| `set_random`       | `{variable} = a random number from {range}`                                                                                                        | step          | `@roll = a random number from 1 to 100`      |
| `give_back`        | `give back {value}`, `gives back {value}`                                                                                                          | step          | `give back @a + @b`                          |
| `write_json`       | `write the json of {value} to {text}`                                                                                                              | step          | `write the json of @scores to "scores.json"` |
| `exit`             | `exit`, `exit {text}`, `exit {text} , {count}`, `exit {count}`                                                                                     | step          | `exit "Goodbye!"`                            |

<!-- /table -->

The names are for tools, and never appear in a script. The events among them are
in [chapter 2](02-shape.md#rules) and [chapter 9](09-running.md#what-starts-a-rule).

```ebnf
own-step = "wait" [ "for" ] duration
         | variable "=" ( value | empty-list | "whether" check
           | "random" "number" "from" sum "to" sum
           | "spy" "on" ( event | name ) )
         | "add" value "to" variable
         | "remove" value "from" variable
         | "remove" variable
         | "set" "item" value "of" variable "to" value
         | ( "give" | "gives" ) "back" value
         | "stop" ( "repeating" | "message" )
         | ( "log" | "debug" ) ( TEXT | variable | property | brought )
         | "dump" value
         | "test" [ TEXT ] "if" check
         | "write" "json" "of" value "to" TEXT
         | exit
         | broadcast
         | do
         | parent
exit     = "exit" [ TEXT | [ ( TEXT | variable ) "," ] sum ]
duration = sum [ "to" sum ] [ unit ]
         | [ ( "half" | "quarter" ) [ "of" ] ] unit
unit     = "second" | "seconds" | "sec" | "secs" | "s"
         | "minute" | "minutes" | "min" | "mins"
```

## `wait`

The rule stops here for this long, and goes on to the next line. Other rules and
scripts go on meanwhile. `wait 2 to 4 seconds` picks a time between the two,
which need not be whole seconds. `wait 0 seconds` doesn't stop the rule at all.

The two ends of a range may be written either way round.

## Setting a variable

`@count = 3` gives a variable a [value](04-math-and-functions.md#a-value).
`{Baker}'s @loaves = 3` sets another script's. A property can only be set where
the game has a step for it, and what a message brought can never be:
`message.read-only`.

- `@count = @count + 1` adds one; `@count = @count - 1` subtracts one.
  The right side is evaluated before assignment. In math, nothing counts as
  zero, so the first increment of an unset variable gives one.
- `@big = whether @count > 3` keeps whether a check is true, as `yes` or
  `no`.
- `@roll = a random number from 1 to 6` picks a whole number, and either end can
  be picked. Ends that aren't whole are rounded, and they may be written either
  way round.
- `@spy = spy on when I start` keeps a [spy](#spies) on a rule or on a
  function, in a rule for testing.

<!-- script
logs:
  3 no
-->

```splatscript
when I start
  @count = @count + 5
  @count = @count - 2
  @big = whether @count > 3
  log "@count @big"
end
```

<!-- gives -->

It logs:

```text
3 no
```

<!-- /gives -->

## Lists

- `@months = ["Jan", "Feb"]` makes a [list](03-values.md#lists), and `@months = []`
  one with nothing in it.
- `add "May" to @months` puts a value at the end. A list adds each of its values:
  `add ["May", "Jun"] to @months` adds two. Only a list of lists takes a list as
  one value. A variable that holds nothing, yes or no is first made an empty list,
  and one that holds any other value a list of that one.
- `remove "May" from @months` takes out the first value that is the same.
- `@months.2 = "Feb"` changes the value at a place, and `remove @months.2` takes it
  out. The place is rounded to a whole number. `set item 2 of @months to "Feb"` is
  another way to write the first.

A step that can't be done changes nothing: a place the list doesn't have, a value
that isn't in it, one of another kind than those it holds, `nothing`, or one more
than a list can hold. A list of yes and no takes `yes` and `no` as any list takes
its kind.

<!-- script
logs:
  1, 2 and 2
  9 and 2
-->

```splatscript
when I start
  @l = [1]
  add 2 to @l
  add 2 to @l
  add yes to @l
  log "@l"
  remove 2 from @l
  @l.1 = 9
  @l.7 = 9
  log "@l"
end
```

<!-- gives -->

It logs:

```text
1, 2 and 2
9 and 2
```

<!-- /gives -->

## `repeat`

```ebnf
rounds   = "forever"
         | sum [ "time" | "times" ]
         | "until" check
         | "for" VARIABLE "from" sum "to" sum [ "by" sum ]
         | "for" VARIABLE [ "," VARIABLE ] "in" ( variable | ID )
         | "all" ( ID | variable )
```

| Written                            | Goes round                       |
| ---------------------------------- | -------------------------------- |
| `repeat 3 times`                   | That many times                  |
| `repeat`, `repeat forever`         | Until the rule ends              |
| `repeat until @x == 3`             | Until a check is true            |
| `repeat for @n from 1 to 5`        | Counting, with the count in `@n` |
| `repeat for @month in @months`     | Once for each value of a list    |
| `repeat for @n, @month in @months` | The same, with its place in `@n` |
| `repeat all {Guards}`              | Once for each of a family        |

- **A number of times** is read once, before the first round, and rounded to a
  whole number. From 1 to 20 is allowed, and more is 20. Less than 1 skips the
  steps.
- **Until** asks its check before every round. When it is true at the start, the
  steps never run. There is no `while`: use `until not`.
- **Counting** goes from the first number to the second, with both of them in. It
  counts down when the first is bigger. `by 2` counts in twos. What it counts by
  must be more than 0; when a variable makes it 0 or less, the steps are skipped.
  The numbers are read once, before the first round.
- **For each** goes through the values the list or [record](03-values.md#reading-a-record) had when the repeat started, so
  changing the list inside changes nothing about the rounds. A family's are those
  in it then.
- **`repeat all`** does the same for things, and the entity that the game's
  vocabulary has for it, like `{this one}`, is the one it has come to.

A variable after `for` belongs to the repeat. It is there only while the repeat
goes on, and needs a plain name. Setting it changes it for the rest of that round,
and not how many rounds there are.

`stop repeating` leaves the nearest `repeat` it is in, and goes on after its
`end`. Outside one it is the error `break.outside-repeat`.

<!-- script
logs:
  5
  3
  1
  1 Jan
  2 Feb
  found it
-->

```splatscript
when I start
  repeat for @n from 5 to 1 by 2
    log "@n"
  end
  @months = ["Jan", "Feb", "Mar"]
  repeat for @n, @month in @months
    log "@n @month"
    if @month == "Feb"
      stop repeating
    end
  end
  log "found it"
end
```

<!-- gives -->

It logs:

```text
5
3
1
1 Jan
2 Feb
found it
```

<!-- /gives -->

[Chapter 9](09-running.md#repeats-and-time) says how rounds that take no time are
spread out.

## `give back`

Ends the [function](04-math-and-functions.md#functions-of-your-own) it is in, with
a value: `give back @total`, `give back [@first, @second]`. Outside a function it is
the error `give-back.outside-function`.

## Files

A script can read JSON and text files, and write JSON. A record in a file can hold what
the people in a game say, or how far a player has come.

<!-- script
logs:
  Who goes there?
  Ann
-->

```splatscript
when I start
  @game = the json of "progress.json"
  if @game == nothing
    @game = the json of "game.json"
  end
  log "(@game.Guard.hello)"
  @game.player = "Ann"
  write the json of @game to "progress.json"
  @saved = the json of "progress.json"
  log "(@saved.player)"
end
```

<!-- gives -->

It logs:

```text
Who goes there?
Ann
```

<!-- /gives -->

Here `game.json` is a file that comes with the game:

<!-- file game.json -->

```json
{
  "Guard": { "hello": "Who goes there?" },
  "player": null
}
```

A game should keep what it writes in a file of its own, like `progress.json` here, and
leave the files it came with as they are.

### Reading

```ebnf
file     = ( "json" | "text" | "lines" ) "of" value
```

<!-- table: files -->

| Name       | Written        | After it  | Gives           | What it does                                                                    |
| ---------- | -------------- | --------- | --------------- | ------------------------------------------------------------------------------- |
| `json_of`  | `the json of`  | one value | any value       | What a JSON file holds: a record, a list or one value. No such file is nothing. |
| `text_of`  | `the text of`  | one value | words           | All of a text file, as words. No such file is nothing.                          |
| `lines_of` | `the lines of` | one value | a list of words | A list with each line of a text file. No such file is nothing.                  |

<!-- /table -->

- They can go wherever a [built-in function](04-math-and-functions.md#built-in-functions)
  can.
- **`of` is for a file, and `in` is for a value.** `the words in "take lamp"` splits the
  words that are in the quotes, and `the names in @prices` lists what is in a record.
  `the lines in "riddles.txt"` is the error `file.says-of`.
- **No such file gives `nothing`**, and isn't a problem. The first time a game is played
  there is no save.
- A file that can't be used gives `nothing` too: one that isn't JSON, one that holds more
  than a value can, or one that the game can't read. The script's log should say why, and
  on which line of the file. What a file holds is never cut to fit.

**JSON** is read as [its standard](https://www.rfc-editor.org/rfc/rfc8259) has it. An
object is a [record](03-values.md#records) with its names in the same order, an array is
a list, `true` and `false` are yes and no, and `null` is `nothing`. A name that is in one
object twice makes the file one that can't be used. Numbers are rounded as a variable's
are.

**A script never sees `true`, `false` or `null`.** Once a file is read they are `yes`,
`no` and `nothing`, so a check is written `@game.done == yes`. `true` isn't a word of
the language: `@game.done == true` is the error `check.against-value`. `write the json of`
turns them back into `true`, `false` and `null` in the file.

**A text file** is UTF-8. `the lines of` gives a list with each line as words, so line 5
of the file is item 5 of the list, and an empty line is empty words. A line can end as on
any system: with a line feed, a carriage return, or both. The end of the last line
doesn't start another, and `the text of` leaves it out. In what `the text of` gives, each
line but the last ends with a line feed.

<!-- script
logs:
  2 riddles
  What has hands but can't clap?
-->

```splatscript
my @riddles = the lines of "riddles.txt"

when I start
  @count = the number of @riddles
  log "@count riddles"
  log "(@riddles.1)"
end
```

<!-- gives -->

It logs:

```text
2 riddles
What has hands but can't clap?
```

<!-- /gives -->

With `riddles.txt`:

<!-- file riddles.txt -->

```text
What has hands but can't clap?
What gets wetter the more it dries?
```

**A setting at the top of a script** can read a file, as here. The name must be written
out, with no variable in it, and nothing can come after it: `file.needs-written-name`. The
script starts when the game has read all the files that its settings need. Until then none
of its rules start, but messages broadcast to it are heard when it does.

### Writing

`write the json of @game to "progress.json"` keeps a value in a file, in place of what
was in it. Any value can be written. A thing is written as its name.

- The file's name goes in quotes, and can have variables in it: `"@name.json"`. A
  variable on its own is the error `file.needs-quotes`.
- Only JSON can be written. `write the text of` is the error `file.only-json`.
- **A JSON file that couldn't be used isn't written over.** Someone may have made a slip
  in it, and what they wrote would be lost. Writing to it does nothing, and the log should
  say so, until the game starts again or the file can be read.
- When the game can't write a file, the log should say why. The script goes on.

### Waiting for a file

Reading and writing take time, though often very little. The line waits until the game is
done, and the next one runs in a later tick. Other scripts go on meanwhile. When a file is
written, a later line that reads it gets what was written.

A game that is saved while a script waits for a file asks for it again when it goes on.

### A file's name

- It is a name in the game's own folder, `"dialog.json"`, or in a folder inside it, with
  `/` between them: `"town/dialog.json"`.
- It ends in `.json` for JSON and `.txt` for text, in small letters. Another ending is the
  error `file.needs-ending`.
- These are the error `file.bad-name`: one with `\`, `:`, `*`, `?`, `"`, `<`, `>`,
  `|` or a control character in it, one that has more than 200 letters, and one with a
  part between its `/`s that is empty, starts or ends with a dot or a space, or is a name
  Windows keeps for itself, like `con.json`. So a name never leads out of the folder with
  `..` or a `/` in front, and works on every system.
- A name that is worked out, `"@name.json"`, is checked when the line runs. One that is
  wrong then reads `nothing`, or isn't written, and the log should say so.
- Whether `"Dialog.json"` finds `dialog.json` is left to the system the game runs on. Write
  a name as the file has it.

Where the files are is left to the game. Files are a [feature](09-running.md#features): a
game can have them turned off. A script that reads or writes one then has the error
`feature.off`, which stops the game.

## `exit`

Ends the whole game.

| Written              | What it does                              |
| -------------------- | ----------------------------------------- |
| `exit`               | Ends the game, with the code 0            |
| `exit "Goodbye!"`    | Says the words, then ends with the code 0 |
| `exit "It broke", 1` | Says the words, then ends with the code 1 |
| `exit @why, 1`       | Says what `@why` holds, then ends with 1  |
| `exit 1`             | Ends with the code 1, and says nothing    |

<!-- script
logs:
  before
-->

```splatscript
when I start
  log "before"
  leave with 3
  log "after"
end

learn to leave with @code
  exit "Goodbye!", @code
end
```

<!-- gives -->

It logs:

```text
before
```

<!-- /gives -->

- **It ends at once.** No line after it runs, and no other script has another turn.
  What the script did before it in the same turn still happens.
- Variables in the words are filled in.
- A variable on its own, `exit @code`, is the code. With a code after it, it is the words.
- **The code** says how the game went, for whatever started it: 0 is well, and any
  other number isn't. It is a whole number from -1 to 255. Another is brought back
  to those. A game with no use for a code can leave it out.
- It isn't winning or losing. A rule of the game's for when it is over doesn't
  start.

`exit` is a [feature](09-running.md#features): a game can have it turned off. A
script with an `exit` then has the error `feature.off`, which stops the game, and a
function's name may start with it.

## `log` and `test`

These are for the one making the game. A player's screen never shows them.

- `log "I have @coins coins"` writes the words, with the variables in them filled in.
  Words that come to nothing still write a line, an empty one.
- `log @coins` writes what a variable or property holds. How that looks is left to
  the game. A record's should have its values too, not only its names.
- `test if @coins == 3` writes whether a check is true. It can have a name:
  `test "starts with 3" if @coins == 3`.

`debug` is another way to write `log`. A game may leave these notes out when
nobody is there to read them. They must never change what a script does.

## `dump`

`dump @baker` writes what a value holds, **the way a script writes it**. It is a
note for the one making the game, as [`log`](#log-and-test) is: a player's screen
never shows it, a game may leave it out when nobody is there to read it, and it
must never change what a script does.

After `dump` comes one [value](04-math-and-functions.md#a-value): a variable, a
[path](03-values.md#paths), a property, a sum, a function, a list or a record.
The note is the value and nothing else.

| Kind      | Written by `dump` as                                       |
| --------- | ---------------------------------------------------------- |
| Number    | `3`, `-0.5`                                                |
| Words     | In quotes: `"Alice"`                                       |
| Yes or no | `yes`, `no`                                                |
| Nothing   | `nothing`                                                  |
| Thing     | Its ID in curly brackets: `{Baker}`                        |
| List      | In square brackets: `["Jan", "Feb"]`. An empty one is `[]` |
| Record    | In two curly brackets: `{{ name: "Alice" }}`, or `{{}}`    |

<!-- script
logs:
  "Alice"
  {{ name: "Alice", age: 23, met: no }}
  ["Jan", "Feb", "Mar"]
  24
  nothing
  "ALICE"
  Alice
-->

```splatscript
when I start
  @name = "Alice"
  @baker = {{ name: @name, age: 23, met: no }}
  @months = ["Jan", "Feb", "Mar"]
  dump @name
  dump @baker
  dump @months
  dump @baker.age + 1
  dump @nobody
  dump @name then upper case
  log "@name"
end
```

<!-- gives -->

It logs:

```text
"Alice"
{{ name: "Alice", age: 23, met: no }}
["Jan", "Feb", "Mar"]
24
nothing
"ALICE"
Alice
```

<!-- /gives -->

- **Words are in their quotes**, with a backslash where a script needs one to
  say the same: `\"`, `\\`, `\@`, `\(` and `\shared`
  ([chapter 1](01-text.md#words-in-quotes)).
- **Words with a line break go between `"""` marks**: the opening mark, then
  each of their lines, then the closing mark on a line of its own. Those lines
  are two spaces further in than the line the marks open on.
- **A record's name** is written plain when it is one plain word, and in quotes
  when it isn't: `"Mill door": 1`.
- **A list or a record goes on one line when that takes 60 letters or fewer.**
  A longer one, and one with words over several lines in it, has a value to a
  line, two spaces further in, a comma after each, and its closing bracket under
  the line it opens on. Each list or record inside it is laid out by the same
  rule.
- **Words in quotes after `dump` are a value**, so nothing in them is filled
  in: `dump "@name"` writes `"@name"`. To fill them in, use `log`.
- A player may cut short a value of more than 10000 letters. It should say how
  much it left out.

This script writes two notes, each over several lines:

<!-- script -->

```splatscript
when I start
  @room = {{
    name: "Cellar",
    exits: ["up", "down"],
    "Mill door": {{ locked: yes, key: "brass" }},
  }}
  dump @room
  @sign = """
    Keep out.
      That means "you".
    """
  dump @sign
end
```

```text
{{
  name: "Cellar",
  exits: ["up", "down"],
  "Mill door": {{ locked: yes, key: "brass" }},
}}
"""
  Keep out.
    That means "you".
  """
```

A function's name can't start with `dump`: that is the error
`learn.name-like-word`.

## Tests

A script can test itself. A rule that begins with `when testing` is a **test**,
and its `test if` lines are what it checks. Four more rules go around a
script's tests:

| Rule             | Starts                               | For                                    |
| ---------------- | ------------------------------------ | -------------------------------------- |
| `before testing` | Once, before the script's first test | What all its tests need                |
| `before test`    | Before each test                     | Setting up what one test needs         |
| `when testing`   | The test itself                      | The `test if` lines                    |
| `after test`     | After each test                      | Taking away what `before test` set up  |
| `after testing`  | Once, after the script's last test   | Taking away what `before testing` made |

<!-- script -->

```splatscript
before test
  @coins = 0
end

when testing "there are no coins at the start"
  test if @coins == 0
end

when testing "a coin can be added"
  @coins = @coins + 1
  test "has one coin" if @coins == 1
end

after testing
  @coins = nothing
end
```

- **A game never starts any of the five.** While a game is played they are
  rules that nothing sets off, so the example above logs nothing. They start
  only when the script is tested. That is done by a tool, and when it tests a
  script and how it shows what the `test if` lines found is left to the tool.
- **The order must be this one.** For a script with two tests:
  `before testing`; then `before test`, the first test and `after test`; then
  `before test`, the second test and `after test`; then `after testing`. Each
  is over before the next starts. Tests start in the order they are written.
- **`after test` and `after testing` should start whatever happened,** also
  when a test failed or was stopped, so that what was set up is taken away.
- **A test may have a name,** in quotes after `when testing`: 1 to 1000
  letters, taken as they are written. The name is part of the rule's first
  line, so tests with different names are different rules, and a script may
  have as many as it needs. Two with the same name, or two without one, are
  the same rule [written twice](02-shape.md#rules), and so are two of any of
  the other four.
- **Each of the five is a rule like any other** once it has started. It can
  wait, broadcast a message and run functions, and its steps do what they always
  do. A `test if` line in any of them is a check.
- **Any script may have them,** whoever it belongs to, and so may a
  [library](04-math-and-functions.md#libraries), to test its functions.
- **`before` starts no other rule,** and `after test` and `after testing` are
  not times. A line that begins with `before` and is neither of the two is an
  error. So `before` is a [reserved word](12-reference.md#reserved-words): a
  function's name can't begin with it, as none can with `when` or `after`.

## Spies

A test can start one of the script's other rules, or one of its functions, and
then ask how it went. It does that with a **spy**: a
[record](03-values.md#records) that names the rule or the function, and that is
filled in each time it has been run for it. A spy also
[answers the questions](#answers) that its run asks the player.

<!-- script -->

```splatscript
when I start
  @greeted = yes
  test "has greeted" if @greeted == yes
end

when testing "the start greets"
  @spy = spy on when I start
  do @spy

  # Did the rule come to its end?
  test if @spy.happy

  # Did it come to its own test, and did that pass?
  test if the number of @spy.tests == 1
  test if @spy.tests.1.happy
end
```

- **`@spy = spy on when I start` makes a spy** and keeps it in the variable.
  After `spy on` comes the first line of the rule, read as it is at the start
  of a rule, so it names the same rule however it is spaced. Nothing there is
  `spy.needs-rule`, also when `on` is left out, and a first line that can't be
  read gets the error it gets on a rule.
- **The first word after `spy on` says which it is.** One that a rule starts
  with (`when`, `every`, `after` or `before`) makes it a rule's first line.
  Anything else is the name of [a function](#a-spy-on-a-function).
- **The rule is one the script has:** its own, or one its
  [family](#families) gives it. Otherwise it is `spy.no-rule`. It can't be one
  of the [five rules](#tests) for testing: `spy.test-rule`.
- **`do @spy` starts it and waits for it.** When it is over the spy is
  filled in, and the test goes on with its next line.
- **What it is given comes after `with`,** written as
  [a broadcast's values](07-messages.md#broadcasting) are: in order,
  `do @spy with 3`, or each with a name, `do @spy with @price = 3`.
  A name given twice is `call.value-twice`. A spy is always waited for, so
  there is no `and go`. That, and anything else after the variable, is
  `spy.do-alone`.
- **Both lines go only in the five rules for testing,** and not in a function,
  also one that a test calls. Anywhere else the first is `spy.outside-test`,
  and the second is `do.needs-rule`.
- **The line that makes a spy sets a variable,** so it can have
  [`local`](03-values.md#a-rules-own) in front. A spy that `before test` makes
  `local` is a new one for each test.

### What a spy holds

| Name      | Holds                                                         | Before it is started                  |
| --------- | ------------------------------------------------------------- | ------------------------------------- |
| `rule`    | A spy on a rule: its first line, as the rule itself has it    | The same                              |
| `learned` | A spy on a function: the function's name                      | The same                              |
| `timeout` | How many seconds the run may take                             | `10`, until the test sets it          |
| `answers` | A list of the answers its questions take, the first one first | An empty list, until the test sets it |
| `happy`   | Whether it came to its end                                    | `no`                                  |
| `error`   | Why it isn't happy, in words. `nothing` when it is            | `nothing`                             |
| `gave`    | A spy on a function: what `give back` gave                    | `nothing`                             |
| `asked`   | A list of the questions it asked, as words, in order          | An empty list                         |
| `tests`   | A list with a record for each `test if` line it came to       | An empty list                         |

A spy has `rule` or `learned`, and never both. Only a spy on a function has
`gave`.

Each record in `tests` holds:

| Name    | Holds                                                     |
| ------- | --------------------------------------------------------- |
| `happy` | Whether the check was true                                |
| `words` | The test's name, or its check as written when it has none |
| `line`  | The line it is on, counting from 1                        |

- **It is a record like any other,** so it is read and set as one:
  `@spy.timeout = 5`, `if @spy.tests.1.happy`, `repeat for @test in @spy.tests`. A
  later version may give it more names.
- **`happy` is about the run, and not about its tests.** It is `yes` when the
  rule came to the end of its steps, or the function to its end or a
  `give back`, whatever its `test if` lines found.
- **`error` is one of these,** when it isn't happy:

  | `error`              | When                                                                   |
  | -------------------- | ---------------------------------------------------------------------- |
  | `"Timed out"`        | It was still going when its time was up, and was stopped               |
  | `"Stopped"`          | Something else stopped it, like the game starting that rule again      |
  | `"No answer"`        | It asked a question when no answer was left, and was stopped           |
  | `"Wrong answer"`     | The game wouldn't take the answer for its question, and it was stopped |
  | `"No such rule"`     | The script has no rule whose first line is the spy's `rule`            |
  | `"No such function"` | The script has no function whose name is the spy's `learned`           |
  | `"Wrong values"`     | It can't be given those values. Nothing was started                    |

- **`tests` has the checks of that one run,** in the order it came to them: the
  ones in the rule's own steps and in the functions it ran. A `test if` line
  that it didn't come to is not there. Nor is one in another rule that it set
  off with a broadcast.
- **Each `do @spy` is a new run.** It sets `happy`, `error`, `gave`,
  `asked` and `tests` again, and takes the answers it used out of `answers`.
  It leaves the other names as they are. So a spy can be started more than
  once.

### How the rule runs

- **It runs for real.** Its steps do what they do in a game and take the time
  they take, and its `test if` lines are checks like any other, written down
  for whoever tests the script.
- **It starts as the game starts it,** but its
  [sender](07-messages.md#every-rule-has-a-sender) is the script's own thing,
  and nothing comes with it but what the test gives it. With
  `do @spy with 3`, the rule gets the values as
  [its message](07-messages.md#hearing): `message 1st value`, or
  `message @price` for one given by name. Any rule takes them. Without values,
  what a message would have brought reads as `nothing`.
- **It is not one of the five rules.** It doesn't see what they made `local`,
  and so it reads and sets the script's own and the shared variables, as it
  does in a game.
- **[One at a time](09-running.md#when-a-rule-starts-while-another-runs):** the
  rule that said `do @spy` is paused, as it is for a
  [broadcast](09-running.md#messages), and the rule that is spied on starts in the same
  tick. When it is over, the paused rule goes on in that tick too. Another rule
  that starts meanwhile takes over from both.
- **Side by side:** the rule that is spied on runs beside the others, and an earlier run
  of the same rule stops, as when the game starts it again. The rule that
  waits goes on in the tick after the rule that is spied on is over, or in a later one.
- **`timeout` is in seconds of the game's time,** counted in
  [ticks](09-running.md#ticks) from the `do @spy` line. The rule may take
  all of it: it is stopped in the first tick after that. A `timeout` that
  isn't a number counts as 10, and one under 0 as 0.
- **A rule that timed out doesn't fail anything by itself.** The test asks, as
  with any of the spy's names:

<!-- script -->

```splatscript
when "patrol"
  repeat forever
    wave
    wait 1 second
  end
end

before test
  local @patrol = spy on when "patrol"
  @patrol.timeout = 3
end

when testing "the patrol goes on for good"
  do @patrol
  test if @patrol.happy == no
  test if @patrol.error == "Timed out"
end
```

- **A variable that holds no spy starts nothing.** `do @spy` is skipped
  when `@spy` isn't a record. When it is one whose `rule` names no rule of the
  script, or names one of the five, nothing starts and its `error` is
  `"No such rule"`.

### A spy on a function

<!-- script -->

```splatscript
learn to double with @count
  test if @count != nothing
  give back @count * 2
end

when testing "double doubles"
  @spy = spy on double
  do @spy with 4
  test if @spy.happy
  test if @spy.gave == 8
  test if @spy.tests.1.happy
end
```

- **`@spy = spy on double` makes a spy on a function,** named as it is in a
  [call](04-math-and-functions.md#using-one), without its values. The function
  is one the script can call: its own, one of its family's or of the shared
  script's that isn't secret, or one a [library](04-math-and-functions.md#libraries)
  lends it. Otherwise it is `spy.no-function`, or the error a call to a secret
  one gets. It may come later in the script than the spy does.
- **Its values are given when it is started,** and not where the spy is made:
  `@spy = spy on double with 4` is `spy.function-values`.
- **`do @spy with 4` runs the function** with those values, as a call
  gives them: each of the function's values in order, or each by its name.
  Too few, too many, or a name the function doesn't have start nothing, and
  the spy's `error` is `"Wrong values"`. A function that takes none is
  started with `do @spy`.
- **`gave` is what its `give back` gave,** and `nothing` when it came to its
  end without one, or didn't come to its end.
- **It is a run of its own, like a rule that is spied on.** Everything under
  [How the rule runs](#how-the-rule-runs) holds for it, with one difference: side by side, no earlier run stops for it,
  and no rule that starts again stops it. Its `test if` lines are checks like
  any other.
- **When `learned` names no function** the script can call, nothing starts and
  the spy's `error` is `"No such function"`.

### Answers

A step that asks the player something would wait in a test for an answer that
never comes. A spy answers in the player's place.

<!-- script -->

```splatscript
when I start
  ask "Ready?" with yes, no
  @asked = yes
end

when testing "the start asks whether the hero is ready"
  @spy = spy on when I start
  @spy.answers = ["yes"]
  do @spy

  test if @spy.happy
  test if @spy.asked.1 == "Ready?"

  # Was every answer used?
  test if the number of @spy.answers == 0
end
```

- **A question takes the first of the spy's `answers`,** and that answer
  leaves the list. The step is over at once, as if the player had answered
  in that tick, and nobody is asked.
- **What is left is still in `answers` after the run,** and the next
  `do @spy` goes on with it. The test sets the list again when it wants
  other answers.
- **`asked` has the words of each question,** in the order they were asked,
  also the one that got no answer or a wrong one.
- **An answer is what the player would give, as words.** A number or a `yes`
  or `no` in the list counts as its words. Whether an answer will do is up to
  the game's step, as it is for a player's: one of the choices of a step that
  gives choices, any words where the player types.
- **With no answer left the run is stopped,** and the spy's `error` is
  `"No answer"`. An answer that won't do, or that is a list, a record or
  `nothing`, stops it too: `"Wrong answer"`. That answer is used up like any
  other. What the run did before its question stays done.
- **An `answers` that isn't a list counts as an empty one,** and is left as it
  is.
- **Whose questions they are:** those of the run the spy started, so of the
  rule or function itself and of the functions it calls. Where rules run
  [one at a time](09-running.md#messages) they are also those of a
  `when "alarm"` that runs while the spied one is paused for it. Side by side,
  a rule it sets off is another run, and the game asks for it.
- **A question outside a spy's run is the game's to ask,** as it is in a game.
  That holds for the test's own questions too. What a tool that runs the tests
  does with it is up to the tool.
- **Which steps ask is [up to the game](10-vocabulary.md#words).** A step it
  doesn't say that of is never answered by a spy.

## Telling others

A script can tell another to do something. It starts with whose script it is, and
then says one of its functions, or a step it could do.

```ebnf
tell     = [ "all" ] ( ID | VARIABLE ) ( WORD - ( "is" | "goes" ) ) { piece }
```

- `{Baker} bake with 3` runs the Baker's function `bake`. The values are given as
  in [any other call](04-math-and-functions.md#using-one).
- `{Baker} say "Fresh bread!"` has the Baker do that step.
- `all {Guards} wave` tells each of a family.
- `@who wave` tells the thing a variable holds, and `all @people wave` each of a
  list.

What is between the name and the end of the line is read as if it were on a line
of the other script, so only what that one can say makes sense. Variables in it
are the teller's, as they are when the line runs.

The teller waits until it is done, and then goes on. With `and go` at the end, it
goes on at once. [Chapter 9](09-running.md#telling) has the rest.

It is an error to tell a thing that has no script (`tell.not-character`), to use
another's [secret function](04-math-and-functions.md#secret-functions)
(`tell.secret`), to tell a family without `all`, or to say `all` to one thing.
Telling yourself is allowed, with the tip `tell.self`.

<!-- script
problems: tip tell.rushed on 3, error tell.secret on 5
-->

```splatscript
when I start
  {Baker} wave
  {Baker} bake with 3 and go
  {Baker} say "Fresh bread!"
  {Baker} hide key
end
```

<!-- gives -->

A reader gives these problems:

- tip `tell.rushed` on line 3
- error `tell.secret` on line 5

<!-- /gives -->

## Families

A game may have **families**: things that share a script, besides each having its
own. The family's script is the **parent** of each member's. In a game that has
them:

- A member has every rule, function and setting of its family's script, run as if
  they were in its own.
- Where both have a rule with the same event line, the member's own is used, and
  the family's isn't. The same goes for functions with the same name.
- A family's secret functions and variables can't be used by its members' own
  scripts.

Three words reach the family. Each is read for the thing whose script is
running, as `{me}` is, so they mean the same in the family's script and in a
member's own.

| Written      | Is                                                               |
| ------------ | ---------------------------------------------------------------- |
| `parent`     | The script my family shares, to run its steps. A word, not an ID |
| `{Family}`   | My family, to ask whether a thing is in it                       |
| `{Siblings}` | The other things in my family, as they are when the line runs    |

<!-- script
logs:
  Captain here
  On duty, says The village
  To the gate on floor 2, says Captain
  Hooray for the guards
  On duty, says The village
  Hooray for the guards
-->

```splatscript
# The {Guards} family's script
when I start
  log "On duty, says sender name"
end

when "alarm"
  log "To the gate on floor message @floor, says sender name"
end

learn to cheer
  log "Hooray for the guards"
end

# {Captain}'s script, in the {Guards} family
when I start
  log "Captain here"
  parent
  parent when "alarm" with @floor = 2
  parent cheer
  all {Siblings} cheer
end

learn to cheer
  log "I never cheer"
end

# {Sentry}'s script, in the {Guards} family
when the {Hero} talks to me
  log "Halt"
end
```

<!-- gives -->

It logs:

```text
Captain here
On duty, says The village
To the gate on floor 2, says Captain
Hooray for the guards
On duty, says The village
Hooray for the guards
```

<!-- /gives -->

### `parent`

```ebnf
parent = "parent" [ event [ "with" given ] | call ]
```

| Written               | Runs                                                              |
| --------------------- | ----------------------------------------------------------------- |
| `parent`              | The family's rule for the event this line is in                   |
| `parent when I start` | The family's rule with that first line, even when I have my own   |
| `parent cheer`        | The family's function `cheer`, even when I have a `cheer` of mine |

- **`parent` on its own** puts the steps of the family's rule in the rule right
  there, and waits for them. They have the rule's own sender and message. It
  only goes in a rule: in a function it is `family.only-in-when`.
- **With a rule's first line,** it starts that rule of the family's as
  [`do`](07-messages.md#starting-a-rule-with-do) starts one of the script's
  own: the line names the rule, the rule is waited for, its sender is the
  member, and the values after `with` are its message. A rule for testing can't
  be started: `do.rule-test`.
- **With a function's name,** it is a call of the family's function, with values
  as [any call](04-math-and-functions.md#functions-of-your-own) has them. A
  name that is no function of the family's is `parent.not-a-function`, and a
  secret one is `call.family-secret`.
- It always waits: `and go` after it is `family.and-go`. Anything else after
  the word is `family.whole-line`.
- Where the family has no such rule, it does nothing, with the tip
  `family.no-rule`.
- In the family's own script there is no parent: `family.is-family`.

### `{Family}` and `{Siblings}`

- **`{Siblings}` is a list of things:** the others in the family, never the one
  whose script is running. It goes wherever a family's own ID goes:
  `all {Siblings} cheer`, `repeat all {Siblings}`,
  `repeat for @one in {Siblings}`, `@one = a random one of {Siblings}`,
  `@others = {Siblings}` and `if {Baker} is in {Siblings}`.
- **`{Family}` is the family itself, and only goes after `is in`:**
  `if {Baker} is in {Family}`. That is true for `{me}` too.
- `{Family}` is not a list (`family.not-a-list`), can't be kept, compared or
  told (`family.not-a-value`), and doesn't run the family's steps
  (`family.use-parent`).
- No thing can have `Family` or `Siblings` as its ID: `id.family-taken`.

### With no family

| Where the line is                     | What happens                                                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| A thing with no family                | `parent` does nothing, `{Siblings}` is an empty list and `is in {Family}` is false. Each line gets the tip `family.none-yet` |
| A script that can never have a family | The error `family.not-for-owner`, on `parent` and on either ID                                                               |

<!-- script
problems: tip family.none-yet on 2, tip family.none-yet on 3, tip family.none-yet on 4
-->

```splatscript
when I start
  parent
  all {Siblings} wave
  if {me} is in {Family}
    wave
  end
end
```

<!-- gives -->

A reader gives these problems:

- tip `family.none-yet` on line 2
- tip `family.none-yet` on line 3
- tip `family.none-yet` on line 4

<!-- /gives -->

<!-- script
problems: error family.and-go on 2, error family.use-parent on 3, error family.not-a-list on 4, error family.not-a-value on 5, tip family.no-rule-named on 6, error family.only-in-when on 10
-->

```splatscript
# The {Guards} family's script
when I start
  wave
end

# {Captain}'s script, in the {Guards} family
when I start
  parent and go
  {Family} wave
  all {Family} wave
  @mine = {Family}
  parent when the {Hero} talks to me
end

learn to rest
  parent
end
```

<!-- gives -->

A reader gives these problems:

- error `family.and-go` on line 2
- error `family.use-parent` on line 3
- error `family.not-a-list` on line 4
- error `family.not-a-value` on line 5
- tip `family.no-rule-named` on line 6
- error `family.only-in-when` on line 10

<!-- /gives -->
