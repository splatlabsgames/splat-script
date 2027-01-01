# 11. Problems

Reading a script never fails. Whatever is written, a reader gives back what it
could read, and a list of **problems**: one for each thing it has something to
say about.

A problem has:

- the **line** it is on, and the letters on it to underline. One about a whole block or
  function, like `repeat.needs-end` or `learn.calls-itself`, is on the line that starts
  it.
- its **kind**: error, warning or tip
- a **code**, like `end.nothing-to-close`, which says which problem it is
- its **message**, in words for the one writing the script
- maybe a **suggestion**: what the line could say instead, all of it but the
  spaces in front

## Kinds of problem

| Kind    | Means                                              | The line               |
| ------- | -------------------------------------------------- | ---------------------- |
| Error   | It can't be read, or can't work                    | Is left out            |
| Warning | Something is likely wrong, or was changed          | Runs, as the note says |
| Tip     | Nothing is wrong, but it may not do what was meant | Runs as written        |

A reader must give the errors on this page, since they decide what runs. It
should give the warnings and tips. It may give more of those two, but not more errors, except for a
[game's own](#codes-and-words).

Which code a line gets when it can't be read at all is up to the reader. For `juggle
three balls`, both `phrase.unknown-word` and `phrase.not-understood` are true, and it
should pick what helps the writer most. What every reader must agree on is which lines
have an error.

Some problems can only be found by a reader that knows more than the script, and one
that isn't told gives no problem about them:

| To give                                                      | It has to know                                          |
| ------------------------------------------------------------ | ------------------------------------------------------- |
| `id.`, `tell.`, `their.` and some `property.` codes          | Which things the game has, and what is in their scripts |
| `broadcast.no-when`, `message.not-sent`, `when.no-broadcast` | Which messages other scripts broadcast and hear         |
| `type.` codes about shared variables                         | What other scripts keep in them                         |
| `family.` and `parent.` codes                                | The family's script                                     |

## What a problem does

Only errors change what runs. Strict lexical or structural errors (such as a
retired spelling, an invalid operator, or a missing block ending) prevent the
whole script from executing. They never expose an unfinished block's body as
unguarded steps.

After a script passes those checks, other reading errors affect its tree as
follows:

- A **step** is left out, all of it, and the next step runs.
- A **setting** is left out alone. Each assignment occupies its own line;
  a compact line containing several settings is a structural error.
- The line that starts a **rule** takes the whole rule with it.
- An **`if`** or **`repeat`** line takes all the steps under it, up to its `end`. For
  an `if` that includes every `else`.
- An **`else if`** takes only its own steps. But when its check can't be read at
  all, it takes the whole `if`.
- A **`learn`** line that can't be read makes no function, so the lines that use it
  are errors too. One that can be read but has another error, such as
  `learn.twice` or `learn.needs-end`, takes the function's steps. The function is
  still there, does nothing and gives back `nothing`.
- A function that ends up using itself, `learn.calls-itself`, is left out. A line
  that uses it isn't an error, and does nothing.

An error on any part of a line that [carries on](01-text.md#a-line-that-carries-on)
is an error on the whole of it.

<!-- script
problems: error phrase.unknown-word on 2, error check.not-understood on 4, error phrase.unknown-word on 12
logs:
  One
  Two
-->

```splatscript
when I start
  juggle
  log "One"
  if the moon is full
    log "Howl"
  else
    log "Sleep"
  end
  log "Two"
end

when the moon is full
  log "Howl"
end
```

<!-- gives -->

A reader gives these problems:

- error `phrase.unknown-word` on line 2
- error `check.not-understood` on line 4
- error `phrase.unknown-word` on line 12

It logs:

```text
One
Two
```

<!-- /gives -->

### Errors that stop the game

Leaving out one line, or one script, isn't always safe. A game may need what is
missing, and it could look fine until much later. So these errors stop the
**whole game**:

| Code                                                         | When                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------- |
| `feature.off`                                                | A script uses a [feature](09-running.md#features) that is off |
| `import.not-found`, `import.circle`                          | A library can't be loaded                                     |
| `import.library-stops`                                       | A library has one of these errors itself                      |
| `import.needs-name`, `import.has-ending`, `import.not-first` | An `import` line isn't written right                          |

- **No script in the game runs** when any of its scripts has one, or a library it
  imports. That includes a line the game might never have reached, and the scripts
  of a part of the game that hasn't begun.
- They must be found before anything runs, so a game never stops halfway for one.
- A reader must say that they stop the game, and not only that they are errors. The
  package's problems have `stops: "game"`. It must give them for a script that has
  structural errors too.
- The problem's data has the name of the feature or library.
- How a game shows it is left to the game. That it doesn't start isn't.

### Old wordings

A line with a wording that the language or the game no longer has gets one error,
`retired.now-says` or `retired.not-in-front`, in place of all its other problems.
The language's own are `isn't` and `hasn't`, where `not` now goes
[in front of the check](05-checks.md).

<!-- script
problems: error retired.not-in-front on 2
-->

```splatscript
when I start
  if the {Mill door} isn't open
    wave
  end
end
```

<!-- gives -->

A reader gives this problem:

- error `retired.not-in-front` on line 2

<!-- /gives -->

### When all else fails

If a reader itself goes wrong, it must still give an answer: a script with no
rules, and the error `script.unreadable`.

## Codes and words

- A **code** never changes what it means, and one that is no longer used isn't used
  again for something else. New ones can be added. Tools should go by the code.
- The **words** of a message can change at any time, and a game may use its own, or
  another language's. They aren't part of this specification. The ones below are
  the package's.
- `‹name›` in a message stands for something from the script. The package gives
  these with the problem too, by the same names.
- A game's own problems have a `/` in their code, like `village/no-swimming`. The
  language's never do.

## Every code

Where the kind is "error or warning", it is an error for a thing or a list, and a
warning for words. `variable.never-set` is only given when another variable has nearly
the same name.

<!-- table: codes -->

### Reading the text

| Code                    | Kind  | What it says                                                                           |
| ----------------------- | ----- | -------------------------------------------------------------------------------------- |
| `lex.too-many-lines`    | error | A script can be up to ‹max› lines long. I stop reading here.                           |
| `lex.too-many-letters`  | error | A script can be up to ‹max› letters long. I stop reading here.                         |
| `lex.open-quote`        | error | I can't find the end of these words. Put a " after them.                               |
| `lex.open-long-quote`   | error | I can't find the end of these words. Put """ after them.                               |
| `lex.open-written`      | error | I can't find the end of this. Put ‹close› after it.                                    |
| `lex.reserved-variable` | error | ‹name› can't be a variable's name. Try another, like "@answer".                        |
| `lex.long-variable`     | error | A variable's name can be up to ‹max› letters long. Pick a shorter one, like "@answer". |
| `lex.bare-at`           | error | A "@" needs a name right after it, like "@answer": letters, numbers and \_.            |
| `lex.open-bracket`      | error | I can't find the ")" that closes "‹name›(". Put one after its numbers.                 |
| `lex.brackets`          | error | Leave the brackets off: ‹plain›                                                        |
| `lex.part-comma`        | error | A part is named with words, not a comma. Did you mean ‹better›?                        |

### Canonical syntax and block structure

| Code                          | Kind  | What it says                                                                                                                    |
| ----------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------- |
| `strict.open-quote`           | error | Close these quoted words with a double quote.                                                                                   |
| `strict.open-long-quote`      | error | I can't find the end of these words. Put """ after them.                                                                        |
| `strict.open-written`         | error | I can't find the end of this. Put ‹close› after it.                                                                             |
| `strict.written-one-line`     | error | This goes over more than one line. In a line with steps under it, put ‹close› on the same line, or keep it in a variable first. |
| `strict.bare-at`              | error | A variable needs a name after @.                                                                                                |
| `strict.path-needs-name`      | error | A dot after a variable needs a name after it, like @baker.hello or @people.@who.                                                |
| `strict.malformed-operator`   | error | Use one contiguous operator: =, ==, !=, \<, \<=, \>, or \>=.                                                                    |
| `strict.unexpected-character` | error | This character is not part of the language outside quoted text.                                                                 |
| `strict.block.end`            | error | Close each block with its own end.                                                                                              |
| `strict.end.label`            | error | Use one bare end for each block.                                                                                                |
| `strict.end.stray`            | error | This end has no open block.                                                                                                     |
| `strict.else.stray`           | error | Else belongs inside an if block.                                                                                                |
| `strict.header.then`          | error | An if header ends at its condition; remove then.                                                                                |
| `strict.assignment.increment` | error | Write the new value explicitly, for example @count = @count + 1.                                                                |
| `strict.assignment.start`     | error | Initial values use =, for example @count = 0.                                                                                   |
| `strict.assignment.is`        | error | Assignments use = instead of is.                                                                                                |
| `strict.setting.compact`      | error | Put each setting on its own line, using =.                                                                                      |
| `strict.condition.operator`   | error | Compare values with ==, !=, \<, \<=, \>, or \>=.                                                                                |
| `strict.condition.assignment` | error | Use == to compare values; = assigns a value.                                                                                    |

### Matching a line to a word

| Code                          | Kind    | What it says                                                           |
| ----------------------------- | ------- | ---------------------------------------------------------------------- |
| `phrase.read-as`              | warning | I read "‹written›" as "‹read›".                                        |
| `phrase.unknown-word`         | error   | I don't know "‹word›".                                                 |
| `phrase.unknown-word-meant`   | error   | I don't know "‹word›". Did you mean "‹suggestion›"?                    |
| `phrase.no-number`            | error   | "‹name›" doesn't need a number.                                        |
| `phrase.needs`                | error   | "‹name›" needs ‹needs›, like ‹example›.                                |
| `phrase.step-not-when`        | error   | "‹step›" is something to do, not a "when". Put it under a "when" line. |
| `phrase.needs-when`           | error   | Start it with "when", like "when ‹line›".                              |
| `phrase.not-understood`       | error   | I don't understand "‹line›".                                           |
| `phrase.not-understood-meant` | error   | I don't understand "‹line›". Did you mean "‹suggestion›"?              |

### Whose word it is

| Code                      | Kind  | What it says                                                |
| ------------------------- | ----- | ----------------------------------------------------------- |
| `word.wrong-owner`        | error | "‹line›" is for ‹allowedAnd›, not ‹own›.                    |
| `word.choice-wrong-owner` | error | "‹choice›" isn't for ‹own›. Here "‹name›" can be ‹allowed›. |

### Names a word takes

| Code               | Kind  | What it says                                   |
| ------------------ | ----- | ---------------------------------------------- |
| `arg.unknown-name` | error | There's no "‹name›" here. It can be ‹allowed›. |
| `arg.no-names`     | error | There's nothing to pick from here.             |

### The end of a line

| Code                        | Kind  | What it says                                                                         |
| --------------------------- | ----- | ------------------------------------------------------------------------------------ |
| `ending.for-once`           | error | "for" only goes with things to keep doing. "‹phrase›" happens once.                  |
| `ending.for-needs-seconds`  | error | "for" needs how many seconds, like "‹phrase› for 2 seconds".                         |
| `ending.over-not-timed`     | error | "‹phrase›" happens at once, so it can't take time.                                   |
| `ending.over-needs-seconds` | error | "over" needs how many seconds, like "‹phrase› over 2 seconds".                       |
| `ending.with-not-timed`     | error | "with" only goes on a line that takes time.                                          |
| `ending.with-unreadable`    | error | I can't read that timing.                                                            |
| `ending.with-needs-timing`  | error | "with" needs a timing, like "with ease-in" or "with cubic-bezier(0.55, 0, 1, 0.45)". |

### Words in quotes

| Code                | Kind    | What it says                                           |
| ------------------- | ------- | ------------------------------------------------------ |
| `text.needs-quotes` | error   | Words to ‹verb› go in quotes, like ‹lead› "‹written›". |
| `text.empty`        | error   | Put some words in the quotes, like ‹example›.          |
| `text.too-long`     | warning | That's a lot to say. I'll use the first ‹max› letters. |

### A value

| Code                 | Kind    | What it says                                                    |
| -------------------- | ------- | --------------------------------------------------------------- |
| `value.needs-number` | error   | "‹words›" needs a number, not ‹value›, like "‹example›".        |
| `value.too-long`     | warning | A variable holds up to ‹max› letters. I'll use the first ‹max›. |

### How much

| Code               | Kind    | What it says                                    |
| ------------------ | ------- | ----------------------------------------------- |
| `amount.not-whole` | warning | ‹value› isn't a whole number. I'll use ‹whole›. |
| `amount.a-lot`     | warning | ‹value› is a lot. I'll use ‹max›.               |
| `amount.too-big`   | warning | That number is too big. I'll use ‹max›.         |
| `amount.too-short` | warning | ‹value› is too short. I'll use ‹min›.           |
| `amount.too-few`   | warning | ‹value› is too few. I'll use ‹min›.             |

### Answers to pick from

| Code                 | Kind    | What it says                                                                                                 |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| `answers.list-alone` | error   | A list goes after "with" on its own. Write the answers in quotes, or give one list, like "with @‹variable›". |
| `answers.too-few`    | error   | It needs at least ‹min› answers to pick from, like yes or no.                                                |
| `answers.empty`      | error   | Put some words in each answer's quotes.                                                                      |
| `answers.too-many`   | warning | That's a lot of answers. I'll use the first ‹max›.                                                           |
| `answers.too-long`   | warning | An answer can be up to ‹max› letters. I'll cut the longer ones.                                              |

### Settings

| Code           | Kind  | What it says                                                   |
| -------------- | ----- | -------------------------------------------------------------- |
| `look.choices` | error | "‹name›" can be ‹allowed›, like "‹example›".                   |
| `look.needs`   | error | "‹name›" needs ‹needs›, like "‹example›".                      |
| `look.number`  | error | "‹name›" needs a number from ‹min› to ‹max›, like "‹example›". |

### Settings on one line

| Code                  | Kind  | What it says                                                                         |
| --------------------- | ----- | ------------------------------------------------------------------------------------ |
| `my-line.and`         | error | Put each setting on its own line, using =.                                           |
| `my-line.part-unread` | error | "‹part›" doesn't read as a "‹lead›" line. Put each setting on its own line, using =. |

### Keeping values

| Code                      | Kind  | What it says                                                                                                                                   |
| ------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `remember.check-needs-if` | error | "‹line›" checks ‹shown›, so it needs "if" in front: "if ‹line›". To set ‹shown›, write "‹shown› = 3".                                          |
| `remember.how`            | error | To remember something, write "‹shown› = 3", for words, ‹shown› = "hello", or ‹shown› = yes. To change a number, write "‹shown› = ‹shown› + 1". |
| `remember.like`           | error | Write it like this: ‹example›                                                                                                                  |

### Keeping a check

| Code                  | Kind  | What it says                                                           |
| --------------------- | ----- | ---------------------------------------------------------------------- |
| `whether.needs-check` | error | "whether" needs a check after it, like "‹variable› = whether ‹check›". |

### Testing a check

| Code                 | Kind  | What it says                                                  |
| -------------------- | ----- | ------------------------------------------------------------- |
| `test.name-one-line` | error | A test's name goes on one line, like "The door is open".      |
| `test.needs-check`   | error | "test if" needs a check after it, like "test if @count \> 3". |

### Spies

| Code                  | Kind  | What it says                                                                                                                               |
| --------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `spy.outside-test`    | error | A spy is only for a script's tests. It goes in "when testing", or in one of the rules around the tests, like "before test".                |
| `spy.needs-rule`      | error | After "spy on" comes the first line of the rule to spy on, like "‹variable› = spy on ‹rule›", or the name of one of your functions.        |
| `spy.test-rule`       | error | "‹rule›" is one of the rules for testing. A spy is on one of the script's other rules.                                                     |
| `spy.no-rule`         | error | This script has no rule that starts with "‹rule›", so there is nothing to spy on.                                                          |
| `spy.no-function`     | error | This script has no function called "‹name›". After "spy on" comes a function's name, or the first line of a rule, like "‹rule›".           |
| `spy.function-values` | error | A spy is on the function, not on one use of it. Leave the values out here, and give them when you start it: "do ‹variable› with ‹values›". |
| `spy.do-alone`        | error | To start a spy, write "do ‹variable›", and what it is given after "with". A spy is always waited for.                                      |

### Lists

| Code                 | Kind  | What it says                                                                                                                                        |
| -------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list.place-dot`     | error | A place in a list is written with a dot, like @list.2, and not in square brackets.                                                                  |
| `list.unknown-kind`  | error | There's no list of ‹kind›. A list can be of ‹kinds›, like "a list of words".                                                                        |
| `list.setup-written` | error | A list or a record at the top of a script is written out: words, numbers, yes, no and nothing. To put @variables or things in it, set it in a rule. |
| `list.one-kind`      | error | A list keeps one kind of value: all words, or all numbers.                                                                                          |
| `list.mixed`         | error | A list keeps one kind of value: this one has ‹first› and ‹other›.                                                                                   |

### Lists and records written out

| Code                  | Kind  | What it says                                                                                                            |
| --------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------- |
| `written.needs-value` | error | A value is missing here. Take out the comma, or put a value in.                                                         |
| `written.one-value`   | error | Each place here holds one value. A list in it goes in square brackets, like \["a", "b"\], and a function in round ones. |
| `written.yes-no`      | error | "‹word›" is written "‹now›" here: yes, no and nothing are the words.                                                    |
| `written.too-deep`    | error | That's too many lists and records inside each other. Use ‹max› at most.                                                 |
| `written.not-here`    | error | A list or a record can't be written out here. Keep it in a variable first.                                              |

### Math

| Code                    | Kind    | What it says                                                                                        |
| ----------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `math.words`            | error   | Math is for numbers. To show words together, put them in one pair of quotes, like "@first @second". |
| `math.too-deep`         | error   | That's too many brackets inside each other. Use ‹max› at most.                                      |
| `math.open-function`    | error   | I can't find the ")" that closes this "(". Put one after the function.                              |
| `math.open-bracket`     | error   | I can't find the ")" that closes this "(". Put one after the math.                                  |
| `math.percent`          | error   | A % can't go in math. Write the number without it.                                                  |
| `math.function-in-math` | error   | To use a function in math, put it in brackets, like "1 ‹sign› (double with 2)".                     |
| `math.sign-needs-value` | error   | A "‹sign›" needs a number or a @variable after it, like "@count ‹example›".                         |
| `math.stray-close`      | error   | This ")" has no "(" before it.                                                                      |
| `math.sign-needs-sides` | error   | A "‹sign›" needs a number or a @variable on each side, like "@count ‹sign› 2".                      |
| `math.not-here`         | error   | Math can't go in this line. Work it out first, like "@number = ‹math›", then use @number here.      |
| `math.divides-by-zero`  | warning | Dividing by 0 can't be done, so this gives 0. Divide by another number.                             |

### Timings

| Code                    | Kind  | What it says                                                                                             |
| ----------------------- | ----- | -------------------------------------------------------------------------------------------------------- |
| `timing.bezier-numbers` | error | cubic-bezier needs 4 numbers, like cubic-bezier(0.25, 0.1, 0.25, 1).                                     |
| `timing.bezier-range`   | error | In cubic-bezier, the 1st and 3rd numbers must be from 0 to 1.                                            |
| `timing.steps-count`    | error | steps needs a whole number of steps, like steps(4).                                                      |
| `timing.steps-position` | error | After the number, steps can say jump-start, jump-end, jump-none or jump-both, like steps(4, jump-start). |
| `timing.steps-never`    | error | steps(1, jump-none) would never move. Use 2 or more.                                                     |
| `timing.linear-part`    | error | In linear, each part is a number, with a percent after it if you like: linear(0, 0.5 20%, 1).            |
| `timing.linear-percent` | error | In linear, only percents can follow a number, like linear(0, 0.5 20%, 1).                                |
| `timing.linear-numbers` | error | linear needs at least 2 numbers, like linear(0, 0.5 20%, 1).                                             |
| `timing.unknown`        | error | I don't know a timing called "‹name›". Try ease-in, cubic-bezier(…), linear(…) or steps(…).              |

### Checks

| Code                        | Kind  | What it says                                                                                                       |
| --------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------ |
| `check.empty`               | error | "if" needs something to check, like "if @count == 3".                                                              |
| `check.and-or`              | error | Use parentheses to group checks. The order is not, then and, then or.                                              |
| `check.missing-part`        | error | Something to check is missing next to "‹join›".                                                                    |
| `check.comparison-operator` | error | Compare values with ==, !=, \<, \<=, \>, or \>=.                                                                   |
| `check.is-after`            | error | Write a comparison operator after "‹shown›", like "‹example› == yes" or "‹example› \>= 3".                         |
| `check.within-not-distance` | error | Compare numeric distances with \<=, for example my distance to {Door} \<= 5.                                       |
| `check.is-before-within`    | error | Compare a distance with \<=, like "‹shown› \<= 5".                                                                 |
| `check.equals-with-compare` | error | Compare values with ==, !=, \<, \<=, \>, or \>=.                                                                   |
| `check.words-need-is`       | error | "‹shown›" holds words, so compare with == or !=, like "‹shown› == ‹choice›".                                       |
| `check.choices`             | error | "‹shown›" can be compared with ‹choices›.                                                                          |
| `check.against-number`      | error | Check "‹shown›" against a number, like "‹shown› ‹example›".                                                        |
| `check.against-value`       | error | Check "‹shown›" against a number, words in quotes, yes, no, nothing or another @variable, like "‹example› == yes". |
| `check.nothing-needs-is`    | error | Compare nothing with == or !=, like "‹example› == nothing".                                                        |
| `check.things-need-is`      | error | Compare things with == or !=, like "‹example› == {‹id›}". Ordering operators are for numbers.                      |
| `check.yes-no-needs-is`     | error | Compare yes and no with == or !=, like "‹example› == yes". Ordering operators are for numbers.                     |
| `check.words-only-is`       | error | Compare words with == or !=, like "‹example› == "ready"". Ordering operators are for numbers.                      |
| `check.which-list`          | error | Say which list or family, like ""Feb" is in @months" or "@guard is in {Ghosts}".                                   |
| `check.which-family`        | error | Say which family or @variable, like "{‹id›} is in {Ghosts}".                                                       |
| `check.wrong-owner`         | error | "‹example›" is for ‹allowed›.                                                                                      |
| `check.chance`              | error | Write a chance like "a 1 in 3 chance" or "a 30% chance".                                                           |
| `check.equals-elsewhere`    | error | Use == for value equality, like "@count == 3". Registered game predicates keep their own words.                    |
| `check.not-understood`      | error | I don't understand that check. Try one like "@count \>= 3" or "a 1 in 3 chance".                                   |

### `if`

| Code              | Kind    | What it says                                                               |
| ----------------- | ------- | -------------------------------------------------------------------------- |
| `if.empty`        | warning | Nothing happens for "‹check›" yet. Add steps under it.                     |
| `if.else-alone`   | error   | "else" goes on a line of its own, or as "else if", like "else if ‹check›". |
| `if.one-else`     | error   | An "if" has only one "else", and it comes last.                            |
| `if.outside-rule` | error   | An "if" goes under a "when" line, like "‹rule›".                           |

### `else`

| Code         | Kind  | What it says                      |
| ------------ | ----- | --------------------------------- |
| `else.no-if` | error | This "else" has no "if" above it. |

### `repeat`

| Code                       | Kind    | What it says                                                                                                                                                     |
| -------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `repeat.zero-times`        | tip     | This repeats ‹times› times, so the lines under it never run.                                                                                                     |
| `repeat.all-needs-family`  | error   | "repeat all" goes through a family, one at a time, like "repeat all ‹group›".                                                                                    |
| `repeat.until-needs-check` | error   | Say what to repeat until, like "repeat until ‹check›".                                                                                                           |
| `repeat.while`             | error   | A repeat goes on "until" a check is true. Turn the check round, like "repeat until not ‹check›".                                                                 |
| `repeat.needs-times`       | error   | "repeat" needs how many times, like "repeat 3 times" or "repeat @count times". Or write "repeat forever", or "repeat until" and a check.                         |
| `repeat.needs-end`         | error   | This "repeat" needs an "end" line after the steps it repeats.                                                                                                    |
| `repeat.empty`             | warning | Nothing to repeat yet. Add steps between "repeat" and "end".                                                                                                     |
| `repeat.all-one-thing`     | error   | "repeat all" goes through a family, like "repeat all ‹group›". {‹id›} is one thing.                                                                              |
| `repeat.all-not-family`    | error   | "repeat all" goes through a family, like "repeat all ‹group›". {‹id›} isn't one.                                                                                 |
| `repeat.for-in-names`      | error   | After "repeat for" comes a @variable for each value, like "‹example›", or one for its place and one for the value, like "repeat for @number, @month in @months". |
| `repeat.for-in-plain`      | error   | A "repeat for" has @variables of its own, so they need plain names, like "@month".                                                                               |
| `repeat.for-in-different`  | error   | The place and the value need different names, like "repeat for @number, @month in @months".                                                                      |
| `repeat.for-in-list`       | error   | After "in" comes a list's @variable or a family, like "‹example›" or "repeat for @ghost in {Ghosts}".                                                            |
| `repeat.for-in-list-name`  | error   | @‹name› is the list, so the repeat's own @variables need other names, like "repeat for @month in @months".                                                       |
| `repeat.counter-variable`  | error   | After "repeat for" comes the @variable that counts, like "‹example›".                                                                                            |
| `repeat.counter-plain`     | error   | A "repeat for" counts with a @variable of its own, so it needs a plain name, like "@count".                                                                      |
| `repeat.counter-ends`      | error   | Say what @‹name› counts from and to, with numbers or @variables, like "‹shown›".                                                                                 |
| `repeat.counter-by`        | error   | After the "to" number, only "by" can come, with how much to count by each time, like "‹shown› by 2".                                                             |
| `repeat.counter-by-zero`   | error   | Count by more than 0, like "by 2". It counts down by itself when the "from" number is bigger.                                                                    |

### Each one of a family

| Code                  | Kind  | What it says                                                        |
| --------------------- | ----- | ------------------------------------------------------------------- |
| `each.outside-repeat` | error | {‹id›} only works inside a "repeat all", like "repeat all ‹group›". |

### `stop repeating`

| Code                   | Kind  | What it says                                  |
| ---------------------- | ----- | --------------------------------------------- |
| `break.outside-repeat` | error | "stop repeating" only goes inside a "repeat". |

### `end`

| Code                   | Kind    | What it says                                                    |
| ---------------------- | ------- | --------------------------------------------------------------- |
| `end.names-one`        | warning | Use a bare "end". This one closes the "‹word›" on line ‹line›.  |
| `end.closes-other`     | warning | This "end" closes the "‹word›" on line ‹line›, not a "‹label›". |
| `end.nothing-to-close` | error   | This "end" has nothing to close.                                |

### Blocks

| Code                 | Kind | What it says                                                                                           |
| -------------------- | ---- | ------------------------------------------------------------------------------------------------------ |
| `block.still-inside` | tip  | This line is still inside the "‹word›" on line ‹line›. If it shouldn't be, add an "end" line above it. |

### Rules

| Code         | Kind    | What it says                                                      |
| ------------ | ------- | ----------------------------------------------------------------- |
| `rule.twice` | warning | There's already a "‹rule›" on line ‹line›. Only that one is used. |
| `rule.empty` | warning | Nothing happens "‹rule›" yet. Add steps under it.                 |

### `when`

| Code                       | Kind  | What it says                                                                                                                                                                                            |
| -------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `when.check-not-for-owner` | error | My rules start when something happens, like "‹rule›", so I can't wait for a check to come true. The script that changes it can broadcast a message, and a rule here can start with that message's name. |
| `when.chance`              | error | A chance can't start a rule. Try "every 3 seconds", then "if a 1 in 3 chance" under it.                                                                                                                 |
| `when.missing`             | error | Start it with "when", like "when ‹line›".                                                                                                                                                               |
| `when.no-broadcast-meant`  | tip   | No script sends broadcast "‹name›". Did you mean "‹better›"?                                                                                                                                            |
| `when.no-broadcast`        | tip   | No script sends broadcast "‹name›" yet, so this never happens.                                                                                                                                          |

### `every`

| Code                    | Kind  | What it says                                                                                              |
| ----------------------- | ----- | --------------------------------------------------------------------------------------------------------- |
| `every.only-and`        | error | An "every" line can only join its checks with "and". To check one thing or another, put an "if" under it. |
| `every.and-needs-check` | error | Something to check is missing after "and", like "every 3 seconds and @count == 3".                        |

### The top of a script

| Code               | Kind  | What it says                                                                              |
| ------------------ | ----- | ----------------------------------------------------------------------------------------- |
| `top.no-functions` | error | Functions and filters can't go in a line at the top of a script. Put this line in a rule. |

### Where steps go

| Code                         | Kind  | What it says                                                                                                             |
| ---------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------ |
| `step.property-outside-rule` | error | "‹shown›" is a step, so it goes under a "when" line, like "‹rule›".                                                      |
| `step.outside-rule`          | error | Steps need a "when" line above them, like "‹rule›".                                                                      |
| `step.after-end`             | error | This is after the "end" on line ‹line›, so it isn't part of any "when". Take out that "end", or add a "when" above this. |

### `log`

| Code               | Kind    | What it says                                                                                         |
| ------------------ | ------- | ---------------------------------------------------------------------------------------------------- |
| `log.does-nothing` | warning | "log" in front of "‹what›" does nothing. Put it in front of a step, a "when", an "if" or a "repeat". |

### Making functions

| Code                      | Kind    | What it says                                                                                                           |
| ------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------- |
| `learn.name-plain`        | error   | A function's name is plain words, like "learn to greet". Its @values come after "with".                                |
| `learn.needs-name`        | error   | "learn to" needs a name for the new function, like "learn to greet".                                                   |
| `learn.name-builtin`      | error   | "‹name›" is one of Splat Script's own words, so a function's name can't start with it. Pick another name.              |
| `learn.name-is-builtin`   | error   | "‹name›" is one of Splat Script's own functions. Pick another name.                                                    |
| `learn.filter-needs-name` | error   | A filter needs a name after "filter", like "learn the filter shout with @words".                                       |
| `learn.filter-builtin`    | error   | "‹name›" is one of Splat Script's own filters. Pick another name.                                                      |
| `learn.values-commas`     | error   | Part a function's @values with commas, not "and", like "learn to ‹name› with @count, @message".                        |
| `learn.values-variables`  | error   | After "with", name the function's values as @variables, like "learn to ‹name› with @count, @message".                  |
| `learn.value-twice`       | error   | @‹name› is named twice after "with".                                                                                   |
| `learn.values-after-with` | error   | Name the function's values after "with", like "with @count, @message", or leave "with" out.                            |
| `learn.filter-one-value`  | error   | A filter takes one value, the one before "then": name it after "with", like "learn the filter ‹name› with @words".     |
| `learn.name-shape-word`   | error   | A function's name can't start with "‹word›": Splat Script uses it. Try another name.                                   |
| `learn.name-like-word`    | error   | "‹name›" is too like Splat Script's own "‹example›". Give your function another name.                                  |
| `learn.name-and-go`       | error   | A function's name can't end in "and go": that's how a line says not to wait. Try another name.                         |
| `learn.twice`             | error   | There's already a function called "‹name›", on line ‹line›. Give this one another name.                                |
| `learn.needs-end`         | error   | "learn to ‹name›" needs an "end" line after its steps. A function can't have "when" lines.                             |
| `learn.empty`             | warning | "‹name›" has no steps yet. Add them before "end".                                                                      |
| `learn.taken`             | error   | A script this one runs with already makes a function called "‹name›". Use that one, or give this one another name.     |
| `learn.calls-itself`      | error   | "‹name›" ends up calling itself, so it would never finish. A function can't use itself, even through another function. |

### A function's own variables

| Code                     | Kind  | What it says                                                                                    |
| ------------------------ | ----- | ----------------------------------------------------------------------------------------------- |
| `local.outside-function` | error | "local" only goes inside a function or a rule, before its "end". Everywhere else, leave it out. |
| `local.needs-set`        | error | "local" goes in front of a line that gives a variable a value, like "local @‹name› = 0".        |
| `local.not-plain`        | error | "local" goes right in front of a plain @variable, like "local @count = 0".                      |
| `local.taken`            | error | @‹name› already belongs to this ‹where›. Leave out "local" to change it, or pick another name.  |

### Importing

| Code                    | Kind    | What it says                                                                                     |
| ----------------------- | ------- | ------------------------------------------------------------------------------------------------ |
| `import.needs-name`     | error   | Write one name in quotes after "import", like "import "treasure"".                               |
| `import.has-ending`     | error   | Leave ".splatscript" out of the name: "import "‹name›"".                                         |
| `import.not-first`      | error   | An "import" goes at the top of the script, above everything else.                                |
| `import.not-found`      | error   | I can't find "‹name›" to import.                                                                 |
| `import.circle`         | error   | These imports go round in a circle, so they would never finish: ‹circle›.                        |
| `import.library-stops`  | error   | "‹name›" can't be imported because of line ‹line› of "‹library›": ‹why›                          |
| `import.twice`          | warning | "‹name›" is imported already, so this line does nothing.                                         |
| `import.only-functions` | warning | Only functions come in from "‹name›". Its rules and settings do nothing here.                    |
| `import.has-errors`     | warning | "‹name›" has an error on line ‹line›, so some of it may not work: ‹why›                          |
| `import.same-function`  | error   | "‹first›" and "‹second›" both have a function called "‹name›", so I can't tell which one to use. |

### Features

| Code          | Kind  | What it says                        |
| ------------- | ----- | ----------------------------------- |
| `feature.off` | error | This game has ‹feature› turned off. |

### Files

| Code                      | Kind  | What it says                                                                                                            |
| ------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------- |
| `file.says-of`            | error | The words of a file take "of": the ‹what› of "…". ("in" is for a value: the words in "…", the names in @record.)        |
| `file.only-json`          | error | A script can only write JSON: write the json of @scores to "scores.json".                                               |
| `file.needs-quotes`       | error | The name of the file to write goes in quotes, and can have a @variable in it: write the json of @game to "@name.json".  |
| `file.needs-ending`       | error | "‹name›" needs ‹ending› at its end: that is the kind of file this reads and writes.                                     |
| `file.bad-name`           | error | "‹name›" can't be a file here. A name is for a file in the game's own folder, like "dialog.json" or "town/dialog.json". |
| `file.needs-written-name` | error | At the top of a script a file's name is written out: the ‹what› of "example‹ending›". Use a variable for it in a rule.  |

### The window

| Code                    | Kind  | What it says                                                                                                        |
| ----------------------- | ----- | ------------------------------------------------------------------------------------------------------------------- |
| `window.no-color`       | error | "‹written›" isn't a color. Use a color's name, like "green", or its code, like "#FF0000".                           |
| `window.no-state`       | error | "‹written›" isn't something a window can be. Use ‹states›.                                                          |
| `window.icon-png`       | error | An icon is a PNG picture of the game's, with a name that ends in .png, like "icons/game.png".                       |
| `window.no-perspective` | error | "‹written›" isn't a perspective. Use ‹perspectives›.                                                                |
| `window.written-out`    | error | Write out what "‹said›" is, like this: ‹said› = ‹example›. It is read before the game starts.                       |
| `window.no-direction`   | error | "‹written›" isn't a way to face. Use ‹directions›.                                                                  |
| `window.no-picture`     | error | "‹written›" can't be a picture's name. A name is one line, of 64 letters at most.                                   |
| `window.at-top`         | error | "‹said›" goes at the top of the window's script, above its rules and functions. It is set once, for the whole game. |

### Using functions

| Code                    | Kind    | What it says                                                                                                    |
| ----------------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| `call.takes-nothing`    | error   | "‹name›" takes nothing: write just "‹name›".                                                                    |
| `call.no-such-value`    | error   | "‹name›" has no @‹given›. Its values are ‹values›.                                                              |
| `call.value-twice`      | error   | @‹name› is given twice.                                                                                         |
| `call.needs-too`        | error   | "‹name›" needs ‹values› too.                                                                                    |
| `call.needs-with`       | error   | After a function's name comes "with" and its values, like "(double with 2)".                                    |
| `call.unknown-function` | error   | I don't know a function called "‹name›". Brackets hold math, like (2 + 2), or a function, like (double with 2). |
| `call.values-commas`    | error   | The values for ‹usage› are parted by commas, not "and".                                                         |
| `call.values-named`     | error   | Give every value its name, like "@‹name› = 2", or give them all in order with no names.                         |
| `call.values-kinds`     | error   | The values for ‹usage› are numbers, words in quotes or @variables, with commas between.                         |
| `call.needs-values`     | error   | "‹name›" needs ‹things›: ‹values›. Write ‹usage› with values in their place.                                    |
| `call.family-secret`    | error   | "‹name›" is the family's secret. Only the family's script can use it.                                           |
| `call.shared-secret`    | error   | "‹name›" is another script's secret. Only that script can use it.                                               |
| `call.idle-step`        | warning | "‹name›" has a step ‹owner› can't do, so it does nothing here: ‹steps›.                                         |
| `call.idle-steps`       | warning | "‹name›" has steps ‹owner› can't do, so they do nothing here: ‹steps›.                                          |
| `call.gives-nothing`    | warning | "‹name›" doesn't give anything back, so this gets nothing. Add a "give back" line to it.                        |

### Where functions go

| Code                | Kind  | What it says                                                                                                           |
| ------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------- |
| `function.in-when`  | error | A function can't go in a "when" line: a "when" is checked many times a second. Use it in an "if" under the "when".     |
| `function.at-top`   | error | A function can't go in a line at the top of a script. Use it under a "when" line.                                      |
| `function.not-here` | error | A function can't go in this line. Get what it gives back first, like "@number = double with 2", then use @number here. |

### `give back`

| Code                         | Kind  | What it says                                                                        |
| ---------------------------- | ----- | ----------------------------------------------------------------------------------- |
| `give-back.needs-value`      | error | "give back" needs a value after it, like "give back @count" or "give back @a + @b". |
| `give-back.outside-function` | error | "give back" only goes inside a function, between "learn to …" and "end".            |

### Built-in functions

| Code                    | Kind  | What it says                                                                                                    |
| ----------------------- | ----- | --------------------------------------------------------------------------------------------------------------- |
| `builtin.takes-nothing` | error | "‹name›" takes nothing after it.                                                                                |
| `builtin.needs-one`     | error | "‹name›" needs one value after it. Write it like "‹example›".                                                   |
| `builtin.list-and-or`   | error | The values after "‹name›" are parted by commas, never "and" or "or". Write it like "‹example›".                 |
| `builtin.needs-values`  | error | "‹name›" needs values after it, with commas between. Write it like "‹example›".                                 |
| `builtin.needs-two`     | error | "‹name›" needs two or more values after it, with commas between. Write it like "‹example›".                     |
| `builtin.of-list`       | error | "‹name›" needs a place in the list, "of" and the list, like "item 2 of @months".                                |
| `builtin.one-variable`  | error | "‹name›" needs one @variable after it. Write it like "‹example›".                                               |
| `builtin.replace`       | error | "‹name›" needs what to find, "with" what to put there, and "in" which words. Write it like "‹example›".         |
| `builtin.given`         | error | "‹name›" gets its values right after it, parted by commas, with no "with": ‹values›. Write it like "‹example›". |
| `builtin.divide`        | error | "‹name›" needs one number divided by another. Write it like "‹example›".                                        |

### Filters

| Code                  | Kind  | What it says                                                                              |
| --------------------- | ----- | ----------------------------------------------------------------------------------------- |
| `then.needs-value`    | error | "then" comes after a value, like "@name then upper case".                                 |
| `then.one-value`      | error | Before "then" goes one value: a number, words in quotes, a @variable, math or a function. |
| `then.unknown-filter` | error | I don't know a filter called "‹name›". After "then" goes one of ‹filters›.                |
| `then.needs-filter`   | error | After "then" comes a filter, like "then upper case".                                      |

### Code in quotes

| Code                   | Kind  | What it says                                                                                                                                                              |
| ---------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `words.open-bracket`   | error | I can't find the ")" that closes the "(" in these words. For a plain "(", write \\(.                                                                                      |
| `words.code-unread`    | error | The code in brackets in these words can't be read: "(‹code›)". It can be a value, math or a function, like "(@name then upper case)".                                     |
| `words.function-plain` | tip   | "(‹code›)" shows just as it's written. To show its answer, keep it in a @variable first, like "@answer = ‹code›", and write "(@answer)" here. For a plain "(", write \\(. |
| `words.path-plain`     | tip   | "‹path›" shows all of ‹variable›, and then "‹rest›". To show what is inside it, put round brackets around it: "(‹path›)".                                                 |

### Broadcasting

| Code                          | Kind  | What it says                                                                           |
| ----------------------------- | ----- | -------------------------------------------------------------------------------------- |
| `broadcast.needs-name`        | error | Name the message in quotes, like broadcast "alarm".                                    |
| `broadcast.name-one-line`     | error | A message's name goes on one line, like "alarm".                                       |
| `broadcast.values-named`      | error | Give every value its name, like "@count = 5", or give them all in order with no names. |
| `broadcast.values-after-with` | error | After the name comes "with" and the values, like broadcast "‹name›" with @count = 5.   |
| `broadcast.no-when-meant`     | tip   | No script has a when "‹name›". Did you mean "‹better›"?                                |
| `broadcast.no-when`           | tip   | No script has a when "‹name›" yet, so nothing hears this.                              |

### What a message brought

| Code                          | Kind  | What it says                                                                                                                   |
| ----------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------ |
| `message.brought-only-like`   | error | "message ‹thing›" only works in a rule that brings it, like ‹rules›.                                                           |
| `message.brought-only`        | error | "message ‹thing›" only works in a rule that brings it.                                                                         |
| `message.read-only`           | error | "‹shown›" can be read, not changed. Keep it in a @variable of your own: @value = ‹shown›.                                      |
| `message.in-function`         | error | "‹written›" only works in a rule, not in a function. Give it to the function as a value.                                       |
| `message.target-outside-like` | error | {message target} only works in a rule like "‹example›", where the game says which one it happened to.                          |
| `message.target-outside`      | error | {message target} only works in a rule the game starts at one thing.                                                            |
| `message.target-needs-braces` | error | Put it in braces: {message target}.                                                                                            |
| `message.not-sent-meant`      | tip   | No message brings @‹name› here. Did you mean message @‹better›?                                                                |
| `message.not-sent`            | tip   | No message brings @‹name› here, so message @‹name› is nothing. To say the word "message" in front of @‹name›, write \\message. |

### The sender

| Code                 | Kind  | What it says                                                                          |
| -------------------- | ----- | ------------------------------------------------------------------------------------- |
| `sender.in-function` | error | {sender} only works in a rule, not in a function. Give it to the function as a value. |

### `stop the message`

| Code                         | Kind  | What it says                                                             |
| ---------------------------- | ----- | ------------------------------------------------------------------------ |
| `stop-message.outside-heard` | error | "stop the message" only goes in a "when" with a name, like when "alarm". |

### Starting a rule

| Code            | Kind  | What it says                                                                                       |
| --------------- | ----- | -------------------------------------------------------------------------------------------------- |
| `do.needs-rule` | error | After "do" comes a rule's first line, like "do ‹rule›".                                            |
| `do.no-rule`    | error | This script has no rule that begins "‹rule›". "do" runs a rule you wrote, found by its first line. |
| `do.rule-test`  | error | The rules for testing start on their own. Nothing else can start one.                              |
| `do.and-go`     | error | A rule started this way is always waited for. Take off "and go".                                   |

### Telling others

| Code                    | Kind  | What it says                                                                                                      |
| ----------------------- | ----- | ----------------------------------------------------------------------------------------------------------------- |
| `tell.needs-step-like`  | error | ‹who› needs something to do, like "‹who› ‹step›".                                                                 |
| `tell.one-at-a-time`    | error | One character at a time: tell ‹who› what to do, then ‹next› on the next line.                                     |
| `tell.family-needs-all` | error | ‹told› is a family. Write "all ‹told› ‹said›" to tell every one of them.                                          |
| `tell.all-not-family`   | error | "all" goes in front of a family's name, and ‹told› isn't a family. Write "‹told› ‹said›".                         |
| `tell.not-character`    | error | ‹told› isn't a character. Only characters can be told what to do.                                                 |
| `tell.self`             | tip   | ‹told› is this character. Just write "‹said›".                                                                    |
| `tell.secret`           | error | "‹name›" is ‹told›'s secret. Only ‹told› can use it.                                                              |
| `tell.their-property`   | error | Only ‹told›'s own script can set its ‹property›. Write a function there that does it, and tell ‹told› to do that. |
| `tell.unknown-meant`    | error | ‹told› doesn't know how to "‹said›". Did you mean "‹name›"?                                                       |
| `tell.unknown-like`     | error | ‹told› doesn't know how to "‹said›". Tell it one of its functions, or a step like "‹step›".                       |
| `tell.rushed`           | tip   | Take off "and go", or ‹who› won't finish this before the next line.                                               |
| `tell.needs-step`       | error | ‹who› needs something to do.                                                                                      |
| `tell.unknown`          | error | ‹told› doesn't know how to "‹said›". Tell it one of its functions.                                                |

### Families

| Code                   | Kind  | What it says                                                                                |
| ---------------------- | ----- | ------------------------------------------------------------------------------------------- |
| `family.and-go`        | error | "parent" always waits for the family's steps. Take off "and go".                            |
| `family.whole-line`    | error | After "parent" comes nothing, a rule's first line, or one of the family's functions.        |
| `family.not-for-owner` | error | "parent", {Family} and {Siblings} are for things in a family.                               |
| `family.is-family`     | error | This is the family's own script, so it has no parent.                                       |
| `family.only-in-when`  | error | "parent" on its own only goes in a "when" rule. Here, say which rule, like "parent ‹rule›". |
| `family.none-yet`      | tip   | This isn't in a family yet, so ‹written› does nothing here.                                 |
| `family.no-rule-named` | tip   | The {‹family›} family has no "‹rule›", so this does nothing here.                           |
| `family.use-parent`    | error | To run the family's steps, write "parent", like "‹now›".                                    |
| `family.not-a-list`    | error | {Family} is not a list. For the others in the family, write {Siblings}.                     |
| `family.not-a-value`   | error | {Family} can't be kept, compared or changed. It only goes after "is in".                    |
| `family.no-rule`       | tip   | The family has no "‹rule›", so this does nothing here.                                      |

### The family's functions

| Code                    | Kind  | What it says                                                         |
| ----------------------- | ----- | -------------------------------------------------------------------- |
| `parent.not-a-function` | error | "parent" runs one of the family's functions, and "‹said›" isn't one. |

### IDs

| Code                    | Kind  | What it says                                                                                               |
| ----------------------- | ----- | ---------------------------------------------------------------------------------------------------------- |
| `id.me-taken`           | error | {me} now means this exact script owner. Rename the thing whose Script ID is "me" before using this script. |
| `id.family-taken`       | error | {‹id›} now means something in every script. Rename the thing whose ID is "‹id›" before using this script.  |
| `id.no-part`            | error | {‹id›} has no part called "‹part›". It has ‹parts›.                                                        |
| `id.no-parts`           | error | {‹id›} has no parts.                                                                                       |
| `id.shared`             | error | More than one thing is called {‹id›}: ‹where›. Give each its own ID.                                       |
| `id.unknown-part-meant` | error | There's no {‹id›}. Did you mean ‹better›?                                                                  |
| `id.unknown-meant`      | error | Nothing in this game is called {‹id›}. Did you mean ‹better›?                                              |
| `id.unknown`            | error | Nothing in this game is called {‹id›}.                                                                     |

### Named things

| Code                 | Kind  | What it says                          |
| -------------------- | ----- | ------------------------------------- |
| `entity.wrong-owner` | error | {‹id›} can't be named in this script. |

### Parts

| Code                   | Kind  | What it says                                          |
| ---------------------- | ----- | ----------------------------------------------------- |
| `parts.whole-not-told` | error | {‹own›} names the whole thing. Name one of its parts. |

### Properties

| Code                   | Kind    | What it says                                                                                          |
| ---------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `property.always-zero` | error   | ‹shown› is always 0. Measure to something else.                                                       |
| `property.not-set`     | warning | This doesn't change ‹shown›. Only a @variable can be set like this.                                   |
| `property.set-with`    | warning | This doesn't change ‹shown›. Say what it becomes, like "‹shown› = ‹shown› + 1".                       |
| `property.own-script`  | tip     | This is {‹id›}'s own script, so write "‹mine›".                                                       |
| `property.family`      | error   | {‹id›} is a family, so it isn't in one place. Give one of its members an ID of its own, and use that. |
| `property.everywhere`  | error   | {‹id›} is ‹kind›, so it isn't in one place. Use the ID of a thing in it.                              |
| `property.wrong-owner` | error   | "‹shown›" can't be read in this script.                                                               |
| `property.many`        | error   | {‹id›} is more than one thing, so it isn't in one place.                                              |

### Another script's variables

| Code                  | Kind  | What it says                                                                        |
| --------------------- | ----- | ----------------------------------------------------------------------------------- |
| `their.own-script`    | tip   | This is {‹id›}'s own script, so write @‹name›.                                      |
| `their.no-variables`  | error | {‹id›} has no @variables of its own.                                                |
| `their.secret`        | error | @‹name› is a secret of {‹id›}'s. Only its own script can use it.                    |
| `their.unknown-meant` | error | {‹id›} has no @‹name›. Did you mean @‹near›?                                        |
| `their.unknown-has`   | error | {‹id›} has no @‹name›. It has ‹variables›.                                          |
| `their.unknown`       | error | {‹id›} has no @‹name›. Give it one at the top of its script, like "my @‹name› = 5". |

### Variables

| Code                 | Kind    | What it says                                |
| -------------------- | ------- | ------------------------------------------- |
| `variable.never-set` | warning | Nothing sets @‹name›. Did you mean @‹near›? |

### Paths

| Code                | Kind  | What it says                                                                                                                                       |
| ------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path.one-value`    | error | "‹piece›" isn't one name or number to look for. After a dot goes a name, like "@people.Baker", or a @variable that holds one, like "@people.@who". |
| `path.no-functions` | error | Only a @variable or a sum can go in "‹piece›", not a function or a check. Keep the answer in a @variable first, like "@people.@who".               |
| `path.not-here`     | error | "‹path›" can't go at the top of a script, only a whole variable like "‹variable›". Set "‹path›" in a rule instead.                                 |

### `remove`

| Code                | Kind  | What it says                                                                                               |
| ------------------- | ----- | ---------------------------------------------------------------------------------------------------------- |
| `remove.needs-path` | error | Say what to take out of ‹variable›, like "remove ‹variable›.2". To empty it, write "‹variable› = nothing". |

### Records

| Code                | Kind  | What it says                                                                      |
| ------------------- | ----- | --------------------------------------------------------------------------------- |
| `record.two-braces` | error | A record is written in two braces: {{ and }}. One brace is a thing's ID.          |
| `record.needs-name` | error | Each value in a record has a name and a colon in front of it, like name: "Alice". |
| `record.name-twice` | error | This record has the name "‹name›" twice.                                          |
| `record.no-things`  | error | A record can't hold {‹id›}. Keep its name in quotes, like "‹id›".                 |
| `record.says-names` | error | A record has names, not keys. Write "the names in @‹name›".                       |
| `record.no-kind`    | error | A record can hold any kind of value, so write just "empty record".                |

### Kinds of value

| Code                          | Kind             | What it says                                                                                                                    |
| ----------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `type.starts-at`              | warning          | @‹name› starts at ‹declared› ‹place›, so it can't hold ‹type›. A @variable keeps one kind of value.                             |
| `type.changes`                | warning          | @‹name› gets ‹type› here, and ‹other› ‹place›. A @variable keeps one kind of value.                                             |
| `type.not-things`             | error            | @‹name› holds ‹type›, not things.                                                                                               |
| `type.list-of-things`         | error            | @‹name› holds a list of things. ‹fix›                                                                                           |
| `type.lists-not-compared`     | error            | Lists can't be under or over each other: only numbers can. To count a list, use "the number of @‹name›".                        |
| `type.things-not-compared`    | error            | Things can't be under or over each other: only numbers can. Check them with == or !=.                                           |
| `type.never-equal`            | error            | This checks whether ‹left› is ‹right›, which is never true.                                                                     |
| `type.in-not-list`            | error or warning | @‹name› holds ‹type›, not a list. "is in" checks whether a list has a value.                                                    |
| `type.in-words`               | error            | @‹name› holds words, not a list, and "is in" never looks inside words. To look inside them, write "contains @‹name›, …".        |
| `type.check-not-yes-no`       | error            | "‹name›" gives back ‹type›, not yes or no, so this check is never true. Compare what it gives back, with == or \>.              |
| `type.math-on-thing`          | error            | @‹name› holds ‹type›, and math is for numbers.                                                                                  |
| `type.builtin-holds`          | error or warning | @‹name› holds ‹type›, and "‹builtin›" is for ‹wants›.                                                                           |
| `type.builtin-is`             | error or warning | This is ‹type›, and "‹builtin›" is for ‹wants›.                                                                                 |
| `type.no-names`               | warning          | @‹name› holds ‹type›, and only a record has names.                                                                              |
| `type.no-values`              | warning          | @‹name› holds ‹type›, not a record or a list.                                                                                   |
| `type.holds-not-list`         | error or warning | @‹name› holds ‹type›, not a list.                                                                                               |
| `type.is-not-list`            | error or warning | This is ‹type›, not a list.                                                                                                     |
| `type.holds-not-list-letters` | error or warning | @‹name› holds ‹type›, not a list. To count its letters, write "the number of letters in @‹name›".                               |
| `type.is-not-list-letters`    | error or warning | This is ‹type›, not a list. To count its letters, write "the number of letters in @words".                                      |
| `type.item-place`             | error or warning | An item's place in the list is a number, like "item 2 of @‹name›".                                                              |
| `type.repeat-not-list`        | warning          | @‹name› holds ‹type›, not a list, so this goes round once.                                                                      |
| `type.answers-one`            | error            | @‹name› holds ‹type›, which is one answer, and asking needs at least 2. Give a list, like "@‹name› = \["yes", "no", "maybe"\]". |
| `type.answers-things`         | error            | @‹name› holds ‹type›. Answers are words or numbers, like "@‹name› = \["yes", "no", "maybe"\]".                                  |
| `type.list-place-one`         | error            | One place in a list holds one value, not a list.                                                                                |
| `type.add-not-list`           | error            | @‹name› holds ‹type›, not a list. Make it a list first, like "@‹name› = \["a", "b"\]".                                          |
| `type.never-in-list`          | warning          | @‹name› holds ‹type›, so ‹given› is never in it.                                                                                |
| `type.not-a-thing`            | error            | @‹name› holds ‹type›, not a thing.                                                                                              |
| `type.wrong-kind`             | error            | @‹name› holds ‹kind›, and only ‹what›.                                                                                          |
| `type.family-differs-named`   | warning          | @‹name› is ‹type› in the ‹family› family, so this one should be too: the family's lines use it.                                 |
| `type.family-differs`         | warning          | @‹name› is ‹type› in the family, so this one should be too: the family's lines use it.                                          |

### Old wordings

| Code                   | Kind  | What it says                                                                                      |
| ---------------------- | ----- | ------------------------------------------------------------------------------------------------- |
| `retired.now-says`     | error | Splat Script now says "‹now›" instead of "‹old›".                                                 |
| `retired.not-in-front` | error | Splat Script now puts "not" in front of the check instead of "‹old›", like "if not @done == yes". |

### The whole script

| Code                | Kind  | What it says                                                            |
| ------------------- | ----- | ----------------------------------------------------------------------- |
| `script.unreadable` | error | I couldn't read this script. Try taking out the last thing you changed. |

<!-- /table -->
