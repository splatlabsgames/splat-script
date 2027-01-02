# 5. Checks

A check is what an `if` asks. It also follows `repeat until`, `whether`
and `test if`, and can start a rule after `when`.

## Comparing two values

Use one operator between two values:

| Written         | Asks                                       |
| --------------- | ------------------------------------------ |
| `@x == 3`       | Whether the values are equal               |
| `@x != 3`       | Whether the values are different           |
| `@x < 3`        | Whether the left value is smaller          |
| `@x <= 3`       | Whether the left value is smaller or equal |
| `@x > 3`        | Whether the left value is larger           |
| `@x >= 3`       | Whether the left value is larger or equal  |
| `@x == nothing` | Whether the value is nothing               |
| `@x`            | Whether the variable holds yes             |

`=` assigns a value. `==` checks equality. Assignment is not a condition.
Use the complete operator: `<=`, not `=<` or `< =`.

[Chapter 3](03-values.md#comparing) defines equality, including numeric text,
case handling, and the difference between nothing, zero, no and empty text.
Words, yes, no, nothing and things use `==` or `!=`; ordering compares numbers.
A game may allow a unit after a value, as in `my health < 50%`.

Game predicates keep their registered words: `{Mill door} is open`,
`the {Hero} is near`, and `"Feb" is in @months` are predicates, not value
assignments. A numeric distance comparison uses its value, for example
`my distance to the {Hero} <= 5`.

### Migration input

Older scripts used `is`, `is not`, `equals`, `is under`, `is over`,
`is at least`, `is at most`, and similar phrases for value comparisons.
Those spellings are input to the migration tool. Current examples use the
operators above.

## Grammar

```ebnf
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
```

## A function on its own

A [function](04-math-and-functions.md) that gives back yes or no can be the whole of a
check. It is true when the function gives back `yes`, and false for anything else it
gives. One known to give back a number or words gets the warning
`type.check-not-yes-no`. `if contains @answer, "lamp"` asks the same as
`if (contains @answer, "lamp") == yes`.

It needs no brackets after `if`, `else if`, `repeat until`, `whether` and `test … if`,
nor does a function that is one side of a comparison there. `and` and `or` end its
values, so each part of a check can be one.

<!-- script
logs:
  north
  not south
  a question, and polite
-->

```splatscript
learn is polite with @words
  @polite = whether contains @words, "please"
  give back @polite
end

when I start
  @answer = "Go north, please?"
  if contains @answer, "north"
    log "north"
  end
  if not contains @answer, "south"
    log "not south"
  end
  if ends with @answer, "?" and is polite with @answer
    log "a question, and polite"
  end
end
```

<!-- gives -->

It logs:

```text
north
not south
a question, and polite
```

<!-- /gives -->

## `not`

`not` reverses the following check. `not @x == 3` and `@x != 3` have the
same result. Use parentheses to reverse a group: `not (@x == 1 or @x == 2)`.
A game's negative predicate, such as `{Mill door} is not open`, keeps its
registered wording.

A check about a thing that isn't there is false, so negating it is true.

## `and` and `or`

`and` requires both checks. `or` requires either check. Comparisons bind
before `not`, then `and`, then `or`; parentheses group checks explicitly.
Write a complete comparison on each side: `@x == 1 or @x == 2`.

Parts are evaluated from left to right, stopping as soon as the result is
known. A function in a skipped part does not run or wait.

<!-- script
logs:
  both
  one
  not
-->

```splatscript
when I start
  @x = 1
  @y = 2
  if @x == 1 and @y > 1
    log "both"
  end
  if @x == 9 or @y == 2
    log "one"
  end
  if not @x == 9
    log "not"
  end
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

| Written                       | True when                                        |
| ----------------------------- | ------------------------------------------------ |
| `"Feb" is in @months`         | A value in the list is the same as this one      |
| `"hello" is in @baker`        | The [record](03-values.md#records) has that name |
| `{Baker} is in {Guards}`      | The thing is in the family                       |
| `@who is not in @found`       | No value in the list is the same                 |
| `@months is empty`            | It is an empty list or record, nothing, or `""`  |
| `all @people are in {Guards}` | Every thing the list holds is                    |
| `any @people are in {Guards}` | At least one is                                  |
| `{Baker} is in {Family}`      | The thing is in the family of the script's owner |
| `{Baker} is in {Siblings}`    | The same, but never true of the owner itself     |

- A value that isn't a list holds only itself, so `3 is in @x` is true when `@x`
  is 3. Nothing is never in anything.
- There is no `has`: `@months has "Feb"` is an error, and `"Feb" is in @months` is right.
- `is in` never looks inside words. `"lamp" is in @answer` is only true when `@answer` is
  `"lamp"`, and gets the warning `type.in-words` when `@answer` is known to hold words.
  [`contains @answer, "lamp"`](04-math-and-functions.md#text-functions) looks inside them.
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
  @months = ["Jan", "Feb"]
  if "FEB" is in @months
    log "a month"
  end
  @months = empty list
  if @months is empty
    log "no months"
  end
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
