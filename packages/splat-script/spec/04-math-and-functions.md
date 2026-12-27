# 4. Math and functions

## A value

Wherever a value goes, these can stand:

```ebnf
value    = result { "then" filter }
result   = sum | TEXT | "yes" | "no" | "nothing" | ID | call
sum      = product { ( "+" | "-" ) product }
product  = number { ( "*" | "/" ) number }
number   = NUMBER | "-" number | variable | property | brought
         | "(" value ")"
brought  = "trigger" ( VARIABLE | NUMBER "value" | WORD { WORD } )
```

`brought` is what a [trigger](07-triggers.md) brought with it.

Not every line takes every value. One that needs a time or a number of steps takes
only a number, a variable or a sum. [Where functions go](#where-functions-go) says
which lines can use a function.

## Math

`*` and `/` are worked out before `+` and `-`, each from left to right. Brackets
come first. What each kind of value counts as is in
[chapter 3](03-values.md#what-each-counts-as-in-math).

- Dividing by 0 gives 0. A `/ 0` written in the script also gets the warning
  `math.divides-by-zero`.
- A sum that comes to more than a number can be gives 0.
- What a sum comes to is made to fit as a
  [kept number](03-values.md#what-a-variable-keeps) is: from -9999 to 9999, with
  6 decimal places. Only the end of the whole sum is, not each part of it.
- Words in quotes can't be in a sum: that is the error `math.words`. To put words
  together, write them in one pair of quotes. A percent can't be in one either.

<!-- script
problems: warning math.divides-by-zero on 5
logs:
  7
  9
  0
  100
-->

```splatscript
when I start
  @a is 1 + 2 * 3
  @b is (1 + 2) * 3
  @c is "cat"
  @d is 5 / 0
  @e is 10000 * 5 / 500
  log "@a"
  log "@b"
  log "(@c * 2 + @d)"
  log "@e"
```

<!-- gives -->

A reader gives this problem:

- warning `math.divides-by-zero` on line 5

It logs:

```text
7
9
0
100
```

<!-- /gives -->

A function in a sum needs brackets of its own: `1 + (double with 2)`.

## Built-in functions

```ebnf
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
```

<!-- table: builtins -->

| Name          | Written                    | After it                                | Gives              | What it does                                                                                                                                       |
| ------------- | -------------------------- | --------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `day_of_week` | `the day of the week`      | nothing                                 | a number           | Today's day of the week, as a number: 1 is Monday and 7 is Sunday.                                                                                 |
| `date`        | `the date`                 | nothing                                 | words              | Today's date, in words, like “16 November 2026”.                                                                                                   |
| `day`         | `the day`                  | nothing                                 | a number           | Today's day of the month, from 1 to 31.                                                                                                            |
| `month`       | `the month`                | nothing                                 | a number           | This month, as a number: 1 is January and 12 is December.                                                                                          |
| `year`        | `the year`                 | nothing                                 | a number           | This year, like 2026.                                                                                                                              |
| `hour`        | `the hour`                 | nothing                                 | a number           | The hour of the day, from 0 (midnight) to 23 (11 at night).                                                                                        |
| `random_one`  | `a random one of`          | one or more values                      | the value it picks | Pick one of the values at random, one of a list, like @jokes, or one of a family, like {Ghosts}. Every player in an online game gets the same one. |
| `item`        | `item`                     | a place, `of`, a list                   | the value it picks | The value at a place in a list: item 1 is the first. Past the end of the list, it's nothing.                                                       |
| `replace`     | `replace`                  | a value, `with`, a value, `in`, a value | words              | Swap every “hello” in the last words for “goodbye”. Capitals don't matter when it looks.                                                           |
| `letters`     | `the number of letters in` | one value                               | a number           | How many letters some words have, spaces too.                                                                                                      |
| `count`       | `the number of`            | one `@variable`                         | a number           | How many values a list has. Nothing has 0.                                                                                                         |
| `bigger`      | `the bigger of`            | two or more values                      | a number           | The biggest of two or more numbers.                                                                                                                |
| `smaller`     | `the smaller of`           | two or more values                      | a number           | The smallest of two or more numbers.                                                                                                               |
| `remainder`   | `the remainder of`         | one number divided by another           | a number           | What's left over when one number is divided by another: the remainder of 7 / 3 is 1.                                                               |

<!-- /table -->

The names are for tools, and never appear in a script. More exactly:

- `a random one of` picks from the values given. A list among them, or a family,
  counts as each of its values. With none to pick from it gives nothing.
- `item N of` rounds N to a whole number. Of a value that isn't a list, item 1 is
  the value itself. A place the list doesn't have gives nothing.
- `replace` doesn't care about capitals when it looks for the words. With no
  words to look for, it changes nothing.
- `the number of @x` is 1 for a value that isn't a list, and 0 for nothing.
- `the remainder of A / B` has the sign of A, and is 0 when B is 0.
- `the bigger of` and `the smaller of` take each value as a number.
- The date and the hour are the real ones. Which time zone they are in is left to
  the game, and in a game played together everyone must get the same one.

## Filters

A filter comes after a value and `then`, and changes it. Filters go from left to
right.

```ebnf
filter   = "upper" "case" | "lower" "case" | "capitalize" | "reverse"
         | "rounded" [ "up" | "down" ] | plain { plain }
```

<!-- table: filters -->

| Name           | Written        | Gives    | What it does                                                            |
| -------------- | -------------- | -------- | ----------------------------------------------------------------------- |
| `upper_case`   | `upper case`   | words    | Every letter a capital: “HELLO”.                                        |
| `lower_case`   | `lower case`   | words    | Every letter small: “hello”.                                            |
| `capitalize`   | `capitalize`   | words    | A capital at the start of each word, and the rest small: “Hello World”. |
| `reverse`      | `reverse`      | words    | The letters back to front: “olleh”.                                     |
| `rounded`      | `rounded`      | a number | The nearest whole number: 3.5 is 4, and 3.4 is 3.                       |
| `rounded_up`   | `rounded up`   | a number | The whole number at or above it: 3.1 is 4.                              |
| `rounded_down` | `rounded down` | a number | The whole number at or below it: 3.9 is 3.                              |

<!-- /table -->

- A number is changed as its digits by the filters for words. `nothing` stays
  `nothing`.
- `rounded` sends a half up, so `2.5` is 3 and `-2.5` is -2.

<!-- script
logs:
  OLLEH
  4
  Good Morning
-->

```splatscript
when I start
  @a is "hello" then reverse then upper case
  @b is 7 / 2 then rounded
  @c is "good morning" then capitalize
  log "@a"
  log "@b"
  log "@c"
```

<!-- gives -->

It logs:

```text
OLLEH
4
Good Morning
```

<!-- /gives -->

A filter changes the whole value before it: `1 + 2 then rounded` rounds 3. After
a list, it is the error `then.one-value`.

## Functions of your own

`learn` gives a name to steps, and to a value they work out.

<!-- script
logs:
  Hello, Ann!
  42
-->

```splatscript
learn to greet with @name
  log "Hello, @name!"
end

learn double with @n
  give back @n * 2
end

when I start
  greet with "Ann"
  @x is double with 20 + 1
  log "@x"
```

<!-- gives -->

It logs:

```text
Hello, Ann!
42
```

<!-- /gives -->

**Its name** is plain words, any number of them. `to` in front of it is left out.
A name can't:

- start with a word that [shapes a script](12-reference.md#reserved-words)
- start with the words of a built-in function, or be a built-in filter
- be too like a word the script's owner has, in the language or the game
- end in `and go`
- be used twice in a script

**Its values** come after `with`, as variables. They are only there while the
function runs, and change nothing outside it, even when a variable of the script
has the same name.

A function sees the script's own and shared variables. It can also see the values
of the function that called it. Scripts should not count on that: give a function
what it needs.

**`give back`** ends the function, and what follows it is what the call comes to.
A function that ends without one gives back `nothing`. Using it as a value gets
the warning `call.gives-nothing`.

**A filter** of your own takes one value, the one before `then`:

<!-- script
logs:
  Fire!!!
-->

```splatscript
learn the filter shout with @words
  give back "(@words)!!!"
end

when I start
  @cry is "Fire" then shout
  log "@cry"
```

<!-- gives -->

It logs:

```text
Fire!!!
```

<!-- /gives -->

### Using one

On a line of its own, a function is a step. As a value, it comes to what it gives
back.

```ebnf
given    = argument { [ "," ] argument } [ "," ]
argument = [ VARIABLE "is" ] value
```

- The values are in the order the function names them, or each has its name:
  `add with @b is 3, @a is 4`. It is all of them or none.
- It must get every value it takes, and no more.
- `with` may be left out when it takes one value: `double 3`.
- Commas part the values. `and` can't: that is the error `call.values-commas`.
- When two names fit, the longer one wins. When two functions have the same name,
  the script's own comes before its family's, and that before one shared by the
  game.

### Where functions go

A function can be used with no brackets as the whole value after `is` or
`give back`, as one side of a [check](05-checks.md), and as the number of rounds in
brackets. In a sum or among other values it needs its brackets. In quotes it can only be part
of [code](01-text.md#code-in-quotes) that starts with a variable or an ID:
`"(@x + (double with 2))"`.

It can't be used:

- in a `when` line, which is checked many times a second: `function.in-when`
- in a [setting](02-shape.md#settings) at the top of a script:
  `top.no-functions`
- where the line has no place for one, like a number of steps:
  `function.not-here`. Keep what it gives back in a variable first.

Math can stand in more places than functions, but not in all:
`math.not-here`.

Functions in a line run before the line does, from left to right, each to its end.
Those in a [check](05-checks.md#and-and-or) run only when their part of it is
reached.

### Functions inside functions

A function can use another. It can't use itself, not even through another
function: that is the error `learn.calls-itself`, and all the functions in the
circle are left out.

Functions can be at least 4 deep inside each other. One past what the player
allows is skipped, and gives back `nothing`.

### Secret functions

`secret learn` makes a function that only this script can use. Others can't
[tell](06-steps.md#telling-others) its owner to do it.
