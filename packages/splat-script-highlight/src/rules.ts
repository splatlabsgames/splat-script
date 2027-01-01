/**
 * What to color in a script, for highlighters that go by patterns and not by
 * a parser. A line's first word says what kind of line it is, so the rules
 * come close to what Splat Script reads, but can't always be the same.
 *
 * Both highlight.js and TextMate grammars are made from these rules, so a
 * pattern here uses only what JavaScript and Oniguruma read the same way. It
 * may not capture, and never matches across lines.
 */
import {
  createSplatScript,
  SCRIPT_BUILTINS,
  SCRIPT_CORE_WORDS,
  SCRIPT_FILE_BUILTINS,
  SCRIPT_FILTERS,
  type ScriptBuiltinWord,
  type ScriptPartRole,
  type Vocabulary,
} from "@splatlabsgames/splat-script";

import type { ColoredRole } from "./looks";

/** A pattern, and what the text it matches is. */
export type RulePart = readonly [pattern: string, role?: ColoredRole];

/** Patterns that follow each other. */
export type WordRule = readonly RulePart[];

/**
 * From one pattern to another, and what can be between. It stays on its line
 * when its end can be the line's end, `$`. Without that it goes on over the
 * lines after it, as words between `"""` marks do.
 */
export type StretchRule = {
  begin: string;
  end: string;
  /**
   * What it is, where nothing in it says otherwise. A list or a record has
   * none: its brackets are plain, and what it holds has its own colors.
   */
  role?: ColoredRole;
  /** What else can be in it. It can be in one of these groups itself. */
  inside: readonly RuleGroup[];
};

export type LineRule = {
  /** What the line starts with, after its indent. */
  starts: WordRule;
  /** What the rest of the line is, where nothing in it says otherwise. */
  rest?: ColoredRole;
  /** What else can be in the line, the most important first. */
  inside: readonly RuleGroup[];
};

export type RuleGroup =
  | "values"
  | "options"
  | "checks"
  | "counting"
  | "setting"
  | "properties"
  /** The names in a record: the "age" of `{{ age: 23 }}`. */
  | "names"
  /** What is in quotes. */
  | "quotes"
  /** What is in the brackets of code in quotes: "(@coins + 1)". */
  | "code";

export type HighlightRules = {
  lines: readonly LineRule[];
  groups: Readonly<Record<RuleGroup, readonly (WordRule | StretchRule)[]>>;
  /** What a line that starts with none of `lines` can hold. */
  otherLines: readonly RuleGroup[];
};

const SPACE = "[ \\t]+";
const WORD_START = "(?<![\\w'-])";
const WORD_END = "(?![\\w'-])";
const AMOUNT = "\\d+(?:\\.\\d+)?";
/** The {ID} of a thing, with the word before it. */
const ID = `(?:\\b(?:the|my)${SPACE})?\\{[^{}\\n]+\\}`;

/** The pieces of a path that are plain names: the "Baker.met" of "@people.Baker.met". */
const NAMES = "@?[a-z0-9_]+(?:\\.@?[a-z0-9_]+)*";
/** A @variable, and the names after its dots. */
const VARIABLE = `@[a-z0-9_]+(?:\\.${NAMES})?`;
/**
 * What a path goes on with after a piece in quotes or brackets: the "open"
 * of `@doors."Mill door".open`.
 */
const PATH_GOES_ON = `(?<=[")])\\.${NAMES}`;

/** In quotes, a "\" keeps the letter after it: `\@name` is no variable. */
const ESCAPED: WordRule = [["\\\\.", "text"]];
/** Another's variable in quotes: "{Guard}'s @coins". An {ID} alone is text. */
const theirs = (variable: string): WordRule => [
  ["\\{[^{}\\n]+\\}(?:'s)?", "id"],
  ["[ \\t]*"],
  [variable, "variable"],
];
/** Brackets in quotes, which end with the quotes if nothing closes them. */
const brackets = (begin: string): StretchRule => ({
  begin,
  end: '\\)|(?=")|$',
  role: "text",
  inside: ["code"],
});

/** The words a rule's first line starts with. */
const RULE_STARTS = ["when", "whenever", "every", "after", "before"];

/** What can be in a line that sets something, or is none of the others. */
const OTHER_LINES = ["values", "setting", "options", "properties"] as const;

const TIME_UNITS =
  "second seconds sec secs s minute minutes percent time times".split(" ");

/** Any of these words, whole. The longest come first, so they win. */
function anyOf(words: Iterable<string>): string {
  const sorted = [...new Set(words)].sort(
    (a, b) => b.length - a.length || (a < b ? -1 : 1),
  );
  const each = sorted.map((word) =>
    word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, SPACE),
  );
  return `(?:${each.join("|")})${WORD_END}`;
}

const word = (role: ColoredRole, ...words: string[]): WordRule => [
  [WORD_START + anyOf(words), role],
];

const COMMANDS: ReadonlySet<ScriptPartRole> = new Set([
  "step",
  "mode",
  "look",
  "remember",
]);

/** The words of a game that say what a line is, each with its role. */
type GameWords = {
  /** The first word of each command: "chase". */
  commands: Map<string, ColoredRole>;
  /** What an "I …" command goes on with: the "am" of "I am invisible". */
  i: Map<string, ColoredRole>;
  /** What a setting is of: the "launch speed" of "my launch speed =". */
  settings: Map<string, ColoredRole>;
};

/** A setting's line, up to its name: "my ", "level ", "{Game} ". */
const SETTING = /^(my |level |\{[^{}]+\} )([a-z][a-z' -]*?) =(?!=)/i;

/**
 * A game's language, with the window's words where the game has a window:
 * those are the language's own, and are colored like the game's.
 */
const withWindow = (vocabulary: Vocabulary) =>
  createSplatScript(vocabulary, { features: ["window"] });

/** The words of the language and the game, by what Splat Script reads them as. */
function gameWords(given: Vocabulary): GameWords {
  const splat = withWindow(given);
  const { vocabulary } = splat;
  const found: GameWords = {
    commands: new Map(),
    i: new Map(),
    settings: new Map(),
  };
  /** The first line that has a word decides what it is. */
  const add = (
    to: Map<string, ColoredRole>,
    text: string,
    role: ScriptPartRole | undefined,
  ) => {
    const key = text.toLowerCase();
    if (role && role !== "plain" && !to.has(key)) to.set(key, role);
  };
  const words = [
    ...Object.values(SCRIPT_CORE_WORDS),
    ...(vocabulary.words ?? []),
  ];
  // Examples go first: they have values where a pattern has slots, so
  // they are read as a script's lines are.
  for (const line of [
    ...words.map((word) => word.example),
    ...words.flatMap((word) => word.patterns),
  ]) {
    const roles = splat.roles(line)[0]!;
    const [, owner, setting] = SETTING.exec(line) ?? [];
    const i = /^i ([a-z]+)/i.exec(line)?.[1];
    const first = /^[a-z][a-z'-]*/i.exec(line)?.[0];
    if (owner && setting) {
      const role = roles[owner.length];
      // A pattern isn't always read as its line would be.
      add(found.settings, setting, role === "function" ? "property" : role);
    } else if (i) add(found.i, i, roles[2]);
    else if (first && COMMANDS.has(roles[0]!))
      add(found.commands, first, roles[0]);
  }
  return found;
}

/** The words of each role. */
function byRole(words: Map<string, ColoredRole>): [ColoredRole, string[]][] {
  return [...new Set(words.values())].map((role) => [
    role,
    [...words.keys()].filter((word) => words.get(word) === role),
  ]);
}

/** The rules for the scripts of a game with this vocabulary. */
export function highlightRules(given: Vocabulary): HighlightRules {
  const { vocabulary } = withWindow(given);
  const line = (
    words: readonly string[],
    role: ColoredRole,
    more: Partial<LineRule> = {},
  ): LineRule => ({
    starts: [[anyOf(words), role]],
    inside: ["values"],
    ...more,
  });

  const command = (role: ColoredRole, words: Iterable<string>): LineRule[] => {
    const starts: RulePart = [anyOf(words), role];
    const rest = { rest: role, inside: ["values", "options"] } as const;
    return [
      { starts: [starts], ...rest },
      // A thing told to do it: "{Guard} attack".
      { starts: [[ID, "id"], [SPACE], starts], ...rest },
    ];
  };

  const words = gameWords(given);
  const checks = ["values", "checks", "properties"] as const;
  const units = anyOf([
    ...TIME_UNITS,
    ...(vocabulary.colors?.units ?? []),
    ...Object.values(vocabulary.argKinds ?? {}).flatMap((kind) =>
      kind.type === "number"
        ? [...(kind.units ?? []), ...(kind.unit ?? [])]
        : [],
    ),
  ]);
  const choices = (vocabulary.words ?? []).flatMap((each) =>
    each.kind === "look" ? (each.choices ?? []) : [],
  );
  const properties = [
    ...(vocabulary.properties ?? []).map((each) => each.words.join(" ")),
    ...(vocabulary.colors?.properties ?? []),
    "level",
  ];
  const written = (all: readonly ScriptBuiltinWord[]) =>
    all.map((each) => each.words.join(" "));

  return {
    lines: [
      {
        // A check, like the ones after "if": "when @coins > 3".
        starts: [[`when(?=${SPACE}(?:shared${SPACE})?@)`, "event"]],
        rest: "event",
        inside: checks,
      },
      line(RULE_STARTS, "event", { rest: "event" }),
      line(["repeat for"], "loop", { inside: ["values", "counting"] }),
      line(["repeat until", "repeat while", "repeat"], "loop", {
        inside: checks,
      }),
      { starts: [[`stop${SPACE}[a-z]+ing\\b`, "loop"]], inside: ["values"] },
      line(["give back"], "learn", { inside: checks }),
      line(["secret learn to", "learn to", "secret learn", "learn"], "learn", {
        rest: "function",
      }),
      line(["else if", "if"], "block", { rest: "block", inside: checks }),
      line(["else"], "block"),
      // Every block closes with one bare end.
      {
        starts: [["end\\b", "block"]],
        inside: ["values"],
      },
      line(["log", "debug", "dump"], "log", { inside: checks }),
      // These four are words a function's name can start with too, so what
      // follows decides: "exit the cave" is a call.
      { starts: [[`import(?=${SPACE}")`, "learn"]], inside: ["values"] },
      {
        starts: [[`local(?=${SPACE}(?:shared${SPACE})?@)`, "learn"]],
        inside: OTHER_LINES,
      },
      {
        starts: [['exit(?=[ \\t]*(?:["@#]|-?\\d|$))', "step"]],
        inside: ["values"],
      },
      {
        starts: [[`write${SPACE}the${SPACE}json${SPACE}of${WORD_END}`, "step"]],
        rest: "step",
        inside: ["values", "options"],
      },
      // "do @spy with 3": a spy's rule or function started.
      {
        starts: [[`do(?=${SPACE}@)`, "step"]],
        inside: ["values", "options"],
      },
      // "do when I start", "parent when I get hurt": a rule started by its
      // first line.
      {
        starts: [
          [`(?:do|parent)${WORD_END}`, "step"],
          [SPACE],
          [anyOf(RULE_STARTS), "event"],
        ],
        rest: "event",
        inside: ["values", "options"],
      },
      // "parent", and "parent cheer": a family's function.
      {
        starts: [[`parent${WORD_END}`, "step"]],
        rest: "function",
        inside: ["values", "options"],
      },
      ...byRole(words.commands).flatMap(([role, firsts]) =>
        command(role, firsts),
      ),
      ...byRole(words.i).map(([role, verbs]): LineRule => ({
        starts: [["i", "who"], [SPACE], [anyOf(verbs), role]],
        rest: role,
        inside: ["values", "options"],
      })),
      {
        // Not a word of the language: a function of the script's own.
        starts: [
          ["(?!(?:my|i|the|level|shared|secret)\\b)[a-z][\\w'-]*", "function"],
        ],
        rest: "function",
        inside: ["values", "options"],
      },
    ],
    otherLines: OTHER_LINES,
    groups: {
      values: [
        [["#.*", "comment"]],
        // Words over several lines. A run of more than three quote marks
        // closes with its last three. Left open, they take the rest.
        { begin: '"""', end: '"""(?!")', role: "text", inside: ["quotes"] },
        { begin: '"', end: '"|$', role: "text", inside: ["quotes"] },
        // A record and a list, which go on over lines until they close. They
        // hold values, and each other.
        { begin: "\\{\\{", end: "\\}\\}", inside: ["names", "values"] },
        { begin: "\\[", end: "\\]", inside: ["values"] },
        [[`${ID}(?:'s)?`, "id"]],
        // "@spy = spy on when I start": a spy, then a rule's first line.
        [
          ["(?<![!<>=])=(?![!<>=])", "set"],
          ["[ \\t]*"],
          [`spy${SPACE}on${WORD_END}`, "function"],
          [SPACE],
          [anyOf(RULE_STARTS), "event"],
        ],
        // "@spy = spy on sum up": a spy on a function, by its name.
        [
          ["(?<![!<>=])=(?![!<>=])", "set"],
          ["[ \\t]*"],
          [`spy${SPACE}on${WORD_END}`, "function"],
          [SPACE],
          ["[a-z][\\w'-]*(?:[ \\t]+[a-z][\\w'-]*)*", "function"],
        ],
        [["(?<![!<>=])(?:==|!=|<=|>=|<|>)(?![!<>=])", "comparison"]],
        [["(?<![!<>=])=(?![!<>=])", "set"]],
        [["\\bshared", "remember"], [SPACE], [VARIABLE, "variable"]],
        [[VARIABLE, "variable"]],
        [[PATH_GOES_ON, "variable"]],
        [
          [
            `(?<![\\w@])-?${AMOUNT}(?:${SPACE}to${SPACE}${AMOUNT})?(?:%|(?:st|nd|rd|th)\\b|${SPACE}${units}(?:${SPACE}a${SPACE}second\\b)?)?`,
            "number",
          ],
        ],
        [
          [
            `\\b(?:(?:half|a${SPACE}quarter${SPACE}of|three${SPACE}quarters${SPACE}of)${SPACE})?a${SPACE}(?:second|minute)\\b`,
            "number",
          ],
        ],
        word(
          "function",
          ...written(SCRIPT_BUILTINS),
          ...written(SCRIPT_FILE_BUILTINS),
          "a random number from",
          "the number of",
          "the remaining",
          "whether",
        ),
        [[`\\bthen${SPACE}${anyOf(written(SCRIPT_FILTERS))}`, "option"]],
        // What a rule's message brought: "message 2nd value".
        [
          ["\\bmessage", "who"],
          [SPACE],
          [`\\d+(?:st|nd|rd|th)${SPACE}value\\b`, "number"],
        ],
        [[`\\bmessage(?=${SPACE}@)`, "who"]],
        // Who sent it: "sender name".
        [["\\bsender", "who"], [SPACE], [`(?:name|id)${WORD_END}`, "property"]],
        word("number", "yes", "no", "nothing"),
        word("who", "my", "me", "i"),
      ],
      options: [
        word("adverb", "and go", "slowly", "quickly", "very"),
        word("option", "for", "over", "with", "to", "from"),
        [["(?<=,[ \\t])(?:up|down)\\b", "option"]],
      ],
      checks: [
        // Registered game predicates still use words: "{Door} is open".
        word("compare", "is", "are", "not"),
        word("join", "and", "or"),
      ],
      counting: [word("loop", "for", "from", "to", "by", "in")],
      setting: [
        ...byRole(words.settings).map(([role, names]): WordRule => [
          [
            `(?:(?<=\\bmy[ \\t])|(?<=\\blevel[ \\t])|(?<=\\}[ \\t]))${anyOf(names)}(?=[ \\t]*=(?!=))`,
            role,
          ],
        ]),
        // What a setting can be set to: "dark", "slippery".
        ...(choices.length
          ? [
              [
                ["(?<![!<>=])=(?![!<>=])", "set"],
                [SPACE],
                [anyOf(choices), "number"],
              ] satisfies WordRule,
            ]
          : []),
      ],
      properties: [word("property", ...properties)],
      names: [
        [['"[^"\\n]*"(?=[ \\t]*:)', "property"]],
        [["[a-z0-9_]+(?=[ \\t]*:)", "property"]],
      ],
      quotes: [
        ESCAPED,
        brackets("\\((?=[@{])"),
        theirs("@[a-z0-9_]+"),
        // Only code goes on after a dot: "I met @baker." ends a sentence.
        [[`(?:\\bshared${SPACE})?@[a-z0-9_]+`, "variable"]],
      ],
      code: [
        ESCAPED,
        brackets("\\("),
        theirs(VARIABLE),
        [[`(?:\\bshared${SPACE})?${VARIABLE}`, "variable"]],
        [[PATH_GOES_ON, "variable"]],
      ],
    },
  };
}
