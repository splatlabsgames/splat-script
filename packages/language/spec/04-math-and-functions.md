# 4. Math and functions

## A value

Wherever a value goes, these can stand:

```ebnf
value    = result { "then" filter }
result   = sum | TEXT | "yes" | "no" | "nothing" | ID | call | list | record
sum      = product { ( "+" | "-" ) product }
product  = number { ( "*" | "/" ) number }
number   = NUMBER | "-" number | variable | property | brought
         | "(" value ")"
brought  = "message" ( VARIABLE | NUMBER "value" | WORD { WORD } )
         | "sender" ( "name" | "id" )
```

`brought` is what a rule's [message](07-messages.md#hearing) brought with it. A `list` is
[written in square brackets](03-values.md#lists), and a `record`
[in two curly brackets](03-values.md#writing-a-record).

Not every line takes every value. One that needs a time or a number of steps takes
only a number, a variable or a sum. [Where functions go](#where-functions-go) says
which lines can use a function.

## Math

`*` and `/` are worked out before `+` and `-`, each from left to right. Brackets
come first. What each kind of value counts as is in
[chapter 3](03-values.md#what-each-counts-as-in-math).

- Dividing by 0 gives 0. A `/ 0` written in the script also gets the warning
  `math.divides-by-zero`.
- A sum that comes to more than a number can be gives 0.
- What a sum comes to is made to fit as a
  [kept number](03-values.md#what-a-variable-keeps) is: from -9000000000 to
  9000000000, with 6 decimal places. Only the end of the whole sum is, not each part of it.
- Words in quotes can't be in a sum: that is the error `math.words`. To put words
  together, write them in one pair of quotes. A percent can't be in one either.

<!-- script
problems: warning math.divides-by-zero on 5
logs:
  7
  9
  0
  100
-->

```splatscript
when I start
  @a = 1 + 2 * 3
  @b = (1 + 2) * 3
  @c = "cat"
  @d = 5 / 0
  @e = 10000 * 5 / 500
  log "@a"
  log "@b"
  log "(@c * 2 + @d)"
  log "@e"
end
```

<!-- gives -->

A reader gives this problem:

- warning `math.divides-by-zero` on line 5

It logs:

```text
7
9
0
100
```

<!-- /gives -->

A function in a sum needs brackets of its own: `1 + (double with 2)`.

## Built-in functions

```ebnf
call     = built-in | name [ "with" given ]
built-in = "date" | "day" [ "of" "week" ] | "month" | "year" | "hour"
         | "minute" | "timestamp"
         | "item" value "of" value
         | "replace" value "with" value "in" value
         | "number" "of" "letters" "in" value
         | "number" "of" variable
         | one-of
         | "remainder" "of" value
         | file
         | ( text-function | time-function ) given
one-of   = ( "random" "one" | "bigger" | "smaller" ) "of" many
many     = value { "," value }
text-function = "split" | "join" | "slice" | "letter" | "find" | "trim"
         | "pad" ( "left" | "right" ) | "format" | "copies" | "contains"
         | ( "starts" | "ends" ) "with"
time-function = "date" "parts" | "make" "date" | "add" "time"
         | "time" "between" | "format" ( "date" | "duration" ) | "read" "date"
```

[`given`](#using-one) is the values, with commas, as a function of your own gets them.

<!-- table: builtins -->

| Name              | Written                    | After it                                                                            | Gives                | What it does                                                                                                                                                                                   |
| ----------------- | -------------------------- | ----------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `day_of_week`     | `the day of the week`      | nothing                                                                             | a number             | Today's day of the week, as a number: 1 is Monday and 7 is Sunday.                                                                                                                             |
| `date`            | `the date`                 | nothing                                                                             | words                | Today's date, in words, like “16 November 2026”.                                                                                                                                               |
| `day`             | `the day`                  | nothing                                                                             | a number             | Today's day of the month, from 1 to 31.                                                                                                                                                        |
| `month`           | `the month`                | nothing                                                                             | a number             | This month, as a number: 1 is January and 12 is December.                                                                                                                                      |
| `year`            | `the year`                 | nothing                                                                             | a number             | This year, like 2026.                                                                                                                                                                          |
| `hour`            | `the hour`                 | nothing                                                                             | a number             | The hour of the day, from 0 (midnight) to 23 (11 at night).                                                                                                                                    |
| `minute`          | `the minute`               | nothing                                                                             | a number             | The minute of the hour, from 0 to 59.                                                                                                                                                          |
| `timestamp`       | `the timestamp`            | nothing                                                                             | a number             | Right now, as a number: the seconds since the start of 1970, with thousandths. Take one from a later one to get how long something took.                                                       |
| `random_one`      | `a random one of`          | one or more values                                                                  | the value it picks   | Pick one of the values at random, one of a list, like @jokes, or one of a family, like {Ghosts}. Every player in an online game gets the same one.                                             |
| `item`            | `item`                     | a place, `of`, a list                                                               | the value it picks   | The value at a place in a list: item 1 is the first. Past the end of the list, it's nothing.                                                                                                   |
| `replace`         | `replace`                  | a value, `with`, a value, `in`, a value                                             | words                | Swap every “hello” in the last words for “goodbye”. Capitals don't matter when it looks.                                                                                                       |
| `letters`         | `the number of letters in` | one value                                                                           | a number             | How many letters some words have, spaces too.                                                                                                                                                  |
| `words_in`        | `the words in`             | one value                                                                           | a list of words      | A list of the words in some text, split at the spaces: “take” and “lamp”.                                                                                                                      |
| `names_in`        | `the names in`             | one `@variable`                                                                     | a list of words      | A list of the names a record has, in its order.                                                                                                                                                |
| `values_in`       | `the values in`            | one `@variable`                                                                     | a list               | A list of the values a record holds, in its order, without their names.                                                                                                                        |
| `count`           | `the number of`            | one `@variable`                                                                     | a number             | How many values a list has. Nothing has 0.                                                                                                                                                     |
| `bigger`          | `the bigger of`            | two or more values                                                                  | a number             | The biggest of two or more numbers.                                                                                                                                                            |
| `smaller`         | `the smaller of`           | two or more values                                                                  | a number             | The smallest of two or more numbers.                                                                                                                                                           |
| `remainder`       | `the remainder of`         | one number divided by another                                                       | a number             | What's left over when one number is divided by another: the remainder of 7 / 3 is 1.                                                                                                           |
| `split`           | `split`                    | `@line`, `@char`                                                                    | a list of words      | A list of the pieces of some words, cut at every “,”. Capitals don't matter when it looks. With “” to cut at, each letter is a piece.                                                          |
| `join`            | `join`                     | `@list`, `@char` (or not)                                                           | words                | The values of a list as words, with “, ” between them. Without it, nothing is between them.                                                                                                    |
| `slice`           | `slice`                    | `@line`, `@from`, `@to` (or not)                                                    | words, or a list     | Letters 2 to 4 of some words, or values 2 to 4 of a list. Without the last number, it goes on to the end. -1 is the last one.                                                                  |
| `letter`          | `letter`                   | `@line`, `@place`                                                                   | words                | The letter at a place in some words: 1 is the first, and -1 the last. Past the end, it's nothing.                                                                                              |
| `find`            | `find`                     | `@line`, `@char`                                                                    | a number             | The place where “x” starts in some words, or the place of a value in a list: 1 is the first. When it isn't there, 0. Capitals don't matter.                                                    |
| `trim`            | `trim`                     | `@line`                                                                             | words                | Some words without the spaces at their start and end.                                                                                                                                          |
| `pad_left`        | `pad left`                 | `@line`, `@width`, `@char` (or not)                                                 | words                | Some words made 6 letters long, with “0” put in front as often as it takes: “000042”. Without it, spaces are put there.                                                                        |
| `pad_right`       | `pad right`                | `@line`, `@width`, `@char` (or not)                                                 | words                | Some words made 12 letters long, with spaces put after them. Another letter can be given to put there.                                                                                         |
| `format`          | `format`                   | `@number`, `@decimals` (or not), `@commas` (or not)                                 | words                | A number as words, with 2 digits after its point: “2.50”. With yes after that, a comma goes between its thousands: “1,234,567”.                                                                |
| `copies`          | `copies`                   | `@line`, `@times`                                                                   | words                | Some words, written 20 times in a row.                                                                                                                                                         |
| `contains`        | `contains`                 | `@line`, `@char`                                                                    | yes or no            | Whether “lamp” is somewhere in some words, or is one of a list's values. Capitals don't matter.                                                                                                |
| `starts_with`     | `starts with`              | `@line`, `@char`                                                                    | yes or no            | Whether some words begin with “go”. Capitals don't matter.                                                                                                                                     |
| `ends_with`       | `ends with`                | `@line`, `@char`                                                                    | yes or no            | Whether some words end with “?”. Capitals don't matter.                                                                                                                                        |
| `date_parts`      | `date parts`               | `@time`                                                                             | a record             | A timestamp as a record of what a clock shows then: its year, month, day, weekday (1 is Monday), hour, minute and second.                                                                      |
| `make_date`       | `make date`                | `@year`, `@month`, `@day`, `@hour` (or not), `@minute` (or not), `@second` (or not) | a number, or nothing | The timestamp of a date, at midnight or at the hour, minute and second after it. A date there isn't, like 30 February, is nothing.                                                             |
| `add_time`        | `add time`                 | `@time`, `@amount`, `@unit`                                                         | a number             | A timestamp 3 days later. A number below 0 goes back. The unit is seconds, minutes, hours, days, weeks, months or years.                                                                       |
| `time_between`    | `time between`             | `@from`, `@to`, `@unit`                                                             | a number             | How many whole days there are from one timestamp to another: below 0 when the second is the earlier one. The unit is seconds, minutes, hours, days, weeks, months or years.                    |
| `format_date`     | `format date`              | `@time`, `@pattern` (or not)                                                        | words                | A timestamp as words, by a pattern: “25 December 2026”. YYYY is the year, MM the month, DD the day, HH the hour, mm the minute and ss the second. Words in [square brackets] stay as they are. |
| `read_date`       | `read date`                | `@line`                                                                             | a number, or nothing | The timestamp of a date written as “2026-12-25” or “2026-12-25 15:04:05”. Words that aren't a date are nothing.                                                                                |
| `format_duration` | `format duration`          | `@time`, `@decimals` (or not)                                                       | words                | Seconds as a timer shows them: 125 is “2:05”, and 3725 is “1:02:05”. With 1 after it, tenths show too: “2:05.3”.                                                                               |

<!-- /table -->

The names are for tools, and never appear in a script. More exactly:

- `a random one of` picks from the values given. A list among them, a family or a
  [record](03-values.md#records) counts as each of its values. With none to pick from it gives nothing.
- `item N of` rounds N to a whole number. Of a value that isn't a list, item 1 is
  the value itself. A place the list doesn't have gives nothing. `item 2 of @months` is
  `@months.2`, but it is for lists only.
- `replace` doesn't care about capitals when it looks for the words. With no
  words to look for, it changes nothing.
- `the words in` splits words at their spaces, and any number of them together count
  as one. Commas and full stops stay on the word they touch. Of nothing, or words
  with only spaces in them, it gives an empty list.
- `the names in @x` gives a list only for a record. For anything else it gives an empty
  list, as only a record has names.
- `the values in @x` gives a record's values without their names. A list is given as it
  is, any other value as a list with only that value, and nothing as an empty list.
- Both take a path too, `the names in @shop.prices`. `the keys in @x` is the error
  `record.says-names`, whose suggestion says `the names in @x`.
- `the number of @x` is how many names a record has. It is 1 for any other value that
  isn't a list, and 0 for nothing.
- `the remainder of A / B` has the sign of A, and is 0 when B is 0.
- `the bigger of` and `the smaller of` take each value as a number.
- `the json of`, `the text of` and `the lines of` read [a file](06-steps.md#files), in a
  game that has them.
- The date, the hour and the minute are the real ones. Which time zone they are in
  is left to the game, and in a game played together everyone must get the same one.
- `the timestamp` is the real time too, as [a number](#date-and-time-functions).

### Text functions

The functions from `split` to `ends with` get their values as a function of your own
does: with commas, in the order the table has them, or each by its name.
`split @line, ","` is `split @line = @line, @char = ","`. No `with` goes before them:
that is the error `builtin.given`, and so is a value too few or too many, or a name the
function doesn't have.

- **A value marked “(or not)” can be left out.** By name, any of them can. By place,
  only the last ones.
- **Places start at 1,** as `item` counts. A place below 0 counts back from the end, so
  `-1` is the last. A place is rounded to a whole number.
- **Looking doesn't care about capitals,** as `==` and `replace` don't. With no words
  to look for, `contains`, `starts with` and `ends with` give no, and `find` gives 0.
- **A letter** is what `the number of letters in` counts as one.
- **Quotes keep the spaces at their ends here,** and nowhere else: `", "` is a comma
  and a space. In a variable they are lost before the function gets it, as
  [chapter 1](01-text.md#words-in-quotes) says.
- **What they give fits a [kept value](03-values.md#what-a-variable-keeps):** 1000
  letters, and 1000 values in a list.

More exactly:

- `split` gives the pieces between each `@char`, and an empty piece where two of them
  touch. With `""` to cut at, each letter is a piece. Of nothing, it gives an empty list.
- `join` writes each value of a list as words. Without `@char`, nothing is between
  them. A record is joined as its values, and any other value is itself.
- `slice` gives the letters from `@from` to `@to`, both counted in. Without `@to` it goes
  on to the end. Of a list, it gives a list of those values. A place before the start
  is the start, and one past the end is the end. With `@to` before `@from` it gives no
  letters, or an empty list. Of nothing, it gives nothing.
- `letter` gives nothing for a place the words don't have.
- `find` gives where `@char` first starts. In a list, it gives the place of the first
  value that [is the same](03-values.md#comparing).
- `trim` takes the spaces off both ends. Nothing stays nothing.
- `pad left` and `pad right` add `@char` until the words are `@width` letters long. Words
  that are long enough stay as they are. Without `@char`, or with one that has no
  letters, a space is added. One with more letters is added in turn, and cut where the
  width is reached.
- `format` gives a number as words. `@decimals` is how many digits follow its point,
  from 0 to 6: a half is sent up, as [`rounded`](#filters) sends it, and zeros fill what
  is missing. Without it, the number is as it would be shown. With `yes` for `@commas`, a
  comma parts each three digits before the point.
- `copies` rounds `@times` to a whole number. Below 1, it gives no letters.
- `contains` asks a list whether one of its values is the same, and a record whether it
  has that name, as [`is in`](05-checks.md#lists-and-families) does.
- `contains`, `starts with` and `ends with` give yes or no, so each can be
  [a check on its own](05-checks.md#a-function-on-its-own).

<!-- script
logs:
  take and lamp
  take, lamp
  Lamp
  Score: 000420
  $1,234.50
  ----------
  It is a question.
-->

```splatscript
when I start
  @parts = split "take,lamp", ","
  log "@parts"
  @line = join @parts, ", "
  log "@line"
  @first = slice "lamp", 1, 1 then upper case
  @rest = slice "lamp", 2
  log "(@first)(@rest)"
  @score = pad left 420, 6, "0"
  log "Score: @score"
  @price = format 1234.5, 2, yes
  log "$(@price)"
  @rule = copies "-", 10
  log "@rule"
  if ends with "Who goes there?", "?"
    log "It is a question."
  end
end
```

<!-- gives -->

It logs:

```text
take and lamp
take, lamp
Lamp
Score: 000420
$1,234.50
----------
It is a question.
```

<!-- /gives -->

<!-- script
logs:
  take
  lamp
  2
-->

```splatscript
when I start
  @parts = the words in "take  lamp"
  @verb = item 1 of @parts
  @noun = item 2 of @parts
  log "@verb"
  log "@noun"
  @count = the number of @parts
  log "@count"
end
```

<!-- gives -->

It logs:

```text
take
lamp
2
```

<!-- /gives -->

### Date and time functions

A moment in time is a number, called a **timestamp**: the seconds since the start of
1970 at Greenwich, with thousandths. `the timestamp` is the one for right now. Being a
number, one is compared with `<` and `>`, and one taken from another leaves the seconds
between them.

The functions from `date parts` to `format duration` get their values as the
[text functions](#text-functions) do: with commas, in the order the table has them, or
each by its name. To give one of them `the timestamp`, keep it in a variable first, or
put it in brackets: `date parts (the timestamp)`.

- **The game's time zone** is where a date and an hour are read, as it is for `the hour`.
- **A timestamp is one a variable keeps,** so from late in 1684 to early in 2255. One that
  would be outside that is nothing.
- **With nothing for a timestamp,** each gives nothing. `format duration` counts it as 0.
- **A unit** is `"seconds"`, `"minutes"`, `"hours"`, `"days"`, `"weeks"`, `"months"` or
  `"years"`, with or without its `s`, in any capitals. Any other unit gives nothing.

More exactly:

- `date parts` gives a [record](03-values.md#records) with the names `year`, `month`,
  `day`, `weekday`, `hour`, `minute` and `second`, each a whole number. January is 1, and
  so is Monday.
- `make date` rounds each value to a whole number, but the seconds, which keep their
  thousandths. Without the hour, the minute or the second, each is 0. A date or a time
  that there isn't, like 30 February or 25 o'clock, gives nothing.
- `add time` adds seconds, minutes and hours as they are, and takes a part of one too:
  `1.5, "hours"`. A day or a week is one on the clock's face: noon stays noon, even on
  a day the clocks change. Months and years are rounded to whole ones, and a day its
  month doesn't have becomes that month's last: a month after 31 January is 28
  February.
- `time between` counts whole units from `@from` to `@to` and drops what is left over. It
  is below 0 when `@to` is the earlier one. Days and weeks are counted on the clock's
  face, and months and years as `add time` adds them.
- `format date` swaps each part of its pattern for a part of the date, and leaves the
  rest. Without a pattern, it writes the date as `the date` does.

  | In the pattern | Gives                                  |
  | -------------- | -------------------------------------- |
  | `YYYY`, `YY`   | The year: 2026, 26                     |
  | `MMMM`, `MMM`  | The month's name: December, Dec        |
  | `MM`, `M`      | The month: 03, 3                       |
  | `DD`, `D`      | The day of the month: 05, 5            |
  | `dddd`, `ddd`  | The day's name: Friday, Fri            |
  | `HH`, `H`      | The hour, to 23: 09, 9                 |
  | `hh`, `h`      | The hour, to 12: 03, 3                 |
  | `mm`, `m`      | The minute: 04, 4                      |
  | `ss`, `s`      | The second: 07, 7                      |
  | `A`, `a`       | AM or PM, am or pm                     |
  | `[at]`         | The words in the brackets, as they are |

  The names are in English. A letter outside square brackets that is one of these is
  swapped wherever it is, so `"Day D"` needs its brackets: `"[Day] D"`.

- `read date` reads `2026-12-25`, and a time after a space or a `T`: `2026-12-25 15:04`,
  `2026-12-25T15:04:05`, with thousandths if it has them. It is a time on the game's
  clock, unless a `Z` or how far ahead the clock was, like `+02:00`, ends it. Anything
  else gives nothing.
- `format duration` writes seconds as minutes and seconds, `2:05`, and with the hours
  before them from one hour on, `1:02:05`. `@decimals` is how many digits follow the
  seconds, from 0 to 3. What doesn't show is dropped, not rounded. Below 0 it has a `-`
  in front.

<!-- script
logs:
  25/12/2026
  Friday 25 December 2026 at 15:04
  3 days to go
  25 January 2027
  2:05.3
-->

```splatscript
when I start
  @party = make date 2026, 12, 25, 15, 4
  @when = date parts @party
  log "(@when.day)/(@when.month)/(@when.year)"
  @shown = format date @party, "dddd D MMMM YYYY [at] HH:mm"
  log "@shown"
  @today = read date "2026-12-22 09:00"
  @days = time between @today, @party, "days"
  log "@days days to go"
  @after = add time @party, 1, "months"
  @shown = format date @after
  log "@shown"
  @took = format duration 125.37, 1
  log "@took"
end
```

<!-- gives -->

It logs:

```text
25/12/2026
Friday 25 December 2026 at 15:04
3 days to go
25 January 2027
2:05.3
```

<!-- /gives -->

## Filters

A filter comes after a value and `then`, and changes it. Filters go from left to
right.

```ebnf
filter   = "upper" "case" | "lower" "case" | "capitalize" | "reverse"
         | "rounded" [ "up" | "down" ] | plain { plain }
```

<!-- table: filters -->

| Name           | Written        | Gives    | What it does                                                            |
| -------------- | -------------- | -------- | ----------------------------------------------------------------------- |
| `upper_case`   | `upper case`   | words    | Every letter a capital: “HELLO”.                                        |
| `lower_case`   | `lower case`   | words    | Every letter small: “hello”.                                            |
| `capitalize`   | `capitalize`   | words    | A capital at the start of each word, and the rest small: “Hello World”. |
| `reverse`      | `reverse`      | words    | The letters back to front: “olleh”.                                     |
| `rounded`      | `rounded`      | a number | The nearest whole number: 3.5 is 4, and 3.4 is 3.                       |
| `rounded_up`   | `rounded up`   | a number | The whole number at or above it: 3.1 is 4.                              |
| `rounded_down` | `rounded down` | a number | The whole number at or below it: 3.9 is 3.                              |

<!-- /table -->

- A number is changed as its digits by the filters for words. `nothing` stays
  `nothing`.
- `rounded` sends a half up, so `2.5` is 3 and `-2.5` is -2.

<!-- script
logs:
  OLLEH
  4
  Good Morning
-->

```splatscript
when I start
  @a = "hello" then reverse then upper case
  @b = 7 / 2 then rounded
  @c = "good morning" then capitalize
  log "@a"
  log "@b"
  log "@c"
end
```

<!-- gives -->

It logs:

```text
OLLEH
4
Good Morning
```

<!-- /gives -->

A filter changes the whole value before it: `1 + 2 then rounded` rounds 3. After
a list, it is the error `then.one-value`.

## Functions of your own

`learn` gives a name to steps, and to a value they work out.

<!-- script
logs:
  Hello, Ann!
  42
-->

```splatscript
learn to greet with @name
  log "Hello, @name!"
end

learn double with @n
  give back @n * 2
end

when I start
  greet with "Ann"
  @x = double with 20 + 1
  log "@x"
end
```

<!-- gives -->

It logs:

```text
Hello, Ann!
42
```

<!-- /gives -->

**Its name** is plain words, any number of them. `to` in front of it is left out.
A name can't:

- start with a word that [shapes a script](12-reference.md#reserved-words)
- start with the words of a built-in function, or be a built-in filter
- be the whole name of a [text function](#text-functions) or a
  [date and time function](#date-and-time-functions): `find the key` is fine, and
  `find` is the error `learn.name-is-builtin`. With values, neither can `starts` or
  `ends` be, as `starts with @a, @b` is the built-in
- be too like a word the script's owner has, in the language or the game
- end in `and go`
- be used twice in a script

**Its values** come after `with`, as variables. They are only there while the
function runs, and change nothing outside it, even when a variable of the script
has the same name.

Put [`local`](03-values.md#a-functions-own) in front of a line that sets any other
variable the function needs only for itself.

A function sees the script's own and shared variables. It can also see the values
of the function that called it. Scripts should not count on that: give a function
what it needs.

**`give back`** ends the function, and what follows it is what the call comes to.
A function that ends without one gives back `nothing`, and so does
`give back nothing`. Using it as a value gets
the warning `call.gives-nothing`.

**A filter** of your own takes one value, the one before `then`:

<!-- script
logs:
  Fire!!!
-->

```splatscript
learn the filter shout with @words
  give back "(@words)!!!"
end

when I start
  @cry = "Fire" then shout
  log "@cry"
end
```

<!-- gives -->

It logs:

```text
Fire!!!
```

<!-- /gives -->

### Using one

On a line of its own, a function is a step. As a value, it comes to what it gives
back.

```ebnf
given    = argument { "," argument }
argument = [ VARIABLE "=" ] value
```

- The values are in the order the function names them, or each has its name:
  `add with @b = 3, @a = 4`. It is all of them or none.
- It must get every value it takes, and no more.
- A call with arguments needs `with`, even for one value: `double with 3`.
- Commas part the values. `and` can't: that is the error `call.values-commas`.
- When two names fit, the longer one wins. When two functions have the same name,
  the script's own comes before its family's, then one it [imports](#libraries), and
  last one shared by the game.

### Where functions go

A function can be used with no brackets as the whole value after `=` or
`give back`, as one side of a [check](05-checks.md) or [the whole of
one](05-checks.md#a-function-on-its-own), and as the number of rounds in
brackets. In a sum or among other values it needs its brackets. In quotes it can only be part
of [code](01-text.md#code-in-quotes) that starts with a variable or an ID:
`"(@x + (double with 2))"`.

It can't be used:

- in a `when` line, which is checked many times a second: `function.in-when`
- in a [setting](02-shape.md#settings) at the top of a script:
  `top.no-functions`
- where the line has no place for one, like a number of steps:
  `function.not-here`. Keep what it gives back in a variable first.

Math can stand in more places than functions, but not in all:
`math.not-here`.

Functions in a line run before the line does, from left to right, each to its end.
Those in a [check](05-checks.md#and-and-or) run only when their part of it is
reached.

### Functions inside functions

A function can use another. It can't use itself, not even through another
function: that is the error `learn.calls-itself`, and all the functions in the
circle are left out.

Functions can be at least 16 deep inside each other. One past what the player
allows is skipped, and gives back `nothing`.

### Secret functions

`secret learn` makes a function that only this script can use. Others can't
[tell](06-steps.md#telling-others) its owner to do it.

## Libraries

A **library** is a script that others take functions from.

<!-- script
logs:
  You found 25 coins!
-->

```splatscript
import "treasure"

when I start
  @coins = reward with 10
  log "You found @coins coins!"
end

# The library "treasure"
import "luck"

learn to reward with @level
  give back 5 + (lucky number with @level)
end

# The library "luck"
learn to lucky number with @most
  give back @most * 2
end
```

<!-- gives -->

It logs:

```text
You found 25 coins!
```

<!-- /gives -->

`import` is a [feature](09-running.md#features): a game can have it turned off, and a
reader must have it off until the game turns it on.

**The name** is what the game makes of it, such as a file in the game's folder. It
has no `.splatscript` at its end, which is the error `import.has-ending`.

**Only functions come in.**

- A library's rules and settings don't run. Importing one that has some gets the
  warning `import.only-functions`. Its [tests](06-steps.md#tests), and the
  rules around them, are not counted: no game starts those in any script.
- Its [secret functions](#secret-functions) stay its own.
- A library can import others. Its functions can use what it imports, and a script
  that imports it can't.
- A call inside a library means the library's own function, or one it imports. It
  never means a function of the script that imports it, of a family, or one shared
  by the game.
- A step in a library may be any owner's, as in a function the game shares.
- [Telling](06-steps.md#telling-others) someone to use a function never finds one
  they import.

**When two libraries have the same function,** a line that uses it is the error
`import.same-function`. Importing both is fine, and so is a function of the
script's own with that name.

**An import that can't be loaded stops the game,** before anything runs.
[Chapter 11](11-problems.md#errors-that-stop-the-game) says how. It is one that:

- isn't found: `import.not-found`
- leads back to itself through other libraries: `import.circle`
- is in a library that can't be loaded, for either reason: `import.library-stops`
- isn't above everything else in its script: `import.not-first`
- has no name in quotes, or more after it: `import.needs-name`

<!-- script
problems: error import.not-found on 1
-->

```splatscript
import "tresure"

# The library "treasure"
learn to reward
  give back 5
end
```

<!-- gives -->

A reader gives this problem:

- error `import.not-found` on line 1

<!-- /gives -->

A library with another kind of error still loads, without the lines that have one.
Importing it gets the warning `import.has-errors`.
