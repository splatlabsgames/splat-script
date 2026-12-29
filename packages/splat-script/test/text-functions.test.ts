import assert from "node:assert/strict";
import test from "node:test";

import { formatScript, scriptToBlocks, blocksToScript } from "../src/index";
import { SPEC_IDS, SPEC_OWNERS } from "./fixtures/spec-game";
import { playVillage, village } from "./support/village-player";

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

test("split cuts words at a separator, and join puts a list together", () => {
  assert.deepEqual(
    logs(`@parts = split "red,green,,blue", ","
@count = the number of @parts
log "@count: (@parts.1)|(@parts.2)|(@parts.3)|(@parts.4)"
@letters = split "cat", ""
log "@letters"
@none = split nothing, ","
@count = the number of @none
log "@count"
@caps = split "aXbxc", "x"
log "@caps"
@line = join @parts, "-"
log "@line"
@tight = join @letters
log "@tight"
@one = join "alone", "-"
log "@one"`),
    [
      "4: red|green||blue",
      "c, a and t",
      "0",
      "a, b and c",
      "red-green--blue",
      "cat",
      "alone",
    ],
  );
});

test("words in quotes keep their end spaces in these functions", () => {
  assert.deepEqual(
    logs(`@parts = "a", "b", "c"
@line = join @parts, ", "
log "[@line]"
@words = split "take the lamp", " "
@count = the number of @words
log "@count"
@padded = pad left "7", 3, " "
@size = the number of letters in @padded
log "@size"
@kept = "  hi  "
@size = the number of letters in @kept
log "@size"
@size = the number of letters in "  hi  "
log "@size"
@trimmed = trim "  hi  "
@size = the number of letters in @trimmed
log "@size"
@has = contains "a b", " "
log "@has"`),
    ["[a, b, c]", "3", "3", "2", "2", "2", "yes"],
  );
});

test("slice and letter take a place from 1, or from the end", () => {
  assert.deepEqual(
    logs(`@word = "adventure"
@a = slice @word, 2, 4
@b = slice @word, 7
@c = slice @word, -3
@d = slice @word, -4, -2
@e = slice @word, 5, 2
@f = slice @word, 0, 99
log "[@a] [@b] [@c] [@d] [@e] [@f]"
@first = letter @word, 1
@last = letter @word, -1
@past = letter @word, 99
@gone = whether @past == nothing
log "@first @last @gone"
@months = "Jan", "Feb", "Mar", "Apr"
@some = slice @months, 2, 3
@count = the number of @some
log "@some: @count"
@end = slice @months, -1
log "@end"
@none = slice nothing, 1, 2
@gone = whether @none == nothing
log "@gone"`),
    [
      "[dve] [ure] [ure] [tur] [] [adventure]",
      "a e yes",
      "Feb and Mar: 2",
      "Apr",
      "yes",
    ],
  );
});

test("find gives a place, or 0", () => {
  assert.deepEqual(
    logs(`@a = find "Treasure", "S"
@b = find "Treasure", "x"
@c = find "Treasure", ""
@months = "Jan", "Feb", "Mar"
@d = find @months, "feb"
@e = find @months, "May"
log "@a @b @c @d @e"`),
    ["5 0 0 2 0"],
  );
});

test("trim, pad left, pad right and copies", () => {
  assert.deepEqual(
    logs(`@a = pad left 42, 6, "0"
@b = pad right "Ann", 6, "."
@c = pad left "toolong", 3
@d = pad left 7, 4, "ab"
log "[@a] [@b] [@c] [@d]"
@e = pad right "Ann", 6
@size = the number of letters in @e
log "@size"
@rule = copies "-=", 3
@none = copies "x", 0
log "[@rule] [@none]"
@lots = copies "abc", 5000
@size = the number of letters in @lots
log "@size"`),
    ["[000042] [Ann...] [toolong] [aba7]", "6", "[-=-=-=] []", "1000"],
  );
});

test("format writes a number with decimals and commas", () => {
  assert.deepEqual(
    logs(`@a = format 2.5, 2
@b = format 1234567.891, 2, yes
@c = format 1234567, 0, yes
@d = format 3.14159
@e = format 1.005, 2
@f = format -2.5, 0
@g = format @number = 9999.5, @commas = yes
@h = format -1234.5, 1, yes
log "@a | @b | @c | @d | @e | @f | @g | @h"`),
    [
      "2.50 | 1,234,567.89 | 1,234,567 | 3.14159 | 1.01 | -2 | 9,999.5 | -1,234.5",
    ],
  );
});

test("contains, starts with and ends with give yes or no", () => {
  assert.deepEqual(
    logs(`@answer = "Take the LAMP"
@a = contains @answer, "lamp"
@b = contains @answer, "sword"
@c = starts with @answer, "take"
@d = ends with @answer, "lamp"
@e = starts with @answer, "lamp"
@f = contains @answer, ""
log "@a @b @c @d @e @f"
@months = "Jan", "Feb"
@g = contains @months, "feb"
@h = contains @months, "e"
@prices.cake = 3
@i = contains @prices, "cake"
log "@g @h @i"`),
    ["yes no yes yes no no", "yes no yes"],
  );
});

test("values can be given by name, and the ones that may be left out", () => {
  assert.deepEqual(
    logs(`@parts = split @char = ",", @line = "a,b"
log "@parts"
@a = pad left @line = 5, @width = 3
log "[@a]"
@b = slice @line = "hello", @from = 2
log "@b"`),
    ["a and b", "[  5]", "ello"],
  );
  for (const line of [
    '@x = split "a,b"',
    '@x = split "a,b", ",", 3',
    '@x = split with "a,b", ","',
    "@x = trim",
    '@x = split @line = "a,b"',
    '@x = split @line = "a,b", @sep = ","',
    '@x = split @line = "a,b", @line = ","',
    '@x = split "a,b" and ","',
  ])
    assert.deepEqual(wrong(line), ["error builtin.given on 2"], line);
});

test("a function is a check on its own", () => {
  assert.deepEqual(
    logs(
      `@answer = "go north"
if contains @answer, "north"
  log "has north"
end
if not contains @answer, "south"
  log "no south"
end
if starts with @answer, "go" and ends with @answer, "north"
  log "both"
end
if contains @answer, "up" or (starts with @answer, "go")
  log "either"
end
if is big with 2
  log "big"
else if is big with 9
  log "bigger"
end
if double with 2
  log "never"
end
if (contains @answer, "go") == yes and @answer != nothing
  log "compared"
end
@found = whether contains @answer, "go"
log "@found"
@n = 0
repeat until is big with @n
  @n = @n + 1
end
log "@n"`,
      `learn is big with @n
  @big = whether @n > 3
  give back @big
end
learn double with @n
  give back @n * 2
end
`,
    ),
    [
      "has north",
      "no south",
      "both",
      "either",
      "bigger",
      "compared",
      "yes",
      "4",
    ],
  );
  // A "when" line is checked many times a second, so it takes no function.
  assert.equal(
    problems(`when contains @answer, "go"\n  log "x"\nend`)[0],
    "error phrase.unknown-word on 1",
  );
  assert.equal(
    wrong('if contains with @answer, "go"\nend')[0],
    "error builtin.given on 2",
  );
});

test("a kid's own function keeps a longer name, and can't have the same one", () => {
  assert.deepEqual(
    logs(
      `@a = find the key with "red"
@b = find "red key", "k"
split up
log "@a @b"`,
      `learn to find the key with @color
  give back "the (@color) key"
end
learn to split up
  log "split"
end
`,
    ),
    ["split", "the red key 5"],
  );
  for (const name of [
    "find with @a, @b",
    "to trim with @a",
    "copies",
    "pad left with @a",
    "starts with @a, @b",
    "ends with @a",
  ])
    assert.deepEqual(
      problems(`learn ${name}\nend`).slice(0, 1),
      ["error learn.name-is-builtin on 1"],
      name,
    );
  // Without values, "starts" is no "starts with …".
  assert.deepEqual(problems('learn to starts\n  log "x"\nend'), []);
});

test("the checker says when a check can never be true", () => {
  assert.deepEqual(
    wrong('@answer = "take lamp"\nif find @answer, "lamp"\n  log "x"\nend'),
    ["warning type.check-not-yes-no on 3"],
  );
  assert.deepEqual(
    wrong(
      '@answer = "take lamp"\nif (find @answer, "lamp") > 0\n  log "x"\nend',
    ),
    [],
  );
  assert.deepEqual(
    wrong('@answer = "take lamp"\nif "lamp" is in @answer\n  log "x"\nend'),
    ["warning type.in-words on 3"],
  );
});

test("the formatter and the blocks leave a value's end spaces as written", () => {
  const source = starting(
    '  @parts = split "a b", " "\n  @line = join @parts, ", "\n  log "@line"',
  );
  assert.equal(formatScript(village, source, SPEC_OWNERS.person), source);
  const read = scriptToBlocks(village, source, SPEC_OWNERS.person);
  assert.equal(blocksToScript(read), source);
});

test('"and" between a function\'s values in a check is named', () => {
  const sum = "learn sum with @a, @b\n  give back @a + @b\nend\n";
  assert.equal(
    problems(
      `${sum}when I start\n  if sum with 1 and 2 == 3\n    log "x"\n  end\nend`,
    )[0],
    "error call.values-commas on 5",
  );
  assert.deepEqual(
    problems(
      `${sum}when I start\n  if sum with 1, 2 == 3 and sum with 2, 2 == 4\n    log "x"\n  end\nend`,
    ),
    [],
  );
});
