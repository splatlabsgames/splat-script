/**
 * Reading "repeat" and "if" blocks: how many times, counting, going
 * through a family or a list, and an "if"'s checks with its "else if"s
 * and "else".
 */
import type {
  ScriptCounter,
  ScriptIf,
  ScriptOwnCall,
  ScriptRepeat,
  ScriptRepeatTimes,
  ScriptStatement,
} from "../ast";
import { readScriptCondition } from "../conditions";
import { scriptIdKey, scriptVariableId } from "../ids";
import { MESSAGE_TARGET_KEY, SENDER_ID_KEY, SIBLINGS_ID_KEY } from "../lexer";
import { isElseLine, isWordToken, type ScriptLine } from "../lines";
import {
  clampAmount,
  SCRIPT_VALUE_WORDS,
  type PhraseToken,
  type ScriptValueArg,
} from "../phrases";
import type { ScriptSaid } from "../problems";
import type { ScriptTreeBody, ScriptTreeNode } from "../tree";
import { SCRIPT_RECORD_DEPTH, scriptDepth } from "../records";
import {
  isScriptList,
  scriptValueType,
  type ScriptList,
  type ScriptRecordValue,
  type ScriptValue,
} from "../values";
import { SCRIPT_REPEAT_FOREVER, SCRIPT_REPEAT_LIMITS } from "../words";
import { callValue, wordOf, writtenList } from "./statement-helpers";
import { TellReader } from "./tells";

export abstract class ControlReader extends TellReader {
  /**
   * "repeat N times", then its statements and "end". The functions a
   * "repeat for" uses come before it, as they run when it starts.
   */
  protected parseRepeat(
    node: Extract<ScriptTreeNode, { kind: "repeat" }>,
  ): ScriptStatement[] {
    const header = node.head.read;
    const [, count, unit, ...extra] = header.tokens;
    const unitOk =
      unit === undefined ||
      (unit.type === "word" &&
        (unit.value === "times" || unit.value === "time"));
    let times: ScriptRepeatTimes | null = null;
    let until: ScriptRepeat["until"];
    let counter: ScriptCounter | undefined;
    let each: ScriptRepeat["each"];
    let calls: ScriptOwnCall[] = [];
    // 0 times, or fewer, runs the lines under it no times, as a @variable
    // holding 0 does.
    if (
      count?.type === "number" &&
      !count.percent &&
      unitOk &&
      !extra.length &&
      Math.round(count.value) < 1
    ) {
      times = 0;
      this.problems.push({
        line: header.number,
        start: count.start,
        end: (unit ?? count).end,
        severity: "tip",
        ...this.say("repeat.zero-times", { times: count.value }),
      });
    } else if (
      count?.type === "number" &&
      !count.percent &&
      unitOk &&
      !extra.length
    )
      times = clampAmount(
        this.splat,
        "times",
        count.value,
        SCRIPT_REPEAT_LIMITS,
        header.number,
        { start: count.start, end: (unit ?? count).end },
        this.problems,
      );
    // "repeat (the bigger of @a, @b) times": the function runs as the
    // repeat starts, as a "repeat for"'s do.
    else if (count?.type === "group" && unitOk && !extra.length) {
      const expanded = this.expandCalls(header);
      const answer = expanded.line.tokens[1];
      if (!expanded.failed && answer?.type === "result") {
        times = { result: answer.value };
        calls = expanded.calls;
      }
    }
    // "repeat @count times", "repeat @count + 1 times": read when the loop
    // starts.
    else if (count?.type === "variable" && unitOk && !extra.length)
      times = { variable: count.value };
    else if (count?.type === "math" && unitOk && !extra.length)
      times = { math: count.value };
    // "repeat all {Ghosts}": once for each member, the "each" entity
    // (`{this one}`) each time. "repeat all @ghosts": once for each thing
    // the @variable holds.
    else if (count?.type === "word" && count.value === "all") {
      const group =
        unit?.type === "id" && !extra.length
          ? unit.value
          : unit?.type === "variable" && !extra.length
            ? scriptVariableId(unit.value)
            : null;
      const problem =
        group === null || unit?.type === "variable"
          ? null
          : this.eachGroupProblem(group);
      if (group === null || problem)
        this.error(
          header,
          problem ??
            this.say("repeat.all-needs-family", { group: this.examples.group }),
          group === null ? `repeat all ${this.examples.group}` : undefined,
        );
      else {
        times = 1;
        each = { id: group };
      }
    }
    // "repeat until @count is over 3": a check before every round.
    else if (count?.type === "word" && count.value === "until") {
      if (unit === undefined)
        this.error(
          header,
          this.say("repeat.until-needs-check", { check: this.examples.check }),
          `repeat until ${this.examples.check}`,
        );
      else {
        const expanded = this.expandCalls(header);
        const condition = expanded.failed
          ? null
          : readScriptCondition(
              this.splat,
              expanded.line.tokens.slice(2),
              { ...header.text, number: header.number },
              this.owner,
              this.problems,
            );
        if (condition) {
          times = SCRIPT_REPEAT_FOREVER;
          until = { condition, calls: expanded.calls };
        }
      }
    }
    // "repeat for @count from 1 to 5": counting, with a @variable of its own.
    else if (
      count?.type === "word" &&
      count.value === "for" &&
      header.tokens.some((token) => isWordToken(token, "in"))
    ) {
      const read = this.readForIn(header);
      if (read) {
        times = 1;
        each = read;
      }
    } else if (count?.type === "word" && count.value === "for") {
      const read = this.readCounter(header);
      if (read) {
        times = 1;
        counter = read.counter;
        calls = read.calls;
      }
    }
    // "repeat while …": Splat Script says it the other way round.
    else if (count?.type === "word" && count.value === "while") {
      const check = header.text.text
        .replace(/^\s*(?:log\s+)?repeat\s+while\s*/i, "")
        .trim();
      this.error(
        header,
        this.say("repeat.while", { check: this.examples.check }),
        check && !/\b(?:and|or)\b/i.test(check)
          ? `repeat until not ${check}`
          : undefined,
      );
    }
    // "repeat" on its own, or "repeat forever": until "stop repeating".
    else if (
      count === undefined ||
      (count.type === "word" && count.value === "forever" && unit === undefined)
    )
      times = SCRIPT_REPEAT_FOREVER;
    else this.error(header, this.say("repeat.needs-times"), "repeat 3 times");

    this.repeatDepth += 1;
    if (each) this.eachDepth += 1;
    const outerNames = this.ownNames;
    this.ownNames = [
      ...outerNames,
      ...[counter?.name, each?.name, each?.index].filter(
        (name): name is string => name !== undefined,
      ),
    ];
    const { body, hadLines } = this.readBody(node.body, {
      word: "repeat",
      header,
    });
    this.ownNames = outerNames;
    this.closeWith(node.end, { word: "repeat", header });
    this.repeatDepth -= 1;
    if (each) this.eachDepth -= 1;
    if (!node.end) this.error(header, this.say("repeat.needs-end"));
    else if (!hadLines) this.warn(header, this.say("repeat.empty"));
    if (times === null || !node.end) return [];
    return [
      ...calls,
      {
        type: "repeat",
        times,
        ...(until ? { until } : {}),
        ...(counter ? { counter } : {}),
        ...(each ? { each } : {}),
        body,
        line: header.number,
        ...(header.logged ? { log: header.text.text } : {}),
      },
    ];
  }

  /**
   * Why "repeat all {…}" can't go through this, or null when it can: a
   * family, or one of the vocabulary's groups (`{Enemies}`).
   */
  protected eachGroupProblem(group: string): ScriptSaid | null {
    const key = scriptIdKey(group);
    const entity = (this.splat.vocabulary.entities ?? []).find((each) =>
      [each.id, ...(each.also ?? [])].some((id) => scriptIdKey(id) === key),
    );
    if (entity?.group || key === SIBLINGS_ID_KEY) return null;
    if (
      entity?.one ||
      entity?.each ||
      key === SENDER_ID_KEY ||
      key === MESSAGE_TARGET_KEY
    )
      return this.say("repeat.all-one-thing", {
        group: this.examples.group,
        id: group.trim(),
      });
    // In play, a game's IDs aren't known: any name might be a family.
    const known = this.context.ids?.get(key);
    if (this.context.ids && !known?.family)
      return this.say("repeat.all-not-family", {
        group: this.examples.group,
        id: group.trim(),
      });
    return null;
  }

  /**
   * "repeat for @month in @months" or "repeat for @number, @month in
   * {Ghosts}": the list, and the repeat's own @variables. Null, said why,
   * when it can't be read.
   */
  protected readForIn(header: ScriptLine): ScriptRepeat["each"] | null {
    const example = "repeat for @month in @months";
    const tokens = header.tokens;
    const inAt = tokens.findIndex((token) => isWordToken(token, "in"));
    const writtenNames = tokens.slice(2, inAt);
    const names =
      writtenNames.length === 3 && isWordToken(writtenNames[1], ",")
        ? [writtenNames[0], writtenNames[2]]
        : writtenNames.length === 1
          ? writtenNames
          : [];
    const list = tokens.slice(inAt + 1);
    if (
      names.length < 1 ||
      names.length > 2 ||
      names.some((token) => token.type !== "variable")
    ) {
      this.error(header, this.say("repeat.for-in-names", { example }), example);
      return null;
    }
    const written = names.map((token) => (token as { value: string }).value);
    // Only plain @names: not "message @x", "{Guard} @x" or "shared @x".
    if (written.some((name) => !/^[a-z0-9_]+$/i.test(name))) {
      this.error(header, this.say("repeat.for-in-plain"));
      return null;
    }
    if (written.length === 2 && written[0] === written[1]) {
      this.error(header, this.say("repeat.for-in-different"));
      return null;
    }
    const group = list[0];
    if (
      list.length !== 1 ||
      (group?.type !== "variable" && group?.type !== "id")
    ) {
      this.error(header, this.say("repeat.for-in-list", { example }), example);
      return null;
    }
    if (group.type === "variable" && written.includes(group.value)) {
      this.error(
        header,
        this.say("repeat.for-in-list-name", { name: group.value }),
      );
      return null;
    }
    if (group.type === "id") {
      const problem = this.eachGroupProblem(group.value);
      if (problem) {
        this.error(header, problem);
        return null;
      }
    }
    const [first, second] = written;
    return {
      id:
        group.type === "variable" ? scriptVariableId(group.value) : group.value,
      ...(second === undefined
        ? { name: first }
        : { name: second, index: first }),
    };
  }

  /**
   * A list written out on a line at the top of a script: "my @months is
   * "Jan", "Feb"" or "@months starts at "Jan", "Feb"". Only words or
   * numbers written out, as nothing runs before a line at the top. The
   * line with only its list's first value (to read the rest as usual) and
   * the list; null when it's written wrong (said why); undefined when the
   * line has no list.
   */
  protected readSetupList(
    line: ScriptLine,
  ): { line: ScriptLine; values: ScriptValue } | null | undefined {
    const tokens = line.tokens;
    const at = tokens.findIndex(
      (token, index) =>
        token.type === "variable" &&
        (isWordToken(tokens[index + 1], "is") ||
          (isWordToken(tokens[index + 1], "starts") &&
            isWordToken(tokens[index + 2], "at"))),
    );
    if (at < 0 || at > 2) return undefined;
    const from = at + (isWordToken(tokens[at + 1], "is") ? 2 : 3);
    // "my @months = ["Jan", "Feb"]", "my @baker = {{ name: "Alice" }}": worked
    // out here, as nothing runs before a line at the top.
    const only = tokens.length === from + 1 ? tokens[from] : undefined;
    if (only?.type === "written") {
      const value = writtenValue(only);
      if (value === undefined) {
        this.error(line, this.say("list.setup-written"));
        return null;
      }
      if (
        isScriptList(value) &&
        new Set(
          value
            .filter((one) => one !== null)
            .map((one) => scriptValueType(one)),
        ).size > 1
      ) {
        this.error(line, this.say("list.one-kind"));
        return null;
      }
      return {
        line: {
          ...line,
          tokens: [
            ...tokens.slice(0, from),
            {
              type: "number",
              value: 0,
              percent: false,
              line: only.line,
              start: only.start,
              end: only.end,
            },
          ],
        },
        values: value,
      };
    }
    const written = writtenList(line, tokens.slice(from));
    if (!written) return undefined;
    if (
      !written.every(
        (value) => typeof value === "string" || typeof value === "number",
      )
    ) {
      this.error(line, this.say("list.setup-written"));
      return null;
    }
    if (new Set(written.map((value) => typeof value)).size > 1) {
      this.error(line, this.say("list.one-kind"));
      return null;
    }
    return {
      line: { ...line, tokens: tokens.slice(0, from + 1) },
      values: written as ScriptList,
    };
  }

  /**
   * "repeat for @count from 1 to 5", and "by 2" if it says: the counter,
   * and the functions its ends use. Null, said why, when it can't be read.
   */
  protected readCounter(
    header: ScriptLine,
  ): { counter: ScriptCounter; calls: ScriptOwnCall[] } | null {
    const example = "repeat for @count from 1 to 5";
    const expanded = this.expandCalls(header);
    if (expanded.failed) return null;
    const tokens = expanded.line.tokens;
    const named = tokens[2];
    if (named?.type !== "variable") {
      this.error(
        header,
        this.say("repeat.counter-variable", { example }),
        example,
      );
      return null;
    }
    // Only a plain @name: not "message @x", "{Guard} @x" or "shared @x".
    if (!/^[a-z0-9_]+$/i.test(named.value)) {
      this.error(header, this.say("repeat.counter-plain"));
      return null;
    }
    const name = named.value;
    const shown = `repeat for @${name} from 1 to 5`;
    /** A number, a @variable, a sum or a function's answer. */
    const end = (token: PhraseToken | undefined): ScriptValueArg | null => {
      const value = callValue(token);
      return value === undefined ||
        typeof value === "string" ||
        typeof value === "boolean" ||
        token?.type === "id"
        ? null
        : value;
    };
    const from = wordOf(tokens[3]) === "from" ? end(tokens[4]) : null;
    const to = wordOf(tokens[5]) === "to" ? end(tokens[6]) : null;
    if (from === null || to === null) {
      this.error(
        header,
        this.say("repeat.counter-ends", { name, shown }),
        tokens.length <= 3 ? shown : undefined,
      );
      return null;
    }
    let by: ScriptValueArg | undefined;
    if (tokens.length > 7) {
      by =
        wordOf(tokens[7]) === "by" ? (end(tokens[8]) ?? undefined) : undefined;
      if (by === undefined || tokens.length > 9) {
        this.error(header, this.say("repeat.counter-by", { shown }));
        return null;
      }
      if (typeof by === "number" && !(by > 0)) {
        this.error(header, this.say("repeat.counter-by-zero"));
        return null;
      }
    }
    return {
      counter: { name, from, to, ...(by === undefined ? {} : { by }) },
      calls: expanded.calls,
    };
  }

  /**
   * "if" (its line already taken), its branches, and its "end", which it
   * needn't have when its rule ends there.
   */
  protected parseIf(
    node: Extract<ScriptTreeNode, { kind: "if" }>,
  ): ScriptStatement[] {
    const header = node.branches[0]!.head.read;
    /** Each check, with the functions it uses, which run just before it. */
    const branches: {
      calls: ScriptOwnCall[];
      branch: ScriptIf["branches"][number];
    }[] = [];
    let otherwise: ScriptStatement[] | undefined;
    let readable = true;
    node.branches.forEach((each, index) => {
      const check = each.head.read;
      /** The words before the check: "if", or "else if". */
      const lead = index === 0 ? 1 : 2;
      const expanded = this.expandCalls(check);
      const condition = expanded.failed
        ? null
        : readScriptCondition(
            this.splat,
            expanded.line.tokens.slice(lead),
            { ...check.text, number: check.number },
            this.owner,
            this.problems,
          );
      const { body, hadLines } = this.readBody(each.body, {
        word: "if",
        header,
      });
      if (!hadLines)
        this.warn(check, this.say("if.empty", { check: check.text.text }));
      if (condition)
        branches.push({
          calls: expanded.calls,
          branch: {
            condition,
            body,
            line: check.number,
            ...(check.logged ? { log: check.text.text } : {}),
          },
        });
      else readable = false;
    });
    if (node.otherwise) {
      const line = node.otherwise.head.read;
      if (line.tokens.length === 1) this.logDoesNothing(line, "else");
      else
        this.error(
          line,
          this.say("if.else-alone", { check: this.examples.check }),
        );
      // Anything after a second "else" can't run: say so, and read on.
      const parts: { stray?: ScriptLine; nodes: ScriptTreeBody }[] = [
        { nodes: [] },
      ];
      for (const each of node.otherwise.body)
        if (
          each.kind === "line" &&
          !each.line.read.broken &&
          isElseLine(each.line.read)
        )
          parts.push({ stray: each.line.read, nodes: [] });
        else parts.at(-1)!.nodes.push(each);
      otherwise = this.readBody(parts[0]!.nodes, { word: "if", header }).body;
      for (const { stray, nodes } of parts.slice(1)) {
        if (stray!.tokens.length === 1) this.logDoesNothing(stray!, "else");
        this.error(stray!, this.say("if.one-else"));
        this.readBody(nodes);
      }
    }
    this.closeWith(node.end, { word: "if", header });
    if (!readable || branches.length === 0) return [];
    // An "else if" that uses a function runs it only when the script gets
    // that far: it is read as an "else" holding the function, then an "if".
    // The functions are marked as the check's, so each runs only once the
    // check gets to the part that uses it.
    const checking = (calls: ScriptOwnCall[]): ScriptOwnCall[] =>
      calls.map((call) => ({ ...call, check: true }));
    const build = (from: number): ScriptIf => {
      let to = from + 1;
      while (to < branches.length && branches[to].calls.length === 0) to += 1;
      const rest =
        to < branches.length
          ? [...checking(branches[to].calls), build(to)]
          : otherwise;
      return {
        type: "if",
        branches: branches.slice(from, to).map((each) => each.branch),
        ...(rest === undefined ? {} : { otherwise: rest }),
        line: header.number,
      };
    };
    return [...checking(branches[0].calls), build(0)];
  }
}

/**
 * What a written list or record is when everything in it is written out:
 * numbers, words, yes, no, nothing, and lists and records of those.
 * Undefined when something in it has to be worked out, or can't be read.
 */
function writtenValue(
  token: Extract<PhraseToken, { type: "written" }>,
): ScriptValue | undefined {
  const values: ScriptRecordValue[] = [];
  const names: string[] = [];
  for (const part of token.parts) {
    const only = part.tokens.length === 1 ? part.tokens[0] : undefined;
    if (!only) return undefined;
    if (token.kind === "record") {
      if (part.name === undefined || part.unnamed) return undefined;
      if (names.includes(part.name)) return undefined;
      names.push(part.name);
    }
    if (only.type === "number" && !only.percent) values.push(only.value);
    else if (only.type === "text") values.push(only.value);
    else if (only.type === "word" && SCRIPT_VALUE_WORDS.has(only.value))
      values.push(SCRIPT_VALUE_WORDS.get(only.value)!);
    else if (only.type === "written") {
      const inside = writtenValue(only);
      if (inside === undefined) return undefined;
      values.push(inside as ScriptRecordValue);
    } else return undefined;
  }
  if (token.stuck) return undefined;
  const value: ScriptValue =
    token.kind === "list"
      ? values
      : { record: names.map((name, at) => [name, values[at]!] as const) };
  return scriptDepth(value) > SCRIPT_RECORD_DEPTH ? undefined : value;
}
