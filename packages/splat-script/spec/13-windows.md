# 13. Windows

A game can have a **window**: the part of the screen it is shown in. One script of
the game is the window's own. It says how the window is laid out, sets things like
its title and its size, and has rules for what happens to it. Other scripts can
change the window by its ID, `{Window}`.

The window is a [feature](09-running.md#features), called `window`. Its words are
the language's own, so they are written the same way in every game that has one.
What the window shows is the game's.

## The window's script

A game with a window says which of its scripts is the window's. That script is the
window's **owner**, as in [chapter 10](10-vocabulary.md#owners).

- Only the window's script has the lines that start with `my` in this chapter, the
  rules in [What happens to a window](#what-happens-to-a-window), and `show`. In
  any other script they are the error `word.wrong-owner`. The four lines of
  [Things in the window](#things-in-the-window) are for other scripts.
- The window's rules run **side by side**. A rule that starts doesn't take the
  place of one that is running.
- A game has one window at most.

<!-- table: window-words -->

| Name                   | Written                                  | Kind          | Example                             |
| ---------------------- | ---------------------------------------- | ------------- | ----------------------------------- |
| `window_opens`         | `when I open`                            | starts a rule | `when I open`                       |
| `window_closes`        | `when I close`                           | starts a rule | `when I close`                      |
| `window_minimizes`     | `when I minimize`, `when I am minimized` | starts a rule | `when I minimize`                   |
| `window_maximizes`     | `when I maximize`, `when I am maximized` | starts a rule | `when I maximize`                   |
| `window_resizes`       | `when I resize`, `when I am resized`     | starts a rule | `when I resize`                     |
| `window_columns`       | `my columns = {window_cells}`            | setting       | `my columns = 16`                   |
| `window_rows`          | `my rows = {window_cells}`               | setting       | `my rows = 12`                      |
| `window_tile_size`     | `my tile size = {window_dots}`           | setting       | `my tile size = 32`                 |
| `window_perspective`   | `my perspective = {text}`                | setting       | `my perspective = "top-down"`       |
| `window_show`          | `show`, `show me`, `show myself`         | step          | `show`                              |
| `window_my_title`      | `my title = {text}`                      | setting       | `my title = "Adventure Game"`       |
| `window_title`         | `{Window} title = {text}`                | step          | `{Window} title = "Adventure Game"` |
| `window_my_icon`       | `my icon = {text}`                       | setting       | `my icon = "icons/game.png"`        |
| `window_icon`          | `{Window} icon = {text}`                 | step          | `{Window} icon = "icons/game.png"`  |
| `window_my_background` | `my background = {text}`                 | setting       | `my background = "green"`           |
| `window_background`    | `{Window} background = {text}`           | step          | `{Window} background = "green"`     |
| `window_my_width`      | `my width = {window_wide}`               | setting       | `my width = 800`                    |
| `window_width`         | `{Window} width = {window_wide}`         | step          | `{Window} width = 800`              |
| `window_my_height`     | `my height = {window_wide}`              | setting       | `my height = 600`                   |
| `window_height`        | `{Window} height = {window_wide}`        | step          | `{Window} height = 600`             |
| `window_my_x`          | `my x = {window_spot}`                   | setting       | `my x = 100`                        |
| `window_x`             | `{Window} x = {window_spot}`             | step          | `{Window} x = 100`                  |
| `window_my_y`          | `my y = {window_spot}`                   | setting       | `my y = 50`                         |
| `window_y`             | `{Window} y = {window_spot}`             | step          | `{Window} y = 50`                   |
| `window_my_state`      | `my state = {text}`                      | setting       | `my state = "maximized"`            |
| `window_state`         | `{Window} state = {text}`                | step          | `{Window} state = "maximized"`      |
| `window_my_picture`    | `my picture = {text}`                    | setting       | `my picture = "goblin"`             |
| `window_my_column`     | `my column = {window_cell}`              | setting       | `my column = 4`                     |
| `window_my_row`        | `my row = {window_cell}`                 | setting       | `my row = 3`                        |
| `window_my_direction`  | `my direction = {text}`                  | setting       | `my direction = "left"`             |

<!-- /table -->

`{window_cells}`, `{window_cell}`, `{window_dots}`, `{window_wide}` and
`{window_spot}` are whole numbers, each with [limits](12-reference.md#limits) of
its own.

## The layout

The layout says what the window is made of. It is written at the top of the
window's script, above its rules and functions.

| Written                       | What it is                                     |
| ----------------------------- | ---------------------------------------------- |
| `my columns = 16`             | How many cells the window shows across         |
| `my rows = 12`                | How many cells it shows down                   |
| `my tile size = 32`           | How big one cell is, in dots of the screen     |
| `my perspective = "top-down"` | Where the viewer is: `"top-down"`, or `"side"` |

<!-- script
owner: window
logs:
  my columns is 16
  my rows is 12
-->

```splatscript
my columns = 16
my rows = 12
my tile size = 32
my perspective = "top-down"

when I open
  log my columns
  log my rows
end
```

<!-- gives -->

It logs:

```text
my columns is 16
my rows is 12
```

<!-- /gives -->

- **It is set once, for the whole game.** A game reads the layout before it
  starts. So each part is written out, as a number or as words in quotes. A
  variable or a sum there is the error `window.written-out`.
- A line of the layout in a rule or a function is the error `window.at-top`.
- `"top-down"` is seen from above, and `"side"` from the side. Other words are
  the error `window.no-perspective`. Capitals don't count.
- The tile size is how big a cell is before the window is made bigger or smaller.
  Every cell is as wide as it is tall.
- What a part is when the script leaves it out is left to the game.

<!-- script
owner: window
problems: error window.no-perspective on 1, error window.written-out on 2, error window.at-top on 5
-->

```splatscript
my perspective = "above"
my columns = @wide

when I open
  my rows = 12
end
```

<!-- gives -->

A reader gives these problems:

- error `window.no-perspective` on line 1
- error `window.written-out` on line 2
- error `window.at-top` on line 5

<!-- /gives -->

## Settings

A setting is something about the window that a script can change while the game
is played.

| Setting      | Takes                                    | What it is                                    |
| ------------ | ---------------------------------------- | --------------------------------------------- |
| `title`      | Words                                    | What the top of the window says               |
| `icon`       | The name of a PNG file                   | The small picture the window has              |
| `background` | A color                                  | The color behind everything the window shows  |
| `width`      | A whole number                           | How wide it is, in dots of the screen         |
| `height`     | A whole number                           | How tall it is, in dots of the screen         |
| `x`          | A whole number                           | How far its left side is from the screen's    |
| `y`          | A whole number                           | How far its top is from the top of the screen |
| `state`      | `"normal"`, `"minimized"`, `"maximized"` | How the window is                             |

The window's own script writes `my` in front of a setting. Any other script names
the window:

<!-- script
logs:
  {Window}'s title is "Village"
  my title is "Bakery"
-->

```splatscript
# {Window}'s script
my title = "Village"
my background = "light blue"

when "look"
  log my title
end

# {Baker}'s script
when I start
  log {Window}'s title
  {Window} title = "Bakery"
  broadcast "look"
end
```

<!-- gives -->

It logs:

```text
{Window}'s title is "Village"
my title is "Bakery"
```

<!-- /gives -->

- A setting at the top of the window's script, written out, is how the window
  opens. A game should open the window that way, and not open it and then change
  it.
- **A title** is one line, of 60 letters at most. A longer one is cut.
- **An icon** is a file's name, which must end in `.png`. Another name is the
  error `window.icon-png`. Where the file is looked for is left to the game.
- **A color** is written as CSS writes one: a name, like `"green"`, or a code
  that starts with `#` and has 3, 4, 6 or 8 of the digits `0` to `9` and `a` to
  `f`, like `"#FF0000"`. Capitals don't count, and a name can have spaces in it:
  `"light blue"`. Anything else is the error `window.no-color`.
- **A state** that isn't one of the three is the error `window.no-state`.
  `"normal"` is the window as it was before it was minimized or maximized.
- **A number** is whole, and has [limits](12-reference.md#limits). One past a
  limit is brought back to it, with a warning.
- `x` and `y` are counted from the top left corner of the screen. A system that
  doesn't let a window be put somewhere leaves it where it is.
- Words with a variable in them, like `my title = "Level (@level)"`, are checked
  when the line runs. A setting that is given something it can't be stays as it
  is, and the player should say so in its log.

<!-- script
problems: error word.wrong-owner on 2, error window.no-state on 3, error window.no-color on 4, warning amount.too-few on 5
-->

```splatscript
when I start
  my title = "Mine"
  {Window} state = "tiny"
  {Window} background = "blurple"
  {Window} width = 50
end
```

<!-- gives -->

A reader gives these problems:

- error `word.wrong-owner` on line 2
- error `window.no-state` on line 3
- error `window.no-color` on line 4
- warning `amount.too-few` on line 5

<!-- /gives -->

### Reading them

Each setting can be read as a [property](03-values.md#properties) of the window,
and so can its `columns` and `rows`: `my width` in the window's own script, and
`{Window}'s width` in any other.

- It gives what the window is **now**. The one playing may have moved it or made
  it bigger since a script last set it.
- A setting that isn't known is [nothing](03-values.md#kinds-of-value).
- Only the window has them. Asked of anything else, `{Baker}'s title`, each is
  nothing.

## What happens to a window

The window's script has a rule for each of these:

| Rule              | Starts when                                        |
| ----------------- | -------------------------------------------------- |
| `when I open`     | The window comes onto the screen                   |
| `when I close`    | The window is closed                               |
| `when I minimize` | The window is put away, off the screen             |
| `when I maximize` | The window is made as big as the screen            |
| `when I resize`   | The window gets wider, narrower, taller or shorter |

<!-- script
seconds: 4
logs:
  open
  resized
  minimized
-->

```splatscript
# {Window}'s script
when I open
  log "open"
end

when I resize
  log "resized"
end

when I minimize
  log "minimized"
end

# {Baker}'s script
when I start
  wait 1 second
  {Window} width = 640
  wait 1 second
  {Window} state = "minimized"
end
```

<!-- gives -->

It logs:

```text
open
resized
minimized
```

<!-- /gives -->

- **Whoever did it.** A rule starts when it happens to the window, whether the
  one playing did it or a script. It may start a tick or more after it happened.
- **`when I open`** starts each time the window is opened. A game that is saved
  and gone on with later opens its window again, and the rule starts again. A
  rule for the start of the game doesn't.
- **`when I close`** starts whenever the window is closed: by the one playing,
  or because the game is over. The window is gone by then, so setting something
  of it may do nothing. A game should give the rule time to finish, 5 seconds
  or more, and must not wait for it forever. Nothing can be asked of the one
  playing in that time.
- It doesn't start after an [`exit`](06-steps.md#exit), which ends the game at
  once.
- **`when I resize`** starts when the window's width or its height changes. A
  window that is maximized is resized too, so both rules start. Moving a window
  starts none.
- No rule starts when a window goes back to `"normal"`. A rule that needs to
  know can read `my state`.
- `when I am minimized`, `when I am maximized` and `when I am resized` read as
  the same rules.

## `show`

`show`, in the window's script, shows the window. A window shows by itself when
the game starts, so a script only needs it in a game that can hide its window.
`show me` and `show myself` say the same.

## Things in the window

A game can say that some of its scripts are **things the window shows**, like the
people of a village. Such a script says what its thing looks like and where it is:

| Written                 | What it is                                                   |
| ----------------------- | ------------------------------------------------------------ |
| `my picture = "goblin"` | What it looks like: the name of a picture of the game's      |
| `my column = 4`         | Which column of cells it is in                               |
| `my row = 3`            | Which row of cells it is in                                  |
| `my direction = "left"` | Which way it faces: `"left"`, `"right"`, `"up"`, or `"down"` |

<!-- script
logs:
  my column is 4
  my column is 5
  my direction is "right"
  {Baker}'s row is 3
  {Baker}'s picture is "baker"
-->

```splatscript
# {Baker}'s script
my picture = "baker"
my column = 4
my row = 3
my direction = "left"

when I start
  log my column
  my column = my column + 1
  my direction = "right"
  log my column
  log my direction
  broadcast "look"
end

# {Miller}'s script
when "look"
  log {Baker}'s row
  log {Baker}'s picture
end
```

<!-- gives -->

It logs:

```text
my column is 4
my column is 5
my direction is "right"
{Baker}'s row is 3
{Baker}'s picture is "baker"
```

<!-- /gives -->

- At the top of a script, written out, they say how the thing is when the game
  starts. A game can read them before it starts.
- Each can be set in a rule or a function too. Only a thing's own script sets
  them. In a script that isn't such a thing's, a line is the error
  `word.wrong-owner`.
- **A picture is always written out**, in quotes: `my picture = "goblin"`. So a
  game knows every picture a script can ask for before it starts. Words with a
  variable in them are the error `window.written-out`. A name is one line, of 64
  letters at most, or it is the error `window.no-picture`. Which pictures there
  are is left to the game.
- **A column or a row** is a whole number, with [limits](12-reference.md#limits).
  One past a limit is brought back to it, with a warning.
- **A direction** that isn't one of the four is the error `window.no-direction`.
  Capitals don't count. Words with a variable in them, like
  `my direction = "(@way)"`, are checked when the line runs, and a thing that is
  given something else faces as it did.
- Each can be read as a [property](03-values.md#properties): `my column` in the
  thing's own script, and `{Baker}'s column` in any other. It gives what the thing
  has **now**. One that isn't known is [nothing](03-values.md#kinds-of-value), and
  so is each of them when asked of something the window doesn't show that way.

<!-- script
problems: error window.written-out on 2, error window.no-direction on 3, warning amount.a-lot on 4
-->

```splatscript
when I start
  my picture = "goblin (@mood)"
  my direction = "north"
  my row = 300
end
```

<!-- gives -->

A reader gives these problems:

- error `window.written-out` on line 2
- error `window.no-direction` on line 3
- warning `amount.a-lot` on line 4

<!-- /gives -->

## When the feature is off

A game without a window leaves the feature off, as every feature is until a game
turns it on. A line that sets something of the `{Window}` then has the error
`feature.off`, which [stops the game](11-problems.md#errors-that-stop-the-game).
A game that has an ID `{Window}` of its own has no such error.

With the feature on in a game that says no script is the window's, there are no
window words, and nothing changes.

## Left to the game

- Which script is the window's, and which scripts can name `{Window}`.
- Which scripts are things the window shows, which pictures there are, which
  cell is column 1 and row 1, and what a thing shows when its script doesn't say.
- What a cell is, what the perspective changes, and what the window shows.
- How the window opens when its script doesn't say.
- Where an icon's file is looked for, and what happens when it isn't there.
- What a system doesn't let a window do: on some, a window can't be put
  somewhere, or has no icon. Reading a setting then gives what the window really
  is.
- How long `when I close` can run.
