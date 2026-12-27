# 5. Checks

## Strict condition grammar

The migration grammar uses symbols for value comparisons. A strict condition
has one of `==`, `!=`, `<`, `<=`, `>` or `>=` between its two values. Boolean
conditions use `not`, `and` and `or`; `not` binds first, then `and`, then `or`.
Parentheses group a condition.

```text
if (@score >= 3 and @lives != 0) or @debug == yes
```

`is under`, `is over`, `more than`, `greater than`, and the other English
comparison aliases belong to the migration input grammar. They are not strict
comparison operators. `=` is assignment and is not valid between values in an
`if` condition; use `==` for equality.

A check is what an `if` asks. It is also what comes after `repeat until`,
`whether` and `test if`, and what can start a rule after `when`.

```ebnf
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
```

In words: a check is parts with `and` between, or with `or` between. The two rules
with long names are only there to keep apart the two jobs of `and`. In `the bigger of
@a and @b` it joins values, and everywhere else it starts the next part.

## Comparing two values

The left side is a variable, a property, a sum, or what a function gives back. A
check can't start with words, a plain number or an ID, except to ask
[what is in a list](#lists-and-families).

| Written                       | Asks                           |
| ----------------------------- | ------------------------------ |
| `@x is 3`, `@x equals 3`      | Whether they are the same      |
| `@x is under 3`, `below`, `<` | Whether it is less             |
| `@x is less than 3`           | The same                       |
| `@x is over 3`, `above`, `>`  | Whether it is more             |
| `@x is more than 3`           | The same                       |
| `@x is at least 3`, `>=`      | Whether it is the same or more |
| `@x is at most 3`, `<=`       | Whether it is the same or less |
| `@x is nothing`               | Whether it holds nothing       |
| `@x`                          | The same as `@x is yes`        |

- [Chapter 3](03-values.md#comparing) says when two values are the same.
- Only `is` can take the words that compare. `@x equals at least 3` is an error.
- Words in quotes, `yes`, `no`, `nothing` and things can only be checked with
  `is`: `@name is over "Ann"` is an error. A variable that holds words can stand
  there, and is compared as
  [chapter 3](03-values.md#comparing) says.
- `@x is nothing` is true only for nothing, never for `0`, `""` or `no`.
- `within` is for properties that measure how far apart two things are:
  `my distance to the {Hero} is within 5` is at most 5.
- A game may let a unit follow the number: `my health is under 50%`.

## `not`

`not` can stand in front of a check, or after its `is`. Both turn it round:
`not @x is 3` is `@x is not 3`. Two of them turn it round twice.

`not` is about its own part only. In `not @x is 1 and @y is 2`, the `@y is 2` is
as written.

A check about a thing that isn't there is false, so with `not` it is **true**. If
there is no `{Mill door}`, then `the {Mill door} is not open` holds.

## `and` and `or`

With `and`, every part must be true. With `or`, one is enough. A line can't have
both: that is the error `check.and-or`. Put one `if` inside another instead.

Every part is a whole check: `@x is 1 or 2` is an error, and `@x is 1 or @x is 2`
is right.

The parts are looked at from left to right, and only as far as is needed. A
function in a part runs only when that part is reached.

<!-- script
logs:
  both
  one
  not
-->

```splatscript
when I start
  @x is 1
  @y is 2
  if @x is 1 and @y is over 1
    log "both"
  end
  if @x is 9 or @y is 2
    log "one"
  end
  if not @x is 9
    log "not"
  end
```

<!-- gives -->

It logs:

```text
both
one
not
```

<!-- /gives -->

## Lists and families

| Written                       | True when                                   |
| ----------------------------- | ------------------------------------------- |
| `"Feb" is in @months`         | A value in the list is the same as this one |
| `{Baker} is in {Guards}`      | The thing is in the family                  |
| `@who is not in @found`       | No value in the list is the same            |
| `@months is empty`            | It is an empty list, nothing, or `""`       |
| `all @people are in {Guards}` | Every thing the list holds is               |
| `any @people are in {Guards}` | At least one is                             |

- A value that isn't a list holds only itself, so `3 is in @x` is true when `@x`
  is 3. Nothing is never in anything.
- There is no `has`: `@months has "Feb"` is an error, and `"Feb" is in @months` is right.
- `all` and `any` go in front of a variable that holds things, with a check about
  a thing: `in`, or one the game has, like `are near`. A list with nothing in it is
  neither all nor any.
- `not all @people are …` is about the list, and `all @people are not …` about
  each one in it.

<!-- script
logs:
  a month
  no months
-->

```splatscript
when I start
  @months is "Jan", "Feb"
  if "FEB" is in @months
    log "a month"
  end
  @months is empty list
  if @months is empty
    log "no months"
  end
```

<!-- gives -->

It logs:

```text
a month
no months
```

<!-- /gives -->

## Chance

`a 1 in 3 chance` is true one time in three, and `a 30% chance` 30 times in 100. The
second number must be more than 0. `a 0 in 3 chance` is never true, and one that comes
to 1 or more, like `a 3 in 3 chance`, always is.
A new chance is taken each time the line runs.
[Chapter 9](09-running.md#chance) has the rules for chance.

A chance can't start a rule: `when a 1 in 3 chance` is the error `when.chance`.

## A game's own checks

Everything else is the game's: `the {Hero} is near`, `the {Mill door} is open`. A
`not` after their `is`, `am` or `are` turns them round too. A game may give a
check an opposite of its own, like `is shut`.

Where a check has named someone the game calls **they**, a later part of the same
line can say so: `the {Hero} is near and they are asleep`. There, `they are` is
read as `the {Hero} is`, and `they have` as `the {Hero} has`.
