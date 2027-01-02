import assert from "node:assert/strict";
import test from "node:test";

import {
  blocksToScript,
  formatScript,
  scriptBuiltinNameClash,
  scriptBuiltinValue,
  scriptToBlocks,
  type ScriptBuiltinId,
  type ScriptValue,
} from "../src/index";
import { SPEC_IDS, SPEC_OWNERS } from "./fixtures/spec-game";
import { playVillage, village } from "./support/village-player";

/** Friday 25 December 2026, 15:04:05 and a quarter at Greenwich. */
const NOW = new Date(Date.UTC(2026, 11, 25, 15, 4, 5, 250));

/** The seconds since 1970 of a date and time at Greenwich. */
const at = (
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
) => Date.UTC(year, month - 1, day, hour, minute, second) / 1000;

/** What a built-in gives for some values, on a clock in a time zone. */
const gives = (
  id: ScriptBuiltinId,
  values: readonly ScriptValue[],
  zone = "UTC",
) => scriptBuiltinValue(id, values, NOW, 0.5, zone);

/** A record's values by name, as a plain object. */
const parts = (value: ScriptValue) =>
  Object.fromEntries(
    (value as { record: [string, ScriptValue][] } | null)?.record ?? [],
  );

const starting = (body: string, before = "") =>
  `${before}when I start\n${body}\nend`;

/** What the log has after `when I start` and these steps, as the Baker's. */
const logs = (body: string, before = "") =>
  playVillage(
    [{ who: "Baker", owner: "person", source: starting(body, before) }],
    1,
  ).map(({ text }) => text);

const problems = (source: string) =>
  village
    .parse(source, {
      owner: SPEC_OWNERS.person,
      ids: SPEC_IDS,
      variableTypes: [],
    })
    .problems.map(
      ({ code, line, severity }) => `${severity} ${code} on ${line}`,
    );
const wrong = (body: string) => problems(starting(body));

test("the timestamp is seconds since 1970, and the minute is the clock's", () => {
  assert.equal(gives("timestamp", []), 1798211045.25);
  assert.equal(gives("minute", []), 4);
  // Half an hour ahead of the hour, in a zone that is.
  assert.equal(gives("minute", [], "Asia/Kolkata"), 34);
  assert.equal(gives("hour", [], "Asia/Kolkata"), 20);
  assert.equal(gives("date", [], "Asia/Kolkata"), "25 December 2026");
});

test("date parts is what a clock shows at a moment, in the game's time zone", () => {
  const now = NOW.getTime() / 1000;
  assert.deepEqual(parts(gives("date_parts", [now])), {
    year: 2026,
    month: 12,
    day: 25,
    weekday: 5,
    hour: 15,
    minute: 4,
    second: 5,
  });
  assert.equal(parts(gives("date_parts", [now], "America/New_York")).hour, 10);
  // The other side of midnight is another day.
  assert.deepEqual(
    parts(gives("date_parts", [at(2026, 12, 25, 23)], "Asia/Tokyo")),
    {
      year: 2026,
      month: 12,
      day: 26,
      weekday: 6,
      hour: 8,
      minute: 0,
      second: 0,
    },
  );
  assert.equal(parts(gives("date_parts", [0])).year, 1970);
  assert.equal(gives("date_parts", [null]), null);
  // Words that are a number count as one.
  assert.equal(parts(gives("date_parts", ["86400"])).day, 2);
});

test("make date gives a moment, or nothing for a date there isn't", () => {
  assert.equal(gives("make_date", [2026, 12, 25]), at(2026, 12, 25));
  assert.equal(
    gives("make_date", [2026, 12, 25, 15, 4, 5.25]),
    at(2026, 12, 25, 15, 4, 5) + 0.25,
  );
  // Midnight in New York is five hours later at Greenwich.
  assert.equal(
    gives("make_date", [2026, 12, 25], "America/New_York"),
    at(2026, 12, 25, 5),
  );
  // In summer the clocks in London are an hour ahead.
  assert.equal(
    gives("make_date", [2026, 6, 1, 12], "Europe/London"),
    at(2026, 6, 1, 11),
  );
  assert.equal(gives("make_date", [2028, 2, 29]), at(2028, 2, 29));
  for (const date of [
    [2026, 2, 30],
    [2026, 13, 1],
    [2026, 0, 1],
    [2026, 12, 0],
    [2026, 12, 25, 24],
    [2026, 12, 25, 12, 60],
    [2026, 12, 25, 12, 0, 60],
    // Past what a variable keeps.
    [3000, 1, 1],
    [2026, null, 1],
  ])
    assert.equal(gives("make_date", date), null, date.join("-"));
});

test("add time goes on by the clock or by the calendar", () => {
  const noon = at(2026, 3, 28, 12);
  assert.equal(gives("add_time", [noon, 90, "seconds"]), noon + 90);
  assert.equal(gives("add_time", [noon, 2, "Minutes"]), noon + 120);
  assert.equal(gives("add_time", [noon, 1.5, "hour"]), noon + 5400);
  assert.equal(gives("add_time", [noon, -1, "days"]), at(2026, 3, 27, 12));
  assert.equal(gives("add_time", [noon, 2, "weeks"]), at(2026, 4, 11, 12));
  // The clocks in London go forward that night: a day on is still noon
  // there, and 24 hours on is one o'clock.
  assert.equal(
    gives("add_time", [noon, 1, "days"], "Europe/London"),
    at(2026, 3, 29, 11),
  );
  assert.equal(
    gives("add_time", [noon, 24, "hours"], "Europe/London"),
    at(2026, 3, 29, 12),
  );
  // A month with no such day gives its last one.
  assert.equal(
    gives("add_time", [at(2026, 1, 31, 9), 1, "months"]),
    at(2026, 2, 28, 9),
  );
  assert.equal(
    gives("add_time", [at(2026, 1, 31), -2, "months"]),
    at(2025, 11, 30),
  );
  assert.equal(
    gives("add_time", [at(2028, 2, 29), 1, "years"]),
    at(2029, 2, 28),
  );
  assert.equal(gives("add_time", [noon, 1, "fortnights"]), null);
  assert.equal(gives("add_time", [null, 1, "days"]), null);
  assert.equal(gives("add_time", [noon, 900, "years"]), null);
});

test("time between counts whole units, and below 0 when it goes back", () => {
  const start = at(2026, 12, 25, 15);
  const between = (to: number, unit: string, zone?: string) =>
    gives("time_between", [start, to, unit], zone);
  assert.equal(between(start + 125.9, "seconds"), 125);
  assert.equal(between(start + 125.9, "minutes"), 2);
  assert.equal(between(start - 125.9, "minutes"), -2);
  assert.equal(between(at(2026, 12, 26, 14, 59), "hours"), 23);
  assert.equal(between(at(2026, 12, 26, 14, 59), "days"), 0);
  assert.equal(between(at(2026, 12, 26, 15), "days"), 1);
  assert.equal(between(at(2027, 1, 8, 15), "weeks"), 2);
  assert.equal(between(at(2027, 1, 25, 14), "months"), 0);
  assert.equal(between(at(2027, 1, 25, 15), "months"), 1);
  assert.equal(between(at(2026, 1, 25, 15), "months"), -11);
  assert.equal(between(at(2029, 12, 25, 14), "years"), 2);
  assert.equal(between(at(2023, 12, 25, 15), "years"), -3);
  assert.equal(between(start, "days"), 0);
  // The last day of a short month is a month on from the 31st.
  assert.equal(
    gives("time_between", [at(2026, 1, 31), at(2026, 2, 28), "months"]),
    1,
  );
  assert.equal(
    gives("time_between", [at(2026, 1, 31), at(2026, 2, 27), "months"]),
    0,
  );
  // A day the clocks went forward is a day, though it had 23 hours.
  const noon = at(2026, 3, 28, 12);
  assert.equal(
    gives("time_between", [noon, noon + 23 * 3600, "days"], "Europe/London"),
    1,
  );
  assert.equal(
    gives("time_between", [noon, noon + 23 * 3600, "hours"], "Europe/London"),
    23,
  );
  assert.equal(between(start + 5, "moons"), null);
  assert.equal(gives("time_between", [null, start, "days"]), null);
});

test("format date writes a moment by a pattern", () => {
  const then = at(2026, 3, 5, 15, 4, 9);
  const shown = (pattern?: string, zone?: string) =>
    gives(
      "format_date",
      pattern === undefined ? [then] : [then, pattern],
      zone,
    );
  assert.equal(shown(), "5 March 2026");
  assert.equal(shown("D MMMM YYYY"), "5 March 2026");
  assert.equal(shown("YYYY-MM-DD HH:mm:ss"), "2026-03-05 15:04:09");
  assert.equal(shown("YYYYMMDD"), "20260305");
  assert.equal(shown("dddd, MMM D, YY"), "Thursday, Mar 5, 26");
  assert.equal(shown("ddd h:mm A"), "Thu 3:04 PM");
  assert.equal(shown("hh.mm a"), "03.04 pm");
  assert.equal(shown("H:m:s M/D"), "15:4:9 3/5");
  assert.equal(shown("[Day] D [at] HH:mm"), "Day 5 at 15:04");
  assert.equal(shown("HH:mm", "Asia/Kolkata"), "20:34");
  assert.equal(shown(""), "");
  assert.equal(
    gives("format_date", [at(2026, 3, 5, 0, 30), "h:mm A"]),
    "12:30 AM",
  );
  assert.equal(gives("format_date", [null, "YYYY"]), null);
});

test("read date reads a date as it is written in a file", () => {
  assert.equal(gives("read_date", ["2026-12-25"]), at(2026, 12, 25));
  assert.equal(gives("read_date", [" 2026-3-5 "]), at(2026, 3, 5));
  assert.equal(
    gives("read_date", ["2026-12-25 15:04"]),
    at(2026, 12, 25, 15, 4),
  );
  assert.equal(
    gives("read_date", ["2026-12-25T15:04:05.25"]),
    at(2026, 12, 25, 15, 4, 5) + 0.25,
  );
  // With no zone written, it is a time on the game's clock.
  assert.equal(
    gives("read_date", ["2026-12-25 15:04"], "America/New_York"),
    at(2026, 12, 25, 20, 4),
  );
  assert.equal(
    gives("read_date", ["2026-12-25T15:04:05Z"], "America/New_York"),
    at(2026, 12, 25, 15, 4, 5),
  );
  assert.equal(
    gives("read_date", ["2026-12-25T15:04:05+02:00"]),
    at(2026, 12, 25, 13, 4, 5),
  );
  assert.equal(
    gives("read_date", ["2026-12-25T15:04:05-0530"]),
    at(2026, 12, 25, 20, 34, 5),
  );
  for (const words of [
    "tomorrow",
    "25 December 2026",
    "2026-02-30",
    "2026-12-25 25:00",
    "26-12-25",
    "",
  ])
    assert.equal(gives("read_date", [words]), null, words);
  assert.equal(gives("read_date", [null]), null);
});

test("format duration shows seconds as a timer does", () => {
  const shown = (...values: ScriptValue[]) => gives("format_duration", values);
  assert.equal(shown(125), "2:05");
  assert.equal(shown(5), "0:05");
  assert.equal(shown(3725), "1:02:05");
  assert.equal(shown(125.37, 1), "2:05.3");
  assert.equal(shown(125.37, 2), "2:05.37");
  assert.equal(shown(1.005, 3), "0:01.005");
  assert.equal(shown(125.37, 9), "2:05.370");
  // What doesn't show is dropped: a timer never says a minute too soon.
  assert.equal(shown(59.999), "0:59");
  assert.equal(shown(-5), "-0:05");
  assert.equal(shown(-0.4), "0:00");
  assert.equal(shown(null), "0:00");
  assert.equal(shown(360_000), "100:00:00");
});

test("a script keeps a timestamp, and reads the parts of a record", () => {
  assert.deepEqual(
    logs(`@party = make date 2026, 12, 25, 15, 4
@when = date parts @party
log "(@when.day)/(@when.month)/(@when.year) (@when.hour):(@when.minute)"
@shown = format date @party, "dddd D MMMM YYYY [at] HH:mm"
log "@shown"
@eve = add time @party, -1, "days"
@shown = format date @eve
log "@shown"
@days = time between @eve, @party, "days"
log "@days"
@again = read date "2026-12-25 15:04"
if @again == @party
  log "the same"
end
@took = @party - @eve
@shown = format duration @took
log "@shown"`),
    [
      "25/12/2026 15:4",
      "Friday 25 December 2026 at 15:04",
      "24 December 2026",
      "1",
      "the same",
      "24:00:00",
    ],
  );
});

test("the clock's own functions read with no problems, and can be compared", () => {
  assert.deepEqual(
    logs(`@start = the timestamp
@minute = the minute
if @start > 1700000000 and @minute >= 0
  log "after 2023"
end
@later = add time @start, 90, "seconds"
@took = @later - @start
log "@took"
if the timestamp >= @start
  log "going on"
end`),
    ["after 2023", "90", "going on"],
  );
});

test("their values can be given by name, and some left out", () => {
  assert.deepEqual(
    logs(`@new = make date @day = 1, @month = 1, @year = 2027
@shown = format date @pattern = "YYYY/M/D", @time = @new
log "@shown"
@next = add time @unit = "months", @time = @new, @amount = 1
@shown = format date @next
log "@shown"
@shown = format duration @time = 61, @decimals = 1
log "@shown"`),
    ["2027/1/1", "1 February 2027", "1:01.0"],
  );
});

test("one written wrong says how it is written", () => {
  for (const line of [
    "@x = date parts",
    "@x = make date 2026, 12",
    "@x = make date with 2026, 12, 25",
    '@x = add time @t, 3, "days", 4',
    "@x = time between @a, @b",
    "@x = format date",
    "@x = format duration with @t",
    "@x = read date",
  ])
    assert.deepEqual(wrong(line), ["error builtin.given on 2"], line);
  assert.deepEqual(wrong("@x = the minute 5"), [
    "error builtin.takes-nothing on 2",
  ]);
  // The ones they start like are still there.
  assert.deepEqual(
    logs(`@price = format 2.5, 2
@today = the date
@long = the number of letters in @today
if @long > 9
  log "@price"
end`),
    ["2.50"],
  );
});

test("a kid's own function can't have their names", () => {
  for (const name of [
    "to make date with @a",
    "to add time with @a",
    "time between",
    "to format date",
    "read date with @line",
    "format duration",
  ])
    assert.deepEqual(
      problems(`learn ${name}\nend`).slice(0, 1),
      ["error learn.name-is-builtin on 1"],
      name,
    );
  // One that starts like "the date" never could.
  assert.deepEqual(problems("learn date parts with @a\nend").slice(0, 1), [
    "error learn.name-builtin on 1",
  ]);
  // A longer name is the kid's own.
  assert.deepEqual(
    logs(
      'make date night\n@x = read date book with "x"\nlog "@x"',
      `learn to make date night
  log "candles"
end
learn to read date book with @page
  give back "page (@page)"
end
`,
    ),
    ["candles", "page x"],
  );
  assert.equal(scriptBuiltinNameClash("the minute hand"), "the minute");
  assert.equal(scriptBuiltinNameClash("timestamp it"), "the timestamp");
  assert.equal(scriptBuiltinNameClash("time is up"), undefined);
  assert.equal(scriptBuiltinNameClash("second wave"), undefined);
});

test("a number is kept up to 9 billion, and a timestamp to its thousandths", () => {
  assert.deepEqual(
    logs(`@big = 9000000000 + 5
@small = 0 - 9000000000 - 5
@fine = 3999999999 + 0.000001
@far = 8999999999 + 0.00001
@stamp = 1798211045.25 + 0.001
log "@big @small @fine @far @stamp"`),
    [
      "9000000000 -9000000000 3999999999.000001 8999999999.00001 1798211045.251",
    ],
  );
});

test("the formatter and the blocks leave them as written", () => {
  const source = starting(
    '  @party = make date 2026, 12, 25\n  @shown = format date @party, "D MMMM YYYY [at] HH:mm"\n  @left = time between (the timestamp), @party, "days"\n  log "@shown"',
  );
  assert.deepEqual(problems(source), []);
  assert.equal(formatScript(village, source, SPEC_OWNERS.person), source);
  const read = scriptToBlocks(village, source, SPEC_OWNERS.person);
  assert.equal(blocksToScript(read), source);
});
