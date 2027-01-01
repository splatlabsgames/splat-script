# The Splat Script specification

Splat Script is a scripting language for games. A script is written in plain
words, one thing to a line, for people who have never programmed before.

This specification says exactly what a script is, how it is read, and what it
does when it runs. It is for people who write tools for Splat Script, build a
game that runs it, or want to settle what a line means. To learn the language,
start at [splatscript.com](https://splatscript.com).

**Status: draft, version 0.** It describes the language as the
[`@splatlabsgames/splat-script`](https://github.com/splatlabsgames/splat-script/tree/main/packages/splat-script)
package reads it and as Splat Labs runs it. Until version 1 the language can
still change, and this changes with it.

## Contents

1. [Text](01-text.md): lines, comments, words, numbers, quotes, names
2. [Shape](02-shape.md): rules, functions, blocks and what ends them
3. [Values](03-values.md): kinds of value, lists, variables
4. [Math and functions](04-math-and-functions.md): sums, built-in functions,
   filters, functions of your own, libraries
5. [Checks](05-checks.md): what an `if` can ask
6. [Steps](06-steps.md): every step the language has itself
7. [Messages](07-messages.md): what starts a rule, and how scripts talk to each
   other
8. [Timing](08-timing.md): how a move speeds up and slows down
9. [Running](09-running.md): when rules start, what waits, limits, features
10. [Vocabulary](10-vocabulary.md): the words a game adds
11. [Problems](11-problems.md): errors, warnings, tips and their codes
12. [Reference](12-reference.md): the whole grammar and every limit
13. [Windows](13-windows.md): a game's window, its settings and what happens
    to it

## Three parts

Three things share the work, and each has its own duties here.

- **The language** is the same in every game: the shape of a script, values,
  math, checks, messages and the steps in [chapter 6](06-steps.md).
- **The game** adds the words that do things in its world, like `say "Hello"`.
  The list of them is its **vocabulary**. The language on its own can't move or
  show anything.
- **A player** is the part of a game that runs scripts. A **reader** is a
  program that reads them, like a parser or an editor.

## Words with a set meaning

- **Must**: every reader or player does this. One that doesn't isn't running
  Splat Script.
- **Should**: do this unless there is a good reason not to.
- **May**, or **left to the game**: games can differ here. A script that has to
  work in every game can't count on it.

A limit in this specification is the **least** a reader or player must allow,
unless it says otherwise. A game may allow more.

## The village

The examples are written for a tiny made-up game, a village, so that none of
them depends on a real one. A person in the village can `say "Hello"`,
`walk 3 steps`, `wave`, `follow the {Hero}`, `open the {Mill door}`,
`visit the {Baker}` and `ask "Ready?" with yes or no`. People have a `color`, an `opacity` and a
`health`. The village also has a script of its own, which belongs to no person and hears
`when the game starts`. Only the village can have a rule that waits for a check,
`when @coins >= 3`. The most steps of one `walk` is 50.

Its people are the `{Baker}` and the `{Miller}`, and the `{Guards}` are a
family. The `{Twins}` are two people with one ID and one script, one at the
bakery and one at the mill: a visit goes to the nearer one, who hears
`when someone visits me`. The player's own character is the `{Hero}`. A rule
the village starts by itself is sent by "The village". In
[chapter 13](13-windows.md) the village has a window, whose script is the
`{Window}`'s.

Words like these, which are the village's and not the language's, are only here
to make the examples do something. How long they take isn't said, so no example's
times depend on one.

## Checked by its own tests

Every example on these pages is read by the package's tests, and what it gives is
written under it. An example with nothing under it reads with no problems. The ones that `log`
are run too. Where one has a time next to it, it was run with 20
[ticks](09-running.md#ticks) in a second. All its scripts start in the first tick,
at 0 seconds, and take their turns in the order they are written.
The grammar is run too, and the tables are written from the code. To change the
language, change its page here with it. [Contributing](../../../CONTRIBUTING.md)
says how.
