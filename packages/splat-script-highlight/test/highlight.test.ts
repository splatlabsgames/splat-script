import assert from "node:assert/strict";
import test from "node:test";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";
import {
  createSplatScript,
  defineVocabulary,
  SCRIPT_FEATURES,
  type ScriptPartRole,
} from "@splatlabsgames/splat-script";
import hljs from "highlight.js";
import { createHighlighter } from "shiki";

import splatscript from "../src/highlightjs";
import { highlightjsLanguage, ROLE_LOOKS, shikiLanguage } from "../src/index";
import { highlightRules } from "../src/rules";
import splatscriptGrammar from "../src/shiki";
import { SPLAT_LABS_RULES } from "../src/splat-labs";
import {
  highlightjsPainter,
  shikiPainter,
  type Painted,
} from "./support/paint";
import { SCRIPTS, TOUR } from "./support/scripts";

const splat = createSplatScript(SPLAT_LABS, { features: SCRIPT_FEATURES });
const byHighlightjs = highlightjsPainter(splatscript);
const byShiki = shikiPainter(splatscriptGrammar);

/** What the first letter of `word` is, on the first line that has it. */
function roleOf(painted: Painted, source: string, word: string) {
  const lines = source.split("\n");
  const at = lines.findIndex((line) => line.includes(word));
  return painted[at]![lines[at]!.indexOf(word)];
}

/** The roles of the letters that show: a space has no color. */
function shown(painted: Painted, source: string) {
  const lines = source.split("\n");
  return painted.map((line, at) =>
    line.filter((_, letter) => lines[at]![letter] !== " "),
  );
}

test("the committed rules are what `pnpm grammar` writes", () => {
  assert.deepEqual(
    SPLAT_LABS_RULES,
    JSON.parse(JSON.stringify(highlightRules(SPLAT_LABS))),
  );
});

test("a pattern never captures: the two languages count its brackets", () => {
  const { lines, groups } = SPLAT_LABS_RULES;
  const all = [
    ...lines.map((line) => line.starts),
    ...Object.values(groups).flat(),
  ].flatMap((rule) =>
    "begin" in rule ? [rule.begin, rule.end] : rule.map(([pattern]) => pattern),
  );
  for (const pattern of all)
    assert.doesNotMatch(pattern.replace(/\\./g, ""), /\((?!\?)/);
});

test("highlight.js and Shiki color every letter of every script the same", () => {
  for (const script of SCRIPTS) {
    const painted = byHighlightjs(script);
    assert.deepEqual(
      shown(byShiki(script), script),
      shown(painted, script),
      script,
    );
    assert.deepEqual(
      painted.map((line) => line.length),
      script.split("\n").map((line) => line.length),
      "no letter is lost",
    );
  }
});

/** The part of a role's name that highlight.js's themes know. */
function visible(role: ScriptPartRole): string {
  if (role === "plain") return role;
  const name = ROLE_LOOKS[role].highlightjs;
  return /^(?:title\.function|variable\.language|[a-z_]+)/.exec(name)![0];
}

test("quotes, notes, {IDs} and @variables are what Splat Script reads", () => {
  let words = 0;
  let same = 0;
  for (const script of SCRIPTS) {
    const parsed = splat.roles(script);
    const painted = byHighlightjs(script);
    script.split("\n").forEach((line, at) => {
      for (const { 0: word, index } of line.matchAll(/\S+/g)) {
        const role = parsed[at]![index]!;
        const guess = painted[at]![index]!;
        words++;
        if (visible(role) === visible(guess)) same++;
        if (
          role === "text" ||
          role === "comment" ||
          (role === "variable" && word.startsWith("@")) ||
          (role === "id" && word.startsWith("{"))
        )
          assert.equal(guess, role, `"${word}" in: ${line}`);
      }
    });
  }
  // Without a parser the rest is a good guess.
  assert.ok(same / words > 0.94, `${same} of ${words} words look the same`);
});

test("each kind of line and value has its role", () => {
  const painted = byHighlightjs(TOUR);
  for (const [word, role] of [
    ["# The guard", "comment"],
    ["when I start", "event"],
    ["I start", "who"],
    ["@count = 0", "variable"],
    ["= 0", "set"],
    ["@score = 0", "variable"],
    ["= 0", "set"],
    ["2 blocks slowly", "number"],
    ["slowly", "adverb"],
    ["patrol", "mode"],
    ["log", "log"],
    ["dump", "log"],
    ["{Hero}", "id"],
    ["if my health", "block"],
    ["my health", "who"],
    ["health", "property"],
    ["< 50", "comparison"],
    [">= 3", "comparison"],
    ["and @count", "join"],
    ["say", "step"],
    ['"Stop', "text"],
    ["# a note", "comment"],
    ["chase", "mode"],
    ["for 2 seconds", "option"],
    ["shared", "remember"],
    ["repeat 3", "loop"],
    ["dance", "function"],
    ["add 3", "remember"],
    ["learn to", "learn"],
    ["give back", "learn"],
    ["import", "learn"],
    ["local", "learn"],
    ["the words in", "function"],
    ['exit "Nowhere', "step"],
    ["exit the cave", "function"],
    ["the json of", "function"],
    ["the lines of", "function"],
    ["the names in", "function"],
    ["the values in", "function"],
    ["split @answer", "function"],
    ["join @parts", "function"],
    ['", "', "text"],
    ["pad left", "function"],
    ["left @score", "function"],
    ["format @number", "function"],
    ["@number = @cost", "variable"],
    ["contains @answer", "function"],
    ["starts with", "function"],
    ['with @answer, "go"', "function"],
    ["find @answer", "function"],
    ["ends with @line", "function"],
    ["find the key", "function"],
    ["the timestamp", "function"],
    ["timestamp)", "function"],
    ["date parts", "function"],
    ["parts (the", "function"],
    ["add time @party", "function"],
    ["time between", "function"],
    ["between @now", "function"],
    ["format date", "function"],
    ["date @later", "function"],
    ['"D MMM', "text"],
    ["timestamp - @start", "property"],
    ["format duration", "function"],
    ["duration @took", "function"],
    ["the minute", "function"],
    ["minute ==", "function"],
    ["read date", "function"],
    ["make date 2027", "function"],
    ["make date night", "function"],
    ["write the json", "step"],
    ["json of @people", "step"],
    ['to "people.json', "option"],
    ["before test", "event"],
    ['when testing "counts up"', "event"],
    ['"counts up"', "text"],
    ["after testing", "event"],
    ["local @rung", "learn"],
    ["@rung = spy", "variable"],
    ["= spy", "set"],
    ['spy on when "alarm"', "function"],
    ['on when "alarm"', "function"],
    ['when "alarm"', "event"],
    ['broadcast "alarm" with', "step"],
    ["with @loud = yes", "option"],
    ["and go", "adverb"],
    ["parent", "step"],
    ["message @loud", "who"],
    ["sender name", "who"],
    ['name != "Bell"', "property"],
    ["message 1st", "who"],
    ["1st value", "number"],
    ["stop the message", "step"],
    ["do when I start", "step"],
    ["parent when I am hurt", "step"],
    ["when I am hurt", "event"],
    ["with @by", "option"],
    ["parent cheer", "step"],
    ["cheer loudly", "function"],
    ["do @rung", "step"],
    ["@rung.happy", "variable"],
    ["@sum = spy on sum up", "variable"],
    ["spy on sum up", "function"],
    ["on sum up", "function"],
    ["sum up", "function"],
    ["@sum.answers", "variable"],
    ["do @sum with", "step"],
    ["@sum with 1, 2", "variable"],
    ["with 1, 2", "option"],
    ["1, 2", "number"],
    ["@sum.gave", "variable"],
  ] as const)
    assert.equal(roleOf(painted, TOUR, word), role, word);
});

test("a game with a window has the window's words colored", () => {
  const windowed = defineVocabulary({
    name: "windowed",
    ownerTraits: [
      {
        key: "who",
        values: {
          robot: { name: "robots" },
          screen: { name: "the window" },
        },
      },
    ],
    window: { owner: { who: ["screen"] } },
  });
  const paint = highlightjsPainter(highlightjsLanguage(windowed));
  const source = [
    'my title = "Village"',
    "when I resize",
    "  show",
    "  {Window} width = 640",
    "end",
  ].join("\n");
  const painted = paint(source);
  for (const [word, role] of [
    ["title", "property"],
    ["when", "event"],
    ["resize", "event"],
    ["show", "step"],
    ["width", "property"],
    ["640", "number"],
  ] as const)
    assert.equal(roleOf(painted, source, word), role, word);
  // A game without one doesn't know them.
  const plain = highlightjsPainter(
    highlightjsLanguage(defineVocabulary({ name: "plain" })),
  )(source);
  assert.notEqual(roleOf(plain, source, "show"), "step");
});

test("a list and a record are colored by what they hold, over their lines", () => {
  const source = [
    "when I start",
    '  @names = ["Larry", "Moe", yes]',
    "  @room = {{",
    '    name: "Cellar", # a note',
    '    exits: ["up", {{ steps: 12 }}],',
    '    "Mill door": {{ locked: yes, key: @brass }},',
    "  }}",
    '  greet with ["Ann", {Hero}], 3',
    "  patrol",
    "end",
  ].join("\n");
  const parsed = splat.roles(source);
  for (const paint of [byHighlightjs, byShiki]) {
    const painted = paint(source);
    for (const [word, role] of [
      ['"Larry"', "text"],
      ["yes]", "number"],
      ["name:", "property"],
      ['"Cellar"', "text"],
      ["# a note", "comment"],
      ["exits:", "property"],
      ['"up"', "text"],
      ["steps:", "property"],
      ["12", "number"],
      ['"Mill door"', "property"],
      ["locked:", "property"],
      ["key:", "property"],
      ["@brass", "variable"],
      ['"Ann"', "text"],
      ["{Hero}", "id"],
      ["patrol", "mode"],
    ] as const) {
      assert.equal(roleOf(painted, source, word), role, word);
      assert.equal(roleOf(parsed, source, word), role, `parser: ${word}`);
    }
    // Its brackets and commas have no color, and none is taken for an ID.
    for (const sign of ["[", "{{", "}}", "]"])
      assert.equal(roleOf(painted, source, sign), "plain", sign);
  }
  // One left open goes on, as the parser has it; a list in quotes is words.
  assert.equal(byHighlightjs('@a = [\n"b"')[1]![0], "text");
  assert.equal(byHighlightjs('say "[1, 2]"')[0]![5], "text");
});

test("import, local, exit and write are words of the language only where they work", () => {
  for (const [line, role] of [
    ['import "treasure"', "learn"],
    ["import goods", "function"],
    ["local @n = 0", "learn"],
    ["local shared @n = 0", "learn"],
    ["local news", "function"],
    ["exit", "step"],
    ["exit # done", "step"],
    ['exit "Bye", 1', "step"],
    ["exit @code", "step"],
    ["exit -1", "step"],
    ["exit the cave", "function"],
    ["exits", "function"],
    ['write the json of @a to "a.json"', "step"],
    ["write the jsonp of @a", "function"],
    ["write letters", "function"],
  ] as const)
    for (const paint of [byHighlightjs, byShiki])
      for (const ending of ["", "\nend", "\r\nend"])
        assert.equal(paint(`  ${line}${ending}`)[0]![2], role, line);
});

test("a path is colored as one variable, but for what is in quotes or brackets", () => {
  for (const [line, colored] of [
    ["@people.Baker.met = yes", ["@people.Baker.met"]],
    ["shared @people.@who.met = yes", ["@people.@who.met"]],
    ["@months.2 = @b.count - 1", ["@months.2", "@b.count"]],
    ['@doors."Mill door".open = yes', ["@doors", ".open"]],
    ["@rows.(@n + 1).seen.by = yes", ["@rows", "@n", ".seen.by"]],
    ["@rows.(@quest.giver).met = yes", ["@rows", "@quest.giver", ".met"]],
    ["remove @people.Baker", ["@people.Baker"]],
    ["repeat for @a, @b in @p.q", ["@a", "@b", "@p.q"]],
    ["{Guard} @bag.when = yes", ["@bag.when"]],
    // In quotes too, where only code goes on after a dot.
    ['say "I met @name."', ["@name"]],
    ['log "@baker.hello (@baker.hello)"', ["@baker", "@baker.hello"]],
    ['log "((@a.b + 1) * @c.d).e"', ["@a.b", "@c"]],
    ['log "(@rows.(@n + 1).seen).b"', ["@rows", "@n", ".seen"]],
    [String.raw`log "(@x.\"Mill door\".open)."`, ["@x", ".open"]],
    ['log "{Guard} has {Guard}\'s @coins"', ["@coins"]],
    ['say "Hi (@name" # @note', ["@name"]],
    // A "\\" keeps the letter after it.
    [String.raw`log "\@name is @name"`, ["@name"]],
    [String.raw`log "\\@name, \(@a.b)"`, ["@name", "@a"]],
    [String.raw`log "He said \"@hi\"" # @note`, ["@hi"]],
  ] as const) {
    const read = splat.roles(`when I start\n  ${line}`)[1]!;
    for (const roles of [
      byHighlightjs(`  ${line}`)[0]!,
      byShiki(`  ${line}`)[0]!,
      read,
    ]) {
      const pieces = [...line]
        .map((letter, at) => (roles[at + 2] === "variable" ? letter : "\n"))
        .join("")
        .split("\n")
        .filter(Boolean);
      assert.deepEqual(pieces, colored, line);
    }
  }
});

test("a comma never changes the next line into a continuation", () => {
  const script = 'patrol "a",\n  if then\nwhen I start';
  for (const paint of [byHighlightjs, byShiki])
    for (const ending of [script, script.replace(/\n/g, "\r\n")]) {
      const [, second, third] = paint(ending);
      assert.equal(second![2], "block");
      assert.equal(third![0], "event");
    }
  // An empty line ends it. (Shiki doesn't show a grammar its empty lines.)
  assert.equal(byHighlightjs("patrol,\n\nif @a == 1")[2]![0], "block");
});

test("a quote left open ends with its line", () => {
  for (const paint of [byHighlightjs, byShiki])
    assert.equal(paint('say "Hello\nwhen I start')[1]![0], "event");
});

test('words between """ marks go on over lines, as Splat Script reads them', () => {
  const script = [
    "when I start",
    '  say """',
    "    Hi @name, # no note",
    '    when I "start"',
    '    """, "green" # a note',
    '  say """She said "hi".""" # a note',
    '  say """a"""" # a note',
    "  patrol",
    "end",
  ].join("\n");
  const read = splat.roles(script);
  const lines = script.split("\n");
  for (const paint of [byHighlightjs, byShiki]) {
    const painted = paint(script);
    // The words, the @variable in them, and the notes after them.
    for (const at of [2, 3, 4, 5, 6])
      lines[at]!.split("").forEach((letter, index) => {
        const role = read[at]![index]!;
        if (letter !== " " && ["text", "comment", "variable"].includes(role))
          assert.equal(
            painted[at]![index],
            role,
            `"${letter}" at ${index} in: ${lines[at]}`,
          );
      });
    assert.equal(painted[1]![lines[1]!.indexOf('"')], "text");
    // The lines after them are lines again.
    assert.equal(painted[7]![2], read[7]![2]);
    assert.notEqual(painted[8]![0], "text");
  }
  // Left open, they take the rest of the script.
  for (const paint of [byHighlightjs, byShiki])
    assert.equal(paint('say """Hello\nwhen I start')[1]![0], "text");
});

test("another game's words get their colors, and Splat Labs' don't", () => {
  const robots = defineVocabulary({
    name: "robots",
    words: [
      {
        id: "roll",
        kind: "mode",
        patterns: ["roll"],
        example: "roll",
        help: "Roll.",
      },
    ],
  });
  const script = "roll\nchase";
  for (const paint of [
    highlightjsPainter(highlightjsLanguage(robots)),
    shikiPainter(shikiLanguage(robots)),
  ])
    assert.deepEqual(
      paint(script).map((line) => line[0]),
      ["mode", "function"],
    );
  assert.deepEqual(
    byHighlightjs(script).map((line) => line[0]),
    ["function", "mode"],
  );
});

test("a game with no words of its own still colors the language", () => {
  const none = defineVocabulary({ name: "none" });
  const script = "when I start\n  @a = 1 # note\nstep";
  const painted = highlightjsPainter(highlightjsLanguage(none))(script);
  assert.deepEqual(shikiPainter(shikiLanguage(none))(script), painted);
  assert.equal(painted[0]![0], "event");
  assert.equal(painted[1]![2], "variable");
});

test("highlight.js takes the language, and never guesses it", () => {
  hljs.registerLanguage("splatscript", splatscript);
  const { value } = hljs.highlight('when I start\n  say "Hi & bye"', {
    language: "splat-script",
  });
  assert.equal(
    value,
    '<span class="hljs-keyword event_">when <span class="hljs-variable language_">I</span> start</span>\n' +
      '  <span class="hljs-title function_ step__">say <span class="hljs-string">&quot;Hi &amp; bye&quot;</span></span>',
  );
  assert.notEqual(hljs.highlightAuto(TOUR).language, "splatscript");
});

test("Shiki takes the grammar, by either name", async () => {
  const shiki = await createHighlighter({
    langs: [splatscriptGrammar],
    themes: ["github-light"],
  });
  for (const lang of ["splatscript", "splat-script"])
    assert.match(
      shiki.codeToHtml("when I start", { lang, theme: "github-light" }),
      /<span style="color:#D73A49">when <\/span>/,
    );
  shiki.dispose();
});

test("a theme colors a variable, and the same in quotes", async () => {
  const themes = [
    "github-dark",
    "github-dark-default",
    "github-light",
    "dark-plus",
    "light-plus",
    "one-dark-pro",
    // Knows no parameters, so it is asked for the second name.
    "solarized-dark",
  ] as const;
  const shiki = await createHighlighter({
    langs: [splatscriptGrammar],
    themes: [...themes],
  });
  for (const theme of themes) {
    const { tokens, fg } = shiki.codeToTokens(
      String.raw`log "Hi @name, \@name" + @name`,
      // Shiki's type only has the languages it comes with.
      { lang: "splatscript" as "text", theme },
    );
    const line = tokens[0]!;
    const colorOf = (text: string, among = line) =>
      among.find((token) => token.content.includes(text))!.color;
    const variable = colorOf("@name", [...line].reverse());
    assert.notEqual(variable?.toLowerCase(), fg?.toLowerCase(), theme);
    assert.equal(colorOf("@name"), variable, theme);
    assert.notEqual(colorOf("Hi"), variable, theme);
    assert.equal(colorOf(String.raw`\@name`), colorOf("Hi"), theme);
  }
  shiki.dispose();
});

test("a long script is quick to color", () => {
  const long = TOUR.repeat(100);
  const start = performance.now();
  byHighlightjs(long);
  const took = performance.now() - start;
  assert.ok(took < 2000, `${Math.round(took)} ms`);
});

test("symbolic comparison and binding operators agree in both highlighters", () => {
  for (const paint of [byHighlightjs, byShiki]) {
    for (const operator of ["==", "!=", "<", "<=", ">", ">="]) {
      const source = `if 2 ${operator} @count`;
      const roles = paint(source)[0]!;
      const start = source.indexOf(operator);
      assert.deepEqual(
        roles.slice(start, start + operator.length),
        Array(operator.length).fill("comparison"),
      );
    }
    const source = 'broadcast "alarm" with @count = 3, @name = "is under 5"';
    const roles = paint(source)[0]!;
    for (const match of source.matchAll(/=/g))
      assert.equal(roles[match.index], "set");
    assert.equal(roles[source.indexOf("is under")], "text");
    assert.notEqual(paint("if @count === 3")[0]![10], "comparison");
  }
});
