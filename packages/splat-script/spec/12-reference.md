# 12. Reference

## Grammar

This is all of the grammar, gathered from the other chapters. A script is a
`script`. [Chapter 2](02-shape.md#how-the-grammar-is-written) says how to read it.

<!-- table: grammar -->

```ebnf
script   = { rule | function | setting }
rule     = [ note ] event NEWLINE { block } [ open-if | end ]
note     = "log" | "debug"
event    = "when" ( TEXT | check | duration passed | game-words )
         | "every" duration { "and" part }
         | "after" duration
passed   = "pass" | "passes" | "have" "passed" | "elapse" | "elapses"

function = [ note ] learn NEWLINE { block } end
learn    = [ "secret" ] "learn" ( [ "to" ] name [ "with" takes ]
         | "filter" name "with" VARIABLE )
name     = ( plain - ( "to" | reserved ) ) { plain }
plain    = WORD - "with"
takes    = VARIABLE { [ "," ] VARIABLE } [ "," ]

block    = if end | repeat | step NEWLINE
if       = [ note ] "if" check NEWLINE { block }
           { [ note ] "else" "if" check NEWLINE { block } }
           [ [ note ] "else" NEWLINE { block } ]
open-if  = if [ open-if ]
repeat   = [ note ] "repeat" [ rounds ] NEWLINE { block } end
end      = [ note ] "end" { "when" | "if" | "repeat" | "learn" } NEWLINE

setting  = [ note ] ( "my" game-words
         | "secret" ( piece - "learn" ) { piece }
         | VARIABLE ( WORD - ( "is" | "goes" ) ) { piece }
         | "i" game-words
         | ID game-words ) NEWLINE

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

list       = ( value { "," value } [ "," ] "and" value
           | value "," value { "," value } ) [ "," ]
empty-list = "empty" "list" [ "of" WORD { WORD } ] | "list" "of" WORD { WORD }

variable = [ "my" | "shared" ] VARIABLE | ID VARIABLE

property = ( "my" | ID ) WORD { WORD } [ ( "to" | "from" ) ( ID | "me" ) ]
         | WORD WORD { WORD }

value    = result { "then" filter }
result   = sum | TEXT | "yes" | "no" | "nothing" | ID | call
sum      = product { ( "+" | "-" ) product }
product  = number { ( "*" | "/" ) number }
number   = NUMBER | "-" number | variable | property | brought
         | "(" value ")"
brought  = "trigger" ( VARIABLE | NUMBER "value" | WORD { WORD } )

call     = built-in | name [ [ "with" ] given ]
built-in = "date" | "day" [ "of" "week" ] | "month" | "year" | "hour"
         | "item" value "of" value
         | "replace" value "with" value "in" value
         | "number" "of" "letters" "in" value
         | "number" "of" variable
         | one-of
         | "remainder" "of" value
one-of   = ( "random" "one" | "bigger" | "smaller" ) "of" many
many     = value { [ "," ] value } [ [ "," ] "and" value ] [ "," ]

filter   = "upper" "case" | "lower" "case" | "capitalize" | "reverse"
         | "rounded" [ "up" | "down" ] | plain { plain }

given    = argument { [ "," ] argument } [ "," ]
argument = [ VARIABLE "is" ] value

check    = part { "and" part } | part { "or" part }
part     = [ "not" ] ( ( compare | in | empty | chance | game-check ) - joined
         | compare-one-of )
joined   = { piece } ( "and" | "or" ) { piece }
compare  = variable
         | side "is" [ "not" ] [ than ] side
         | side "equals" side
         | property "is" [ "not" ] "within" side
compare-one-of = side ( "is" [ "not" ] [ than ] | "equals" ) one-of
side     = value [ WORD ]
than     = "under" | "below" | "over" | "above" | "at" "least" | "at" "most"
         | "more" "than" | "less" "than"
in       = [ "all" | "any" ] value ( "is" | "are" ) [ "not" ] "in"
           ( variable | ID )
empty    = value "is" [ "not" ] "empty"
chance   = NUMBER "in" NUMBER "chance" | PERCENT "chance"
         | NUMBER "percent" "chance"
game-check = ( WORD | ID | ( "all" | "any" ) VARIABLE
           | VARIABLE ( "is" | "are" ) ) { piece }

own-step = "wait" [ "for" ] duration
         | variable "is" ( value | list | empty-list | "whether" check
           | "random" "number" "from" sum "to" sum )
         | variable "goes" ( "up" | "down" ) "by" value
         | "add" value "to" variable
         | "remove" value "from" variable
         | "set" "item" value "of" variable "to" value
         | ( "give" | "gives" ) "back" ( value | list )
         | "stop" ( "repeating" | "triggering" )
         | ( "log" | "debug" ) ( TEXT | variable | property | brought )
         | "test" [ TEXT ] "if" check
         | send
duration = sum [ "to" sum ] [ unit ]
         | [ ( "half" | "quarter" ) [ "of" ] ] unit
unit     = "second" | "seconds" | "sec" | "secs" | "s"
         | "minute" | "minutes" | "min" | "mins"

rounds   = "forever"
         | sum [ "time" | "times" ]
         | "until" check
         | "for" VARIABLE "from" sum "to" sum [ "by" sum ]
         | "for" VARIABLE [ "," VARIABLE ] "in" ( variable | ID )
         | "all" ( ID | variable )

tell     = [ "all" ] ( ID | VARIABLE ) ( WORD - ( "is" | "goes" ) ) { piece }

send     = "trigger" TEXT [ "with" given ] [ "and" "go" ]
         | "trigger" "my" "family"

timing   = "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out"
         | "cubic-bezier" "(" NUMBER "," NUMBER "," NUMBER "," NUMBER ")"
         | "linear" "(" stop "," stop { "," stop } ")"
         | "steps" "(" NUMBER [ "," jump ] ")"
stop     = NUMBER [ PERCENT ] [ PERCENT ]
jump     = "jump-start" | "start" | "jump-end" | "end" | "jump-none"
         | "jump-both"

ending   = "for" duration
         | [ "over" duration | [ "very" ] ( "slowly" | "quickly" ) ]
           [ "with" timing ] [ "and" "go" ]
```

<!-- /table -->

## Limits

These are the limits of reading a script. One that says "usually" is for a gap in
a game's word, and the word can have its own.

What is past a limit is brought back to it, or cut off, with a warning such as
`amount.a-lot` or `text.too-long`. A script that is too long is the error
`lex.too-many-lines` or `lex.too-many-letters`, and only what is before the limit
is read.

A game may allow more lines and letters in a script. The rest are the same in
every game, so that a script reads the same everywhere.

<!-- table: limits -->

| What                                 | Limit         |
| ------------------------------------ | ------------- |
| Lines in a script                    | 500           |
| Letters in a script                  | 20000         |
| Letters in a `@variable`'s name      | 60            |
| Letters in an ID                     | 40            |
| Brackets inside each other in math   | 20            |
| Letters of words a `@variable` holds | 60            |
| A number a `@variable` holds         | -9999 to 9999 |
| Values in a list                     | 200           |
| Functions inside each other          | 4             |
| `repeat N times`                     | 1 to 20       |
| `every`, seconds                     | 0.5 to 30     |
| `after`, seconds                     | 0.5 to 120    |
| `wait`, seconds                      | 0 to 30       |
| `for` after a mode, seconds          | 0.5 to 30     |
| `over`, seconds                      | 0.1 to 30     |
| `set item`, the place                | 1 to 200      |
| The ends of a random number          | -9999 to 9999 |
| `{percent}`, usually                 | 1 to 99       |
| `{count}`, usually                   | 1 to 99       |
| Letters of `{text}`, usually         | 1 to 60       |
| Answers to pick from                 | 2 to 6        |
| Letters in an answer                 | 30            |

<!-- /table -->

What a player must allow in one tick is in [chapter 9](09-running.md#limits).

## Reserved words

**These shape a script**, so no function's name can start with one:

`when`, `every`, `after`, `if`, `else`, `end`, `repeat`, `stop`, `learn`, `secret`,
`my`, `not`, `and`, `or`

A function's name also can't start with the words of a
[built-in function](04-math-and-functions.md#built-in-functions), or be
[too like](04-math-and-functions.md#functions-of-your-own) a word that its owner
has.

**These are left out** wherever they stand outside quotes, so a name with one is the
same as the name without: `the`, `a`, `an`. [Chapter
1](01-text.md) has the whole rule.

**These can't be a variable's name:** `@constructor` and `@__proto__`.

**These IDs** mean the same in every game:

| ID             | Is                                                           |
| -------------- | ------------------------------------------------------------ |
| `{me}`         | The script's owner                                           |
| `{trigger id}` | Who sent the [trigger](07-triggers.md) that started the rule |

A game can add its own, like the village's `{Hero}`.

A word in quotes, a variable's name and an ID can be any of the reserved words.
