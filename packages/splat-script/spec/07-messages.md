# 7. Messages

Every rule starts with a **message**: something happened, and someone says so. A
message has a name or an event, a **sender**, and sometimes values that came with
it. The game sends the messages for its own events, like `when I start`. A script
sends one to every script with `broadcast`, and to itself with `do`.

Broadcasting is how scripts talk without knowing each other.

<!-- script
logs:
  Bread is ready: 12 loaves
-->

```splatscript
# {Baker}'s script
when I start
  broadcast "bread ready" with 12
end

# {Miller}'s script
when "bread ready"
  log "Bread is ready: message 1st value loaves"
end
```

<!-- gives -->

It logs:

```text
Bread is ready: 12 loaves
```

<!-- /gives -->

## Broadcasting

```ebnf
broadcast = "broadcast" TEXT [ "with" given ] [ "and" "go" ]
do        = "do" ( event | variable ) [ "with" given ]
```

`broadcast "alarm"` sends a message with that name to every script. Each one
that has a `when "alarm"` rule hears it, the sender's own script too.

- The name is words in quotes, on one line. Capitals don't matter in it, nor do
  spaces at its ends, and several spaces count as one. A variable in it is not
  filled in.
- The values after `with` are given in order, or each with a name:
  `broadcast "alarm" with @floor = 2, @who = {Baker}`. It is all or none of them.
- Without a name in quotes it is an error: `broadcast.needs-name`.
- `do` is [below](#starting-a-rule-with-do), and `parent` is in
  [chapter 6](06-steps.md#families).

A reader that knows the game's other scripts should tell when nothing hears a
message (`broadcast.no-when`), or nothing sends one a rule waits for
(`when.no-broadcast`).

## Hearing

`when "bread ready"` starts whenever a script broadcasts a message with that
name.

In a rule, these say what its message brought:

| Written                                | Holds                                  |
| -------------------------------------- | -------------------------------------- |
| `message @floor`                       | The value that was given that name     |
| `message 1st value`, `message 2 value` | The first value, the second, and so on |
| `sender name`                          | The name of who sent it, in words      |
| `sender id`                            | The ID of who sent it, in words        |
| `{sender}`                             | The thing that sent it                 |

- `1st`, `2nd`, `3rd`, `4th` and `5th` can be written. After that it is
  `message 6 value`. A value given with a name still has its place.
- One that wasn't given is nothing.
- They can be read anywhere in a rule that a variable can, but not at the start
  of a line, and never set: `message.read-only`.
- In a function they are errors: `message.in-function` and `sender.in-function`.
  A function gets one as any other value: `bake with message @count`.
- A game may let its own events bring things too, and add more words after
  `message`. Such a word reads only in the rules that bring it:
  `message.brought-only`.
- A reader that knows a rule's message never brings a name should say so, with
  the tip `message.not-sent`.

<!-- script
logs:
  Fire on floor 2, said Baker
  2 is the first value, and the third is []
-->

```splatscript
# {Baker}'s script
when I start
  broadcast "alarm" with @floor = 2, @what = "Fire"
end

# {Miller}'s script
when "alarm"
  @from = {sender}
  log "message @what on floor message @floor, said @from"
  @first = message 1st value
  @third = message 3rd value
  log "@first is the first value, and the third is [@third]"
end
```

<!-- gives -->

It logs:

```text
Fire on floor 2, said Baker
2 is the first value, and the third is []
```

<!-- /gives -->

## Every rule has a sender

Not only the rules with a name in quotes. Whatever started a rule sent its
message, so `sender name`, `sender id` and `{sender}` read in every rule.

| How the rule started                                | The sender                     |
| --------------------------------------------------- | ------------------------------ |
| A script's `broadcast`                              | That script's thing            |
| A script's `do`, or its `parent` with a rule's line | That script's thing            |
| `parent` on its own                                 | Whoever sent the rule it is in |
| The game, for one of its own events                 | The game                       |

- A player **must** give every rule a sender. `sender name` and `sender id` are
  always words, never nothing.
- A rule that a script starts **must** be sent by that script's thing.
- Who sends a rule the game starts by itself is **left to the game**, and so is
  whether that is a thing. Where it is no thing, `{sender}` is nothing.
- It **should** be one sender for all such rules, standing for the game itself,
  and not a thing with a script of its own to broadcast from.

So a rule can tell what started it. In the village, the game's own rules are
sent by "The village", which is a name and no thing.

<!-- script
logs:
  Started by The village
  Told by Baker
-->

```splatscript
# {Baker}'s script
when I start
  log "Started by sender name"
  broadcast "bread ready"
end

when "bread ready"
  log "Told by sender name"
end
```

<!-- gives -->

It logs:

```text
Started by The village
Told by Baker
```

<!-- /gives -->

In a rule the game started, nothing was given, so `message @floor` and
`message 1st value` are nothing, unless the game's event
[brings something](10-vocabulary.md#what-a-message-brings).

## Starting a rule with `do`

`do` and the first line of one of the script's own rules starts that rule, there
and then. The line that says it waits until the rule has come to its end.

<!-- script
seconds: 3
logs:
  Hello, nobody. Baker started this.
  1s Done talking
  Back in my first rule
-->

```splatscript
# {Baker}'s script
when I start
  do when the {Hero} talks to me with @who = "nobody"
  log "Back in my first rule"
end

when the {Hero} talks to me
  log "Hello, message @who. sender name started this."
  wait 1 second
  log "Done talking"
end
```

<!-- gives -->

It logs:

```text
Hello, nobody. Baker started this.
1s Done talking
Back in my first rule
```

<!-- /gives -->

- **The line names the rule. Nothing in it is worked out.** It is the rule
  whose first line says the same, as a member's rule is matched to
  [its family's](06-steps.md#families): `whenever` finds a `when`, and spaces
  don't matter, but `do every 3 seconds` doesn't find `every 4 seconds`, and
  `do when @coins >= 3` doesn't find `when @coins > 2`. A variable in the line
  is part of the name, and is not read. With no such rule it is the error
  `do.no-rule`.
- **Starting a rule changes nothing about when the game starts it.** An `every`
  rule's time goes on as it was, an `after` rule still starts when its time
  comes, and a rule that waits for a check still starts the next time the check
  comes true.
- **The rule has a sender and a message of its own.** The sender is the script's
  own thing. The values after `with` are its message, given as a `broadcast`'s
  are. When it ends, the rule that started it has its own sender and message
  again.
- It runs as a [function](04-math-and-functions.md#functions-of-your-own) with
  no values does: in the same turn, with `local` variables of its own, and one
  function deeper. Past the [most functions inside each
  other](12-reference.md#limits) it is skipped, which is what stops a rule that
  starts itself.
- In a member of a family, it is the rule the game would start: the member's
  own, or else its family's.
- It is always waited for: `and go` after it is the error `do.and-go`.
- A rule [for testing](06-steps.md#tests) starts on its own, and nothing else
  can start one: `do.rule-test`.
- `stop the message` in a rule that was started this way does nothing.

<!-- script
owner: village
logs:
  Rich, with 1 coin
-->

```splatscript
my @coins = 1

when the game starts
  do when @coins >= 3
end

when @coins >= 3
  log "Rich, with @coins coin"
end
```

<!-- gives -->

It logs:

```text
Rich, with 1 coin
```

<!-- /gives -->

A line is the language's only when a rule's first word comes after `do`: `when`,
`whenever`, `every`, `after` or `before`. Any other line that starts with `do` is
read as the game's word or a function of the script's own, so `do a flip` calls
a function of that name. A function can't be named `do` alone, or start with
`do` and one of those words: `learn.name-shape-word`.

`do @spy` starts what a [spy](06-steps.md#spies) is on, in a rule for testing.
Anywhere else, `do` and a variable is the error `do.needs-rule`.

<!-- script
problems: error do.no-rule on 2, error do.and-go on 3, error do.needs-rule on 4
-->

```splatscript
when I start
  do when the {Hero} talks to me
  do when I start and go
  do @count
end
```

<!-- gives -->

A reader gives these problems:

- error `do.no-rule` on line 2
- error `do.and-go` on line 3
- error `do.needs-rule` on line 4

<!-- /gives -->

## The thing a rule happened at

In some games, several things share one ID and one script, and the game starts a
rule for the one that something happened to. That one is the message's
**target**, `{message target}`.

The village's `{Twins}` are two people with one ID and one script, one at the
bakery and one at the mill. A visit goes to the nearer of them.

<!-- script
logs:
  Twin at the bakery had a visit, says The village
  Twin at the mill had a visit, says The village
-->

```splatscript
# {Twins}'s script
when someone visits me
  @who = {message target}
  log "@who had a visit, says sender name"
end

# {Baker}'s script
when I start
  visit the {Twins}
end

# {Miller}'s script
when I start
  visit the {Twins}
end
```

<!-- gives -->

It logs:

```text
Twin at the bakery had a visit, says The village
Twin at the mill had a visit, says The village
```

<!-- /gives -->

- It is written in braces and goes wherever an ID goes. It is a thing, as
  `{sender}` is, and it is the language's own word: the same in every game.
- It reads only in a rule whose event the game says
  [happens at one thing](10-vocabulary.md#what-a-message-brings). In any other
  rule, and in a function, it is the error `message.target-outside`. Without
  its braces it is `message.target-needs-braces`.
- The sender of such a rule is the game, as for any rule the game starts.
- When a script starts such a rule, with `do` or with `parent` and the rule's
  line, it happened at nothing. `{message target}` is then nothing: a step told
  to it is skipped, and a check with it is false. A player should say so in its
  log. `parent` on its own keeps the target, as it runs inside the same rule.

<!-- script
logs:
  A script started this rule, so it has no {message target}
  [] had a visit
-->

```splatscript
# {Twins}'s script
when I start
  do when someone visits me
end

when someone visits me
  @who = {message target}
  log "[@who] had a visit"
end
```

<!-- gives -->

It logs:

```text
A script started this rule, so it has no {message target}
[] had a visit
```

<!-- /gives -->

## Waiting, or not

The sender of a broadcast waits until every rule its message started has come to
its end, and then goes on. With `and go` it goes on at once. If nothing hears the
message, it goes on too.

<!-- script
seconds: 4
logs:
  Off you go
  2.10s Done
  2.15s All back
-->

```splatscript
# {Baker}'s script
when I start
  broadcast "charge" and go
  log "Off you go"
  broadcast "work"
  log "All back"
end

# {Miller}'s script
when "work"
  wait 2 seconds
  log "Done"
end
```

<!-- gives -->

It logs:

```text
Off you go
2.1s Done
2.15s All back
```

<!-- /gives -->

[Chapter 9](09-running.md#messages) says when listeners start, what happens to the
rule they were in, and how long a sender waits.

## `stop the message`

In a rule a broadcast started, `stop the message` keeps the message from the
scripts that haven't had it yet. The rule itself goes on, and so does everything
the message has already started. It is an error in a function, and in a rule with
no name in quotes: `stop-message.outside-heard`.

Scripts take their turns in an order that is left to the game, but stays the same
from one moment to the next. A script that takes its turn after the one that says
`stop the message` doesn't hear the message.

<!-- script
logs:
  Baker heard it
  Miller heard it
-->

```splatscript
# {Baker}'s script
when I start
  broadcast "alarm" and go
end
when "alarm"
  log "Baker heard it"
end

# {Miller}'s script
when "alarm"
  stop the message
  log "Miller heard it"
end

# {Guard}'s script
when "alarm"
  log "never"
end
```

<!-- gives -->

It logs:

```text
Baker heard it
Miller heard it
```

<!-- /gives -->
