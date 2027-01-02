# 10. Vocabulary

A game's **vocabulary** is the list of the words it adds. This chapter says what
one can hold, and how a line is matched to a word. How a vocabulary is written
down, as data for a program, is up to the reader. The
[package's own](https://github.com/splatlabsgames/splatscript-language/tree/main/packages/language#readme)
is one way.

## Words

A **word** of the game's is a whole line, like `walk left 3 steps`. It has one or
more **patterns**, which are the ways to write it. A pattern is plain words, with
**slots** in curly brackets for what can differ: `walk {choice} {steps}`.

A word is one of these kinds:

| Kind    | What it is                                           | Goes                          |
| ------- | ---------------------------------------------------- | ----------------------------- |
| Event   | Something that happens: `when I start`               | At the start of a rule        |
| Step    | Something done once: `wave`                          | In a rule or function         |
| Mode    | Something its owner keeps doing: `follow the {Hero}` | In a rule or function         |
| Setting | Something about its owner: `my color = {choice}`     | In one, or outside every rule |

A step that asks the player something and waits for the answer is the game's
too. A game says which of its steps do that, what the words of the question
are, and what an answer does, so that a test can
[answer in the player's place](06-steps.md#answers).

A game can't change how the language's own words are written, or give a pattern of
its own to one. It can say who has them, and leave out those that only make sense
for some owners, like a rule that waits for a check. No word of a game's can
start with `broadcast` or `parent`, which are the language's.

### What a message brings

A game starts the rules for its own events, and sends their
[messages](07-messages.md#every-rule-has-a-sender). For each event it can say:

- **What the message brings:** words that go after `message` in that rule, like
  a `message crop` in a rule for a harvest. What each can hold is the game's to
  say. In any other rule the word is the error `message.brought-only`.
- **That it happens at one thing** among several that share a script. That
  thing is the rule's
  [`{message target}`](07-messages.md#the-thing-a-rule-happened-at), and the
  game says which one each time it starts the rule. The village's
  `when someone visits me` is such an event.

A game also says who sends the rules it starts by itself. In the village that is
"The village".

### Slots

| Slot         | Takes                                                                 |
| ------------ | --------------------------------------------------------------------- |
| `{seconds}`  | A time                                                                |
| `{percent}`  | A number, with or without `%`                                         |
| `{count}`    | A whole number                                                        |
| `{text}`     | Words in quotes, or a variable that holds them                        |
| `{choice}`   | One of the word's own choices, with no quotes: `red`                  |
| `{variable}` | A variable, to set                                                    |
| `{value}`    | Any [value](04-math-and-functions.md#a-value)                         |
| `{answers}`  | Answers to pick from: `yes or no`, `"tea", "milk" or "juice"`, a list |
| `{id}`       | A thing's ID, or a variable that holds a thing                        |
| `{range}`    | Two numbers: `1 to 6`                                                 |

A line can have several values, with commas between them, as in `exit "It broke", 1`. A
variable needs no quotes for `{text}` at the end of a line or before a comma: `exit @why, 1`.
A pattern has each slot once at most, so a second text is a `{value}`:
`say {text}, {value}` reads `say "Stop!", "red"`.

A game can add slots of its own: a number with units (`3 steps`), the name of
something from a list (`"Ninja star"`), or one of the owner's own names. A slot
can also be the ID of an [entity](#things), like `{Hero}`.

A number slot has limits. A number past one is brought back to it, with a warning.
A variable or a sum can stand in a number slot, and is made to fit when the line
runs.

## Owners

Every script belongs to an **owner**: a person, a door, the game itself. A
vocabulary can say which owners have a word. To the others, the line is an error
that says whose word it is: `word.wrong-owner`.

It also says which owners are **one at a time** and which run **side by side**:

- **One at a time** suits someone with a body. One rule runs, and one that starts
  takes the place of the one before it. Two rules with the same event line are a
  mistake, and only the first is used.
- **Side by side** suits a game or a place. Each rule runs beside the others, and
  every rule counts, also when two have the same event line.

[Chapter 9](09-running.md#when-a-rule-starts-while-another-runs) has what follows
from it.

## Things

An **entity** is a thing with an ID of its own in every script, such as `{Hero}`.
One of them can stand for each member in a `repeat all`, like `{this one}`.

The other IDs come from the game: the names its makers gave to things in it. A
reader that knows them should tell when an ID is nobody's (`id.unknown`) or more
than one thing's (`id.shared`).

A vocabulary can name the kinds of thing there are, and which is a kind of which: a
guard is a person, and a person is a thing. A word can then take only some kinds,
like only doors for `open the {id}`. Readers use this in their notes about
[kinds of value](03-values.md#a-variable-keeps-one-kind).

It can also add [properties](03-values.md#properties),
[checks](05-checks.md#a-games-own-checks) and
[words after `message`](#what-a-message-brings).

A game with a [window](13-windows.md) says which script is the window's. The
window's words are the language's own, and come with the `window` feature.

## Matching a line

A line in a rule or function is taken as the first of these that it fits:

1. a line of the shape of a script: `if`, `repeat`, `stop repeating` and so on
2. telling another, when it starts with an ID or a variable and goes on with
   something that one could do
3. one of the script's [functions](04-math-and-functions.md#using-one)
4. a word of the language's or the game's

For the last, the words are tried in the order of the vocabulary, and a word's
patterns in their order. The first pattern that takes the whole line wins. What a
line says, not how it is spaced or which letters are capitals, makes it fit.

### How a line can end

```ebnf
ending   = "for" duration
         | [ "over" duration | [ "very" ] ( "slowly" | "quickly" ) ]
           [ "with" timing ] [ "and" "go" ]
```

These can come after a word, and a vocabulary says which words take them:

- **`for 2 seconds`**, after any mode. Its owner does it for that long, and then
  goes back to what it was doing before. From 0.5 to 30 seconds.
- **`over 2 seconds`**, after a word that can take time. From 0.1 to 30 seconds.
  There are words for some:

<!-- table: speeds -->

| Words          | The same as         |
| -------------- | ------------------- |
| `very quickly` | `over 0.25 seconds` |
| `quickly`      | `over 0.5 seconds`  |
| `very slowly`  | `over 4 seconds`    |
| `slowly`       | `over 2 seconds`    |

<!-- /table -->

- **`with ease-in`**, or another [timing](08-timing.md), after a word that takes
  time.
- **`and go`**, after a word that the rule would wait for. The rule goes on to the
  next line at once.

Two numbers with `to` between, as in `over 1 to 2 seconds`, pick a time between
them.

An ending on a word that can't have it is an error, such as `ending.for-once`.

### Nearly right

A reader should help with a line that fits nothing. It may read a word that is one
slip away from a known one as that word, when only one line comes of it, with the
warning `phrase.read-as`. It must leave out a line that it can't be sure of. It
must never run a guess without saying so.

<!-- script
problems: warning phrase.read-as on 2, warning amount.a-lot on 3, error phrase.unknown-word on 4
-->

```splatscript
when I start
  wavee
  walk 100 steps
  juggle
end
```

<!-- gives -->

A reader gives these problems:

- warning `phrase.read-as` on line 2
- warning `amount.a-lot` on line 3
- error `phrase.unknown-word` on line 4

<!-- /gives -->
