# 7. Triggers

A **trigger** is a message with a name that one script sends and any number of
scripts hear. It is how scripts talk without knowing each other.

<!-- script
logs:
  Bread is ready: 12 loaves
-->

```splatscript
# {Baker}'s script
when I start
  trigger "bread ready" with 12
end

# {Miller}'s script
when "bread ready"
  log "Bread is ready: trigger 1st value loaves"
end
```

<!-- gives -->

It logs:

```text
Bread is ready: 12 loaves
```

<!-- /gives -->

## Sending

```ebnf
send     = "trigger" TEXT [ "with" given ] [ "and" "go" ]
         | "trigger" "my" "family"
         | "trigger" variable [ "with" given ]
```

- The name is words in quotes, on one line. Capitals don't matter in it, nor do
  spaces at its ends, and several spaces count as one. A variable in it is not
  filled in.
- The values after `with` are given in order, or each with a name:
  `trigger "alarm" with @floor = 2, @who = {Baker}`. It is all or none of them.
- `trigger my family` is not a trigger with a name. It is in
  [chapter 6](06-steps.md#families).
- `trigger @spy` is not one either. In a rule for testing it starts the rule
  or the function that a [spy](06-steps.md#spies) is on, with the values after
  `with`. Anywhere else it is an error: `trigger.needs-name`.

A reader that knows the game's other scripts should tell when nothing hears a
trigger (`trigger.no-when`), or nothing sends one a rule waits for
(`when.no-trigger`).

## Hearing

`when "bread ready"` starts whenever a script sends a trigger with that name. Every
script hears it, the sender's own too.

In that rule, these say what the trigger brought:

| Written                                | Holds                                  |
| -------------------------------------- | -------------------------------------- |
| `trigger @floor`                       | The value that was given that name     |
| `trigger 1st value`, `trigger 2 value` | The first value, the second, and so on |
| `trigger name`                         | The name of who sent it, in words      |
| `trigger id`, `{trigger id}`           | The thing whose script sent it         |

- `1st`, `2nd`, `3rd`, `4th` and `5th` can be written. After that it is
  `trigger 6 value`. A value given with a name still has its place.
- One that wasn't given is nothing.
- They can be read anywhere in the rule that a variable can, but not at the start
  of a line, and never set.
- In a rule that no trigger started, and in a function, they are errors:
  `trigger.value-outside-heard`. A function gets one as any other value:
  `bake with trigger @count`.
- A game may let its own events bring things too, and add more words after
  `trigger`.

<!-- script
logs:
  Fire on floor 2, said Baker
  2 is the first value, and the third is []
-->

```splatscript
# {Baker}'s script
when I start
  trigger "alarm" with @floor = 2, @what = "Fire"
end

# {Miller}'s script
when "alarm"
  @from = {trigger id}
  log "trigger @what on floor trigger @floor, said @from"
  @first = trigger 1st value
  @third = trigger 3rd value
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

## Waiting, or not

The sender waits until every rule its trigger started has come to its end, and
then goes on. With `and go` it goes on at once. If nothing hears the trigger, it
goes on too.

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
  trigger "charge" and go
  log "Off you go"
  trigger "work"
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

[Chapter 9](09-running.md#triggers) says when listeners start, what happens to the
rule they were in, and how long a sender waits.

## `stop triggering`

In a rule a trigger started, `stop triggering` keeps the trigger from the scripts
that haven't had it yet. The rule itself goes on, and so does everything the
trigger has already started. It is an error anywhere else, functions included:
`stop-triggering.outside-heard`.

Scripts take their turns in an order that is left to the game, but stays the same
from one moment to the next. A script that takes its turn after the one that says
`stop triggering` doesn't hear the trigger.

<!-- script
logs:
  Baker heard it
  Miller heard it
-->

```splatscript
# {Baker}'s script
when I start
  trigger "alarm" and go
end
when "alarm"
  log "Baker heard it"
end

# {Miller}'s script
when "alarm"
  stop triggering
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
