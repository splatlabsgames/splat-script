# 3. Values

## Kinds of value

| Kind      | Written               | Shown in words as  |
| --------- | --------------------- | ------------------ |
| Number    | `3`, `-0.5`           | `3`, `-0.5`        |
| Words     | `"Hello"`             | `Hello`            |
| Yes or no | `yes`, `no`           | `yes`, `no`        |
| Thing     | `{Baker}`             | `Baker`            |
| List      | `"Jan", "Feb", "Mar"` | `Jan, Feb and Mar` |
| Nothing   | `nothing`             | no letters at all  |

`nothing` is what a variable holds before anything sets it, and what a function
gives back when it doesn't say.

A percent, `10%`, isn't a value. It only goes where a line asks for one, like
`my opacity = 50%`, so `@x = 10%` is an error.

A **thing** points at something in the game. It is not the thing's name: two
things are the same when they are one and the same thing. A family's ID, like
`{Guards}`, is a list of the things in it, as they are when the line runs.
`{me}` is the script's own owner.

### What each counts as in math

A number counts as itself. Words that are written like a number, such as
`"3"` or `" -2.5 "`, count as that number. **Everything else counts as 0**: other
words, yes, no, nothing, things and lists.

## Lists

A list is two or more values separated by commas, such as
`"Jan", "Feb", "Mar"`. Do not put `and` before the last value.

```ebnf
list       = value "," value { "," value }
empty-list = "empty" "list" [ "of" WORD { WORD } ] | "list" "of" WORD { WORD }
```

- A list holds numbers, words and things. It can't hold yes, no, nothing or
  another list. A list put in a list adds its values, not itself.
- A list holds one kind of value. One written with two kinds is the error
  `list.mixed`.
- `an empty list` has nothing in it. `a list of words` is empty too, and says what
  will go in it, for a reader that checks [kinds](#a-variable-keeps-one-kind).
- The first value is item 1.

[Chapter 6](06-steps.md#lists) has the steps that change a list.

<!-- script
logs:
  Jan, Feb and Mar
  3 months, and the 2nd is Feb
-->

```splatscript
when I start
  @months = "Jan", "Feb", "Mar"
  log "@months"
  @size = the number of @months
  @second = item 2 of @months
  log "@size months, and the 2nd is @second"
end
```

<!-- gives -->

It logs:

```text
Jan, Feb and Mar
3 months, and the 2nd is Feb
```

<!-- /gives -->

## Comparing

`is` asks whether two values are the same. The other words compare numbers.
[Chapter 5](05-checks.md) has how each is written.

**Is it the same?** The first line that fits says so:

1. Next to a number, or words written like one, `nothing` is 0. So
   `@count == 0` is true before anything sets `@count`.
2. Two that are both numbers, or words written like numbers, are the same when
   the numbers are. `"3.0"` is `3`.
3. Two that are words, or words and a number, are the same when their letters
   are. Capitals don't matter, nor do spaces at either end.
4. Two things are the same when they are the same thing.
5. Two lists are the same when they are as long as each other, with the same
   values in the same places.
6. `yes` is only `yes`, `no` is only `no`, and `nothing` is only `nothing`.
7. Values of different kinds are never the same. `nothing` is not `""`, and not
   `no`.

**Is it more or less?** Two values that are each a number, words or nothing are
compared as numbers, by what they count as in math. Words that aren't written
like a number are 0 there, so words are under 1. `nothing` next to words that
aren't written like a number, and any other kind of value, is never over or
under anything, nor at least or at most it.

<!-- script
logs:
  nothing is 0
  capitals don't matter
  "3.0" is 3
-->

```splatscript
when I start
  if @count == 0
    log "nothing is 0"
  end
  @name = "Ann"
  if @name == "ANN "
    log "capitals don't matter"
  end
  @three = "3.0"
  if @three == 3
    log "\"3.0\" is 3"
  end
  if @count == no
    log "nothing is not no"
  end
end
```

<!-- gives -->

It logs:

```text
nothing is 0
capitals don't matter
"3.0" is 3
```

<!-- /gives -->

## Variables

A variable keeps a value under a name. There is nothing to declare: a line that
sets one makes it.

```ebnf
variable = [ "my" | "shared" ] VARIABLE | ID VARIABLE
```

There are two kinds, and which one a name means depends on whose it is:

- A **shared** variable belongs to the whole game. Every script reads and sets
  the same one.
- A script's **own** variable belongs to it alone. A script gives itself one with
  a setting of the game's, which must be written `my @name = …`, and
  `secret my @name = …` for one that no other script can read. A game doesn't
  have to have these, and may let them be steps too. The village has them as
  settings.

`@name` in a script means the first of these that there is:

1. a `local` variable or a value of the function that is running, or of a
   `repeat for` it is inside
2. the script's own variable
3. the shared one

`shared @name` always means the shared one. `my @name`, anywhere but at the start
of a line, is the same as `@name`. `{Baker}'s @name` is the Baker's own variable,
to read or to set. When the script runs, reading one the Baker doesn't have, or keeps secret, gives
`nothing`, and setting it does nothing. A reader that knows the Baker's script says so
before that, with an error such as `their.unknown-has` or `their.secret`.

<!-- script
logs:
  mine 5, everyone's 1
  Baker sees 1
-->

```splatscript
# {Miller}'s script
my @visits = 5
when I start
  shared @visits = 1
  log "mine @visits, everyone's shared @visits"
end

# {Baker}'s script
when I start
  log "Baker sees @visits"
end
```

<!-- gives -->

It logs:

```text
mine 5, everyone's 1
Baker sees 1
```

<!-- /gives -->

### A function's own

`local` in front of a line that gives a variable a value makes the variable the
function's own. Any other variable with that name is left alone.

<!-- script
logs:
  Ann, Bo
  @line is still 1
-->

```splatscript
learn to join with @first, @second
  local @line = @first
  @line = "(@line), (@second)"
  give back @line
end

when I start
  @line = 1
  @names = join with "Ann", "Bo"
  log "@names"
  log "\@line is still @line"
end
```

<!-- gives -->

It logs:

```text
Ann, Bo
@line is still 1
```

<!-- /gives -->

- It is there from that line until the function ends, for the rest of the
  function's lines. Each call makes a new one.
- **Only that function has it.** A function it calls neither sees nor changes it.
  The [values a function takes](04-math-and-functions.md#functions-of-your-own)
  are not hidden that way.
- The line's own value is worked out first, so `local @x = @x + 1` starts from the
  variable it hides.
- It goes in front of any line that begins `@name =`. In front of another line it
  is the error `local.needs-set`, and with `shared` or `my` it is
  `local.not-plain`.
- A value the function takes, and one of a `repeat for`, is the function's
  already: `local.taken`.
- Outside a function it is the error `local.outside-function`.

`local` is only read this way in front of a variable, so a function's name can
start with it.

### When it is set

A script sees what it set at once. [Chapter 9](09-running.md#when-others-see-it)
says when other scripts do.

A game may let a shared variable have a value from the start. If it does, the
setting must be written `@name = …`, and it leaves a variable that
already holds something as it is.

### What a variable keeps

A value is made to fit when it is kept:

- A number is kept from -999999999 to 999999999: one past an end is that end. It is
  rounded to 6 decimal places, so `0.1 + 0.2` is `0.3`.
- Words are cut to 1000 letters.
- A list is cut to 1000 values.

A value has a size too: how many letters it has when it is written as JSON. The
most is 100000. When a line gives a variable a list that is bigger, the list is cut
to the values that fit. Any other change that would make a value too big, like `add`
or `set item`, isn't made. The script's log says so either way. A game can set this lower, for one that sends its variables
to other players.

A game holds at least 100 shared variables. Past what it holds, a line that would
make a new one does nothing.

### A variable keeps one kind

A variable can be given a value of any kind at any time, and holds it. But one
that is a number in one place and words in another is most often a mistake. So a
reader that knows the game's other scripts should warn about it, with
`type.changes` and the other [`type.` codes](11-problems.md#kinds-of-value). They
change nothing about how the script runs, except where the table there says error.

For this, the kinds are: a number, words, yes or no, a thing, and a list of each
of the first two and of things. `nothing` fits them all. A game may tell its
things apart by [kind](10-vocabulary.md#things), such as a person and a door.

## Properties

A **property** is something about a thing that the game keeps, read like a
variable: `my health`, `{Baker}'s health`, `my distance to the {Hero}`. Which
there are is up to the game. A property is always worked out when the line runs.

```ebnf
property = ( "my" | ID ) WORD { WORD } [ ( "to" | "from" ) ( ID | "me" ) ]
         | WORD WORD { WORD }
```

The second way is for a property with a word of the game's in front of it.
