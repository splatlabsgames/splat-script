/**
 * Splat Script's built-in functions: words that make a value, like `the date` or `the bigger of @a, @b`. They
 * go wherever a kid's own function can, the parser takes them out of the
 * line as it does those (a call run before the line, its answer left in
 * its place), and the runner works them out at once: they have no steps.
 */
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
import type { ScriptType } from "./types";
import {
  isNothing,
  isScriptList,
  isScriptRecord,
  NOTHING,
  SCRIPT_LIST_MOST,
  scriptNumber,
  scriptValueText,
  type ScriptListItem,
  type ScriptValue,
} from "./values";

export type ScriptBuiltinId =
  | "date"
  | "day"
  | "month"
  | "year"
  | "day_of_week"
  | "hour"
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
  | "list";

/**
 * What comes after a built-in's words: nothing; one value; two or more (or
 * one or more); `… with … in …`; a sum divided, `@count / 3`; a position
 * "of" a list, `2 of @months`; or one @variable, `@months`.
 */
type BuiltinValues =
  | "none"
  | "one"
  | "list"
  | "two_or_more"
  | "replace"
  | "divide"
  | "of_list"
  | "one_variable";

/** One built-in function: its words, what follows them, and its help. */
export type ScriptBuiltinWord = {
  id: ScriptBuiltinId;
  /** Its words, in small letters. */
  words: readonly string[];
  values: BuiltinValues;
  /** What it gives back, when that's always the same. */
  type?: ScriptType;
  example: string;
  help: string;
};

/** Every built-in function. A longer one is checked before a shorter one it starts like. */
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

/** A built-in's call name: a kid's own function can never have it. */
export function scriptBuiltinName(id: ScriptBuiltinId): string {
  return `#${id}`;
}

/** The built-in a call name is, if it is one. */
export function scriptBuiltinOf(name: string): ScriptBuiltinId | undefined {
  if (!name.startsWith("#")) return undefined;
  const id = name.slice(1) as ScriptBuiltinId;
  return id === "value" || id === "list" || BY_ID.has(id) ? id : undefined;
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
    .find((word) => matched(word).every((part, index) => part === words[index]))
    ?.words.join(" ");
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
  return SCRIPT_BUILTINS.find(
    (word) =>
      matched(word).every((part, index) => isWord(tokens[index], part)) &&
      // "the number of @months": only a @variable. A game's own "the
      // number of {Robots}" and "the number of "Small box" on my shelf"
      // are other words.
      (word.values !== "one_variable" ||
        tokens[matched(word).length]?.type === "variable"),
  );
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
    case "none":
      return rest.length === 0
        ? { id: word.id, values: [] }
        : wrong("builtin.takes-nothing");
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

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const ZONES = new Map<string, Intl.DateTimeFormat | null>();

/** The reader for a time zone, or null when there's no such zone. */
function zoneFormat(zone: string): Intl.DateTimeFormat | null {
  let format = ZONES.get(zone);
  if (format === undefined) {
    try {
      format = new Intl.DateTimeFormat("en-GB", {
        timeZone: zone,
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        hourCycle: "h23",
        weekday: "short",
      });
    } catch {
      format = null;
    }
    if (ZONES.size < 100) ZONES.set(zone, format);
  }
  return format;
}

/** Whether a time zone's name is one the clock knows ("Europe/London"). */
export function isScriptTimeZone(zone: string): boolean {
  return zone.length <= 64 && zoneFormat(zone) !== null;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * The date's pieces now, in a time zone ("Europe/London"). With none, or
 * one the clock doesn't know: the clock's own.
 */
function clockAt(
  now: Date,
  timeZone: string | undefined,
): {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
} {
  const format = timeZone ? zoneFormat(timeZone) : null;
  if (!format)
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      weekday: ((now.getDay() + 6) % 7) + 1,
      hour: now.getHours(),
    };
  const parts = format.formatToParts(now);
  const part = (type: string) =>
    parts.find((each) => each.type === type)?.value ?? "";
  return {
    year: Number(part("year")),
    month: Number(part("month")),
    day: Number(part("day")),
    weekday: WEEKDAYS.indexOf(part("weekday")) + 1,
    hour: Number(part("hour")),
  };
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
    case "date": {
      const at = clockAt(now, timeZone);
      return `${at.day} ${MONTHS[at.month - 1]} ${at.year}`;
    }
    case "day":
      return clockAt(now, timeZone).day;
    case "month":
      return clockAt(now, timeZone).month;
    case "year":
      return clockAt(now, timeZone).year;
    case "day_of_week":
      return clockAt(now, timeZone).weekday;
    case "hour":
      return clockAt(now, timeZone).hour;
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
      // A list written out: a list in it (a family) gives its values,
      // and nothing gives none.
      return values
        .flatMap((value): ScriptListItem[] =>
          isScriptList(value)
            ? [...value]
            : value === null || typeof value === "boolean"
              ? []
              : [value],
        )
        .slice(0, SCRIPT_LIST_MOST);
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
  }
}
