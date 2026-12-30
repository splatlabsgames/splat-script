# 3. Values

## Kinds of value

| Kind      | Written               | Shown in words as  |
| --------- | --------------------- | ------------------ |
| Number    | `3`, `-0.5`           | `3`, `-0.5`        |
| Words     | `"Hello"`             | `Hello`            |
| Yes or no | `yes`, `no`           | `yes`, `no`        |
| Thing     | `{Baker}`             | `Baker`            |
| List      | `"Jan", "Feb", "Mar"` | `Jan, Feb and Mar` |
| Record    | `empty record`        | its names: `met`   |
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
words, yes, no, nothing, things, lists and records.

## Lists

A list is two or more values separated by commas, such as
`"Jan", "Feb", "Mar"`. Do not put `and` before the last value.

```ebnf
list       = value "," value { "," value }
empty-list = "empty" "list" [ "of" WORD { WORD } ] | "list" "of" WORD { WORD }
           | "empty" "record"
```

- A list holds numbers, words, things and [records](#records). It can't hold yes, no,
  nothing or another list. A list put in a list adds its values, not itself.
- A list holds one kind of value. One written with two kinds is the error
  `list.mixed`.
- **A list that came from [a JSON file](06-steps.md#files) can hold anything a file
  can**: many kinds at once, yes, no, nothing and other lists. A step can then put in
  any value of a kind that is there already, and any value at all when there are many.
  A list of lists takes a list as one value. A list inside a list can't hold a thing.
- `an empty list` has nothing in it. `a list of words` is empty too, and says what
  will go in it, for a reader that checks [kinds](#a-variable-keeps-one-kind).
- The first value is item 1. `@months.2` is the second value of `@months`.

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

## Records

A **record** holds values, each under a name. A **path** says where in it to look: the
variable, and then a dot in front of each name on the way.

<!-- script
logs:
  Bring me 10 coins.
-->

```splatscript
when I start
  @people.Baker.met = no
  @people.Baker.hello = "Bring me 10 coins."
  @who = "Baker"
  if @people.@who.met == no
    log "(@people.@who.hello)"
    @people.@who.met = yes
  end
end
```

<!-- gives -->

It logs:

```text
Bring me 10 coins.
```

<!-- /gives -->

### Paths

After each dot comes where to look next:

| Written              | Looks for                        |
| -------------------- | -------------------------------- |
| `@people.Baker`      | The name `Baker`                 |
| `@people.@who`       | The name that `@who` holds       |
| `@doors."Mill door"` | A name that isn't one plain word |
| `@months.2`          | The 2nd place in a list          |
| `@months.(@n + 1)`   | What a sum comes to              |

- A plain name is letters, digits and `_`, as a variable's is. One with only digits is
  a number.
- A path is read from left to right, so `@people.@who.met` is the `met` of the person
  that `@who` names. To look under a name that is itself in a record, use round
  brackets: `@people.(@quest.giver).met`.
- There is no space on either side of a dot. A dot with nothing to look for after it is
  the error `strict.path-needs-name`.
- What is in the brackets is one value or a sum. A function there is the error
  `path.no-functions`. Keep what it gives in a variable first.
- A thing in a path counts as its name. Yes, no, nothing, a list and a record can't be
  looked for: reading gives `nothing`, and a step changes nothing.
- **A path can go wherever a variable can**: in sums and checks, after `=`, `in`, `to`,
  `from` and `the number of`, and at the start of a line that sets a value.
  `shared @people.Baker` and `{Baker}'s @loaves.rye` are paths too. The names after
  `learn … with`, `repeat for` and `local` must be plain variables, and so must one that
  a setting at the top of a script sets: `path.not-here`.
- **In quotes a path needs round brackets**, `"(@baker.hello)"`, as a sum does. The dot
  in `"I met @name."` only ends the sentence. One with `shared` in front has to be kept
  in a variable first, since [code](01-text.md#code-in-quotes) starts with a variable
  or an ID. A path with no brackets, `"@baker.hello"`, shows all of `@baker` and then
  `.hello`. It gets the tip `words.path-plain`, unless `@baker` is known to hold
  something with no names or places in it, like a number.

`@x = empty record` makes a record with nothing in it. It goes wherever `empty list`
can.

### Reading a record

| Written                              | Gives                                  |
| ------------------------------------ | -------------------------------------- |
| `@baker.hello`                       | The value with that name, or `nothing` |
| `the number of @baker`               | How many names it has                  |
| `"hello" is in @baker`               | Whether it has that name               |
| `@baker is empty`                    | Whether it has no names                |
| `repeat for @name, @value in @baker` | Goes round once for each, with both    |
| `repeat for @value in @baker`        | The same, with only the values         |
| `@names = the names in @baker`       | A list of its names                    |
| `@values = the values in @baker`     | A list of its values                   |

- **Which name is meant:** the one with the same letters. When there is none, it is the
  first one that is the same when capitals, and spaces at either end, don't count. So
  what a player types can be looked up as it is.
- A number is a place in a list. In a record it is the name with its digits. Which one
  it is, is decided when the line runs.
- Looking inside something that isn't a list or a record gives `nothing`.
- A `repeat` goes in the order the names were made, through those the record had when
  the repeat started.
- Any words can be a name, even `""`, and none is special.
- `the names in` and `the values in` are
  [built-in functions](04-math-and-functions.md#built-in-functions). Each gives a new
  list, in the order the names were made. Changing the list doesn't change the record.

<!-- script
logs:
  Bread costs 3
  Cake costs 8
  There is cake
  Bread and Cake
-->

```splatscript
when I start
  @prices.Bread = 3
  @prices.Cake = 8
  repeat for @what, @price in @prices
    log "@what costs @price"
  end
  if "cake" is in @prices
    log "There is cake"
  end
  @names = the names in @prices
  log "@names"
end
```

<!-- gives -->

It logs:

```text
Bread costs 3
Cake costs 8
There is cake
Bread and Cake
```

<!-- /gives -->

### Changing a record

| Written                         | Does                                         |
| ------------------------------- | -------------------------------------------- |
| `@baker.met = yes`              | Changes the value with that name, or adds it |
| `@months.2 = "Feb"`             | Changes the value at a place in a list       |
| `add "Hi" to @baker.words`      | Adds to the list with that name              |
| `remove "Hi" from @baker.words` | Takes a value out of that list               |
| `remove @baker.words`           | Takes out the name and its value             |
| `remove @months.2`              | Takes out what is at that place in a list    |

- **What is missing is made.** When a name in the path isn't there, or it or the
  variable holds nothing, it becomes a record. A number never makes one: `@x.2 = 5`
  changes nothing when `@x` is nothing. The script's log should say when a name in the
  middle of a path is new beside others, because it may have a typo in it.
- `add` makes a missing list, as it does for a variable.
- Setting a value to `nothing` keeps its name. `remove` is what takes it out.
- Changing a value leaves its name where it was in the order, spelled as it was.
- A step that can't be done changes nothing, and the log says why: a path through
  something that is neither a list nor a record, a place that a list doesn't have,
  `add` to a record, or `remove` of a name that isn't there.
- `remove @baker`, with no name or place after the variable, is the error
  `remove.needs-path`.

### What a record holds

Numbers, words, yes, no, nothing, lists and other records.

**It can't hold a thing.** Neither can a list inside it. A record can be written to
[a file](06-steps.md#files), and `{Baker}` means nothing outside the game. `@x.who = {Baker}` is the error
`record.no-things`. When a variable brings a thing, the step changes nothing. Keep the
name instead, `"Baker"`.

A record holds at most 1000 names, and records and lists can be at most 10 deep inside
each other. A step that would go past that changes nothing.

### Records in lists

A list can hold records, as one more kind of value. It still holds one kind. A record
put in a list is one value, and isn't taken apart as a list is.

<!-- script
logs:
  Ann
  Bob
-->

```splatscript
when I start
  @ann.name = "Ann"
  @bo.name = "Bo"
  @people = @ann, @bo
  @people.2.name = "Bob"
  repeat for @person in @people
    log "(@person.name)"
  end
end
```

<!-- gives -->

It logs:

```text
Ann
Bob
```

<!-- /gives -->

### Taking one out makes a copy

A variable never shares a record with another, or with what the record is inside.
Changing one leaves the other as it was. Lists are the same.

<!-- script
logs:
  no
  yes
-->

```splatscript
when I start
  @people.Baker.met = no
  @baker = @people.Baker
  @baker.met = yes
  log "(@people.Baker.met)"
  @people.Baker = @baker
  log "(@people.Baker.met)"
end
```

<!-- gives -->

It logs:

```text
no
yes
```

<!-- /gives -->

To change the original, write its whole path, or put the copy back. A record can
therefore never be inside itself.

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
6. Two records are the same when they have the same names, with the same value under
   each, in any order. Names are matched as they are when one is looked up.
7. `yes` is only `yes`, `no` is only `no`, and `nothing` is only `nothing`.
8. Values of different kinds are never the same. `nothing` is not `""`, and not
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
variable = ( [ "my" | "shared" ] VARIABLE | ID VARIABLE ) { "." look }
look     = NAME | NUMBER | TEXT | VARIABLE | "(" value ")"
```

The dots are for a [path](#paths) into a record or a list.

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
learn to pair with @first, @second
  local @line = @first
  @line = "(@line), (@second)"
  give back @line
end

when I start
  @line = 1
  @names = pair with "Ann", "Bo"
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

- A number is kept from -9000000000 to 9000000000: one past an end is that end. It is
  rounded to 6 decimal places, so `0.1 + 0.2` is `0.3`. Past 4000000000 the sixth of
  them may be one out.
- Words are cut to 1000 letters.
- A list is cut to 1000 values.

A value has a size too: how many letters it has when it is written as JSON. The
most is 100000. When a line gives a variable a list that is bigger, the list is cut
to the values that fit. Any other change that would make a value too big, like `add`,
`set item` or anything to do with a record, isn't made: the variable keeps what it had. The script's log says so either way. A game can set this lower, for one that sends its variables
to other players.

A game holds at least 100 shared variables. Past what it holds, a line that would
make a new one does nothing.

### A variable keeps one kind

A variable can be given a value of any kind at any time, and holds it. But one
that is a number in one place and words in another is most often a mistake. So a
reader that knows the game's other scripts should warn about it, with
`type.changes` and the other [`type.` codes](11-problems.md#kinds-of-value). They
change nothing about how the script runs, except where the table there says error.

For this, the kinds are: a number, words, yes or no, a thing, a record, and a list of
numbers, of words, of things or of records. `nothing` fits them all. What comes out of
a record could be anything, so there is no warning about it. A game may tell its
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

A property in quotes is only words. `say my health` says the number, and
`say "my health"` says "my health". To put one among words, keep it in a variable first.
Round brackets don't change that: `"(my health)"` shows its brackets, and gets the tip
`words.function-plain`.

A property isn't a variable, so `add 2 to my health` changes nothing. A reader warns
of it: `property.set-with` when the game has a step that sets it, like
`my health = my health + 2`, and `property.not-set` when it hasn't, or when it is
another's.
