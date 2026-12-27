# Examples

Scripts from Splat Labs games. Each one says who it belongs to, because an
enemy, a villager and a level can say different things.
[`examples.test.ts`](./examples.test.ts) checks that every script here reads
without a problem and is written the way Format writes it.

## A guard

For a Platformer enemy. It patrols until it sees the hero.

<!-- owner: PLATFORMER_ENEMY -->

```splatscript
when I start
  patrol

  attack

when I see the {Hero}
  say "Stop right there!"
  chase the {Hero}
```

## A guard with an alarm

For a Platformer enemy. `trigger` sends a signal that every script in the
level can hear.

<!-- owner: PLATFORMER_ENEMY -->

```splatscript
when I see the {Hero}
  say "Intruder!"
  trigger "alarm"
  say "All clear."

when "alarm"
  jump

  wait 1 second
```

## A villager who counts

For an Adventure villager. `@visits` is a variable, and `if` picks what to
say.

<!-- owner: ADVENTURE_VILLAGER -->

```splatscript
when I start
  @visits is 0

when the {Hero} talks to me
  @visits is @visits + 1
  if @visits is 1
    say "Hello! I'm new here too."
  else
    say "Back again?"
  end
```
