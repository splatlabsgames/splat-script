/**
 * The tables in the language specification (spec/*.md) that list what the
 * code knows: its words, limits and problem codes. Each stands between two
 * comments on the page, and is written there from the code:
 *
 *   <!-- table: limits -->
 *   <!-- /table -->
 *
 * Under each example goes what it gives, from the comment above it that the
 * tests go by (spec.ts), as a reader of the page doesn't see that one:
 *
 *   <!-- gives -->
 *   <!-- /gives -->
 *
 * `pnpm spec:tables` writes them all. A test fails when one is out of date.
 */
import {
  SCRIPT_ANSWER_MAX_LETTERS,
  SCRIPT_BUILTINS,
  SCRIPT_FILE_BUILTINS,
  SCRIPT_CORE_ARG_LIMITS,
  SCRIPT_CORE_WORD_LIST,
  SCRIPT_DEFAULT_LIMITS,
  SCRIPT_FILTERS,
  SCRIPT_GLIDE_LIMITS,
  SCRIPT_GLIDES,
  SCRIPT_ID_MAX,
  SCRIPT_LIST_MOST,
  SCRIPT_MATH_MAX_DEPTH,
  SCRIPT_MESSAGES,
  SCRIPT_RECORD_DEPTH,
  SCRIPT_RECORD_MOST,
  SCRIPT_MODE_FOR_LIMITS,
  SCRIPT_REPEAT_LIMITS,
  SCRIPT_VALUE_MAX_LETTERS,
  SCRIPT_VARIABLE_MAX,
  SCRIPT_WINDOW_LIMITS,
  SCRIPT_WINDOW_PICTURE_LETTERS,
  SCRIPT_WINDOW_TITLE_LETTERS,
  SCRIPT_WORD_DEPTH,
  scriptWindowWords,
  type ScriptBuiltinWord,
  type ScriptMessageCode,
  type WordDef,
} from "../../src/index";
import { specScripts } from "../../spec-tools/pages";

const TABLE = /(<!-- table: ([a-z-]+) -->\n)[\s\S]*?(<!-- \/table -->)/g;
const EXAMPLE =
  /(<!-- script[\s\S]*?-->\s*```splatscript\n[\s\S]*?^```\n)(\n<!-- gives -->[\s\S]*?<!-- \/gives -->\n)?/gm;
const GRAMMAR = /```ebnf\n([\s\S]*?)```/g;

/** The pages with every table in them written again. */
export function writeSpecTables(
  pages: ReadonlyMap<string, string>,
): Map<string, string> {
  const tables: Record<string, () => string> = {
    words: () => wordsTable(SCRIPT_CORE_WORD_LIST),
    "window-words": () =>
      wordsTable(scriptWindowWords({ owner: {}, placed: {} })),
    builtins: () => valuesTable(SCRIPT_BUILTINS),
    files: () => valuesTable(SCRIPT_FILE_BUILTINS),
    filters: () => valuesTable(SCRIPT_FILTERS),
    speeds: speedsTable,
    limits: limitsTable,
    codes: codesList,
    grammar: () => gatheredGrammar(pages),
  };
  return new Map(
    [...pages].map(([file, page]) => [
      file,
      page
        .replace(TABLE, (_all, start: string, name: string, end: string) => {
          const table = tables[name];
          if (!table) throw new Error(`${file} asks for a table "${name}".`);
          return `${start}\n${table()}\n\n${end}`;
        })
        .replace(EXAMPLE, (_all, example: string) => example + gives(example)),
    ]),
  );
}

/** What an example gives, as its page shows it: its problems, then its log. */
function gives(example: string): string {
  const { problems, logs } = specScripts("", example)[0]!;
  const parts: string[] = [];
  if (problems.length)
    parts.push(
      `A reader gives ${problems.length > 1 ? "these problems" : "this problem"}:`,
      problems
        .map((each) =>
          each.replace(/^(\w+) (\S+) on (\d+)$/, "- $1 `$2` on line $3"),
        )
        .join("\n"),
    );
  if (logs?.length)
    parts.push(
      "It logs:",
      `\`\`\`text\n${logs
        .map(({ seconds, text }) =>
          seconds === undefined ? text : `${seconds}s ${text}`,
        )
        .join("\n")}\n\`\`\``,
    );
  if (!parts.length) return "";
  return `\n<!-- gives -->\n\n${parts.join("\n\n")}\n\n<!-- /gives -->\n`;
}

/** The grammar's pieces, as the pages' `ebnf` blocks have them, in order. */
export function specGrammar(pages: ReadonlyMap<string, string>): string {
  return [...pages.values()]
    .map((page) => page.replace(TABLE, ""))
    .flatMap((page) => [...page.matchAll(GRAMMAR)].map((piece) => piece[1]!))
    .join("\n");
}

function gatheredGrammar(pages: ReadonlyMap<string, string>): string {
  return `\`\`\`ebnf\n${specGrammar(pages)}\`\`\``;
}

/** A table, its columns as wide as Prettier makes them. */
function table(head: readonly string[], rows: readonly (readonly string[])[]) {
  const all = [head, ...rows].map((row) =>
    row.map((cell) => cell.replaceAll("|", "\\|")),
  );
  const widths = head.map((_cell, at) =>
    Math.max(3, ...all.map((row) => Array.from(row[at]!).length)),
  );
  const line = (row: readonly string[]) =>
    `| ${row.map((cell, at) => cell + " ".repeat(widths[at]! - Array.from(cell).length)).join(" | ")} |`;
  return [
    line(all[0]!),
    `| ${widths.map((width) => "-".repeat(width)).join(" | ")} |`,
    ...all.slice(1).map(line),
  ].join("\n");
}

const code = (words: string) => `\`${words}\``;
const orList = (all: readonly string[]) => all.map(code).join(", ");

/** What each kind of word is, for one reading the page. */
const KINDS: Record<WordDef["kind"], string> = {
  event: "starts a rule",
  mode: "mode",
  step: "step",
  look: "setting",
  remember: "step",
};

/** How the words the parser reads by itself, with no pattern, are written. */
const READ_ITSELF: Readonly<Record<string, readonly string[]>> = {
  becomes_true: ["when check"],
  log_value: ["log value"],
  test: ["test if check", "test {text} if check"],
  set_whether: ["{variable} = whether check"],
  set_spy: ["{variable} = spy on rule", "{variable} = spy on function"],
};

function wordsTable(all: readonly WordDef[]): string {
  return table(
    ["Name", "Written", "Kind", "Example"],
    all
      .filter((word) => !word.unlisted)
      .map((word) => [
        code(word.id),
        orList(word.patterns.length ? word.patterns : READ_ITSELF[word.id]!),
        KINDS[word.kind],
        code(word.example),
      ]),
  );
}

const GIVES: Readonly<Record<string, string>> = {
  number: "a number",
  words: "words",
  // By name, where the type doesn't say it.
  words_in: "a list of words",
  names_in: "a list of words",
  values_in: "a list",
  json_of: "any value",
  lines_of: "a list of words",
  split: "a list of words",
  slice: "words, or a list",
  record: "a record",
  make_date: "a number, or nothing",
  read_date: "a number, or nothing",
  yes_no: "yes or no",
};

const FOLLOWS: Record<ScriptBuiltinWord["values"], string> = {
  none: "nothing",
  one: "one value",
  list: "one or more values",
  two_or_more: "two or more values",
  replace: "a value, `with`, a value, `in`, a value",
  divide: "one number divided by another",
  of_list: "a place, `of`, a list",
  one_variable: "one `@variable`",
  given: "",
};

/** `@line`, `@width`, and `@char` if wanted: what a "given" built-in takes. */
function given(word: ScriptBuiltinWord): string {
  return (word.params ?? [])
    .map((param) =>
      param.optional
        ? `${code(`@${param.name}`)} (or not)`
        : code(`@${param.name}`),
    )
    .join(", ");
}

function valuesTable(all: readonly ScriptBuiltinWord[]): string {
  const filters = all === SCRIPT_FILTERS;
  return table(
    [
      "Name",
      "Written",
      ...(filters ? [] : ["After it"]),
      "Gives",
      "What it does",
    ],
    all.map((word) => [
      code(word.id),
      code(word.words.join(" ")),
      ...(filters
        ? []
        : [word.values === "given" ? given(word) : FOLLOWS[word.values]]),
      GIVES[word.id] ?? GIVES[String(word.type)] ?? "the value it picks",
      word.help,
    ]),
  );
}

function speedsTable(): string {
  return table(
    ["Words", "The same as"],
    SCRIPT_GLIDES.map(({ words, seconds }) => [
      code(words),
      code(`over ${seconds} seconds`),
    ]),
  );
}

function limitsTable(): string {
  const between = ({ min, max }: { min: number; max: number }) =>
    `${min} to ${max}`;
  const slot = SCRIPT_CORE_ARG_LIMITS;
  const of = (id: string, kind: string) =>
    between(
      SCRIPT_CORE_WORD_LIST.find((word) => word.id === id)!.limits![kind]!,
    );
  return table(
    ["What", "Limit"],
    [
      ["Lines in a script", `${SCRIPT_DEFAULT_LIMITS.lines}`],
      ["Letters in a script", `${SCRIPT_DEFAULT_LIMITS.characters}`],
      ["Letters in a `@variable`'s name", `${SCRIPT_VARIABLE_MAX}`],
      ["Letters in an ID", `${SCRIPT_ID_MAX}`],
      ["Brackets inside each other in math", `${SCRIPT_MATH_MAX_DEPTH}`],
      ["Letters of words a `@variable` holds", `${SCRIPT_VALUE_MAX_LETTERS}`],
      ["A number a `@variable` holds", between(slot.value)],
      ["Values in a list", `${SCRIPT_LIST_MOST}`],
      ["Names in a record", `${SCRIPT_RECORD_MOST}`],
      ["Records and lists inside each other", `${SCRIPT_RECORD_DEPTH}`],
      [
        "Letters in a `@variable`'s value, as JSON",
        `${SCRIPT_DEFAULT_LIMITS.value}`,
      ],
      ["Functions inside each other", `${SCRIPT_WORD_DEPTH}`],
      ["`repeat N times`", between(SCRIPT_REPEAT_LIMITS)],
      ["`every`, seconds", of("every", "seconds")],
      ["`after`, seconds", of("after", "seconds")],
      ["`wait`, seconds", between(slot.seconds)],
      ["`for` after a mode, seconds", between(SCRIPT_MODE_FOR_LIMITS)],
      ["`over`, seconds", between(SCRIPT_GLIDE_LIMITS)],
      ["`set item`, the place", of("set_item", "count")],
      ["The code of an `exit`", of("exit", "count")],
      ["The ends of a random number", between(slot.range)],
      ["`{percent}`, usually", between(slot.percent)],
      ["`{count}`, usually", between(slot.count)],
      ["Letters of `{text}`, usually", between(slot.text)],
      ["Answers to pick from", between(slot.answers)],
      ["Letters in an answer", `${SCRIPT_ANSWER_MAX_LETTERS}`],
      ["A window's `columns` and `rows`", between(SCRIPT_WINDOW_LIMITS.cells)],
      ["A window's `tile size`", between(SCRIPT_WINDOW_LIMITS.tileSize)],
      ["A window's `width` and `height`", between(SCRIPT_WINDOW_LIMITS.size)],
      ["A window's `x` and `y`", between(SCRIPT_WINDOW_LIMITS.place)],
      ["Letters in a window's `title`", `${SCRIPT_WINDOW_TITLE_LETTERS}`],
      ["A thing's `column` and `row`", between(SCRIPT_WINDOW_LIMITS.cells)],
      ["Letters in a picture's name", `${SCRIPT_WINDOW_PICTURE_LETTERS}`],
    ],
  );
}

/** Notes that something is likely a mistake, though the line is kept. */
const WARNINGS: ReadonlySet<ScriptMessageCode> = new Set([
  "type.no-names",
  "type.no-values",
  "phrase.read-as",
  "amount.not-whole",
  "amount.a-lot",
  "amount.too-big",
  "amount.too-short",
  "amount.too-few",
  "value.too-long",
  "answers.too-many",
  "answers.too-long",
  "text.too-long",
  "end.names-one",
  "end.closes-other",
  "log.does-nothing",
  "property.not-set",
  "property.set-with",
  "repeat.empty",
  "if.empty",
  "rule.twice",
  "rule.empty",
  "learn.empty",
  "import.twice",
  "import.only-functions",
  "import.has-errors",
  "math.divides-by-zero",
  "variable.never-set",
  "call.idle-step",
  "call.idle-steps",
  "call.gives-nothing",
  "type.starts-at",
  "type.changes",
  "type.never-in-list",
  "type.repeat-not-list",
  "type.family-differs-named",
  "type.family-differs",
]);

/** Notes that help, about a line that does what it says. */
const TIPS: ReadonlySet<ScriptMessageCode> = new Set([
  "family.none-yet",
  "family.no-rule-named",
  "family.no-rule",
  "tell.self",
  "tell.rushed",
  "repeat.zero-times",
  "block.still-inside",
  "broadcast.no-when-meant",
  "broadcast.no-when",
  "when.no-broadcast-meant",
  "when.no-broadcast",
  "message.not-sent-meant",
  "message.not-sent",
  "property.own-script",
  "their.own-script",
  "words.function-plain",
  "words.path-plain",
]);

/** An error for a thing or a list, a warning for words. */
const EITHER: ReadonlySet<ScriptMessageCode> = new Set([
  "type.builtin-holds",
  "type.builtin-is",
  "type.in-not-list",
  "type.holds-not-list",
  "type.holds-not-list-letters",
  "type.is-not-list",
  "type.is-not-list-letters",
  "type.item-place",
]);

/** Pieces of other messages: never a problem of their own. */
const PIECES = /^(needs\.|type\.(place|fix|wants)-)/;

/** How serious a code's problem can be. None: it is a piece of others. */
export function specSeverities(
  code: string,
): readonly ("error" | "warning" | "tip")[] {
  const own = code as ScriptMessageCode;
  if (PIECES.test(code)) return [];
  if (WARNINGS.has(own)) return ["warning"];
  if (TIPS.has(own)) return ["tip"];
  return EITHER.has(own) ? ["error", "warning"] : ["error"];
}

/** What a code's first part is about, in the order they are listed. */
const PARTS: Readonly<Record<string, string>> = {
  lex: "Reading the text",
  strict: "Canonical syntax and block structure",
  phrase: "Matching a line to a word",
  word: "Whose word it is",
  arg: "Names a word takes",
  ending: "The end of a line",
  text: "Words in quotes",
  value: "A value",
  amount: "How much",
  answers: "Answers to pick from",
  look: "Settings",
  "my-line": "Settings on one line",
  remember: "Keeping values",
  whether: "Keeping a check",
  test: "Testing a check",
  spy: "Spies",
  list: "Lists",
  written: "Lists and records written out",
  math: "Math",
  timing: "Timings",
  check: "Checks",
  if: "`if`",
  else: "`else`",
  repeat: "`repeat`",
  each: "Each one of a family",
  break: "`stop repeating`",
  end: "`end`",
  block: "Blocks",
  rule: "Rules",
  when: "`when`",
  every: "`every`",
  top: "The top of a script",
  step: "Where steps go",
  log: "`log`",
  learn: "Making functions",
  local: "A function's own variables",
  import: "Importing",
  feature: "Features",
  file: "Files",
  window: "The window",
  call: "Using functions",
  function: "Where functions go",
  "give-back": "`give back`",
  builtin: "Built-in functions",
  then: "Filters",
  words: "Code in quotes",
  broadcast: "Broadcasting",
  message: "What a message brought",
  sender: "The sender",
  "stop-message": "`stop the message`",
  do: "Starting a rule",
  tell: "Telling others",
  family: "Families",
  parent: "The family's functions",
  id: "IDs",
  entity: "Named things",
  parts: "Parts",
  property: "Properties",
  their: "Another script's variables",
  variable: "Variables",
  path: "Paths",
  remove: "`remove`",
  record: "Records",
  type: "Kinds of value",
  retired: "Old wordings",
  script: "The whole script",
};

function codesList(): string {
  const codes = Object.keys(SCRIPT_MESSAGES).filter(
    (each) => specSeverities(each).length > 0,
  );
  const part = (each: string) => each.split(".")[0]!;
  const unknown = codes.find((each) => !Object.hasOwn(PARTS, part(each)));
  if (unknown) throw new Error(`No heading for "${unknown}".`);
  return Object.entries(PARTS)
    .map(([key, title]) => {
      const rows = codes
        .filter((each) => part(each) === key)
        .map((each) => [
          code(each),
          specSeverities(each).join(" or "),
          words(SCRIPT_MESSAGES[each as ScriptMessageCode]),
        ]);
      return `### ${title}\n\n${table(["Code", "Kind", "What it says"], rows)}`;
    })
    .join("\n\n");
}

/** A message as plain words on a page: `${name}` as a gap to fill. */
function words(message: string): string {
  return message
    .replace(/\$\{(\w+)\}/g, (_all, name: string) => `‹${name}›`)
    .replace(/[\\*_<>`[\]]/g, "\\$&");
}
