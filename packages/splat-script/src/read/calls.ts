/**
 * Reading a step line: its phrase, the functions it uses for their values
 * (which run before it), calls to the script's own functions, and checks
 * kept as values.
 */
import { SCRIPT_RECORD_DEPTH } from "../records";
import type { ScriptFamilyRule, ScriptLearned, ScriptOwnCall } from "../ast";
import {
  readScriptBuiltin,
  scriptBuiltinFile,
  scriptBuiltinMiswritten,
  scriptBuiltinName,
  scriptBuiltinNamed,
  scriptFilterNamed,
  scriptFilterNames,
} from "../builtins";
import { readScriptCondition } from "../conditions";
import {
  isScriptFileNameWorkedOut,
  SCRIPT_FILE_ENDINGS,
  type ScriptFileAs,
  scriptFileNameProblem,
  type ScriptFileRead,
} from "../files";
import {
  lexScript,
  readPropertyVariable,
  SCRIPT_RESULT_MARK,
  scriptVariableShown,
} from "../lexer";
import { isWordToken, scopedVariables, type ScriptLine } from "../lines";
import { isScriptCallGroup, isScriptMath, type ScriptMathSide } from "../math";
import {
  type PhraseToken,
  phraseTokens,
  readScriptPhrase,
  type ScriptCall,
  type ScriptValueArg,
  wordsVariable,
} from "../phrases";
import { readPathVariable } from "../paths";
import type { ScriptProblem, ScriptSaid } from "../problems";
import { scriptTestText } from "../test-text";
import type { ScriptOwner } from "../words";
import { ownerIsAny, StatementReader } from "./statement-base";
import {
  callValue,
  callValues,
  valuesByName,
  wordOf,
  writtenList,
} from "./statement-helpers";

/** The brackets in some words that aren't inside others, each "(…)" whole. */
function outerBrackets(text: string): string[] {
  const found: string[] = [];
  let level = 0;
  let open = 0;
  for (let at = 0; at < text.length; at += 1) {
    if (text[at] === "(" && (level += 1) === 1) open = at;
    else if (text[at] === ")" && level > 0 && (level -= 1) === 0)
      found.push(text.slice(open, at + 1));
  }
  return found;
}

/** "the lines in "riddles.txt"": the words of a file take "of". */
/** Words other languages have for yes, no and nothing. */
const WRITTEN_WORDS: ReadonlyMap<string, string> = new Map([
  ["true", "yes"],
  ["false", "no"],
  ["null", "nothing"],
]);

const IN_FOR_OF = /\b(json|text|lines)\s+in\b/i;

/** "the keys in @prices": what a record has are names. */
const KEYS_IN = /\bkeys(\s+in\b)/i;

export abstract class CallReader extends StatementReader {
  /** The game's scripts can read and write files. */
  protected readonly hasFiles = this.splat.features.has("files");

  /** What is wrong with a file's name that is written out, if anything. */
  protected fileNameProblem(
    name: ScriptValueArg | undefined,
    as: ScriptFileAs,
  ): ScriptSaid | undefined {
    if (typeof name !== "string" || isScriptFileNameWorkedOut(name))
      return undefined;
    const wrong = scriptFileNameProblem(name, as);
    return (
      wrong &&
      this.say(wrong === "ending" ? "file.needs-ending" : "file.bad-name", {
        name,
        ending: SCRIPT_FILE_ENDINGS[as],
      })
    );
  }

  /**
   * Whether a line has no slip in how it asks for a file or a record's
   * names, after saying so: "keys" for "names", "in" for "of", or writing
   * what can only be read.
   */
  protected fileWordsFit(line: ScriptLine): boolean {
    for (const [at, token] of line.tokens.entries()) {
      const named = line.tokens[at + 2];
      if (
        isWordToken(token, "keys") &&
        isWordToken(line.tokens[at + 1], "in") &&
        named?.type === "variable"
      ) {
        this.error(
          line,
          this.say("record.says-names", { name: named.value }),
          line.text.text.replace(KEYS_IN, "names$1"),
        );
        return false;
      }
    }
    if (!this.hasFiles) return true;
    for (const [at, token] of line.tokens.entries()) {
      const as = wordOf(token);
      if (as !== "json" && as !== "text" && as !== "lines") continue;
      const next = line.tokens[at + 2];
      if (
        isWordToken(line.tokens[at + 1], "in") &&
        (next?.type === "text" || next?.type === "variable")
      ) {
        this.error(
          line,
          this.say("file.says-of", { what: as }),
          line.text.text.replace(IN_FOR_OF, "$1 of"),
        );
        return false;
      }
      if (
        as !== "json" &&
        at === 1 &&
        isWordToken(line.tokens[0], "write") &&
        isWordToken(line.tokens[2], "of")
      ) {
        this.error(line, this.say("file.only-json"));
        return false;
      }
      // Words in quotes can hold a @variable, so its name can be worked out.
      const name = line.tokens.at(-1);
      if (
        as === "json" &&
        at === 1 &&
        isWordToken(line.tokens[0], "write") &&
        isWordToken(line.tokens.at(-2), "to") &&
        name?.type === "variable"
      ) {
        this.error(line, this.say("file.needs-quotes"));
        return false;
      }
    }
    return true;
  }

  /**
   * "my @lines = the lines of "riddles.txt"", at the top of a script: the
   * file, and the line with nothing in its place. Null when it can't be
   * read (the problem is reported), undefined when the line reads no file.
   */
  protected readSetupFile(
    line: ScriptLine,
  ): { line: ScriptLine; from: ScriptFileRead } | null | undefined {
    if (!this.fileWordsFit(line)) return null;
    const at = line.tokens.findIndex((token) => isWordToken(token, "is")) + 1;
    const value = line.tokens.slice(at);
    const word = at > 0 && scriptBuiltinNamed(value, this.hasFiles);
    const as = word && scriptBuiltinFile(word.id);
    if (!as) return undefined;
    const [, , named, ...more] = value;
    if (
      named?.type !== "text" ||
      more.length ||
      isScriptFileNameWorkedOut(named.value)
    ) {
      this.error(
        line,
        this.say("file.needs-written-name", {
          what: as,
          ending: SCRIPT_FILE_ENDINGS[as],
        }),
      );
      return null;
    }
    const misnamed = this.fileNameProblem(named.value, as);
    if (misnamed) {
      this.error(line, misnamed);
      return null;
    }
    const { line: number, start, end } = named;
    return {
      line: {
        ...line,
        tokens: [
          ...line.tokens.slice(0, at),
          { type: "word", value: "nothing", line: number, start, end },
        ],
      },
      from: { as, name: named.value },
    };
  }

  /**
   * A step line, and what the game's own code makes of it: it may change
   * the step, or say why it can't go here (the step is then null).
   */
  protected readStep(line: ScriptLine) {
    const call = this.readStepPhrase(line);
    return call && this.hooks.step
      ? this.hooks.step(call, line, this.reading, "step")
      : call;
  }

  /**
   * A step line's phrase. In a function every script can call, a step may
   * be any owner's (a step the caller can't do is skipped when it runs).
   */
  protected readStepPhrase(line: ScriptLine) {
    const whether = this.readWhether(line);
    if (whether !== undefined) return whether;
    const test = this.readTest(line);
    if (test !== undefined) return test;
    const own = this.hooks.read?.(line, this.reading);
    if (own !== undefined) return own;
    const read = (owner: ScriptOwner, problems: ScriptProblem[]) =>
      readScriptPhrase(
        this.splat,
        line.tokens,
        { ...line.text, number: line.number },
        ["mode", "step", "look", "remember"],
        owner,
        problems,
      );
    const readers = this.splat.vocabulary.sharedReaders;
    if (!this.inSharedWord || !readers) return read(this.owner, this.problems);
    for (const traits of readers) {
      const scratch: ScriptProblem[] = [];
      const call = read(
        { ...this.owner, traits: { ...this.owner.traits, ...traits } },
        scratch,
      );
      if (call && !scratch.some((problem) => problem.severity === "error")) {
        this.problems.push(...scratch);
        return call;
      }
    }
    return read(this.owner, this.problems);
  }

  /**
   * "@big is whether @count is over 3": a check's answer, yes or no,
   * stored when the line runs.
   * Undefined when the line isn't one; null when the check can't be read
   * (the problem is reported).
   */
  protected readWhether(line: ScriptLine): ScriptCall | null | undefined {
    const [into, is, whether, ...rest] = line.tokens;
    if (
      into?.type !== "variable" ||
      !isWordToken(is, "is") ||
      !isWordToken(whether, "whether")
    )
      return undefined;
    if (rest.length === 0) {
      this.error(
        line,
        this.say("whether.needs-check", {
          variable: scriptVariableShown(this.splat, into.value),
          check: this.examples.check,
        }),
      );
      return null;
    }
    const checked: ScriptProblem[] = [];
    const condition = readScriptCondition(
      this.splat,
      rest,
      { ...line.text, number: line.number },
      this.owner,
      checked,
    );
    this.problems.push(...checked);
    if (!condition) return null;
    return {
      word: "set_whether",
      args: { variable: into.value, condition },
      line: line.number,
    };
  }

  /**
   * `test if @count is over 3`, or with a name to show, `test "The door
   * is open" if …`: a check that reports whether it held and changes
   * nothing.
   * Undefined when the line isn't one, so a word a kid named "test" still
   * works; null when the check can't be read (the problem is reported).
   */
  protected readTest(line: ScriptLine): ScriptCall | null | undefined {
    const [test, second, third] = line.tokens;
    if (!isWordToken(test, "test")) return undefined;
    const named = second?.type === "text" && isWordToken(third, "if");
    if (!named && !isWordToken(second, "if")) return undefined;
    const rest = line.tokens.slice(named ? 3 : 2);
    if (rest.length === 0) {
      this.error(line, this.say("test.needs-check"));
      return null;
    }
    if (named && second.value.includes("\n")) {
      this.error(line, this.say("test.name-one-line"));
      return null;
    }
    const checked: ScriptProblem[] = [];
    const condition = readScriptCondition(
      this.splat,
      rest,
      { ...line.text, number: line.number },
      this.owner,
      checked,
    );
    this.problems.push(...checked);
    if (!condition) return null;
    return {
      word: "test",
      args: {
        text: (scriptTestText(line.text.text) ?? "").slice(0, 200),
        condition,
      },
      line: line.number,
    };
  }

  /**
   * A call to a word of your own, with its values: undefined when the line
   * isn't one, null when it is but has a mistake (reported).
   */
  protected readOwnCall(line: ScriptLine): ScriptOwnCall | null | undefined {
    const call = this.readCallOf(line.tokens, this.knownByLength, line);
    return call ? { type: "call", ...call, line: line.number } : call;
  }

  /**
   * A line with the functions it uses for their values taken out of it
   * ("@x is 1 + (double with 2)", "if sum with 1, 2 is 3"): each is a
   * call to run before the line, in order, with a "result" token left in
   * its place. A function in brackets can go anywhere a value can; one
   * that is a line's whole value needs no brackets. `failed` when one
   * can't be read (the problem is reported).
   */
  protected expandCalls(line: ScriptLine): {
    line: ScriptLine;
    calls: ScriptOwnCall[];
    failed: boolean;
  } {
    this.expanded.add(line.number);
    const calls: ScriptOwnCall[] = [];
    let failed = false;
    const fail = (message: ScriptSaid) => {
      if (!failed) this.error(line, message);
      failed = true;
    };
    /** Whether tokens start with a function's name, or a built-in's. */
    const named = (tokens: readonly PhraseToken[]) =>
      scriptBuiltinNamed(tokens, this.hasFiles) !== undefined ||
      this.knownByLength.some((word) =>
        word.parts.every((part, index) => isWordToken(tokens[index], part)),
      );
    /** The function `tokens` write, run before the line: its place. */
    const call = (tokens: readonly PhraseToken[]): number => {
      const thenAt = tokens.findIndex((token) => isWordToken(token, "then"));
      if (thenAt >= 0) return filtered(tokens, thenAt);
      let resolved = resolve(tokens);
      const reads = scriptBuiltinNamed(resolved, this.hasFiles);
      const file = reads && scriptBuiltinFile(reads.id);
      // A file's name may be made of code, wherever the function is.
      if (file) resolved = resolved.map(quotedCode);
      if (failed) return 0;
      const builtin = readScriptBuiltin(
        resolved,
        this.splat.message,
        this.hasFiles,
      );
      if (builtin && "error" in builtin) {
        fail({
          code: builtin.code,
          data: builtin.data,
          message: builtin.error,
        });
        return 0;
      }
      const misnamed = file && this.fileNameProblem(builtin?.values[0], file);
      if (misnamed) {
        fail(misnamed);
        return 0;
      }
      const read = builtin
        ? { name: scriptBuiltinName(builtin.id), values: builtin.values }
        : this.readCallOf(resolved, this.knownByLength, line);
      const miswritten =
        read === undefined ? scriptBuiltinMiswritten(resolved) : undefined;
      if (miswritten) fail(this.say(miswritten.code, miswritten.data));
      else if (read === undefined)
        fail(
          named(tokens)
            ? this.say("call.needs-with")
            : this.say("call.unknown-function", {
                name: tokens
                  .flatMap((token) =>
                    token.type === "word" ? [token.value] : [],
                  )
                  .join(" "),
              }),
        );
      if (!read) {
        failed = true;
        return 0;
      }
      calls.push({
        type: "call",
        ...read,
        line: line.number,
        result: calls.length,
      });
      return calls.length - 1;
    };
    /**
     * A value and the filters after it ("@name then reverse then upper
     * case"): each filter a call run before the line, given the value
     * before it, the last one's place the answer.
     */
    const filtered = (tokens: readonly PhraseToken[], thenAt: number) => {
      const head = resolve(tokens.slice(0, thenAt));
      let value: ScriptValueArg | undefined =
        head.length === 1 ? callValue(head[0]) : undefined;
      if (value === undefined && named(head)) value = { result: call(head) };
      if (value === undefined) {
        fail(
          head.length === 0
            ? this.say("then.needs-value")
            : this.say("then.one-value"),
        );
        return 0;
      }
      if (failed) return 0;
      let at = thenAt;
      let last = 0;
      while (at < tokens.length) {
        const next = tokens.findIndex(
          (token, index) => index > at && isWordToken(token, "then"),
        );
        const part = tokens.slice(at + 1, next < 0 ? tokens.length : next);
        const filter = scriptFilterNamed(part);
        // A kid's own: "learn the filter shout with @words" is the function
        // "filter shout" (lines leave "the" out).
        const own = filter
          ? undefined
          : this.knownByLength.find(
              (word) =>
                word.params.length === 1 &&
                word.parts.length === part.length + 1 &&
                word.parts[0] === "filter" &&
                part.every((token, index) =>
                  isWordToken(token, word.parts[index + 1]),
                ),
            );
        if (own && this.inTwoLibraries(own.name, line)) {
          failed = true;
          return 0;
        }
        if (own) {
          calls.push({
            type: "call",
            name: own.name,
            values: [value],
            line: line.number,
            result: calls.length,
          });
          last = calls.length - 1;
          value = { result: last };
          at = next < 0 ? tokens.length : next;
          continue;
        }
        if (!filter) {
          const written = part
            .map((token) =>
              "value" in token && typeof token.value !== "object"
                ? String(token.value)
                : "…",
            )
            .join(" ");
          fail(
            part.length
              ? this.say("then.unknown-filter", {
                  name: written,
                  filters: scriptFilterNames(),
                })
              : this.say("then.needs-filter"),
          );
          return 0;
        }
        calls.push({
          type: "call",
          name: scriptBuiltinName(filter),
          values: [value],
          line: line.number,
          result: calls.length,
        });
        last = calls.length - 1;
        value = { result: last };
        at = next < 0 ? tokens.length : next;
      }
      return last;
    };
    const side = (math: ScriptMathSide): ScriptMathSide => {
      if (isScriptCallGroup(math))
        return {
          result: call(
            scopedVariables(
              phraseTokens(this.splat, math.call as PhraseToken[]),
            ),
          ),
        };
      if (isScriptMath(math))
        return { ...math, left: side(math.left), right: side(math.right) };
      return math;
    };
    /** Tokens with each function in brackets run, and its result there. */
    const resolve = (tokens: readonly PhraseToken[]): PhraseToken[] =>
      tokens.map((token): PhraseToken => {
        if (token.type === "group" && token.condition)
          return {
            ...token,
            tokens: resolveCondition(
              scopedVariables(
                phraseTokens(this.splat, token.tokens as PhraseToken[]),
              ),
            ),
          };
        if (token.type === "group")
          return {
            type: "result",
            value: call(
              scopedVariables(
                phraseTokens(this.splat, token.tokens as PhraseToken[]),
              ),
            ),
            line: token.line,
            start: token.start,
            end: token.end,
          };
        if (token.type === "math") {
          const value = side(token.value);
          return isScriptMath(value) ? { ...token, value } : token;
        }
        if (token.type === "written")
          return {
            type: "result",
            value: written(token),
            line: token.line,
            start: token.start,
            end: token.end,
          };
        return token;
      });
    /**
     * A list written in square brackets or a record written in two braces,
     * made before the line: its place.
     */
    let writtenDepth = 0;
    const written = (
      token: Extract<PhraseToken, { type: "written" }>,
    ): number => {
      const values: ScriptValueArg[] = [];
      const names = new Set<string>();
      writtenDepth += 1;
      if (writtenDepth === SCRIPT_RECORD_DEPTH + 1)
        fail(this.say("written.too-deep", { max: SCRIPT_RECORD_DEPTH }));
      for (const part of token.parts) {
        const tokens = resolve(
          scopedVariables(
            phraseTokens(this.splat, part.tokens as PhraseToken[]),
          ),
        );
        const only = tokens.length === 1 ? tokens[0] : undefined;
        const word = only?.type === "word" ? only.value : undefined;
        const value = callValue(only);
        if (token.kind === "record") {
          if (part.name === undefined || part.unnamed) {
            fail(this.say("record.needs-name"));
            continue;
          }
          if (names.has(part.name))
            fail(this.say("record.name-twice", { name: part.name }));
          names.add(part.name);
        }
        if (tokens.length === 0) fail(this.say("written.needs-value"));
        else if (word !== undefined && WRITTEN_WORDS.has(word))
          fail(
            this.say("written.yes-no", {
              word,
              now: WRITTEN_WORDS.get(word)!,
            }),
          );
        else if (value === undefined) fail(this.say("written.one-value"));
        else if (
          token.kind === "record" &&
          typeof value === "object" &&
          value !== null &&
          "id" in value
        )
          fail(this.say("record.no-things", { id: value.id }));
        else {
          if (token.kind === "record") values.push(part.name!);
          values.push(value);
        }
      }
      writtenDepth -= 1;
      if (token.stuck) fail(this.say("list.place-dot"));
      if (failed) return 0;
      calls.push({
        type: "call",
        name: scriptBuiltinName(
          token.kind === "list" ? "written_list" : "written_record",
        ),
        values,
        line: line.number,
        result: calls.length,
      });
      return calls.length - 1;
    };
    /** `tokens[from..to)`, a function without brackets, made its result. */
    const bare = (tokens: PhraseToken[], from: number, to: number) => {
      const first = tokens[from];
      const last = tokens[to - 1];
      if (!first || !last) return tokens;
      return [
        ...tokens.slice(0, from),
        {
          type: "result" as const,
          value: call(tokens.slice(from, to)),
          line: first.line,
          start: first.start,
          end: last.end,
        },
        ...tokens.slice(to),
      ];
    };

    const seen = new Set<PhraseToken>();
    /**
     * Words in quotes with code in brackets, "Hi (@name then upper case)":
     * each bit of code a call run before the line (a lone value or math,
     * the "value" built-in), and a mark for its answer in its place. Only
     * "(@" and "({" start code; `\(` is a plain bracket.
     */
    const quotedCode = (token: PhraseToken): PhraseToken => {
      if (token.type === "text" && !seen.has(token))
        this.noteQuotedCalls(token);
      seen.add(token);
      if (token.type !== "text" || !/\((?=[@{])/.test(token.value))
        return token;
      const text = token.value;
      let out = "";
      let at = 0;
      while (at < text.length) {
        const open = text.indexOf("(", at);
        if (open < 0 || !/[@{]/.test(text[open + 1] ?? "")) {
          out += text.slice(at, open < 0 ? text.length : open + 1);
          at = open < 0 ? text.length : open + 1;
          continue;
        }
        let level = 0;
        let close = -1;
        for (let index = open; index < text.length; index += 1) {
          if (text[index] === "(") level += 1;
          else if (text[index] === ")" && --level === 0) {
            close = index;
            break;
          }
        }
        if (close < 0) {
          fail(this.say("words.open-bracket"));
          return token;
        }
        const inside = text.slice(open + 1, close);
        const lexed = lexScript(this.splat, inside);
        const code = lexed.tokens.filter(
          (each): each is PhraseToken =>
            each.type !== "newline" && each.type !== "end-of-script",
        );
        if (
          lexed.problems.length ||
          code.some((each) => (each.type as string) === "broken")
        ) {
          fail(this.say("words.code-unread", { code: inside }));
          return token;
        }
        const read = scopedVariables(phraseTokens(this.splat, code));
        const lone = read.length === 1 ? callValue(read[0]) : undefined;
        let place: number;
        if (lone !== undefined) {
          calls.push({
            type: "call",
            name: scriptBuiltinName("value"),
            values: [lone],
            line: line.number,
            result: calls.length,
          });
          place = calls.length - 1;
        } else place = call(read);
        if (failed) return token;
        out += `${text.slice(at, open)}${SCRIPT_RESULT_MARK}${place}${SCRIPT_RESULT_MARK}`;
        at = close + 1;
      }
      return { ...token, value: out };
    };

    /** Resolve each grouped condition's bare calls before reading its atoms. */
    const resolveCondition = (input: readonly PhraseToken[]): PhraseToken[] => {
      const tokens = resolve(input);
      // "if sum with 1, 2 is 3 and double with 2 is over 3": each check
      // may start with a function, up to its "is" or "equals".
      const out: PhraseToken[] = [];
      let part: PhraseToken[] = [];
      const flush = (join?: PhraseToken) => {
        const from = isWordToken(part[0], "not") ? 1 : 0;
        const filters = (some: readonly PhraseToken[]) =>
          some.some((token) => isWordToken(token, "then"));
        const to = part.findIndex(
          (token, index) =>
            index > from &&
            ((isWordToken(token, "is") &&
              !(token.type === "word" && token.binding)) ||
              isWordToken(token, "equals") ||
              (isWordToken(token, "not") &&
                isWordToken(part[index + 1], "equals"))),
        );
        // What it's checked against may be a function or have filters:
        // "if @best is the bigger of @a, @b", "if @x is @y then upper case".
        let rightAt: number | undefined;
        if (to >= 0) {
          let at = to + 1;
          if (isWordToken(part[to], "not")) at += 1;
          if (isWordToken(part[at], "not")) at += 1;
          if (
            isWordToken(part[at], "at") &&
            (isWordToken(part[at + 1], "least") ||
              isWordToken(part[at + 1], "most"))
          )
            at += 2;
          else if (
            isWordToken(part[at], "under") ||
            isWordToken(part[at], "over")
          )
            at += 1;
          const right = part.slice(at);
          if (right.length && (named(right) || filters(right))) rightAt = at;
        }
        // The left side's function first, then the right's: they run in
        // the order they're written (the help's "from left to right").
        if (
          named(part.slice(from)) ||
          filters(part.slice(from, to < 0 ? part.length : to))
        ) {
          // "if sum with 1 and 2 == 3": "and" where a comma goes.
          const short =
            to < 0 && isWordToken(join, "and")
              ? this.knownByLength.find(
                  (word) =>
                    word.parts.every((each, index) =>
                      isWordToken(part[from + index], each),
                    ) &&
                    isWordToken(part[from + word.parts.length], "with") &&
                    part
                      .slice(from + word.parts.length + 1)
                      .filter((token) => !isWordToken(token, ",")).length <
                      word.params.length,
                )
              : undefined;
          if (short)
            fail(
              this.say("call.values-commas", {
                usage: `"${short.name} with ${short.params.map((param) => `@${param}`).join(", ")}"`,
              }),
            );
          // "if contains @answer, "lamp"": a check on its own, true when
          // the function gives back yes.
          else if (to < 0) part = bare(part, from, part.length);
          else {
            const before = part.length;
            part = bare(part, from, to);
            if (rightAt !== undefined) rightAt -= before - part.length;
          }
        } else {
          // "if contains with @answer, "lamp"": written as a kid's own.
          const miswritten = scriptBuiltinMiswritten(part.slice(from));
          if (miswritten) fail(this.say(miswritten.code, miswritten.data));
        }
        if (rightAt !== undefined) part = bare(part, rightAt, part.length);
        out.push(...part);
        part = [];
      };
      const rest = tokens.slice(out.length);
      rest.forEach((token) => {
        if (isWordToken(token, "and") || isWordToken(token, "or")) {
          flush(token);
          out.push(token);
        } else part.push(token);
      });
      flush();
      return out;
    };

    let tokens = resolve(line.tokens).map(quotedCode);
    const lead = wordOf(tokens[0]);
    const second = wordOf(tokens[1]);
    // Where a line's check starts: after "if", "else if", "repeat until",
    // "@x = whether" and "test "…" if". 0 when it has none.
    const testIf =
      lead === "test"
        ? tokens.findIndex((token) => isWordToken(token, "if")) + 1
        : 0;
    const checkAt =
      lead === "if"
        ? 1
        : (lead === "else" && second === "if") ||
            (lead === "repeat" && second === "until")
          ? 2
          : tokens[0]?.type === "variable" &&
              second === "is" &&
              isWordToken(tokens[2], "whether")
            ? 3
            : testIf;
    // Where the one value that is the rest of the line starts: 0 when the
    // line has none.
    const valueAt =
      checkAt !== 0
        ? 0
        : // "@x is sum with 1, 2".
          (tokens[0]?.type === "variable" && second === "is") ||
            // "give back sum with 1, 2".
            ((lead === "give" || lead === "gives") && second === "back")
          ? 2
          : // "dump sum with 1, 2".
            lead === "dump"
            ? 1
            : 0;
    if (valueAt > 0) {
      // "@x is "hi" then upper case": a value and its filters.
      const value = tokens.slice(valueAt);
      const listed = writtenList(line, value);
      const miswritten = named(value)
        ? undefined
        : scriptBuiltinMiswritten(value);
      if (miswritten) fail(this.say(miswritten.code, miswritten.data));
      else if (
        named(value) ||
        value.some((token) => isWordToken(token, "then"))
      )
        tokens = bare(tokens, valueAt, tokens.length);
      // "@months is "Jan", "Feb" and "Mar"": a list, made before the line.
      else if (listed) {
        calls.push({
          type: "call",
          name: scriptBuiltinName("list"),
          values: listed,
          line: line.number,
          result: calls.length,
        });
        tokens = [
          ...tokens.slice(0, valueAt),
          {
            type: "result",
            value: calls.length - 1,
            line: value[0].line,
            start: value[0].start,
            end: value.at(-1)!.end,
          },
        ];
      }
    } else if (checkAt > 0) {
      tokens = [
        ...tokens.slice(0, checkAt),
        ...resolveCondition(tokens.slice(checkAt)),
      ];
    } else {
      // "say @baker.hello", as "say "(@baker.hello)"", and "say my health",
      // also with more after it: "exit @baker.hello, 1". The words may be
      // another's: "{Baker} say …", "all {Guards} say …".
      const [found] = [0, 1, 2].flatMap((from) => {
        const words = wordsVariable(this.splat, tokens.slice(from));
        return words ? [{ ...words, from }] : [];
      });
      const at = found ? found.from + found.at : -1;
      const said = tokens[at];
      const kept =
        found?.word.readsValue && found.from === 0 && at === tokens.length - 1;
      if (
        said?.type === "variable" &&
        (readPathVariable(said.value) ||
          (!kept && readPropertyVariable(said.value)))
      ) {
        calls.push({
          type: "call",
          name: scriptBuiltinName("value"),
          values: [callValue(said)!],
          line: line.number,
          result: calls.length,
        });
        tokens = [
          ...tokens.slice(0, at),
          {
            type: "text",
            value: `${SCRIPT_RESULT_MARK}${calls.length - 1}${SCRIPT_RESULT_MARK}`,
            line: said.line,
            start: said.start,
            end: said.end,
          },
          ...tokens.slice(at + 1),
        ];
      }
    }
    return { line: { ...line, tokens }, calls, failed };
  }

  /**
   * Keeps the functions in brackets in quoted words that aren't code
   * (ScriptQuotedCall), for a tip once it's known what each gives back.
   * Only one that would read as it stands counts, so plain words in
   * brackets, "Hello (you)", are left alone.
   */
  private noteQuotedCalls(token: Extract<PhraseToken, { type: "text" }>) {
    const written = this.tree.lexed.lines[token.line - 1] ?? "";
    let from = token.start;
    for (const group of outerBrackets(token.value)) {
      const code = group.slice(1, -1);
      // "(@name …" and "({Door}…" are code: all of it runs.
      if (/^[@{]/.test(code)) continue;
      // After a step's word, as "my health" at the start of a line sets it.
      const lexed = lexScript(this.splat, `log ${code}`);
      if (lexed.problems.length) continue;
      const tokens = phraseTokens(
        this.splat,
        lexed.tokens
          .slice(1)
          .filter(
            (each): each is PhraseToken =>
              each.type !== "newline" && each.type !== "end-of-script",
          ),
      );
      const then = tokens.findIndex((each) => isWordToken(each, "then"));
      const used = then < 0 ? tokens : tokens.slice(0, then);
      const builtin = readScriptBuiltin(
        used,
        this.splat.message,
        this.hasFiles,
      );
      // "(my health)": a property, which is worked out like a function.
      const property =
        used.length === 1 &&
        used[0]!.type === "variable" &&
        readPropertyVariable(used[0]!.value) !== undefined;
      const own = this.knownByLength.find(({ parts, params }) => {
        if (!parts.every((part, index) => isWordToken(used[index], part)))
          return false;
        const next = used[parts.length];
        return params.length === 0
          ? next === undefined
          : isWordToken(next, "with") ||
              (params.length === 1 &&
                next !== undefined &&
                next.type !== "word");
      });
      if (!own && !property && (!builtin || "error" in builtin)) continue;
      const at = written.indexOf(group, from);
      if (at >= 0) from = at + group.length;
      this.quotedCalls.push({
        code: code.trim(),
        ...(own ? { name: own.name } : {}),
        line: token.line,
        start: at < 0 ? token.start : at,
        end: at < 0 ? token.end : at + group.length,
      });
    }
  }

  /**
   * `tokens` as a call to one of `words` (longest name first): undefined
   * when they name none of them, null when they do with a mistake (reported).
   */
  protected readCallOf(
    tokens: readonly PhraseToken[],
    words: readonly (ScriptLearned & { parts: string[] })[],
    line: ScriptLine,
  ): { name: string; values: ScriptValueArg[] } | null | undefined {
    for (const word of words) {
      const parts = word.parts;
      const named = parts.every((part, index) =>
        isWordToken(tokens[index], part),
      );
      if (!named) continue;
      if (words === this.knownByLength && this.inTwoLibraries(word.name, line))
        return null;
      const rest = tokens.slice(parts.length);
      const usage =
        word.params.length === 0
          ? `"${word.name}"`
          : `"${word.name} with ${word.params.map((param) => `@${param}`).join(", ")}"`;
      if (rest.length > 0 && !isWordToken(rest[0], "with")) {
        this.error(line, this.say("call.needs-with"));
        return null;
      }
      const given = rest.slice(1);
      const read = callValues(given);
      if (!read) {
        this.error(
          line,
          given.some((token) => isWordToken(token, "and"))
            ? this.say("call.values-commas", { usage })
            : given.some((token) => isWordToken(token, "is"))
              ? this.say("call.values-named", {
                  name: word.params[0] ?? "count",
                })
              : this.say("call.values-kinds", { usage }),
        );
        return null;
      }
      // "with @words is "Hi", @times is 2": by name, in any order.
      if (read.names) {
        const ordered = valuesByName(this.splat, read, word.params, word.name);
        if (!Array.isArray(ordered)) {
          this.error(line, ordered);
          return null;
        }
        return { name: word.name, values: ordered };
      }
      const values = read.values;
      if (values.length !== word.params.length) {
        const things =
          word.params.length === 1 ? "1 thing" : `${word.params.length} things`;
        this.error(
          line,
          word.params.length === 0
            ? this.say("call.takes-nothing", { name: word.name })
            : this.say("call.needs-values", {
                name: word.name,
                things,
                values: word.params.map((param) => `@${param}`).join(" and "),
                usage,
              }),
        );
        return null;
      }
      return { name: word.name, values };
    }
    return undefined;
  }

  /**
   * `trigger my family`: only in a character's rule (not a function), and
   * never "and go", as a character does one thing at a time. Tips when it
   * would do nothing: no family, or no family rule for this event.
   */
  protected readFamilyRule(line: ScriptLine): ScriptFamilyRule | null {
    if (line.tokens.length > 3) {
      this.error(
        line,
        isWordToken(line.tokens[3], "and") && isWordToken(line.tokens[4], "go")
          ? this.say("family.and-go")
          : this.say("family.whole-line"),
      );
      return null;
    }
    const familyRules = this.splat.vocabulary.familyRules;
    if (ownerIsAny(this.owner, familyRules?.notFor)) {
      this.error(line, this.say("family.not-for-owner"));
      return null;
    }
    if (this.context.isFamily) {
      this.error(line, this.say("family.is-family"));
      return null;
    }
    if (this.inLearn || !this.rule) {
      this.error(line, this.say("family.only-in-when"));
      return null;
    }
    const family = this.context.family;
    if (!family) {
      // Some owners get no tip: theirs come in a family or not one by one.
      if (!ownerIsAny(this.owner, familyRules?.noTip))
        this.tip(line, this.say("family.none-yet"));
    } else if (!family.rules.has(this.rule.key))
      this.tip(
        line,
        family.name
          ? this.say("family.no-rule-named", {
              family: family.name,
              rule: this.rule.written,
            })
          : this.say("family.no-rule", { rule: this.rule.written }),
      );
    return { type: "familyRule", line: line.number };
  }
}
