# Changelog

All notable changes to `@splatlabsgames/splat-script` are listed here. While the
version starts with `0.`, any release may change the API.

## Unreleased

## 0.4.0 (2026-12-28)

- Keep literal game events such as `when the game is over` distinct from value comparison operators.

- Breaking: every normal parser and player entry now requires the canonical grammar and explicit block endings. `parseStrict` is an alias, and legacy reading remains confined to the migration entry.

- Correct the function-placement diagnostic to suggest a current assignment.

- Convert family-count comparisons in challenge tests while verifying their original execution tree.

- Preserve saved random choices and trigger identity during explicit state migration; validate active told continuations before resuming. Convert grouped-call comparisons and preserve unnamed test labels.

- Preserve existing symbolic comparison operators when conversion lacks context or encounters another invalid line.

- Read own-variable types from canonical assignments and keep setting colors and retired-syntax suggestions consistent with the new grammar.

- Version compiled continuations and preserve incompatible saves until explicit migration; verify instruction layouts before upgrading saved frames.

- Use the vocabulary-aware condition reader and player for all checks; remove the separate experimental `parseStrictCondition` parser.

- Add the optional migration entry and `splat-script-migrate` CLI with owner-aware validation, explicit review states, and non-overwriting file output.

- Correct migration of logged checks and text comparisons, preserving game direction predicates and quoted text.
- Align the specification examples and operator reference with canonical bindings and comparisons.

## 0.3.1 (2026-12-27)

- Added `SCRIPT_SYNTAX_VERSION` and `SplatScript.syntaxVersion` so saved
  content and compiler caches can carry a grammar-generation boundary.
- Added `parseStrict` and `strictSyntaxProblems` as an explicit strict-runtime
  boundary; retired phrase spellings are rejected before the legacy reader runs.
- The reader now accepts canonical symbolic assignment and comparison forms
  (`=`, `==`, `!=`, `<=`, and `>=`) alongside the migration converter.
- Added the strict condition parser used by syntax migration work. It keeps
  comparison operators symbolic (`==`, `!=`, `<`, `<=`, `>`, `>=`), parses
  `not`/`and`/`or` with fixed precedence, and reports source spans for invalid
  conditions.
- Added `convertScript`, a deterministic first migration pass for comparison
  aliases, simple variable assignments and labeled block endings. Ambiguous
  predicates remain marked for review instead of being guessed.

## 0.3.0 (2026-12-27)

- **A player.** `@splatlabsgames/splat-script/player` runs scripts, for any
  game: `createScriptPlayer(splat, { … })` takes what the game's own steps,
  events, checks and properties do, and does the rest. It is the player the
  Splat Labs games run on.
- A word can say `secret: true` beside `own: true`: its `{variable}` is the
  script's own, and no other script can read or change it.
- `defineVocabulary` says so when a step's pattern ends in `for {seconds}`, which
  could never be matched: the language reads that itself (`forIsSeconds`).
- The specification said a trigger's values can be read in a function the rule
  calls. They can't: hand them to the function.

## 0.2.2 (2026-12-27)

- The language now has a written
  [specification](https://github.com/splatlabsgames/splat-script/blob/main/packages/splat-script/spec/README.md).
  It is in the repository, not in the package.
- A function in brackets in quotes, `"It is (double with 2)"`, now gets a tip,
  `words.function-plain`. Only brackets that start with a `@variable` or an `{ID}`
  are code there, so it shows just as it's written, and nothing said so.
- The help for `when "alarm"` named `trigger who`, which doesn't exist. It is
  `trigger name`.
- The help for `stop triggering` said it skips the rest of its own rule. It
  doesn't: it keeps the trigger from the scripts that haven't heard it yet, and
  now says so.

## 0.2.1 (2026-12-27)

- Published by GitHub Actions from now on, with a signed record of the code it
  was built from.

## 0.2.0 (2026-12-26)

Splat Script reads scripts, for any game. Everything that reads a script
without running it moved out of the Splat Labs game engine: the lexer, the
reader and its checks, the formatter, the colors and the blocks.

- **Vocabularies.** A game says what its scripts can say with
  `defineVocabulary`: its owners, words, slots, entities, properties, checks
  and messages, as plain data, plus `hooks` for the few rules data can't say.
  `createSplatScript(vocabulary)` makes the language for that game. Two games
  can be read side by side: nothing is kept outside the instance.
- **Reading.** `splat.parse(source, { owner, … })` gives a script's rules and
  steps and every problem with it. It never throws.
- **Messages with codes.** Every problem has a `code` that never changes and
  the `data` its words were made from. A vocabulary's `messages` can give any
  code other words, or another language.
- **Editor tools.** `splat.format`, `splat.roles` (colors), `splat.blocks`,
  and the functions that change a script block by block (`moveBlock`,
  `addWords`, `withSlot` and the rest).
- **Data only.** `vocabularyData` gives a vocabulary without its hooks, as
  JSON. An instance made from it formats and colors the same.
- The language's own words (`@count is 0`, `when "alarm"`, `trigger`, `wait`,
  `log`, lists and functions) need no vocabulary: `SCRIPT_CORE_WORDS`.
- Values, types and the built-in functions (`scriptValueType`,
  `SCRIPT_BUILTINS`, `scriptTypeFits` and the rest).

## 0.1.0 (not published)

The first pieces of Splat Script, moved out of the Splat Labs game engine:

- Token types: `ScriptToken`, `ScriptRawToken`, `ScriptSymbolToken`,
  `FunctionArg`, `ScriptLexProblem`.
- Math: `foldScriptMath` reads the sums in a line's tokens, and
  `scriptMathValue` works one out.
- Timing: `readTimingFunction` and `scriptTimingValue`, for timings written the
  way CSS writes them (`ease-in`, `cubic-bezier(…)`, `linear(…)`, `steps(…)`).
