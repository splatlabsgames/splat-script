# 9. Running

This chapter says what a player does with a script. Each rule here is the
**language's**, the same in every game, unless it says **left to the game**.

## Ticks

A game goes on in short moments, one after another, called **ticks**. In each
tick, every script takes one **turn**. How long a tick is, is left to the game, but
there should be at least 20 in a second. In what order the scripts take their
turns is left to the game too, and must stay the same from tick to tick.

Times are as exact as ticks are: something that is due happens in the first tick
at or after its time.

In its turn, a script does these things, in this order:

1. Waits that are over end.
2. When the script has just started, its [settings](02-shape.md#settings) run.
3. Rules start: first those for the start, then `after`, then `every`, then those
   whose event has happened, and last those whose check has come true. Each runs until
   it has to wait before the next one starts, so a check sees what the rules before it
   set.
4. What another script told it to do starts.
5. Rules start for the broadcasts it has heard, in the order they were sent.
6. Rules that were already going go on from where they were.

Rules with the same event start in the order they are written.

## Starting

When a script first runs is left to the game: when a level opens, or when the
player comes near its owner. Then its settings run from top to bottom, and next
its rules for the start, such as the village's `when I start`.

A script that starts **again** starts afresh. Everything it was doing is gone, and
so are its own variables and what its timers had counted. Shared variables stay.
When that happens is left to the game.

## What starts a rule

| Event                                                          | Starts                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------- |
| `after 3 seconds`                                              | Once, that long after the script started                        |
| `every 3 seconds`                                              | Again and again, the first time after 3 seconds                 |
| `every 3 seconds and @x == 1`                                  | The same, but only when the check is true then                  |
| `when @coins >= 3`                                             | When the check comes true                                       |
| `when "alarm"`                                                 | When the script hears a [broadcast](07-messages.md)             |
| `when testing`                                                 | Never in a game: when the script is [tested](06-steps.md#tests) |
| `before test`, `after test`, `before testing`, `after testing` | The same, around its tests                                      |
| The game's own events                                          | When they happen, once for each time                            |
| Any rule but those five                                        | Also when a test starts it with a [spy](06-steps.md#spies)      |

- **`every`** counts the time from when it was last due and started. Time that was
  missed is not made up for. `every 2 to 4 seconds` picks a new time for each
  round.
- **`every … and`** asks its check when the time comes. If it is false, that round
  is skipped, and a rule that is running is left alone.
- **`when` with a check** asks it in every tick. It starts when the check is true
  and wasn't in the tick before. True in the first tick counts. Then the check has
  to become false before it can start the rule again.

<!-- script
owner: village
seconds: 4
logs:
  1.0s tick 1
  2.0s tick 2
  2.0s two!
  2.5s once
  3.0s tick 3
-->

```splatscript
every 1 second
  @count = @count + 1
  log "tick @count"
  # Long enough for the check to come true in this tick or the next.
end
when @count >= 2
  log "two!"
end
after 2.5 seconds
  log "once"
end
```

<!-- gives -->

It logs:

```text
1s tick 1
2s tick 2
2s two!
2.5s once
3s tick 3
```

<!-- /gives -->

## Steps that take time

A rule's steps run in the very tick it starts, one straight after another, until
one that **takes time**. The rule stops there. Every other rule and script goes
on, and when that step is done, so does this rule.

- `wait` takes the time it says. `wait 0 seconds` takes none.
- Setting variables, math, checks, functions, `log` and `test` take none. A
  function takes as long as the steps in it do.
- `broadcast` and telling another take until all that they started is done, and with
  `and go` until the next tick.
- `do`, and `parent` with a rule's line or a function's name, take as long as
  the steps they run do, as a function does. `parent` on its own does too.
- Which of the game's steps take time is left to the game. One that does something
  to the world, like opening a door, may take until the next tick, so that the line
  after it can see it done.
- A mode, like `follow the {Hero}`, takes none: it goes on by itself, until another
  mode takes its place. `for 2 seconds` after it makes the rule wait that long.
  Then its owner goes back to the mode it was in before.
- A setting that changes slowly, `my opacity = 50% over 2 seconds`, takes none.
  The next line runs while it is changing.

There is no line that stops a rule halfway. Its last step ends it.

## When a rule starts while another runs

This depends on the script's [owner](10-vocabulary.md#owners).

**One at a time.** The new rule takes over. The one that was running stops where it
was and doesn't go on later, and what it was waiting for is forgotten. This is
also so when it is the same rule: it starts again from its first step. Nothing is
kept waiting for a turn. Only a [broadcast](#messages) is different, and a
rule that a step of the script's own [starts](#a-rule-a-script-starts).

<!-- script
seconds: 2
logs:
  one
  0.5s mine now
-->

```splatscript
when I start
  log "one"
  wait 1 second
  log "two"
end
after 0.5 seconds
  log "mine now"
end
```

<!-- gives -->

It logs:

```text
one
0.5s mine now
```

<!-- /gives -->

**Side by side.** The new rule runs beside the others. Only an earlier run of the
same rule stops.

<!-- script
owner: village
seconds: 2
logs:
  one
  0.5s me too
  1.0s two
-->

```splatscript
when the game starts
  log "one"
  wait 1 second
  log "two"
end
after 0.5 seconds
  log "me too"
end
```

<!-- gives -->

It logs:

```text
one
0.5s me too
1s two
```

<!-- /gives -->

So for both, a rule that takes longer than the time between its starts never gets
to its end:

<!-- script
seconds: 4
logs:
  1.0s start
  2.0s start
  3.0s start
-->

```splatscript
every 1 second
  log "start"
  wait 1.5 seconds
  log "never"
end
```

<!-- gives -->

It logs:

```text
1s start
2s start
3s start
```

<!-- /gives -->

## Repeats and time

These go round **at most once in a tick** when nothing in a round takes time:
`repeat` with no number, `repeat forever`, `repeat until`, `repeat for` and
`repeat all`. The next round is in the next tick. So a repeat that never ends
can't stop the game.

`repeat 5 times` has no such rule: all its rounds may be in one tick.

<!-- script
seconds: 1
logs:
  0.0s a
  0.0s a
  0.0s b1
  0.05s b2
-->

```splatscript
when I start
  repeat 2 times
    log "a"
  end
  repeat for @n from 1 to 2
    log "b@n"
  end
end
```

<!-- gives -->

It logs:

```text
0s a
0s a
0s b1
0.05s b2
```

<!-- /gives -->

## When others see it

A script sees what it sets at once. Other scripts see it when the turn is over: a
script that takes its turn later in the same tick already does.

What a script sets of another's own, `{Baker}'s @loaves = 5`, it sees at once
itself, and the Baker in the next tick at the latest. If the Baker has no
`@loaves` of its own, or it is secret, nothing is set.

## Messages

- A broadcast is handed out in the tick it was sent in, once its sender's turn is over.
  Every script that is running then hears it, and starts its rules for it in its next
  turn. For a script later in the order, whether that is still in this tick or in the
  next one is left to the game. In the examples it is always the next one. A script
  that hasn't started yet doesn't hear it, and doesn't get it later.
- For an owner that does things **one at a time**, the rule that was running is
  **paused**, not stopped. When the broadcast's rule ends, it goes on where it was. A
  wait that ended meanwhile is over.
- Where rules run **side by side**, a broadcast's rule runs beside the others, and
  also beside its own earlier runs: two broadcasts make two runs.
- A sender that waits goes on once no script is still in a rule that the broadcast
  started. It waits at least 60 seconds before it gives up and goes on.
- A broadcast sent in a rule that a broadcast started is one deeper. At least 8 deep is
  allowed, and one past what the player allows isn't sent.

<!-- script
seconds: 2
logs:
  working
  0.05s ding
  0.35s dong
  0.40s back to work
-->

```splatscript
when I start
  log "working"
  broadcast "bell"
  log "back to work"
end
when "bell"
  log "ding"
  wait 0.3 seconds
  log "dong"
end
```

<!-- gives -->

It logs:

```text
working
0.05s ding
0.35s dong
0.4s back to work
```

<!-- /gives -->

### A rule a script starts

`do when I start`, `parent when I start` and `parent cheer` are not handed out.
The rule or the function runs inside the rule that says the line, as a
[function](04-math-and-functions.md#functions-of-your-own) does:

- It starts in the same turn, and the line is over when it comes to its end. A
  wait in it is the line's wait.
- Nothing is paused or taken over, and no other script hears of it.
- It counts as one function deeper, toward the [limit](#limits) on functions
  inside each other. One past the limit is skipped.
- When the rule that says the line is stopped, what it started stops with it.

<!-- script
seconds: 2
logs:
  working
  ding
  0.30s dong
  0.30s back to work
-->

```splatscript
when I start
  log "working"
  do when "bell"
  log "back to work"
end
when "bell"
  log "ding"
  wait 0.3 seconds
  log "dong"
end
```

<!-- gives -->

It logs:

```text
working
ding
0.3s dong
0.3s back to work
```

<!-- /gives -->

## Telling

- What a script is told starts in its next turn, and takes over as a new rule does.
  Where rules run side by side, it runs beside them.
- When it is told a second thing before it is done with the first, the second takes
  the place of the first.
- The teller goes on when it is done, or when it was cut short. It waits at least 60
  seconds before it gives up and goes on. Telling someone who isn't there takes no
  longer than until the next tick.
- When it has a function of that name, that is what runs, and otherwise the step.
  The function sees the variables of the one told, not the teller's.

<!-- script
seconds: 3
logs:
  Baking 3
  1.05s Thanks, Baker
-->

```splatscript
# {Baker}'s script
learn to bake with @count
  log "Baking @count"
  wait 1 second
end

# {Miller}'s script
when I start
  {Baker} bake with 3
  log "Thanks, Baker"
end
```

<!-- gives -->

It logs:

```text
Baking 3
1.05s Thanks, Baker
```

<!-- /gives -->

## Chance

Chance is in `a 1 in 3 chance`, `a random number`, `a random one of`, and a time
between two times.

- Every outcome must be as likely as the script says, and each roll must be on its
  own. A line that runs again rolls again.
- In a game that people play together, everyone must get the same outcome.
- How the numbers are made is left to the game. Making them from where the game is,
  so that the same game played the same way gives the same outcomes, makes scripts
  easier to test.

## Things that aren't there

A script must never fail while it runs. Where something is missing or can't be, the
line does as much as makes sense, and the script goes on:

- A step about a thing that isn't there does nothing.
- Its properties and variables are nothing, and a check about it is false.
- A number past a limit is brought back to it.
- Dividing by 0 gives 0.
- An error that a reader found leaves out only what
  [chapter 11](11-problems.md#what-a-problem-does) says.

If a player itself goes wrong in a script, it should start that script again, or
stop it, and let the rest of the game go on.

## Limits

A player may limit how much a script does in one tick, so that no script can hold
the game up. Where it does, what is left is done in the next tick, and nothing is
lost. It must allow at least these:

| What                                                    | At least |
| ------------------------------------------------------- | -------- |
| Steps of one script in a tick                           | 500      |
| Steps of each of its rules, where they run side by side | 20       |
| Steps of all scripts together in a tick                 | 5000     |
| Things done to the world by one script in a tick        | 20       |
| Shared variables                                        | 100      |
| Functions inside each other                             | 16       |
| Broadcasts inside each other                            | 8        |

The others are in [chapter 12](12-reference.md#limits).

## Features

Some of the language reaches outside a script. Each such part is a **feature**,
which a game can turn on or off:

| Feature  | What it is                                                                                    |
| -------- | --------------------------------------------------------------------------------------------- |
| `import` | [Libraries](04-math-and-functions.md#libraries), which come from wherever the game keeps them |
| `files`  | [Reading and writing](06-steps.md#files) JSON and text files                                  |
| `exit`   | [Ending the game](06-steps.md#exit) from a script                                             |
| `window` | [The game's window](13-windows.md): its settings, and what happens to it                      |

- Every feature must be off until the game turns it on.
- A script that uses one that is off has the error `feature.off`, which
  [stops the game](11-problems.md#errors-that-stop-the-game). The line must not be
  skipped: the game may not work without it.
- A script can't turn a feature on, or ask whether it is.

## Saved execution state

A saved script includes its compiler generation and program identity. A player
must not resume old instruction positions against a different compiler generation.
An incompatible save reports an upgrade error and remains unchanged; setup and
start rules do not run again as a side effect of that error.

The explicit migration tool can update a saved state's identity when the old and
new compiled instruction layouts match. It preserves variables, local values,
waits, timers, queued effects and host state. It retains the original identity used
for future random choices and message senders, separately from the new compiled
program key. An active told function or command must match its captured instruction
and the new program before it can resume. A changed layout or unverified embedded
instruction list requires a reviewed continuation translation before play resumes.
