# 2. Shape

A script is a list of **rules**, **functions** and **settings**. A rule says
when something happens and what to do then. A function is steps with a name, to
use from other places. A setting says how the script's owner starts out.

## Canonical syntax

New scripts use symbols for binding and value comparison. Write `=` for an
assignment and one of `==`, `!=`, `<`, `<=`, `>` or `>=` for a comparison. The
strict reader rejects the older `is`, `equals`, `under`, `over`, `more than`,
and similar spellings; the migration tool converts unambiguous old source.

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
my color is red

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
| `ID`       | An ID, `{Baker}`                       |
| `SIGN`     | Any sign                               |
| `NEWLINE`  | The end of a line                      |
| `[ a ]`    | `a`, or nothing                        |
| `{ a }`    | `a` any number of times, or not at all |
| `a \| b`   | One or the other                       |
| `a - b`    | `a`, but not when it is also `b`       |

A comma that stands where the grammar has none is skipped.

The grammar says which scripts have the right shape. It can't say which words a
game has, so a line it allows can still be one no game understands. The rules in
words around it are part of this specification too.

## Rules

A rule starts with an **event**: a line that begins with `when`, `every` or
`after`. The lines under it are its steps, down to its `end`, the next rule or
function, or the end of the script. A rule's `end` may be left out.

```ebnf
script   = { rule | function | setting }
rule     = [ note ] event NEWLINE { block } [ open-if | end ]
note     = "log" | "debug"
event    = "when" ( TEXT | check | duration passed | game-words )
         | "every" duration { "and" part }
         | "after" duration
passed   = "pass" | "passes" | "have" "passed" | "elapse" | "elapses"
```

`every` and `after` keep time. `when 3 seconds pass` is another way to write
`after 3 seconds`. `when "alarm"` hears a [trigger](07-triggers.md), and
`when @coins is at least 3` starts when a [check](05-checks.md) comes true. Every
other event is the game's.

A script can have each event line once. A second rule with the same line is left
out, with the warning `rule.twice`. In some games' scripts every one counts:
see [owners](10-vocabulary.md#owners).

<!-- script
problems: warning rule.twice on 3
logs:
  first
-->

```splatscript
when I start
  log "first"
when I start
  log "second"
```

<!-- gives -->

A reader gives this problem:

- warning `rule.twice` on line 3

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
takes    = VARIABLE { [ "," ] VARIABLE } [ "," ]
```

## Blocks

`if` and `repeat` are lines with steps of their own under them.

```ebnf
block    = if end | repeat | step NEWLINE
if       = [ note ] "if" check NEWLINE { block }
           { [ note ] "else" "if" check NEWLINE { block } }
           [ [ note ] "else" NEWLINE { block } ]
open-if  = if [ open-if ]
repeat   = [ note ] "repeat" [ rounds ] NEWLINE { block } end
end      = [ note ] "end" { "when" | "if" | "repeat" | "learn" } NEWLINE
```

- An `else` belongs to the nearest `if` above it that is still open. An `if` can
  have any number of `else if` lines, then one `else`, which comes last.
- A `repeat` needs its `end`. Without one it is the error `repeat.needs-end`, and
  the whole repeat is left out.
- An `if` needs its `end` too, except when nothing but the end of the rule comes
  after it.

<!-- script
logs:
  1.0s Warm
-->

```splatscript
when I start
  @oven is 50
  wait 1 second
  if @oven is over 90
    log "Hot"
  else if @oven is over 40
    log "Warm"
  else
    log "Cold"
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
`end` with nothing to close is the error `end.nothing-to-close`.

An `end` may name what it closes: `end repeat`, `end if`, `end when` or
`end learn`. The name is only for the one reading. A wrong name, or more than
one, gets a warning, and the `end` still closes what is nearest.

<!-- script
problems: warning end.closes-other on 4
logs:
  Hello
  Hello
  Bye
-->

```splatscript
when I start
  repeat 2 times
    log "Hello"
  end if
  log "Bye"
end when
```

<!-- gives -->

A reader gives this problem:

- warning `end.closes-other` on line 4

It logs:

```text
Hello
Hello
Bye
```

<!-- /gives -->

Because an `end` closes the nearest thing, one that is missing shows up later.
Here the only `end` closes the `if`, so the `repeat` has none, and it is left
out:

<!-- script
problems: error repeat.needs-end on 2
-->

```splatscript
when I start
  repeat 2 times
    if @x is 3
      log "Three"
    end
```

<!-- gives -->

A reader gives this problem:

- error `repeat.needs-end` on line 2

<!-- /gives -->

After a rule's `end`, the next line must start a rule, a function or a setting.
A step there is the error `step.after-end`.

## Settings

A line outside any rule sets the script's owner up, before anything runs.

```ebnf
setting  = [ note ] ( "my" game-words
         | "secret" ( piece - "learn" ) { piece }
         | VARIABLE ( WORD - ( "is" | "goes" ) ) { piece }
         | "i" game-words
         | ID game-words ) NEWLINE
```

Which settings there are is up to the game. What the grammar allows is how they
can start: `my color is red`, `secret my @plan is "run"`, `@coins starts at 10`,
`I am asleep`.

- Settings may stand anywhere outside a rule: before the first one, or after a
  rule or function that has its `end`. Under a rule with no `end`, the same line
  is one of its steps.
- A `my` line can set several things, with commas between, and leave out the
  words they share: `my color is red, opacity is 50%` is `my color is red` and
  `my opacity is 50%`. `and` can't part them: that is the error `my-line.and`.
- A setting is worked out before anything has run, so it can't use a function, a
  filter or [code in quotes](01-text.md#code-in-quotes) that has one.

<!-- script
problems: error my-line.and on 2, error top.no-functions on 3
-->

```splatscript
my color is red, opacity is 50%
my color is red and opacity is 50%
my @half is 7 / 2 then rounded
```

<!-- gives -->

A reader gives these problems:

- error `my-line.and` on line 2
- error `top.no-functions` on line 3

<!-- /gives -->

## Steps

Every other line in a rule or a function is a **step**.

```ebnf
step       = [ note ] ( own-step | tell | game-step | setting-step )
game-step  = ( ( WORD - reserved ) { piece } [ ending ]
           | "stop" piece { piece }
           | VARIABLE "is" WORD { piece } ) - own-line
own-line   = own-start { piece }
own-start  = "wait" | "trigger" | "test" | "log" | "debug"
           | ( "give" | "gives" ) "back"
           | "stop" ( "repeating" | "triggering" )
           | VARIABLE "is" ( "whether" | "random" "number" )
setting-step = ( "my" | "i" | ID ) { piece }
             | "secret" ( piece - "learn" ) { piece }
game-words = piece { piece }
piece      = WORD | NUMBER | PERCENT | TEXT | VARIABLE | ID | SIGN
reserved   = "when" | "every" | "after" | "if" | "else" | "end" | "repeat"
           | "stop" | "learn" | "secret" | "my" | "not" | "and" | "or"
```

The language's own steps (`own-step`) are in [chapter 6](06-steps.md), and what
one script can `tell` another to do is in
[the same chapter](06-steps.md#telling-others). A `game-step` is a word of the
game's, or a function of the script's own.
[Chapter 10](10-vocabulary.md#matching-a-line) says how a line is matched to one.
It can't start as one of the language's own does (`own-start`).
A game's word may start with a variable it sets, as in
`@reply is the answer to "Ready?"`.

A step outside any rule or function is the error `step.outside-rule`, or
`if.outside-rule` for an `if`.

## `log` in front of a line

`log` or `debug` in front of a rule, an `if`, a `repeat` or a step changes
nothing about what the line does. It asks the game to write a note, for the one
making the game, each time the line runs. What the note says is left to the
game. In front of `else`, `end` or `learn` it does nothing, with the warning
`log.does-nothing`.

When the next piece is words in quotes, or the line has only one value after it,
the line is the step [`log`](06-steps.md#log-and-test).
