# 1. Text

A reader first turns a script's text into **lines**, and each line into
**pieces**: words, numbers, quoted words, names and signs. The rest of this
specification is about those pieces, not about letters.

## Lines

A script is plain text. A line ends at a line feed, a carriage return, or the
two together.

- An empty line, or one with only a comment, means nothing.
- A line break inside [words over several lines](#words-over-several-lines)
  doesn't end the line: the line goes on to the end of the one their closing
  mark is on.
- Spaces at the start of a line mean nothing either, except when
  [a line carries on](#a-line-that-carries-on). Scripts should indent what is
  inside a block by two spaces, but a reader never needs it.
- Curly quotes (`“ ” „`) are read as `"`, and curly apostrophes (`‘ ’`) as `'`,
  so text pasted from a letter or a chat still works.

A script that exceeds the line or character limit cannot run. The reader
reports `lex.too-many-lines` or `lex.too-many-letters` and preserves the
original source for editing; it does not execute a truncated prefix. See the
[limits](12-reference.md#limits).

## Comments

A `#` outside quotes starts a comment. It runs to the end of the line. A `#`
in [words over several lines](#words-over-several-lines) is one of the words,
on every line they are on.

<!-- script
logs:
  Hello #1
-->

```splatscript
# The first thing I do.
when I start
  log "Hello #1"  # The quoted "#" is part of the words.
end
```

<!-- gives -->

It logs:

```text
Hello #1
```

<!-- /gives -->

## Words

A word is letters, with apostrophes and single hyphens allowed inside it:
`walk`, `don't`, `ease-in`. Only the letters `a` to `z` count.

**Capitals never matter** outside quotes. `When I Start` is `when i start`.

These words mean nothing on their own, and are left out wherever they stand
outside quotes: `the`, `a`, `an`. So `chase the {Hero}` and `chase {Hero}` are
the same line. `any` in front of an ID is left out too. The rest of this
specification writes them where they sound right, and the grammar leaves them
out.

Two word spellings normalize: `whenever` to `when`, and `towards` to
`toward`. Math may use `×` and `÷` for `*` and `/`.

Binding and comparison operators are punctuation tokens:

| Operator   | Job                          |
| ---------- | ---------------------------- |
| `=`        | Bind or assign a value       |
| `==`, `!=` | Equal or different           |
| `<`, `<=`  | Smaller, or smaller or equal |
| `>`, `>=`  | Larger, or larger or equal   |

An operator's characters must be adjacent. English comparisons and the
Unicode comparison signs belong to migration input, not current source.
Do not put `is` before a comparison operator.

## Numbers

A number is digits, with an optional decimal part: `3`, `0.5`, `.5`. A `%` after
it, with or without a space, makes it a percent.

A `-` right before the digits makes the number less than zero, unless something
stands before the `-` for the number to be taken from. That is a variable, a
number or a closing bracket:

<!-- script
logs:
  -3
  2
  2
-->

```splatscript
when I start
  @a = -3
  @b = 5
  @c = @b - 3
  @d = @b -3
  log "@a"
  log "@c"
  log "@d"
end
```

<!-- gives -->

It logs:

```text
-3
2
2
```

<!-- /gives -->

`1st`, `2nd`, `3rd`, `4th` and `5th` are read as the numbers 1 to 5 where they stand
between `message` and `value`, and nowhere else.

Between a letter or digit and a letter, a `-` is only a gap: `a 1-in-3 chance`
is `a 1 in 3 chance`.

## Words in quotes

Words that a player reads, and names that are plain text, go in double quotes on
one line. Spaces just inside the quotes are left out: `" Hi "` is `"Hi"`. Words
that go on over more than one line, or have quote marks in them, go between
[`"""` marks](#words-over-several-lines).

They are only kept where the quotes are a value of a
[function given its values with commas](04-math-and-functions.md#text-functions):
`join @parts, ", "` puts a comma and a space between the parts.

A backslash keeps the next letter as it is:

| Written | Shown as                                      |
| ------- | --------------------------------------------- |
| `\"`    | `"`                                           |
| `\\`    | `\`                                           |
| `\@`    | `@`, without starting a variable's name       |
| `\(`    | `(`, without starting [code](#code-in-quotes) |

`\shared` is the word "shared" in front of a variable, shown as a word.
`\message` and `\sender` do the same for those two words, where what follows
would make them [what a message brought](07-messages.md#hearing):
`"The secret \message @code"` shows the word "message" and the script's own
`@code`.

A quote that is not closed is a structural error. The strict reader reports
`strict.open-quote` and returns no executable rules for that script.

<!-- script
problems: error strict.open-quote on 2
-->

```splatscript
when I start
  log "Hello
  log "Still here"
end
```

<!-- gives -->

A reader gives this problem:

- error `strict.open-quote` on line 2

<!-- /gives -->

### Code in quotes

A round bracket followed right away by a variable or an ID starts **code**:
`(@coins + 1)`, `(@name then upper case)`, `({Baker}'s @loaves)`, `(@baker.hello)`. It goes on to
the bracket that closes it. It is a [value](03-values.md) like any other, worked
out just before the line runs, and what it comes to is shown in its place. Code
works in quotes anywhere in a script.

Any other bracket is only a bracket: `"Hello (you)"` shows as written. So does
`"(double with 2)"`, since it starts with a word. It gets the tip
`words.function-plain`, as a function that gives something back was likely meant to
run. So does a property, `"(my health)"`. To show its answer, keep it in a variable first.

<!-- script
problems: tip words.function-plain on 5
logs:
  Twice 2 is (double with 2)
  Twice 2 is 4 (really)
-->

```splatscript
learn double with @n
  give back @n * 2
end
when I start
  log "Twice 2 is (double with 2)"
  @answer = double with 2
  log "Twice 2 is (@answer) (really)"
end
```

<!-- gives -->

A reader gives this problem:

- tip `words.function-plain` on line 5

It logs:

```text
Twice 2 is (double with 2)
Twice 2 is 4 (really)
```

<!-- /gives -->

A variable can also stand in quotes with no brackets, as `@coins`,
`shared @coins` or `{Baker}'s @loaves`, and so can what a
[message](07-messages.md#hearing) brought: `message @count`,
`message 1st value`, `sender name`. These are only filled in when a **step shows or writes** the
words, like `log` or a game's `say`. Words that are kept, compared or changed hold them as written, so there they need
the brackets.

Quotes are filled in once. What a variable puts in is shown as it is, even when it
holds something like `@coins`.

<!-- script
logs:
  I have 3 coins
  Soon I have 4 coins
  Kept: 3
  My name is @coins (really)
-->

```splatscript
when I start
  @coins = 3
  log "I have @coins coins"
  log "Soon I have (@coins + 1) coins"
  @note = "Kept: (@coins)"
  @coins = 100
  log "@note"
  log "My name is \@coins (really)"
end
```

<!-- gives -->

It logs:

```text
I have 3 coins
Soon I have 4 coins
Kept: 3
My name is @coins (really)
```

<!-- /gives -->

## Words over several lines

Three quote marks, `"""`, open words that can go on over several lines. The next
`"""` closes them. They are words in quotes like any others: a value wherever
those are one, with `@names`, [code](#code-in-quotes) and the backslash working
in them the same way.

Between the marks:

- A `"` is only a quote mark, and a `#` starts no comment. A line that looks
  like code is words. A run of more than three quote marks closes with its last
  three: `"""She said "hi""""` is `She said "hi"`.
- The line break right after the opening mark is left out, and so is the one
  right before the closing mark, with the spaces in front of that mark.
- The spaces that all their lines start with are left out, so they can be
  indented with the steps around them. A line that starts further in than the
  others keeps what it has more. An empty line has no say in this, and neither
  has what follows the opening mark on its own line.
- Spaces at the end of each line are left out. Empty lines stay.

More of the line can follow the closing mark: `say """…""", "green"`.

Words between the marks that are all on one line are as words in plain quotes
are: the spaces just inside the marks are left out, and kept where plain quotes
keep them.

<!-- script
logs:
  Keep out. |   That means "you". | # This is no comment.
  She said "hi".
-->

```splatscript
when I start
  @sign = """
    Keep out.
      That means "you".
    # This is no comment.
    """
  @line_break = """


    """
  @lines = split @sign, @line_break
  @flat = join @lines, " | "
  log "@flat"
  log """She said "hi"."""
end
```

<!-- gives -->

It logs:

```text
Keep out. |   That means "you". | # This is no comment.
She said "hi".
```

<!-- /gives -->

(`@line_break` holds one line break: of the three between its marks, the first
and the last are left out.)

Their lines count toward a script's [limits](12-reference.md#limits) as any
lines do, and what they say toward the letters a value can hold.

A [message's name](07-messages.md), a [test's name](06-steps.md#log-and-test) and a
[file's name](06-steps.md#a-files-name) are on one line. A line break in a message's
name is the error `broadcast.name-one-line`, one in a test's name is
`test.name-one-line`, and one in a file's name is `file.bad-name`.

Words that are never closed take the rest of the script with them. That is a
structural error: the strict reader reports `strict.open-long-quote` on their
first line, and returns no executable rules for that script.

<!-- script
problems: error strict.open-long-quote on 2
-->

```splatscript
when I start
  log """
    Hello
end
```

<!-- gives -->

A reader gives this problem:

- error `strict.open-long-quote` on line 2

<!-- /gives -->

## Variable names

A variable's name is `@` and then letters, digits and `_`, with no space
between: `@coins`, `@best_score`, `@2nd`. Capitals don't matter. `@` with name after it is an error, and so are the names `@constructor` and `@__proto__`.

A `.` right after a variable goes on to a name or a place inside it, as in
`@people.Baker.met`. [Chapter 3](03-values.md#paths) has what can follow each dot., and so are the names `@constructor` and `@__proto__`.

## IDs

An **ID** is the name of a thing in the game, in curly brackets on one line:
`{Mill door}`. Capitals don't matter in it, and several spaces count as one. An
empty pair of brackets is skipped.

Two curly brackets together, `{{`, never start an ID. They open a
[record](03-values.md#writing-a-record).

`'s` may follow an ID, where the line says whose something is: `{Baker}'s`. It
is left out.

## Signs

Arithmetic signs, binding and comparison operators, parentheses, and commas
are pieces of their own. So are the square brackets round a
[list](03-values.md#lists), `[` and `]`, the two curly brackets round a
[record](03-values.md#writing-a-record), `{{` and `}}`, and the `:` after a name
in one. Other punctuation outside quoted text is an error: `when I start:` has
an unexpected `:`, and `!` cannot replace `not`.

A `(` right after a word, with no space, is only for
[timings](08-timing.md), like `steps(4)`. Anywhere else it is the error
`lex.brackets`: other languages write `say("Hello")`, and this one says
`say "Hello"`.

<!-- script
problems: error lex.brackets on 2
-->

```splatscript
when I start
  say("Hello")
end
```

<!-- gives -->

A reader gives this problem:

- error `lex.brackets` on line 2

<!-- /gives -->

Commas separate a list's values, a record's names, function parameters, call
arguments, a message's values, and answer choices. They are not decorative
punctuation.

## A line that carries on

**A list or a record goes over as many lines as it needs.** From its opening
bracket to its closing one, the end of a line is a space, however far in the
lines start. A comment can end a line inside it, and a line can be empty. A
word that starts a line there, like `end` or `if`, is only a word.

<!-- script
logs:
  A, B and C
  Cellar
-->

```splatscript
when I start
  @letters = [
    "A", # the first
    "B",

    "C",
  ]
  @room = {{
    name: "Cellar",
    end: 5,
  }}
  log "@letters"
  log "(@room.name)"
end
```

<!-- gives -->

It logs:

```text
A, B and C
Cellar
```

<!-- /gives -->

One that is never closed is a structural error: the strict reader reports
`strict.open-written` on the line it opens on, and returns no executable rules
for that script.

<!-- script
problems: error strict.open-written on 2
-->

```splatscript
when I start
  @letters = ["A", "B"
  log "@letters"
end
```

<!-- gives -->

A reader gives this problem:

- error `strict.open-written` on line 2

<!-- /gives -->

The lines that have steps under them are different. In a line that starts with
`if`, `else` or `repeat`, a list or a record closes on the line it opens on:
over more lines it is the error `strict.written-one-line`. What is under the
line is its steps. A line that starts with `when` can't have one at all:
`written.not-here`.

**Any other long line can go on over the next one too.** When a line ends in a
comma, and the line right after it starts further in, the two are one line.
This goes on for as long as each line ends in a comma.

<!-- script
logs:
  Ann and Bo
-->

```splatscript
learn to pair with @first, @second
  give back [@first, @second]
end

when I start
  @names = pair with "Ann",
    "Bo"
  log "@names"
end
```

<!-- gives -->

It logs:

```text
Ann and Bo
```

<!-- /gives -->

The lines that have steps under them never carry on this way: those that start
with `when`, `every`, `after`, `if`, `else`, `repeat` or `learn`.

An empty line, or one with only a comment, ends a line that was carrying on
after a comma.

## Short ways to say a time

Where a line has a time, `a second` is 1 second, `half a second` is 0.5, and
`a quarter of a second` is 0.25. The same goes for minutes. The words `second`,
`seconds`, `sec`, `secs`, `s`, `minute`, `minutes`, `min` and `mins` can follow
the number, and a number with none of them is seconds.

<!-- script
seconds: 4
logs:
  1.5s Go
-->

```splatscript
when I start
  wait half a second
  wait a second
  log "Go"
end
```

<!-- gives -->

It logs:

```text
1.5s Go
```

<!-- /gives -->
