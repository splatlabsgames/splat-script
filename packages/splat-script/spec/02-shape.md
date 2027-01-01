# 2. Shape

A script is a list of **rules**, **functions** and **settings**. A rule says
when something happens and what to do then. A function is steps with a name, to
use from other places. A setting says how the script's owner starts out.

## Canonical syntax

New scripts use symbols for binding and value comparison. Write `=` for an
assignment and one of `==`, `!=`, `<`, `<=`, `>` or `>=` for a comparison. The
reader rejects the older `is`, `equals`, `under`, `over`, `more than`,
and similar spellings; the migration tool converts unambiguous old source.
All normal parsing and execution use this grammar. `parseStrict` is an explicit
alias of `parse`, not a separate language mode. Incomplete blocks never run.

```text
my @visits = 0

when I start
  @visits = @visits + 1
  if @visits >= 3
    log "Welcome back!"
  end
end
```

<!-- script
logs:
  Fresh bread!
-->

```splatscript
my color = red

learn to call out with @what
  log "Fresh @what!"
end

when I start
  call out with "bread"
end
```

<!-- gives -->

It logs:

```text
Fresh bread!
```

<!-- /gives -->

## How the grammar is written

Each chapter gives its part of the grammar, and
[chapter 12](12-reference.md#grammar) has it all in one place. It is written over
the pieces of [chapter 1](01-text.md), so the words that are left out, comments
and empty lines are already gone.

| Written    | Means                                  |
| ---------- | -------------------------------------- |
| `"when"`   | That word or sign                      |
| `WORD`     | Any word                               |
| `NUMBER`   | A number                               |
| `PERCENT`  | A number with a `%`                    |
| `TEXT`     | Words in quotes                        |
| `VARIABLE` | A variable's name, `@coins`            |
| `NAME`     | A plain name right after a dot         |
| `ID`       | An ID, `{Baker}`                       |
| `SIGN`     | Any sign                               |
| `NEWLINE`  | The end of a line                      |
| `[ a ]`    | `a`, or nothing                        |
| `{ a }`    | `a` any number of times, or not at all |
| `a \| b`   | One or the other                       |
| `a - b`    | `a`, but not when it is also `b`       |

Commas separate values and arguments only where the grammar permits them.

The grammar says which scripts have the right shape. It can't say which words a
game has, so a line it allows can still be one no game understands. The rules in
words around it are part of this specification too.

## Rules

A rule starts with an **event**: a line that begins with `when`, `every`,
`after` or `before`. The lines under it are its steps, down to its own bare `end`. Close it before starting the next rule or function.

```ebnf
script   = { import } { rule | function | setting }
rule     = [ note ] event NEWLINE { block } end
note     = "log" | "debug"
event    = "when" ( TEXT | check | duration passed | "testing" [ TEXT ]
           | game-words )
         | "every" duration { "and" part }
         | "after" ( duration | "test" | "testing" )
         | "before" ( "test" | "testing" )
passed   = "pass" | "passes" | "have" "passed" | "elapse" | "elapses"
```

`before` starts only `before test` and `before testing`, two of the rules for
[tests](06-steps.md#tests). `every` and `after` keep time. `when 3 seconds pass` is another way to write
`after 3 seconds`. `when "alarm"` hears a [broadcast](07-messages.md), and
`when @coins >= 3` starts when a [check](05-checks.md) comes true. Every
other event is the game's.

A registered event keeps its literal words. For example, if a game defines
`when the game is over`, `over` is part of that event name; `>` cannot replace it.
Comparison symbols are used between values in a check.

A script can have each event line once. A second rule with the same line is left
out, with the warning `rule.twice`. In some games' scripts every one counts:
see [owners](10-vocabulary.md#owners).

<!-- script
problems: warning rule.twice on 4
logs:
  first
-->

```splatscript
when I start
  log "first"
end
when I start
  log "second"
end
```

<!-- gives -->

A reader gives this problem:

- warning `rule.twice` on line 4

It logs:

```text
first
```

<!-- /gives -->

An event with no steps under it is allowed, with the warning `rule.empty`.

## Functions

A function starts with `learn` and needs an `end`. The words after `learn` are
its name, and the variables after `with` are the values it takes.
[Chapter 4](04-math-and-functions.md#functions-of-your-own) says what one does.

```ebnf
function = [ note ] learn NEWLINE { block } end
learn    = [ "secret" ] "learn" ( [ "to" ] name [ "with" takes ]
         | "filter" name "with" VARIABLE )
name     = ( plain - ( "to" | reserved ) ) { plain }
plain    = WORD - "with"
takes    = VARIABLE { "," VARIABLE }
```

## Imports

A script can begin with the names of [libraries](04-math-and-functions.md#libraries),
whose functions it uses.

```ebnf
import   = [ note ] "import" TEXT NEWLINE
```

They come before every rule, function and setting. `import` is a
[feature](09-running.md#features), so a game can have it turned off.

## Blocks

`if` and `repeat` are lines with steps of their own under them.

```ebnf
block    = if end | repeat | step NEWLINE
if       = [ note ] "if" check NEWLINE { block }
           { [ note ] "else" "if" check NEWLINE { block } }
           [ [ note ] "else" NEWLINE { block } ]
repeat   = [ note ] "repeat" [ rounds ] NEWLINE { block } end
end      = [ note ] "end" NEWLINE
```

- An `else` belongs to the nearest `if` above it that is still open. An `if` can
  have any number of `else if` lines, then one `else`, which comes last.
- Every open block needs its own `end`. A missing one is
  `strict.block.end`; a structurally incomplete script has no executable rules.
- An `if` needs its own `end`, including when it is the last block in a rule.

<!-- script
logs:
  1.0s Warm
-->

```splatscript
when I start
  @oven = 50
  wait 1 second
  if @oven > 90
    log "Hot"
  else if @oven > 40
    log "Warm"
  else
    log "Cold"
  end
end
```

<!-- gives -->

It logs:

```text
1s Warm
```

<!-- /gives -->

### What an `end` ends

An `end` closes the nearest thing above it that is still open: a `repeat`, an
`if`, a function or a rule. How far in it is written makes no difference. But when a
line in an `if` or a `repeat` is written less far in than the first one there, it may
not be where its writer thinks. The first such line gets the tip
`block.still-inside`. An
`end` with nothing to close is the error `strict.end.stray`.

Use one bare `end` for each block. A label such as `end if` belongs to old
source and is removed during migration.

<!-- script
logs:
  Hello
  Hello
  Bye
-->

```splatscript
when I start
  repeat 2 times
    log "Hello"
  end
  log "Bye"
end
```

<!-- gives -->

It logs:

```text
Hello
Hello
Bye
```

<!-- /gives -->

Because an `end` closes the nearest thing, one that is missing shows up later.
Here the only `end` closes the `if`. Both the `repeat` and the rule remain
open, so neither can run:

<!-- script
problems: error strict.block.end on 1, error strict.block.end on 2
-->

```splatscript
when I start
  repeat 2 times
    if @x == 3
      log "Three"
    end
```

<!-- gives -->

A reader gives these problems:

- error `strict.block.end` on line 1
- error `strict.block.end` on line 2

<!-- /gives -->

After a rule's `end`, the next line must start a rule, a function or a setting.
A step there is the error `step.after-end`.

## Settings

A line outside any rule sets the script's owner up, before anything runs.

```ebnf
setting  = [ note ] ( "my" game-words
         | "secret" ( piece - "learn" ) { piece }
         | VARIABLE "=" ( value | empty-list )
         | "i" game-words
         | ID game-words ) NEWLINE
```

Which settings there are is up to the game. What the grammar allows is how they
can start: `my color = red`, `secret my @plan = "run"`, `@coins = 10`,
`I am asleep`.

- Settings may stand anywhere outside a rule: before the first one, or after a
  rule or function that has its `end`. Under a rule with no `end`, the same line
  is one of its steps.
- Write one setting per line, including its full name: `my color = red`
  followed on the next line by `my opacity = 50%`. Commas separate values,
  not settings. The migration tool expands old compact settings.
- A setting is worked out before anything has run, so it can't use a function, a
  filter or [code in quotes](01-text.md#code-in-quotes) that has one.
- A [list](03-values.md#lists) or a [record](03-values.md#writing-a-record) in a
  setting holds only what is written out: numbers, words, yes, no, nothing, and
  lists and records of those. A variable or a sum in one is the error
  `list.setup-written`.

<!-- script
problems: error strict.setting.compact on 1
-->

```splatscript
my color = red, opacity = 50%
```

<!-- gives -->

A reader gives this problem:

- error `strict.setting.compact` on line 1

<!-- /gives -->

A separate setting with a filter is also invalid during setup:

<!-- script
problems: error top.no-functions on 1
-->

```splatscript
my @half = 7 / 2 then rounded
```

<!-- gives -->

A reader gives this problem:

- error `top.no-functions` on line 1

<!-- /gives -->

## Steps

Every other line in a rule or a function is a **step**.

```ebnf
step       = [ note ] ( own-step | local | tell | game-step | setting-step )
local      = "local" VARIABLE "=" piece { piece }
game-step  = ( ( WORD - reserved ) { piece } [ ending ]
           | "stop" piece { piece }
           | VARIABLE "=" WORD { piece } ) - own-line
own-line   = own-start { piece }
own-start  = "wait" | "test" | "log" | "debug" | "dump" | "exit"
           | "broadcast" | "parent"
           | "do" ( "when" | "every" | "after" | "before" | VARIABLE )
           | "write" "json" "of"
           | ( "give" | "gives" ) "back"
           | "stop" ( "repeating" | "message" )
           | VARIABLE "=" ( "whether" | "random" "number" | "spy" "on" )
setting-step = ( "my" | "i" | ID ) { piece }
             | "secret" ( piece - "learn" ) { piece }
game-words = piece { piece }
piece      = WORD | NUMBER | PERCENT | TEXT | variable | ID | SIGN
reserved   = "when" | "every" | "after" | "before" | "if" | "else" | "end"
           | "repeat" | "stop" | "learn" | "secret" | "my" | "not" | "and"
           | "or" | "broadcast" | "parent"
```

The language's own steps (`own-step`) are in [chapter 6](06-steps.md), and what
one script can `tell` another to do is in
[the same chapter](06-steps.md#telling-others). A `game-step` is a word of the
game's, or a function of the script's own.
[Chapter 10](10-vocabulary.md#matching-a-line) says how a line is matched to one.
It can't start as one of the language's own does (`own-start`): `do` is the
language's only in front of [a rule's first word or a
variable](07-messages.md#starting-a-rule-with-do). `exit` and
`write the json of` are only among them in a game that
[has them](09-running.md#features). A `local` line is
one that sets a variable, for a [function's own](03-values.md#a-functions-own)
or a [rule's own](03-values.md#a-rules-own).
A game's word may start with a variable it sets, as in
`@reply = the answer to "Ready?"`.

A step outside any rule or function is the error `step.outside-rule`, or
`if.outside-rule` for an `if`.

## `log` in front of a line

`log` or `debug` in front of a rule, an `if`, a `repeat` or a step changes
nothing about what the line does. It asks the game to write a note, for the one
making the game, each time the line runs. What the note says is left to the
game. In front of `else`, `end`, `learn` or `import` it does nothing, with the warning
`log.does-nothing`.

When the next piece is words in quotes, or the line has only one value after it,
the line is the step [`log`](06-steps.md#log-and-test).
