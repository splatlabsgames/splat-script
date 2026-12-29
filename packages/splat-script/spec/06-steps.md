# 6. Steps

These are the words the language has itself. Every game has them, written like
this, and they do the same thing in each. Only [`exit`](#exit) is one a game can
have turned off.

<!-- table: words -->

| Name               | Written                                                                                                                                            | Kind          | Example                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | --------------------------------------- |
| `heard`            | `when {text}`                                                                                                                                      | starts a rule | `when "alarm"`                          |
| `every`            | `every {seconds}`                                                                                                                                  | starts a rule | `every 3 seconds`                       |
| `after`            | `after {seconds}`, `when {seconds} pass`, `when {seconds} passes`, `when {seconds} have passed`, `when {seconds} elapse`, `when {seconds} elapses` | starts a rule | `after 3 seconds`                       |
| `becomes_true`     | `when check`                                                                                                                                       | starts a rule | `when @apples >= 3`                     |
| `wait`             | `wait {seconds}`, `wait for {seconds}`                                                                                                             | step          | `wait 1 second`                         |
| `trigger`          | `trigger {text}`                                                                                                                                   | step          | `trigger "alarm"`                       |
| `stop_triggering`  | `stop triggering`                                                                                                                                  | step          | `stop triggering`                       |
| `log`              | `log {text}`, `debug {text}`                                                                                                                       | step          | `log "I got here"`                      |
| `log_value`        | `log value`                                                                                                                                        | step          | `log @count`                            |
| `test`             | `test if check`, `test {text} if check`                                                                                                            | step          | `test if @count > 3`                    |
| `set_variable`     | `{variable} = {value}`                                                                                                                             | step          | `@count = 0`                            |
| `add_to_list`      | `add {value} to {variable}`                                                                                                                        | step          | `add "May" to @months`                  |
| `remove_from_list` | `remove {value} from {variable}`                                                                                                                   | step          | `remove "Jan" from @months`             |
| `set_item`         | `set item {count} of {variable} to {value}`                                                                                                        | step          | `set item 2 of @months to "Feb"`        |
| `remove_item`      | `remove {variable}`                                                                                                                                | step          | `remove @months.2`                      |
| `set_whether`      | `{variable} = whether check`                                                                                                                       | step          | `@big = whether @count > 3`             |
| `set_random`       | `{variable} = a random number from {range}`                                                                                                        | step          | `@roll = a random number from 1 to 100` |
| `give_back`        | `give back {value}`, `gives back {value}`                                                                                                          | step          | `give back @a + @b`                     |
| `exit`             | `exit`, `exit {text}`, `exit {text} , {count}`, `exit {count}`                                                                                     | step          | `exit "Goodbye!"`                       |

<!-- /table -->

The names are for tools, and never appear in a script. The events among them are
in [chapter 2](02-shape.md#rules) and [chapter 9](09-running.md#what-starts-a-rule).

```ebnf
own-step = "wait" [ "for" ] duration
         | variable "=" ( value | list | empty-list | "whether" check
           | "random" "number" "from" sum "to" sum )
         | "add" value "to" variable
         | "remove" value "from" variable
         | "remove" variable
         | "set" "item" value "of" variable "to" value
         | ( "give" | "gives" ) "back" ( value | list )
         | "stop" ( "repeating" | "triggering" )
         | ( "log" | "debug" ) ( TEXT | variable | property | brought )
         | "test" [ TEXT ] "if" check
         | exit
         | send
exit     = "exit" [ TEXT [ "," sum ] | sum ]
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
the game has a step for it, and what a trigger brought can never be:
`trigger.read-only`.

- `@count = @count + 1` adds one; `@count = @count - 1` subtracts one.
  The right side is evaluated before assignment. In math, nothing counts as
  zero, so the first increment of an unset variable gives one.
- `@big = whether @count > 3` keeps whether a check is true, as `yes` or
  `no`.
- `@roll = a random number from 1 to 6` picks a whole number, and either end can
  be picked. Ends that aren't whole are rounded, and they may be written either
  way round.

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

- `add "May" to @months` puts a value at the end. A list adds each of its values.
  A variable that holds nothing, yes or no is first made an empty list, and one
  that holds any other value a list of that one.
- `remove "May" from @months` takes out the first value that is the same.
- `@months.2 = "Feb"` changes the value at a place, and `remove @months.2` takes it
  out. The place is rounded to a whole number. `set item 2 of @months to "Feb"` is
  another way to write the first.

A step that can't be done changes nothing: a place the list doesn't have, a value
that isn't in it, one of another kind than those it holds, `nothing`, `yes` or
`no`, or one more than a list can hold.

<!-- script
logs:
  1, 2 and 2
  9 and 2
-->

```splatscript
when I start
  @l = empty list
  add 1 to @l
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
  @months = "Jan", "Feb", "Mar"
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
a value. Outside a function it is the error `give-back.outside-function`.

## `exit`

Ends the whole game.

| Written              | What it does                              |
| -------------------- | ----------------------------------------- |
| `exit`               | Ends the game, with the code 0            |
| `exit "Goodbye!"`    | Says the words, then ends with the code 0 |
| `exit "It broke", 1` | Says the words, then ends with the code 1 |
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
own. In a game that has them:

- A member has every rule, function and setting of its family's script, run as if
  they were in its own.
- Where both have a rule with the same event line, the member's own is used, and
  the family's isn't. The same goes for functions with the same name.
- `trigger my family`, in such a rule, runs the steps of the family's rule there,
  and waits for them. It is a whole line, and only goes in a rule. With no family,
  or no such rule in it, it does nothing, with the tip `family.none-yet` or
  `family.no-rule`.
- A family's secret functions and variables can't be used by its members' own
  scripts.
