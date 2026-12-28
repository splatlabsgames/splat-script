# 8. Timing

A **timing** says how something that takes time speeds up and slows down on the
way. It comes after `with`, at the end of a line that takes time:
`walk 3 steps over 2 seconds with ease-in`. Which lines can have one is up to the
game: see [how a line can end](10-vocabulary.md#how-a-line-can-end).

Timings are written and worked out as in CSS, so one from any generator for the
web can be pasted in.

```ebnf
timing   = "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out"
         | "cubic-bezier" "(" NUMBER "," NUMBER "," NUMBER "," NUMBER ")"
         | "linear" "(" stop "," stop { "," stop } ")"
         | "steps" "(" NUMBER [ "," jump ] ")"
stop     = NUMBER [ PERCENT ] [ PERCENT ]
jump     = "jump-start" | "start" | "jump-end" | "end" | "jump-none"
         | "jump-both"
```

A timing turns how much of the time has passed into how far along the thing is.
Both go from 0, at the start, to 1, at the end. With no timing the two are the
same.

| Written       | Is                                 |
| ------------- | ---------------------------------- |
| `linear`      | Steady, the same as no timing      |
| `ease`        | `cubic-bezier(0.25, 0.1, 0.25, 1)` |
| `ease-in`     | `cubic-bezier(0.42, 0, 1, 1)`      |
| `ease-out`    | `cubic-bezier(0, 0, 0.58, 1)`      |
| `ease-in-out` | `cubic-bezier(0.42, 0, 0.58, 1)`   |

- **`cubic-bezier(x1, y1, x2, y2)`** is a curve from (0, 0) to (1, 1) that is
  pulled towards (x1, y1) and then (x2, y2). Time is x, and how far along is y.
  `x1` and `x2` must be from 0 to 1. The others can be any number, so a thing can
  go past its end and come back.
- **`linear(0, 0.3 20%, 1)`** is a list of points with straight lines between. Each
  is how far along, and a percent after it says at how much of the time. Two
  percents hold it there from one to the other. The first point with none is at 0%,
  the last at 100%, and those between are spread evenly. A point never comes before
  the one in front of it. At least 2 points are needed.
- **`steps(4)`** moves in that many jumps, from 1 to 100, and is still in between.

| After the number           | At the start | At the end |
| -------------------------- | ------------ | ---------- |
| Nothing, `jump-end`, `end` | Still        | Jumps      |
| `jump-start`, `start`      | Jumps        | Still      |
| `jump-none`                | Still        | Still      |
| `jump-both`                | Jumps        | Jumps      |

With `jump-none` there is one jump fewer than the number, so it must be 2 or more.
With `jump-both` there is one more. Whatever the timing, a move that is over is at
its end, except where the last point of a `linear(…)` says otherwise.

A timing changes how fast something goes along its way, never the way itself, and
never how long it takes.

<!-- script -->

```splatscript
when I start
  walk 3 steps over 2 seconds with ease-in
  walk 3 steps with cubic-bezier(0.55, 0, 1, 0.45)
  my opacity = 50% over 1 second with steps(4, jump-none)
end
```
