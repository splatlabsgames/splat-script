# 12. Reference

## Grammar

This is all of the grammar, gathered from the other chapters. A script is a
`script`. [Chapter 2](02-shape.md#how-the-grammar-is-written) says how to read it.

<!-- table: grammar -->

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

function = [ note ] learn NEWLINE { block } end
learn    = [ "secret" ] "learn" ( [ "to" ] name [ "with" takes ]
         | "filter" name "with" VARIABLE )
name     = ( plain - ( "to" | reserved ) ) { plain }
plain    = WORD - "with"
takes    = VARIABLE { "," VARIABLE }

import   = [ note ] "import" TEXT NEWLINE

block    = if end | repeat | step NEWLINE
if       = [ note ] "if" check NEWLINE { block }
           { [ note ] "else" "if" check NEWLINE { block } }
           [ [ note ] "else" NEWLINE { block } ]
repeat   = [ note ] "repeat" [ rounds ] NEWLINE { block } end
end      = [ note ] "end" NEWLINE

setting  = [ note ] ( "my" game-words
         | "secret" ( piece - "learn" ) { piece }
         | VARIABLE "=" ( value | empty-list )
         | "i" game-words
         | ID game-words ) NEWLINE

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

list       = "[" [ value { "," value } [ "," ] ] "]"
empty-list = "empty" "list" [ "of" WORD { WORD } ] | "list" "of" WORD { WORD }
           | "empty" "record"

record   = "{{" [ pair { "," pair } [ "," ] ] "}}"
pair     = ( NAME | TEXT ) ":" value

variable = ( [ "my" | "shared" ] VARIABLE | ID VARIABLE ) { "." look }
look     = NAME | NUMBER | TEXT | VARIABLE | "(" value ")"

property = ( "my" | ID ) WORD { WORD } [ ( "to" | "from" ) ( ID | "me" ) ]
         | WORD WORD { WORD }

value    = result { "then" filter }
result   = sum | TEXT | "yes" | "no" | "nothing" | ID | call | list | record
sum      = product { ( "+" | "-" ) product }
product  = number { ( "*" | "/" ) number }
number   = NUMBER | "-" number | variable | property | brought
         | "(" value ")"
brought  = "message" ( VARIABLE | NUMBER "value" | WORD { WORD } )
         | "sender" ( "name" | "id" )

call     = built-in | name [ "with" given ]
built-in = "date" | "day" [ "of" "week" ] | "month" | "year" | "hour"
         | "minute" | "timestamp"
         | "item" value "of" value
         | "replace" value "with" value "in" value
         | "number" "of" "letters" "in" value
         | "number" "of" variable
         | one-of
         | "remainder" "of" value
         | file
         | ( text-function | time-function ) given
one-of   = ( "random" "one" | "bigger" | "smaller" ) "of" many
many     = value { "," value }
text-function = "split" | "join" | "slice" | "letter" | "find" | "trim"
         | "pad" ( "left" | "right" ) | "format" | "copies" | "contains"
         | ( "starts" | "ends" ) "with"
time-function = "date" "parts" | "make" "date" | "add" "time"
         | "time" "between" | "format" ( "date" | "duration" ) | "read" "date"

filter   = "upper" "case" | "lower" "case" | "capitalize" | "reverse"
         | "rounded" [ "up" | "down" ] | plain { plain }

given    = argument { "," argument }
argument = [ VARIABLE "=" ] value

check    = disjunction
disjunction = conjunction { "or" conjunction }
conjunction = negation { "and" negation }
negation = "not" negation | "(" check ")" | part
part     = ( compare | in | empty | chance | game-check ) - joined
joined   = { piece } ( "and" | "or" ) { piece }
compare  = variable | call | side operator side
operator = "==" | "!=" | "<" | "<=" | ">" | ">="
side     = value [ WORD ]
in       = [ "all" | "any" ] value ( "is" | "are" ) [ "not" ] "in"
           ( variable | ID )
empty    = value "is" [ "not" ] "empty"
chance   = NUMBER "in" NUMBER "chance" | PERCENT "chance"
         | NUMBER "percent" "chance"
game-check = ( WORD | ID | ( "all" | "any" ) VARIABLE
           | VARIABLE ( "is" | "are" ) ) { piece }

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

rounds   = "forever"
         | sum [ "time" | "times" ]
         | "until" check
         | "for" VARIABLE "from" sum "to" sum [ "by" sum ]
         | "for" VARIABLE [ "," VARIABLE ] "in" ( variable | ID )
         | "all" ( ID | variable )

file     = ( "json" | "text" | "lines" ) "of" value

tell     = [ "all" ] ( ID | VARIABLE ) ( WORD - ( "is" | "goes" ) ) { piece }

parent = "parent" [ event [ "with" given ] | call ]

broadcast = "broadcast" TEXT [ "with" given ] [ "and" "go" ]
do        = "do" ( event | variable ) [ "with" given ]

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

A game may allow more lines and letters in a script, and may keep the size of a
`@variable`'s value lower. The rest are the same in
every game, so that a script reads the same everywhere.

<!-- table: limits -->

| What                                      | Limit                     |
| ----------------------------------------- | ------------------------- |
| Lines in a script                         | 500                       |
| Letters in a script                       | 20000                     |
| Letters in a `@variable`'s name           | 60                        |
| Letters in an ID                          | 40                        |
| Brackets inside each other in math        | 20                        |
| Letters of words a `@variable` holds      | 1000                      |
| A number a `@variable` holds              | -9000000000 to 9000000000 |
| Values in a list                          | 1000                      |
| Names in a record                         | 1000                      |
| Records and lists inside each other       | 10                        |
| Letters in a `@variable`'s value, as JSON | 100000                    |
| Functions inside each other               | 16                        |
| `repeat N times`                          | 1 to 20                   |
| `every`, seconds                          | 0.5 to 30                 |
| `after`, seconds                          | 0.5 to 120                |
| `wait`, seconds                           | 0 to 30                   |
| `for` after a mode, seconds               | 0.5 to 30                 |
| `over`, seconds                           | 0.1 to 30                 |
| `set item`, the place                     | 1 to 1000                 |
| The code of an `exit`                     | -1 to 255                 |
| The ends of a random number               | -9000000000 to 9000000000 |
| `{percent}`, usually                      | 1 to 99                   |
| `{count}`, usually                        | 1 to 99                   |
| Letters of `{text}`, usually              | 1 to 60                   |
| Answers to pick from                      | 2 to 6                    |
| Letters in an answer                      | 30                        |
| A window's `columns` and `rows`           | 1 to 200                  |
| A window's `tile size`                    | 4 to 256                  |
| A window's `width` and `height`           | 100 to 8000               |
| A window's `x` and `y`                    | -8000 to 16000            |
| Letters in a window's `title`             | 60                        |
| A thing's `column` and `row`              | 1 to 200                  |
| Letters in a picture's name               | 64                        |

<!-- /table -->

What a player must allow in one tick is in [chapter 9](09-running.md#limits).

## Reserved words

**These shape a script**, so no function's name can start with one:

`when`, `every`, `after`, `before`, `if`, `else`, `end`, `repeat`, `stop`, `learn`,
`secret`, `my`, `not`, `and`, `or`, `broadcast`, `parent`

Nor can it be `do` alone, or start with `do` and a word a rule starts with: those
lines [start a rule](07-messages.md#starting-a-rule-with-do).

A function's name also can't start with the words of a
[built-in function](04-math-and-functions.md#built-in-functions), or be
[too like](04-math-and-functions.md#functions-of-your-own) a word that its owner
has.

**These are left out** wherever they stand outside quotes, so a name with one is the
same as the name without: `the`, `a`, `an`. [Chapter
1](01-text.md) has the whole rule.

**These can't be a variable's name:** `@constructor` and `@__proto__`.

**These IDs** mean the same in every game:

| ID                 | Is                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------ |
| `{me}`             | The script's owner                                                                   |
| `{sender}`         | Who sent the [message](07-messages.md#every-rule-has-a-sender) that started the rule |
| `{message target}` | The one thing [the rule happened at](07-messages.md#the-thing-a-rule-happened-at)    |
| `{Family}`         | The owner's [family](06-steps.md#families), after `is in`                            |
| `{Siblings}`       | The other things in the owner's family                                               |

Nothing in a game can have one of these as its own ID.

A game can add its own, like the village's `{Hero}`.

A word in quotes, a variable's name and an ID can be any of the reserved words.
