/**
 * Splat Script's built-in functions: words that make a value, like `the date` or `the bigger of @a, @b`. They
 * go wherever a kid's own function can, the parser takes them out of the
 * line as it does those (a call run before the line, its answer left in
 * its place), and the runner works them out at once: they have no steps.
 */
import {
  scriptAddTime,
  scriptClockAt,
  scriptDateParts,
  scriptDateWords,
  scriptFormatDate,
  scriptFormatDuration,
  scriptMakeDate,
  scriptReadDate,
  scriptTimeBetween,
  scriptTimestamp,
} from "./dates";
import type { ScriptFileAs } from "./files";
import { isScriptMath } from "./math";
import { scriptOwnWords, type ScriptSay } from "./messages";
import {
  SCRIPT_VALUE_WORDS,
  SKIPPED_WORDS,
  type PhraseToken,
  type ScriptValueArg,
} from "./phrases";
import type { ScriptProblemData } from "./problems";
import { callValues } from "./read/statement-helpers";
import { SCRIPT_RECORD_DEPTH, scriptDepth } from "./records";
import type { ScriptType } from "./types";
import {
  isNothing,
  isScriptList,
  isScriptPointer,
  isScriptRecord,
  NOTHING,
  SCRIPT_LIST_MOST,
  scriptListIndex,
  scriptNameIndex,
  scriptNumber,
  scriptValueText,
  type ScriptListItem,
  type ScriptRecordValue,
  type ScriptValue,
} from "./values";
import { SCRIPT_VALUE_MAX_LETTERS } from "./words";

export { isScriptTimeZone } from "./dates";

export type ScriptBuiltinId =
  | "date"
  | "day"
  | "month"
  | "year"
  | "day_of_week"
  | "hour"
  | "minute"
  | "timestamp"
  | "random_one"
  | "replace"
  | "letters"
  | "words_in"
  | "names_in"
  | "values_in"
  | "bigger"
  | "smaller"
  | "remainder"
  | "item"
  | "count"
  // Given their values as a kid's own function is: `split @line, ","`.
  | "split"
  | "join"
  | "slice"
  | "letter"
  | "find"
  | "trim"
  | "pad_left"
  | "pad_right"
  | "format"
  | "copies"
  | "contains"
  | "starts_with"
  | "ends_with"
  | "date_parts"
  | "make_date"
  | "add_time"
  | "time_between"
  | "format_date"
  | "read_date"
  | "format_duration"
  // In a game with files on (SCRIPT_FILE_BUILTINS).
  | "json_of"
  | "text_of"
  | "lines_of"
  // Filters: after "then", they change the value before them.
  | "upper_case"
  | "lower_case"
  | "capitalize"
  | "reverse"
  | "rounded"
  | "rounded_up"
  | "rounded_down"
  // Not a word kids write: a value in brackets in quoted words, "(@x + 1)",
  // run before the line as code there is.
  | "value"
  // Not a word kids write either: a list written out, `@x is "a", "b"`.
  | "list"
  // A list written in square brackets, `["a", "b"]`: each value as it is.
  | "written_list"
  // A record written in two braces, `{{ name: "Alice" }}`: a name and its
  // value, in turn.
  | "written_record";

/**
 * What comes after a built-in's words: nothing; one value; two or more (or
 * one or more); `… with … in …`; a sum divided, `@count / 3`; a position
 * "of" a list, `2 of @months`; one @variable, `@months`; or its values as
 * a kid's own function gets them, with commas, by place or by name
 * (`split @line, ","`, `split @line = "a,b", @char = ","`).
 */
type BuiltinValues =
  | "none"
  | "one"
  | "list"
  | "two_or_more"
  | "replace"
  | "divide"
  | "of_list"
  | "one_variable"
  | "given";

/** A value a "given" built-in takes: its name, without the "@". */
export type ScriptBuiltinParam = {
  name: string;
  /** May be left out. The ones that may come last. */
  optional?: true;
};

/** One built-in function: its words, what follows them, and its help. */
export type ScriptBuiltinWord = {
  id: ScriptBuiltinId;
  /** Its words, in small letters. */
  words: readonly string[];
  values: BuiltinValues;
  /** The values a "given" built-in takes, in order. */
  params?: readonly ScriptBuiltinParam[];
  /** What it gives back, when that's always the same. */
  type?: ScriptType;
  example: string;
  help: string;
};

/** What the built-ins that look for some words in others take. */
const LINE_AND_CHAR: readonly ScriptBuiltinParam[] = [
  { name: "line" },
  { name: "char" },
];

/** What "pad left" and "pad right" take: the fill may be left out. */
const PAD_VALUES: readonly ScriptBuiltinParam[] = [
  { name: "line" },
  { name: "width" },
  { name: "char", optional: true },
];

/** Every built-in function. One with more words is tried before one it starts like (LONGEST_FIRST). */
export const SCRIPT_BUILTINS: readonly ScriptBuiltinWord[] = [
  {
    id: "day_of_week",
    words: ["the", "day", "of", "the", "week"],
    values: "none",
    type: "number",
    example: "@day = the day of the week",
    help: "Today's day of the week, as a number: 1 is Monday and 7 is Sunday.",
  },
  {
    id: "date",
    words: ["the", "date"],
    values: "none",
    type: "words",
    example: "@today = the date",
    help: "Today's date, in words, like “16 November 2026”.",
  },
  {
    id: "day",
    words: ["the", "day"],
    values: "none",
    type: "number",
    example: "@day = the day",
    help: "Today's day of the month, from 1 to 31.",
  },
  {
    id: "month",
    words: ["the", "month"],
    values: "none",
    type: "number",
    example: "@month = the month",
    help: "This month, as a number: 1 is January and 12 is December.",
  },
  {
    id: "year",
    words: ["the", "year"],
    values: "none",
    type: "number",
    example: "@year = the year",
    help: "This year, like 2026.",
  },
  {
    id: "hour",
    words: ["the", "hour"],
    values: "none",
    type: "number",
    example: "@hour = the hour",
    help: "The hour of the day, from 0 (midnight) to 23 (11 at night).",
  },
  {
    id: "minute",
    words: ["the", "minute"],
    values: "none",
    type: "number",
    example: "@minute = the minute",
    help: "The minute of the hour, from 0 to 59.",
  },
  {
    id: "timestamp",
    words: ["the", "timestamp"],
    values: "none",
    type: "number",
    example: "@start = the timestamp",
    help: "Right now, as a number: the seconds since the start of 1970, with thousandths. Take one from a later one to get how long something took.",
  },
  {
    id: "random_one",
    words: ["a", "random", "one", "of"],
    values: "list",
    example: '@word = a random one of "foo", "bar", "baz"',
    help: "Pick one of the values at random, one of a list, like @jokes, or one of a family, like {Ghosts}. Every player in an online game gets the same one.",
  },
  {
    id: "item",
    words: ["item"],
    values: "of_list",
    example: "@month = item 2 of @months",
    help: "The value at a place in a list: item 1 is the first. Past the end of the list, it's nothing.",
  },
  {
    id: "replace",
    words: ["replace"],
    values: "replace",
    type: "words",
    example: '@x = replace "hello" with "goodbye" in "Hello everyone"',
    help: "Swap every “hello” in the last words for “goodbye”. Capitals don't matter when it looks.",
  },
  {
    id: "letters",
    words: ["the", "number", "of", "letters", "in"],
    values: "one",
    type: "number",
    example: '@length = the number of letters in "Hello"',
    help: "How many letters some words have, spaces too.",
  },
  {
    id: "words_in",
    words: ["the", "words", "in"],
    values: "one",
    type: { list: "words" },
    example: '@parts = the words in "take lamp"',
    help: "A list of the words in some text, split at the spaces: “take” and “lamp”.",
  },
  {
    // Only a @variable follows, so a game's own "the names in {Robots}" and
    // a kid's "names in with @ways" stay theirs.
    id: "names_in",
    words: ["the", "names", "in"],
    values: "one_variable",
    type: { list: "words" },
    example: "@who = the names in @people",
    help: "A list of the names a record has, in its order.",
  },
  {
    id: "values_in",
    words: ["the", "values", "in"],
    values: "one_variable",
    example: "@prices = the values in @shop",
    help: "A list of the values a record holds, in its order, without their names.",
  },
  {
    // After "the number of letters in", which starts the same way. Only a
    // @variable follows: a game's own "the number of {Robots}" and "the
    // number of "Small box" on my shelf" are other words (see
    // scriptBuiltinNamed).
    id: "count",
    words: ["the", "number", "of"],
    values: "one_variable",
    type: "number",
    example: "@size = the number of @months",
    help: "How many values a list has. Nothing has 0.",
  },
  {
    id: "bigger",
    words: ["the", "bigger", "of"],
    values: "two_or_more",
    type: "number",
    example: "@best = the bigger of @score, @best",
    help: "The biggest of two or more numbers.",
  },
  {
    id: "smaller",
    words: ["the", "smaller", "of"],
    values: "two_or_more",
    type: "number",
    example: "@least = the smaller of @a, @b",
    help: "The smallest of two or more numbers.",
  },
  {
    id: "remainder",
    words: ["the", "remainder", "of"],
    values: "divide",
    type: "number",
    example: "@left = the remainder of @count / 3",
    help: "What's left over when one number is divided by another: the remainder of 7 / 3 is 1.",
  },
  {
    id: "split",
    words: ["split"],
    values: "given",
    params: LINE_AND_CHAR,
    type: { list: "words" },
    example: '@parts = split @line, ","',
    help: "A list of the pieces of some words, cut at every “,”. Capitals don't matter when it looks. With “” to cut at, each letter is a piece.",
  },
  {
    id: "join",
    words: ["join"],
    values: "given",
    params: [{ name: "list" }, { name: "char", optional: true }],
    type: "words",
    example: '@line = join @parts, ", "',
    help: "The values of a list as words, with “, ” between them. Without it, nothing is between them.",
  },
  {
    id: "slice",
    words: ["slice"],
    values: "given",
    params: [
      { name: "line" },
      { name: "from" },
      { name: "to", optional: true },
    ],
    example: "@part = slice @word, 2, 4",
    help: "Letters 2 to 4 of some words, or values 2 to 4 of a list. Without the last number, it goes on to the end. -1 is the last one.",
  },
  {
    id: "letter",
    words: ["letter"],
    values: "given",
    params: [{ name: "line" }, { name: "place" }],
    type: "words",
    example: "@first = letter @word, 1",
    help: "The letter at a place in some words: 1 is the first, and -1 the last. Past the end, it's nothing.",
  },
  {
    id: "find",
    words: ["find"],
    values: "given",
    params: LINE_AND_CHAR,
    type: "number",
    example: '@place = find @word, "x"',
    help: "The place where “x” starts in some words, or the place of a value in a list: 1 is the first. When it isn't there, 0. Capitals don't matter.",
  },
  {
    id: "trim",
    words: ["trim"],
    values: "given",
    params: [{ name: "line" }],
    type: "words",
    example: "@name = trim @line",
    help: "Some words without the spaces at their start and end.",
  },
  {
    id: "pad_left",
    words: ["pad", "left"],
    values: "given",
    params: PAD_VALUES,
    type: "words",
    example: '@shown = pad left @score, 6, "0"',
    help: "Some words made 6 letters long, with “0” put in front as often as it takes: “000042”. Without it, spaces are put there.",
  },
  {
    id: "pad_right",
    words: ["pad", "right"],
    values: "given",
    params: PAD_VALUES,
    type: "words",
    example: "@shown = pad right @name, 12",
    help: "Some words made 12 letters long, with spaces put after them. Another letter can be given to put there.",
  },
  {
    id: "format",
    words: ["format"],
    values: "given",
    params: [
      { name: "number" },
      { name: "decimals", optional: true },
      { name: "commas", optional: true },
    ],
    type: "words",
    example: "@shown = format @price, 2",
    help: "A number as words, with 2 digits after its point: “2.50”. With yes after that, a comma goes between its thousands: “1,234,567”.",
  },
  {
    id: "copies",
    words: ["copies"],
    values: "given",
    params: [{ name: "line" }, { name: "times" }],
    type: "words",
    example: '@rule = copies "-", 20',
    help: "Some words, written 20 times in a row.",
  },
  {
    id: "contains",
    words: ["contains"],
    values: "given",
    params: LINE_AND_CHAR,
    type: "yes_no",
    example: '@found = contains @answer, "lamp"',
    help: "Whether “lamp” is somewhere in some words, or is one of a list's values. Capitals don't matter.",
  },
  {
    id: "starts_with",
    words: ["starts", "with"],
    values: "given",
    params: LINE_AND_CHAR,
    type: "yes_no",
    example: '@going = starts with @answer, "go"',
    help: "Whether some words begin with “go”. Capitals don't matter.",
  },
  {
    id: "ends_with",
    words: ["ends", "with"],
    values: "given",
    params: LINE_AND_CHAR,
    type: "yes_no",
    example: '@asked = ends with @answer, "?"',
    help: "Whether some words end with “?”. Capitals don't matter.",
  },
  {
    id: "date_parts",
    words: ["date", "parts"],
    values: "given",
    params: [{ name: "time" }],
    type: "record",
    example: "@now = date parts @time",
    help: "A timestamp as a record of what a clock shows then: its year, month, day, weekday (1 is Monday), hour, minute and second.",
  },
  {
    id: "make_date",
    words: ["make", "date"],
    values: "given",
    params: [
      { name: "year" },
      { name: "month" },
      { name: "day" },
      { name: "hour", optional: true },
      { name: "minute", optional: true },
      { name: "second", optional: true },
    ],
    type: "number",
    example: "@party = make date 2026, 12, 25",
    help: "The timestamp of a date, at midnight or at the hour, minute and second after it. A date there isn't, like 30 February, is nothing.",
  },
  {
    id: "add_time",
    words: ["add", "time"],
    values: "given",
    params: [{ name: "time" }, { name: "amount" }, { name: "unit" }],
    type: "number",
    example: '@later = add time @time, 3, "days"',
    help: "A timestamp 3 days later. A number below 0 goes back. The unit is seconds, minutes, hours, days, weeks, months or years.",
  },
  {
    id: "time_between",
    words: ["time", "between"],
    values: "given",
    params: [{ name: "from" }, { name: "to" }, { name: "unit" }],
    type: "number",
    example: '@left = time between @time, @party, "days"',
    help: "How many whole days there are from one timestamp to another: below 0 when the second is the earlier one. The unit is seconds, minutes, hours, days, weeks, months or years.",
  },
  {
    id: "format_date",
    words: ["format", "date"],
    values: "given",
    params: [{ name: "time" }, { name: "pattern", optional: true }],
    type: "words",
    example: '@shown = format date @time, "D MMMM YYYY"',
    help: "A timestamp as words, by a pattern: “25 December 2026”. YYYY is the year, MM the month, DD the day, HH the hour, mm the minute and ss the second. Words in [square brackets] stay as they are.",
  },
  {
    id: "read_date",
    words: ["read", "date"],
    values: "given",
    params: [{ name: "line" }],
    type: "number",
    example: '@party = read date "2026-12-25"',
    help: "The timestamp of a date written as “2026-12-25” or “2026-12-25 15:04:05”. Words that aren't a date are nothing.",
  },
  {
    id: "format_duration",
    words: ["format", "duration"],
    values: "given",
    params: [{ name: "time" }, { name: "decimals", optional: true }],
    type: "words",
    example: "@shown = format duration @took",
    help: "Seconds as a timer shows them: 125 is “2:05”, and 3725 is “1:02:05”. With 1 after it, tenths show too: “2:05.3”.",
  },
];

/**
 * The built-in functions that read a file, in a game that has the "files"
 * feature on. They take time: the line waits for the game to have read it.
 */
export const SCRIPT_FILE_BUILTINS: readonly ScriptBuiltinWord[] = [
  {
    id: "json_of",
    words: ["the", "json", "of"],
    values: "one",
    type: "mixed",
    example: '@dialog = the json of "dialog.json"',
    help: "What a JSON file holds: a record, a list or one value. No such file is nothing.",
  },
  {
    id: "text_of",
    words: ["the", "text", "of"],
    values: "one",
    type: "words",
    example: '@story = the text of "story.txt"',
    help: "All of a text file, as words. No such file is nothing.",
  },
  {
    id: "lines_of",
    words: ["the", "lines", "of"],
    values: "one",
    type: { list: "words" },
    example: '@riddles = the lines of "riddles.txt"',
    help: "A list with each line of a text file. No such file is nothing.",
  },
];

/** What a built-in reads a file as, if it is one that does. */
export function scriptBuiltinFile(
  id: ScriptBuiltinId,
): ScriptFileAs | undefined {
  if (id === "json_of") return "json";
  if (id === "text_of") return "text";
  return id === "lines_of" ? "lines" : undefined;
}

/**
 * The built-in filters: after "then", each changes the value before it,
 * `@x is "hello" then reverse then upper case`. Their words are the whole
 * part between two "then"s.
 */
export const SCRIPT_FILTERS: readonly ScriptBuiltinWord[] = [
  {
    id: "upper_case",
    words: ["upper", "case"],
    values: "one",
    type: "words",
    example: '@x = "hello" then upper case',
    help: "Every letter a capital: “HELLO”.",
  },
  {
    id: "lower_case",
    words: ["lower", "case"],
    values: "one",
    type: "words",
    example: '@x = "HELLO" then lower case',
    help: "Every letter small: “hello”.",
  },
  {
    id: "capitalize",
    words: ["capitalize"],
    values: "one",
    type: "words",
    example: '@x = "hELLO world" then capitalize',
    help: "A capital at the start of each word, and the rest small: “Hello World”.",
  },
  {
    id: "reverse",
    words: ["reverse"],
    values: "one",
    type: "words",
    example: '@x = "hello" then reverse',
    help: "The letters back to front: “olleh”.",
  },
  {
    id: "rounded",
    words: ["rounded"],
    values: "one",
    type: "number",
    example: "@x = 7 / 2 then rounded",
    help: "The nearest whole number: 3.5 is 4, and 3.4 is 3.",
  },
  {
    id: "rounded_up",
    words: ["rounded", "up"],
    values: "one",
    type: "number",
    example: "@x = 7 / 2 then rounded up",
    help: "The whole number at or above it: 3.1 is 4.",
  },
  {
    id: "rounded_down",
    words: ["rounded", "down"],
    values: "one",
    type: "number",
    example: "@x = 7 / 2 then rounded down",
    help: "The whole number at or below it: 3.9 is 3.",
  },
];

const EVERY = [...SCRIPT_BUILTINS, ...SCRIPT_FILE_BUILTINS, ...SCRIPT_FILTERS];

const BY_ID = new Map(EVERY.map((word) => [word.id, word]));

/** The built-in filter the words between two "then"s are, if one. */
export function scriptFilterNamed(
  tokens: readonly PhraseToken[],
): ScriptBuiltinId | undefined {
  return SCRIPT_FILTERS.find(
    (word) =>
      word.words.length === tokens.length &&
      word.words.every((part, index) => isWord(tokens[index], part)),
  )?.id;
}

/** Whether some words ("upper case") are a built-in filter's. */
export function scriptFilterWords(words: string): boolean {
  const written = words.trim().toLowerCase().split(/\s+/).join(" ");
  return SCRIPT_FILTERS.some((word) => word.words.join(" ") === written);
}

/** Each built-in filter's words, for messages: "upper case, reverse, …". */
export function scriptFilterNames(): string {
  return SCRIPT_FILTERS.map((word) => word.words.join(" ")).join(", ");
}

/**
 * A built-in's words as a line's tokens have them: "the", "a" and "an" are
 * left out of those (SKIPPED_WORDS), so "the date" is read as "date".
 */
const MATCHED = new Map(
  EVERY.map((word) => [
    word.id,
    word.words.filter((part) => !SKIPPED_WORDS.has(part)),
  ]),
);

function matched(word: ScriptBuiltinWord): readonly string[] {
  return MATCHED.get(word.id)!;
}

/**
 * The built-ins a line can start with, one with more words before one it
 * starts like: "format date" before "format", "date parts" before "date".
 */
const LONGEST_FIRST = [...SCRIPT_BUILTINS].sort(
  (a, b) => matched(b).length - matched(a).length,
);

/** A built-in's call name: a kid's own function can never have it. */
export function scriptBuiltinName(id: ScriptBuiltinId): string {
  return `#${id}`;
}

/** The built-in a call name is, if it is one. */
export function scriptBuiltinOf(name: string): ScriptBuiltinId | undefined {
  if (!name.startsWith("#")) return undefined;
  const id = name.slice(1) as ScriptBuiltinId;
  return id === "value" ||
    id === "list" ||
    id === "written_list" ||
    id === "written_record" ||
    BY_ID.has(id)
    ? id
    : undefined;
}

/**
 * What a built-in's values should be: numbers ("rounded", "the bigger
 * of"), or words (a number counts as its digits) for the text ones. A
 * thing or a list is neither.
 */
export function scriptBuiltinWants(
  id: ScriptBuiltinId,
): "number" | "words" | undefined {
  switch (id) {
    case "rounded":
    case "rounded_up":
    case "rounded_down":
    case "bigger":
    case "smaller":
    case "remainder":
      return "number";
    case "upper_case":
    case "lower_case":
    case "capitalize":
    case "reverse":
    case "replace":
    case "letters":
    case "words_in":
    case "split":
    case "letter":
    case "trim":
    case "pad_left":
    case "pad_right":
    case "copies":
    case "starts_with":
    case "ends_with":
      return "words";
    default:
      return undefined;
  }
}

/** A built-in's words, as kids write them: "the bigger of", "upper case". */
export function scriptBuiltinWritten(id: ScriptBuiltinId): string {
  return BY_ID.get(id)?.words.join(" ") ?? id;
}

/** What a built-in always gives back, when that's known. */
export function scriptBuiltinType(name: string): ScriptType | undefined {
  const id = scriptBuiltinOf(name);
  return id === undefined ? undefined : BY_ID.get(id)?.type;
}

/**
 * The built-in a kid's own function's name starts with ("replace", "the day
 * off"): its words would be read as the built-in's.
 */
export function scriptBuiltinNameClash(
  name: string,
  /** In a game with the "files" feature on. */
  files = false,
): string | undefined {
  const words = name
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((part) => !SKIPPED_WORDS.has(part));
  return [...SCRIPT_BUILTINS, ...(files ? SCRIPT_FILE_BUILTINS : [])]
    .find(
      (word) =>
        // One given its values with commas is told from a kid's own by
        // what follows its words, so only its whole name is taken.
        word.values !== "given" &&
        matched(word).every((part, index) => part === words[index]),
    )
    ?.words.join(" ");
}

/**
 * The built-in given its values with commas (`find @word, "x"`) that a
 * kid's own function has the whole name of. `takesValues` when the kid's
 * takes some: "starts with @a, @b" would then be read as the built-in's.
 */
export function scriptBuiltinSameName(
  name: string,
  takesValues = false,
): string | undefined {
  const written = name
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((part) => !SKIPPED_WORDS.has(part))
    .join(" ");
  return SCRIPT_BUILTINS.find(
    (word) =>
      word.values === "given" &&
      (word.words.join(" ") === written ||
        (takesValues && word.words.join(" ") === `${written} with`)),
  )?.words.join(" ");
}

function isWord(token: PhraseToken | undefined, value: string) {
  return token?.type === "word" && token.value === value;
}

/** The built-in whose words `tokens` start with. */
export function scriptBuiltinNamed(
  tokens: readonly PhraseToken[],
  /** In a game with the "files" feature on. */
  files = false,
): ScriptBuiltinWord | undefined {
  const file = files
    ? SCRIPT_FILE_BUILTINS.find((word) =>
        matched(word).every((part, index) => isWord(tokens[index], part)),
      )
    : undefined;
  if (file) return file;
  return LONGEST_FIRST.find(
    (word) =>
      matched(word).every((part, index) => isWord(tokens[index], part)) &&
      // "the number of @months": only a @variable. A game's own "the
      // number of {Robots}" and "the number of "Small box" on my shelf"
      // are other words.
      (word.values !== "one_variable" ||
        tokens[matched(word).length]?.type === "variable") &&
      // "find @word, "x"": a value comes next. "find the key with @x" is
      // a kid's own function.
      (word.values !== "given" || startsValue(tokens[matched(word).length])),
  );
}

/** Whether a token can be a value, or a function in brackets that gives one. */
function startsValue(token: PhraseToken | undefined): boolean {
  return token?.type === "group" || tokenValue(token) !== undefined;
}

/**
 * The built-in given its values with commas whose words `tokens` start
 * with, when no value comes next: its name alone, or with "with" after it
 * as a kid's own function has. For saying how it is written.
 */
export function scriptBuiltinMiswritten(
  tokens: readonly PhraseToken[],
): { code: string; data: ScriptProblemData } | undefined {
  const word = LONGEST_FIRST.find(
    (each) =>
      each.values === "given" &&
      matched(each).every((part, index) => isWord(tokens[index], part)),
  );
  if (!word) return undefined;
  const next = tokens[matched(word).length];
  return next === undefined || isWord(next, "with")
    ? { code: "builtin.given", data: givenData(word) }
    : undefined;
}

/** A "given" built-in's name, its values and its example, for a message. */
function givenData(word: ScriptBuiltinWord): ScriptProblemData {
  const params = word.params ?? [];
  const needed = params.filter((param) => !param.optional);
  const names = (some: readonly ScriptBuiltinParam[]) =>
    some.map((param) => `@${param.name}`);
  const listed = (some: readonly string[]) =>
    some.length > 1
      ? `${some.slice(0, -1).join(", ")} and ${some.at(-1)}`
      : (some[0] ?? "");
  const optional = names(params.filter((param) => param.optional));
  return {
    name: word.words.join(" "),
    values:
      listed(names(needed)) +
      (optional.length ? `, and ${listed(optional)} if you like` : ""),
    example: word.example.replace(/^@\w+ = /, ""),
  };
}

/** One value: undefined when the token can't be one. */
function tokenValue(
  token: PhraseToken | undefined,
): ScriptValueArg | undefined {
  if (!token) return undefined;
  if (token.type === "number" && !token.percent) return token.value;
  if (token.type === "text") return token.value;
  if (token.type === "variable") return { variable: token.value };
  if (token.type === "math") return token.value;
  if (token.type === "result") return { result: token.value };
  if (token.type === "id") return { id: token.value };
  if (token.type === "word" && SCRIPT_VALUE_WORDS.has(token.value))
    return SCRIPT_VALUE_WORDS.get(token.value)!;
  return undefined;
}

/**
 * `tokens` as a built-in function: its id and values; a message when it is
 * one written wrong; undefined when it's none.
 */
export function readScriptBuiltin(
  tokens: readonly PhraseToken[],
  say: ScriptSay = scriptOwnWords,
  /** In a game with the "files" feature on. */
  files = false,
):
  | { id: ScriptBuiltinId; values: ScriptValueArg[] }
  | { error: string; code: string; data: ScriptProblemData }
  | undefined {
  const word = scriptBuiltinNamed(tokens, files);
  if (!word) return undefined;
  const rest = tokens.slice(matched(word).length);
  const data = {
    name: word.words.join(" "),
    example: word.example.replace(/^@\w+ is /, ""),
  };
  const wrong = (code: string) => ({ error: say(code, data), code, data });
  const values = (from: readonly PhraseToken[]) => {
    const read: ScriptValueArg[] = [];
    for (const token of from) {
      const value = tokenValue(token);
      if (value === undefined) return undefined;
      read.push(value);
    }
    return read;
  };
  const andOr = rest.some(
    (token) => isWord(token, "and") || isWord(token, "or"),
  );
  /**
   * Values parted by commas, with "and" allowed before the last one
   * ("3, 9 and 4"), as kids write a list.
   */
  const listed = (from: readonly PhraseToken[]) => {
    if (from.length === 0 || from.length % 2 === 0) return undefined;
    if (from.some((token, index) => index % 2 === 1 && !isWord(token, ",")))
      return undefined;
    return values(from.filter((_, index) => index % 2 === 0));
  };
  switch (word.values) {
    case "none": {
      if (rest.length === 0) return { id: word.id, values: [] };
      // "date parts" with no value after it starts like "the date".
      const given = scriptBuiltinMiswritten(tokens);
      return given
        ? { error: say(given.code, given.data), ...given }
        : wrong("builtin.takes-nothing");
    }
    case "one": {
      const read = values(rest);
      return read?.length === 1
        ? { id: word.id, values: read }
        : wrong("builtin.needs-one");
    }
    case "list":
    case "two_or_more": {
      const read = listed(rest);
      const least = word.values === "list" ? 1 : 2;
      if (read && read.length >= least) return { id: word.id, values: read };
      return wrong(
        andOr
          ? "builtin.list-and-or"
          : least === 1
            ? "builtin.needs-values"
            : "builtin.needs-two",
      );
    }
    case "of_list": {
      // "item 2 of @months": a position, "of", and the list.
      const read =
        rest.length === 3 && isWord(rest[1], "of")
          ? values([rest[0], rest[2]])
          : undefined;
      return read ? { id: word.id, values: read } : wrong("builtin.of-list");
    }
    case "one_variable": {
      const read = rest.length === 1 ? values(rest) : undefined;
      return read
        ? { id: word.id, values: read }
        : wrong("builtin.one-variable");
    }
    case "replace": {
      const read =
        rest.length === 5 && isWord(rest[1], "with") && isWord(rest[3], "in")
          ? values([rest[0], rest[2], rest[4]])
          : undefined;
      return read ? { id: word.id, values: read } : wrong("builtin.replace");
    }
    case "given": {
      const params = word.params ?? [];
      const least = params.filter((param) => !param.optional).length;
      const given = () => ({
        error: say("builtin.given", givenData(word)),
        code: "builtin.given",
        data: givenData(word),
      });
      // Words in quotes get back the spaces at their ends: `", "`.
      const read = callValues(
        rest.map((token) =>
          token.type === "text" && token.spaces
            ? {
                ...token,
                value: token.spaces.before + token.value + token.spaces.after,
              }
            : token,
        ),
      );
      if (!read) return given();
      if (!read.names)
        return read.values.length >= least &&
          read.values.length <= params.length
          ? {
              id: word.id,
              values: params.map((_, index) => read.values[index] ?? NOTHING),
            }
          : given();
      // By name, in any order: one that may be left out is nothing.
      const names = read.names;
      const known = names.every(
        (name, index) =>
          params.some((param) => param.name === name) &&
          names.indexOf(name) === index,
      );
      const all = params.every(
        (param) => param.optional || names.includes(param.name),
      );
      return known && all
        ? {
            id: word.id,
            values: params.map(
              (param) => read.values[names.indexOf(param.name)] ?? NOTHING,
            ),
          }
        : given();
    }
    case "divide": {
      const sum =
        rest.length === 1 && rest[0].type === "math"
          ? rest[0].value
          : undefined;
      return sum && isScriptMath(sum) && sum.math === "/"
        ? {
            id: word.id,
            values: [sum.left as ScriptValueArg, sum.right as ScriptValueArg],
          }
        : wrong("builtin.divide");
    }
  }
}

/** Words with every `find` in them (capitals or not) swapped for `put`. */
function replaced(text: string, find: string, put: string): string {
  if (!find) return text;
  const pattern = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  return text.replace(pattern, () => put);
}

/**
 * What a built-in gives back, from its values as they are now. `now` is
 * the clock's time; `roll` a chance from 0 up to 1 (for a random pick);
 * `timeZone` where the date and hour are read ("Europe/London": a room's
 * host's, so every player gets the same date), the clock's own when
 * absent.
 */
export function scriptBuiltinValue(
  id: ScriptBuiltinId,
  values: readonly ScriptValue[],
  now: Date,
  roll: number,
  timeZone?: string,
): ScriptValue {
  switch (id) {
    case "date":
      return scriptDateWords(scriptClockAt(now, timeZone));
    case "day":
      return scriptClockAt(now, timeZone).day;
    case "month":
      return scriptClockAt(now, timeZone).month;
    case "year":
      return scriptClockAt(now, timeZone).year;
    case "day_of_week":
      return scriptClockAt(now, timeZone).weekday;
    case "hour":
      return scriptClockAt(now, timeZone).hour;
    case "minute":
      return scriptClockAt(now, timeZone).minute;
    case "timestamp":
      return scriptTimestamp(now);
    case "random_one": {
      // A family is a list: one of its members.
      const choices = values.flatMap((value): ScriptValue[] =>
        isScriptList(value)
          ? [...value]
          : isScriptRecord(value)
            ? value.record.map(([, one]) => one)
            : [value],
      );
      if (!choices.length) return NOTHING;
      return choices[
        Math.min(choices.length - 1, Math.floor(roll * choices.length))
      ];
    }
    case "replace": {
      const [find, put, text] = values.map((value) =>
        isNothing(value) ? "" : scriptValueText(value),
      );
      return replaced(text ?? "", find ?? "", put ?? "");
    }
    case "letters":
      return isNothing(values[0] ?? NOTHING)
        ? 0
        : Array.from(scriptValueText(values[0])).length;
    case "words_in":
      // Nothing has no words. Commas and full stops stay on theirs.
      return isNothing(values[0] ?? NOTHING)
        ? []
        : scriptValueText(values[0])
            .split(/\s+/)
            .filter((word) => word !== "")
            .slice(0, SCRIPT_LIST_MOST);
    case "names_in": {
      // Only a record has names.
      const record = values[0] ?? NOTHING;
      return isScriptRecord(record)
        ? record.record.map(([name]) => name).slice(0, SCRIPT_LIST_MOST)
        : [];
    }
    case "values_in": {
      // A list is its own values, and one value is a list of itself.
      const from = values[0] ?? NOTHING;
      if (isScriptRecord(from))
        return from.record.map(([, one]) => one).slice(0, SCRIPT_LIST_MOST);
      if (isScriptList(from)) return from;
      return isNothing(from) ? [] : [from];
    }
    case "json_of":
    case "text_of":
    case "lines_of":
      // What reads these is the player's own step (program.ts).
      return NOTHING;
    case "bigger":
      return Math.max(...values.map(scriptNumber));
    case "smaller":
      return Math.min(...values.map(scriptNumber));
    case "remainder": {
      const by = scriptNumber(values[1] ?? NOTHING);
      return by === 0 ? 0 : scriptNumber(values[0] ?? NOTHING) % by;
    }
    case "upper_case":
    case "lower_case":
    case "capitalize":
    case "reverse": {
      // Nothing stays nothing; a number is changed as its digits.
      const value = values[0] ?? NOTHING;
      if (isNothing(value)) return NOTHING;
      const text = scriptValueText(value);
      if (id === "upper_case") return text.toUpperCase();
      if (id === "lower_case") return text.toLowerCase();
      if (id === "reverse") return Array.from(text).reverse().join("");
      return text
        .toLowerCase()
        .replace(
          /(^|\s)(\S)/g,
          (_, space: string, first: string) => space + first.toUpperCase(),
        );
    }
    case "rounded":
      return Math.round(scriptNumber(values[0] ?? NOTHING));
    case "rounded_up":
      return Math.ceil(scriptNumber(values[0] ?? NOTHING));
    case "rounded_down":
      return Math.floor(scriptNumber(values[0] ?? NOTHING));
    case "value":
      return values[0] ?? NOTHING;
    case "list":
      // A list written out with bare commas: a list in it (a family) gives
      // its values, and nothing gives none.
      return values
        .flatMap((value): ScriptListItem[] =>
          isScriptList(value) ? [...value] : value === null ? [] : [value],
        )
        .slice(0, SCRIPT_LIST_MOST);
    case "written_list": {
      // A list in square brackets holds each value as it is: a list in it
      // stays a list, which can hold no thing.
      const list = values
        .slice(0, SCRIPT_LIST_MOST)
        .map((value): ScriptListItem =>
          isScriptList(value)
            ? value.filter((one) => !isScriptPointer(one))
            : value,
        );
      return scriptDepth(list) > SCRIPT_RECORD_DEPTH ? NOTHING : list;
    }
    case "written_record": {
      // A name and its value, in turn. A record holds no thing: a name
      // that is given one holds nothing.
      const pairs: [string, ScriptRecordValue][] = [];
      for (let at = 0; at + 1 < values.length; at += 2) {
        const name = scriptValueText(values[at] ?? NOTHING);
        const value = values[at + 1] ?? NOTHING;
        const kept: ScriptRecordValue = isScriptPointer(value)
          ? NOTHING
          : isScriptList(value)
            ? (value.filter(
                (one) => !isScriptPointer(one),
              ) as ScriptRecordValue)
            : (value as ScriptRecordValue);
        const same = pairs.findIndex(([each]) => each === name);
        if (same >= 0) pairs[same] = [name, kept];
        else if (pairs.length < SCRIPT_LIST_MOST) pairs.push([name, kept]);
      }
      const record = { record: pairs };
      return scriptDepth(record) > SCRIPT_RECORD_DEPTH ? NOTHING : record;
    }
    case "item": {
      // Item 1 is the first; past either end is nothing.
      const list = values[1] ?? NOTHING;
      const at = Math.round(scriptNumber(values[0] ?? NOTHING));
      if (!isScriptList(list)) return at === 1 ? list : NOTHING;
      return list[at - 1] ?? NOTHING;
    }
    case "count": {
      const list = values[0] ?? NOTHING;
      if (isScriptList(list)) return list.length;
      if (isScriptRecord(list)) return list.record.length;
      return isNothing(list) ? 0 : 1;
    }
    case "split": {
      const [line = NOTHING, char = NOTHING] = values;
      if (isNothing(line)) return [];
      const letters = Array.from(scriptValueText(line));
      const cut = lettersOf(char);
      if (!cut.length) return letters.slice(0, SCRIPT_LIST_MOST);
      const parts: string[] = [];
      let from = 0;
      for (let at = placeIn(letters, cut, 0); at >= 0;) {
        parts.push(letters.slice(from, at).join(""));
        from = at + cut.length;
        at = placeIn(letters, cut, from);
      }
      parts.push(letters.slice(from).join(""));
      return parts.slice(0, SCRIPT_LIST_MOST);
    }
    case "join": {
      const [list = NOTHING, char = NOTHING] = values;
      const each = isScriptRecord(list)
        ? list.record.map(([, one]) => one)
        : isScriptList(list)
          ? list
          : isNothing(list)
            ? []
            : [list];
      return cutWords(each.map(wordsOf).join(wordsOf(char)));
    }
    case "slice": {
      const [line = NOTHING, from = NOTHING, to = NOTHING] = values;
      if (isNothing(line)) return NOTHING;
      const all: readonly ScriptListItem[] | string[] = isScriptList(line)
        ? line
        : Array.from(scriptValueText(line));
      const first = Math.max(1, placeFrom(from, all.length));
      const last = isNothing(to)
        ? all.length
        : Math.min(all.length, placeFrom(to, all.length));
      const part = last < first ? [] : all.slice(first - 1, last);
      return isScriptList(line)
        ? (part as ScriptListItem[])
        : (part as string[]).join("");
    }
    case "letter": {
      const [line = NOTHING, place = NOTHING] = values;
      const letters = lettersOf(line);
      return letters[placeFrom(place, letters.length) - 1] ?? NOTHING;
    }
    case "find": {
      const [line = NOTHING, char = NOTHING] = values;
      if (isScriptList(line)) return scriptListIndex(line, char) + 1;
      return placeIn(lettersOf(line), lettersOf(char), 0) + 1;
    }
    case "trim": {
      const [line = NOTHING] = values;
      return isNothing(line) ? NOTHING : scriptValueText(line).trim();
    }
    case "pad_left":
    case "pad_right": {
      const [line = NOTHING, width = NOTHING, char = NOTHING] = values;
      const letters = lettersOf(line);
      const fill = lettersOf(char);
      if (!fill.length) fill.push(" ");
      const most = Math.min(
        SCRIPT_VALUE_MAX_LETTERS,
        Math.round(scriptNumber(width)),
      );
      const added: string[] = [];
      while (letters.length + added.length < most)
        added.push(fill[added.length % fill.length]!);
      return id === "pad_left"
        ? [...added, ...letters].join("")
        : [...letters, ...added].join("");
    }
    case "format": {
      const [number = NOTHING, decimals = NOTHING, commas = NOTHING] = values;
      return formatted(
        scriptNumber(number),
        isNothing(decimals)
          ? undefined
          : Math.min(6, Math.max(0, Math.round(scriptNumber(decimals)))),
        commas === true,
      );
    }
    case "copies": {
      const [line = NOTHING, times = NOTHING] = values;
      const letters = lettersOf(line);
      const count = Math.round(scriptNumber(times));
      if (!letters.length || count <= 0) return "";
      const all: string[] = [];
      for (
        let made = 0;
        made < count && all.length < SCRIPT_VALUE_MAX_LETTERS;
        made += 1
      )
        all.push(...letters);
      return all.slice(0, SCRIPT_VALUE_MAX_LETTERS).join("");
    }
    case "contains": {
      const [line = NOTHING, char = NOTHING] = values;
      // As "is in": a list has a value, and a record has a name.
      if (isScriptList(line)) return scriptListIndex(line, char) >= 0;
      if (isScriptRecord(line))
        return (
          (typeof char === "string" || typeof char === "number") &&
          scriptNameIndex(line, char) >= 0
        );
      return placeIn(lettersOf(line), lettersOf(char), 0) >= 0;
    }
    case "starts_with":
    case "ends_with": {
      const [line = NOTHING, char = NOTHING] = values;
      const letters = lettersOf(line);
      const wanted = lettersOf(char);
      if (!wanted.length || wanted.length > letters.length) return false;
      const from = id === "starts_with" ? 0 : letters.length - wanted.length;
      return sameLetters(letters, wanted, from);
    }
    case "date_parts": {
      const [time = NOTHING] = values;
      if (isNothing(time)) return NOTHING;
      return scriptDateParts(scriptNumber(time), timeZone) ?? NOTHING;
    }
    case "make_date": {
      const [year, month, day, hour, minute, second] = values.map((value) =>
        scriptNumber(value ?? NOTHING),
      );
      // A date with a part missing isn't one.
      if (values.slice(0, 3).some((value) => isNothing(value ?? NOTHING)))
        return NOTHING;
      return (
        scriptMakeDate(
          {
            year: year ?? 0,
            month: month ?? 0,
            day: day ?? 0,
            hour: hour ?? 0,
            minute: minute ?? 0,
            second: second ?? 0,
          },
          timeZone,
        ) ?? NOTHING
      );
    }
    case "add_time": {
      const [time = NOTHING, amount = NOTHING, unit = NOTHING] = values;
      if (isNothing(time)) return NOTHING;
      return (
        scriptAddTime(
          scriptNumber(time),
          scriptNumber(amount),
          wordsOf(unit),
          timeZone,
        ) ?? NOTHING
      );
    }
    case "time_between": {
      const [from = NOTHING, to = NOTHING, unit = NOTHING] = values;
      if (isNothing(from) || isNothing(to)) return NOTHING;
      return (
        scriptTimeBetween(
          scriptNumber(from),
          scriptNumber(to),
          wordsOf(unit),
          timeZone,
        ) ?? NOTHING
      );
    }
    case "format_date": {
      const [time = NOTHING, pattern = NOTHING] = values;
      if (isNothing(time)) return NOTHING;
      const shown = scriptFormatDate(
        scriptNumber(time),
        isNothing(pattern) ? undefined : scriptValueText(pattern),
        timeZone,
      );
      return shown === null ? NOTHING : cutWords(shown);
    }
    case "read_date": {
      const [line = NOTHING] = values;
      return scriptReadDate(wordsOf(line), timeZone) ?? NOTHING;
    }
    case "format_duration": {
      const [time = NOTHING, decimals = NOTHING] = values;
      return scriptFormatDuration(scriptNumber(time), scriptNumber(decimals));
    }
  }
}

/** A value as words: nothing has none. */
function wordsOf(value: ScriptValue): string {
  return isNothing(value) ? "" : scriptValueText(value);
}

/** A value's letters, one by one, as "the number of letters in" counts them. */
function lettersOf(value: ScriptValue): string[] {
  return Array.from(wordsOf(value));
}

/** Words cut to as many letters as a variable keeps. */
function cutWords(words: string): string {
  const letters = Array.from(words);
  return letters.length > SCRIPT_VALUE_MAX_LETTERS
    ? letters.slice(0, SCRIPT_VALUE_MAX_LETTERS).join("")
    : words;
}

/** Whether `wanted` is in `letters` at `from`. Capitals don't matter. */
function sameLetters(
  letters: readonly string[],
  wanted: readonly string[],
  from: number,
): boolean {
  return wanted.every(
    (letter, index) =>
      letters[from + index]?.toLowerCase() === letter.toLowerCase(),
  );
}

/**
 * Where `wanted` first is in `letters`, at `from` or after it (from 0), or
 * -1. With nothing to look for, it is nowhere.
 */
function placeIn(
  letters: readonly string[],
  wanted: readonly string[],
  from: number,
): number {
  if (!wanted.length) return -1;
  for (let at = from; at + wanted.length <= letters.length; at += 1)
    if (sameLetters(letters, wanted, at)) return at;
  return -1;
}

/** A place as it is counted from 1: one below 0 counts back from the end. */
function placeFrom(place: ScriptValue, length: number): number {
  const at = Math.round(scriptNumber(place));
  return at < 0 ? length + at + 1 : at;
}

/**
 * A number as words: with so many digits after its point, a half sent up
 * as "rounded" sends it, and commas between its thousands.
 */
function formatted(
  number: number,
  decimals: number | undefined,
  commas: boolean,
): string {
  let written: string;
  if (decimals === undefined) written = String(number);
  else {
    const exact = Number(`${number}e${decimals}`);
    const rounded = Number.isFinite(exact)
      ? Number(`${Math.round(exact)}e-${decimals}`)
      : Math.round(number * 10 ** decimals) / 10 ** decimals;
    written = (Object.is(rounded, -0) ? 0 : rounded).toFixed(decimals);
  }
  if (!commas) return written;
  const [whole = "", part] = written.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return part === undefined ? grouped : `${grouped}.${part}`;
}
