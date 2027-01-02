# Examples

## A whole game

[`castle`](./castle) is a small game of its own: a castle at night, with a thief, a
guard and a dog, each with [a script](./castle/scripts). It plays in a terminal, and
no two nights are the same.

```bash
git clone https://github.com/splatlabsgames/splatscript-language
cd splatscript-language
corepack enable
pnpm install
pnpm castle          # or: pnpm castle --fast
```

```
  5.8s  .............T/............G^....D....$..  Thief opens the gate.
 13.8s  ............../............G^....D...T...  Thief takes 100 gold.
 13.9s  ............../............G^....D...T...  Thief: 100 coins, all mine!
 18.6s  ............../G......T.....^....D.......  Guard: All quiet here.
 19.3s  ............../G....T.......^....D.......  Thief: Eek!
 19.3s  ............../G....T.......^....D.......  Guard: Stop, thief!
 20.9s  ............../..T..........^....D.......  Thief: All right, all right. I give up.

The thief is caught.
```

Change a script and play it again. [`castle.ts`](./castle/castle.ts) is all there is
to the game: its words, what each one does, and the castle.

## Scripts from Splat Labs

Scripts from Splat Labs games. Each one says who it belongs to, because an
enemy, a villager and a level can say different things.
[`examples.test.ts`](./examples.test.ts) checks that every script here reads
without a problem and is written the way Format writes it.

### A guard

For a Platformer enemy. It patrols until it sees the hero.

<!-- owner: PLATFORMER_ENEMY -->

```splatscript
when I start
  patrol

  attack
end

when I see the {Hero}
  say "Stop right there!"
  chase the {Hero}
end
```

### A guard with an alarm

For a Platformer enemy. `broadcast` sends a message that every script in the
level can hear.

<!-- owner: PLATFORMER_ENEMY -->

```splatscript
when I see the {Hero}
  say "Intruder!"
  broadcast "alarm"
  say "All clear."
end

when "alarm"
  jump

  wait 1 second
end
```

### A villager who counts

For an Adventure villager. `@visits` is a variable, and `if` picks what to
say.

<!-- owner: ADVENTURE_VILLAGER -->

```splatscript
when I start
  @visits = 0
end

when the {Hero} talks to me
  @visits = @visits + 1
  if @visits == 1
    say "Hello! I'm new here too."
  else
    say "Back again?"
  end
end
```
