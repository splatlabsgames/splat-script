# 1. Text

A reader first turns a script's text into **lines**, and each line into
**pieces**: words, numbers, quoted words, names and signs. The rest of this
specification is about those pieces, not about letters.

## Lines

A script is plain text. A line ends at a line feed, a carriage return, or the
two together.

- An empty line, or one with only a comment, means nothing.
- Spaces at the start of a line mean nothing either, except when
  [a line carries on](#a-line-that-carries-on). Scripts should indent what is
  inside a block by two spaces, but a reader never needs it.
- Curly quotes (`“ ” „`) are read as `"`, and curly apostrophes (`‘ ’`) as `'`,
  so text pasted from a letter or a chat still works.

A script that is too long is read up to the limit and stops there, with
`lex.too-many-lines` or `lex.too-many-letters`. See the
[limits](12-reference.md#limits).

## Comments

A `#` outside quotes starts a comment. It runs to the end of the line.

<!-- script
logs:
  Hello #1
-->

```splatscript
# The first thing I do.
when I start
  log "Hello #1"  # The quoted "#" is part of the words.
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

Some words are read as another:

| Written        | Read as       |
| -------------- | ------------- |
| `whenever`     | `when`        |
| `towards`      | `toward`      |
| `greater than` | `more than`   |
| `fewer than`   | `less than`   |
| `<`            | `is under`    |
| `>`            | `is over`     |
| `<=`, `≤`      | `is at most`  |
| `>=`, `≥`      | `is at least` |
| `×`            | `*`           |
| `÷`            | `/`           |

The `is` in the four signs is left out when `is` or `not` already stands before
the sign, so `@x < 3`, `@x is < 3` and `@x is under 3` are the same.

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
  @a is -3
  @b is 5
  @c is @b - 3
  @d is @b -3
  log "@a"
  log "@c"
  log "@d"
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
between `trigger` and `value`, and nowhere else.

Between a letter or digit and a letter, a `-` is only a gap: `a 1-in-3 chance`
is `a 1 in 3 chance`.

## Words in quotes

Words that a player reads, and names that are plain text, go in double quotes on
one line. Spaces just inside the quotes are left out: `" Hi "` is `"Hi"`.

A backslash keeps the next letter as it is:

| Written | Shown as                                      |
| ------- | --------------------------------------------- |
| `\"`    | `"`                                           |
| `\\`    | `\`                                           |
| `\@`    | `@`, without starting a variable's name       |
| `\(`    | `(`, without starting [code](#code-in-quotes) |

`\shared` is the word "shared" in front of a variable, shown as a word.

A quote that isn't closed on its line is an error, and the line is left out.

<!-- script
problems: error lex.open-quote on 2
logs:
  Still here
-->

```splatscript
when I start
  log "Hello
  log "Still here"
```

<!-- gives -->

A reader gives this problem:

- error `lex.open-quote` on line 2

It logs:

```text
Still here
```

<!-- /gives -->

### Code in quotes

A round bracket followed right away by a variable or an ID starts **code**:
`(@coins + 1)`, `(@name then upper case)`, `({Baker}'s @loaves)`. It goes on to
the bracket that closes it. It is a [value](03-values.md) like any other, worked
out just before the line runs, and what it comes to is shown in its place. Code
works in quotes anywhere in a script.

Any other bracket is only a bracket: `"Hello (you)"` shows as written. So does
`"(double with 2)"`, since it starts with a word. It gets the tip
`words.function-plain`, as a function that gives something back was likely meant to
run. To show its answer, keep it in a variable first.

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
  @answer is double with 2
  log "Twice 2 is (@answer) (really)"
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
[trigger](07-triggers.md) brought: `trigger @count`, `trigger 1st value`,
`trigger name`. These are only filled in when a **step shows or writes** the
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
  @coins is 3
  log "I have @coins coins"
  log "Soon I have (@coins + 1) coins"
  @note is "Kept: (@coins)"
  @coins is 100
  log "@note"
  log "My name is \@coins (really)"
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

## Variable names

A variable's name is `@` and then letters, digits and `_`, with no space
between: `@coins`, `@best_score`, `@2nd`. Capitals don't matter. `@` with no
name after it is an error, and so are the names `@constructor` and `@__proto__`.

## IDs

An **ID** is the name of a thing in the game, in curly brackets on one line:
`{Mill door}`. Capitals don't matter in it, and several spaces count as one. An
empty pair of brackets is skipped.

`'s` may follow an ID, where the line says whose something is: `{Baker}'s`. It
is left out.

## Signs

The signs `+`, `-`, `*`, `/`, `(`, `)` and `,` are pieces of their own. Any
other sign (`:`, `!`, `;`, `.` and so on) is skipped, so `when I start:` is
`when I start`.

A `(` right after a word, with no space, is only for
[timings](08-timing.md), like `steps(4)`. Anywhere else it is the error
`lex.brackets`: other languages write `say("Hello")`, and this one says
`say "Hello"`.

<!-- script
problems: error lex.brackets on 2
-->

```splatscript
when I start:
  say("Hello")
```

<!-- gives -->

A reader gives this problem:

- error `lex.brackets` on line 2

<!-- /gives -->

Commas part things in a list. Where a line has nothing to part, a comma means
nothing.

## A line that carries on

A long line can go on over the next one. When a line ends in a comma, and the
line right after it starts further in, the two are one line. This goes on for
as long as each line ends in a comma.

<!-- script
logs:
  A, B and C
-->

```splatscript
when I start
  @letters is "A",
    "B",
    "C"
  log "@letters"
```

<!-- gives -->

It logs:

```text
A, B and C
```

<!-- /gives -->

The lines that have steps under them never carry on: those that start with
`when`, `every`, `after`, `if`, `else`, `repeat` or `learn`. What is under them
is their steps.

An empty line, or one with only a comment, ends a line that was carrying on.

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
```

<!-- gives -->

It logs:

```text
1.5s Go
```

<!-- /gives -->
