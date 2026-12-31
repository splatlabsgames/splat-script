/**
 * Reads the script's tree (tree.ts) into statements: each rule's and
 * function's steps, the "if"s and "repeat"s among them, calls to
 * functions, tellings and triggers, and the problems with each line, in
 * words a kid can follow. Each line's phrase is matched against the
 * vocabulary's words by phrases.ts.
 */
import type {
  ScriptOwnWord,
  ScriptRule,
  ScriptStatement,
  ScriptTell,
} from "../ast";
import { scriptBuiltinNamed } from "../builtins";
import { readScriptCondition } from "../conditions";
import { scriptIdKey, scriptThingShown } from "../ids";
import { isExitOff } from "../exits";
import { isImportLine } from "../imports";
import { SCRIPT_TEST_RULES } from "../core-words";
import {
  readPropertyVariable,
  readTheirVariable,
  readTriggerVariable,
  scriptPropertyShown,
  scriptVariableShown,
} from "../lexer";
import {
  firstWord,
  isElseLine,
  isEndLine,
  isLookLine,
  isWordToken,
  type ScriptLine,
  scriptLineIndent,
} from "../lines";
import {
  EVENT_STARTS,
  isEventWithoutWhen,
  type PhraseToken,
  readScriptPhrase,
  type ScriptCall,
} from "../phrases";
import { isScriptLostProblem, type ScriptProblem } from "../problems";
import {
  type ScriptTreeBody,
  scriptTreeHead,
  type ScriptTreeNode,
} from "../tree";
import { NOTHING } from "../values";
import { isWindowSetting } from "../window";
import { scriptWordFits, scriptWordOf } from "../words";
import { ControlReader } from "./control";
import { builtinClash, readLearnHeader } from "./names";
import { ownerIsAny } from "./statement-base";
import {
  givesBack,
  isBreakLine,
  isFamilyRuleLine,
  isGiveBackLine,
  isVariableTell,
  readLookLineCalls,
  scriptRuleKey,
  scriptTriggerKey,
} from "./statement-helpers";

export class Parser extends ControlReader {
  parseScript(): ScriptRule[] {
    const rules: ScriptRule[] = [];
    const seen = new Map<string, number>();
    /** The line of the "end" that closed the last rule, if one did. */
    let endedAt: number | undefined;
    for (const node of this.tree.body) {
      if (node.kind === "note") continue;
      if (node.kind === "learn") {
        this.logDoesNothing(node.head.read, "learn");
        const word = this.parseLearn(node);
        endedAt = undefined;
        if (word) this.words.push(word);
        continue;
      }
      if (node.kind === "rule") {
        const line = node.head.read;
        const rule = this.parseRule(node);
        endedAt = node.end?.number;
        if (!rule) continue;
        const { event } = rule;
        const key = `${event.word} ${JSON.stringify(event.args)}`;
        const earlier = seen.get(key);
        // Some owners run every rule for an event, side by side; anyone
        // else keeps the first.
        if (
          earlier === undefined ||
          ownerIsAny(this.owner, this.splat.vocabulary.everyRule)
        ) {
          seen.set(key, line.number);
          rules.push(rule);
        } else
          this.warn(
            line,
            this.say("rule.twice", { rule: line.text.text, line: earlier }),
          );
        continue;
      }
      if (node.kind === "repeat" || node.kind === "if") {
        this.reportOutsideRule(node, endedAt);
        continue;
      }
      const line = node.line.read;
      if (node.line.cut || line.broken || line.tokens.length === 0) continue;
      // What is wrong with one is said by imports.ts.
      if (isImportLine(this.splat, line, true)) {
        this.logDoesNothing(line, "import");
        continue;
      }
      if (line.local) {
        this.error(line, this.say("local.outside-function"));
        continue;
      }
      if (isLookLine(this.splat, line)) {
        // "my @riddles = the lines of "riddles.txt"".
        const file = this.readSetupFile(line);
        if (file === null) continue;
        // Nothing runs before a line at the top: no functions or filters.
        if (
          !file &&
          line.tokens.some(
            (token, index) =>
              isWordToken(token, "then") ||
              ((isWordToken(line.tokens[index - 1], "is") ||
                isWordToken(line.tokens[index - 1], "at")) &&
                scriptBuiltinNamed(line.tokens.slice(index)) !== undefined),
          )
        ) {
          this.error(line, this.say("top.no-functions"));
          continue;
        }
        // "my @months is "Jan", "Feb"", "@months starts at "Jan", "Feb"".
        const list = this.readSetupList(line);
        if (list === null) continue;
        for (const call of readLookLineCalls(
          this.splat,
          (list ?? file)?.line ?? line,
          this.owner,
          this.problems,
        )) {
          if (list) call.args.value = list.values;
          if (file) call.args.file = file.from;
          if (this.hooks.setup && !this.hooks.setup(call, line, this.reading))
            continue;
          this.setup.push({
            type: "command",
            ...call,
            ...(line.logged ? { log: line.text.text } : {}),
          });
        }
        continue;
      }
      this.reportOutsideRule(node, endedAt);
    }
    // A spy is on a rule the script has, its own or its family's.
    const family = this.context.family?.rules;
    const own = new Set(rules.map(({ event }) => scriptRuleKey(event)));
    for (const { key, written, line } of this.spies)
      if (!own.has(key) && !family?.has(key))
        this.error(line, this.say("spy.no-rule", { rule: written }));
    return rules;
  }

  /** A rule: its "when" line, then its statements. */
  protected parseRule(
    node: Extract<ScriptTreeNode, { kind: "rule" }>,
  ): ScriptRule | null {
    const header = node.head.read;
    const event = this.readWhen(header);
    this.inHeard = event?.word === "heard";
    if (this.inHeard && event?.args.text?.includes("\n")) {
      this.error(header, this.say("trigger.name-one-line"));
    }
    if (this.inHeard && event?.args.text !== undefined) {
      this.heardKey = scriptTriggerKey(event.args.text);
      this.triggerHears.push({ name: event.args.text, line: header });
    }
    this.brings = event
      ? scriptWordOf(this.splat, event.word).brings
      : undefined;
    this.rule = event
      ? { key: scriptRuleKey(event), written: header.text.text }
      : undefined;
    this.inTarget = event
      ? scriptWordOf(this.splat, event.word).target === true
      : false;
    this.ruleWord = event?.word;
    this.locals = new Set();
    const { body, hadLines } = this.readBody(node.body);
    const locals = [...this.locals];
    this.closeWith(node.end, { word: "when", header });
    this.inHeard = false;
    this.brings = undefined;
    this.rule = undefined;
    this.ruleWord = undefined;
    this.inTarget = false;
    if (event && !hadLines)
      this.warn(header, this.say("rule.empty", { rule: header.text.text }));
    return event
      ? {
          event,
          ...(locals.length ? { locals } : {}),
          body,
          written: header.text.text,
          ...(header.logged ? { log: true as const } : {}),
        }
      : null;
  }

  /**
   * A rule's "when" line: one of the events ("when I get hit"), or else
   * "when" and any check an "if" can make ("when @apples is at least 3"),
   * a rule that starts each time the check
   * comes true. Null when it's neither (the event's problems are reported).
   * "every 3 seconds and @count is 3" is its event with a check of its own.
   */
  protected readWhen(header: ScriptLine): ScriptCall | null {
    // A list or a record can't be written out in a "when" line, as a
    // function can't be called in one.
    if (header.tokens.some((token) => token.type === "written")) {
      this.error(header, this.say("written.not-here"));
      return null;
    }
    const text = { ...header.text, number: header.number };
    const heard: ScriptProblem[] = [];
    const event = readScriptPhrase(
      this.splat,
      header.tokens,
      text,
      ["event"],
      this.owner,
      heard,
    );
    const failed = (problems: readonly ScriptProblem[]) =>
      problems.some((problem) => problem.severity === "error");
    const [when, ...rest] = header.tokens;
    if (
      (!event || failed(heard)) &&
      when?.type === "word" &&
      when.value === "when" &&
      rest.length > 0
    ) {
      const checked: ScriptProblem[] = [];
      const condition = readScriptCondition(
        this.splat,
        rest,
        text,
        this.owner,
        checked,
      );
      if (condition && !failed(checked)) {
        this.problems.push(...checked);
        // Some owners sleep until something happens to them: they never
        // look at a check again to see it come true.
        if (
          !scriptWordFits(
            this.splat,
            scriptWordOf(this.splat, "becomes_true"),
            this.owner,
          )
        ) {
          this.error(
            header,
            this.say("when.check-not-for-owner", { rule: this.examples.rule }),
          );
          return null;
        }
        if (condition.atoms.some((atom) => atom.kind === "chance")) {
          this.error(header, this.say("when.chance"));
          return null;
        }
        return {
          word: "becomes_true",
          args: { condition },
          line: header.number,
        };
      }
      // A check with a mistake says more than "I don't know …" from
      // reading it as an event.
      const lost = (problems: readonly ScriptProblem[]) =>
        problems.some(isScriptLostProblem);
      if (lost(heard) && !lost(checked)) {
        this.problems.push(...checked);
        return null;
      }
    }
    if (!event || failed(heard)) {
      const checked = this.readEveryAnd(header);
      if (checked !== undefined) return checked;
    }
    this.problems.push(...heard);
    return event;
  }

  /**
   * "every 3 seconds and @count is 3": the timer, and the check it makes
   * each time it comes round. Null when the check has a mistake (reported),
   * and undefined when the line isn't an "every" with a check.
   */
  private readEveryAnd(header: ScriptLine): ScriptCall | null | undefined {
    const { tokens } = header;
    if (!isWordToken(tokens[0], "every")) return undefined;
    const text = { ...header.text, number: header.number };
    for (const [index, token] of tokens.entries()) {
      if (!isWordToken(token, "and") && !isWordToken(token, "or")) continue;
      const heard: ScriptProblem[] = [];
      // Read with its own text: lines are remembered by what they say.
      const before = text.text.slice(0, token.start - text.start).trimEnd();
      const after = text.text.slice(before.length);
      const event = readScriptPhrase(
        this.splat,
        tokens.slice(0, index),
        { ...text, text: before, end: text.start + before.length },
        ["event"],
        this.owner,
        heard,
      );
      if (!event || heard.some((problem) => problem.severity === "error"))
        continue;
      const rest = tokens.slice(index);
      if (rest.some((each) => isWordToken(each, "or"))) {
        this.error(header, this.say("every.only-and"));
        return null;
      }
      // A note's fix writes the whole line, so it keeps the check.
      this.problems.push(
        ...heard.map((problem) =>
          problem.suggestion === undefined
            ? problem
            : { ...problem, suggestion: problem.suggestion + after },
        ),
      );
      if (rest.length === 1) {
        this.error(header, this.say("every.and-needs-check"));
        return null;
      }
      const condition = readScriptCondition(
        this.splat,
        rest.slice(1),
        text,
        this.owner,
        this.problems,
      );
      return condition && { ...event, args: { ...event.args, condition } };
    }
    return undefined;
  }

  /**
   * The statements of some of the tree: a rule's, a function's, a
   * "repeat"'s or one way of an "if"'s. Their "end" is the caller's.
   */
  protected readBody(
    nodes: ScriptTreeBody,
    /** Reading an "if"'s or a "repeat"'s steps, for the indent tip. */
    block?: { word: "if" | "repeat"; header: ScriptLine },
  ): {
    body: ScriptStatement[];
    /** Any lines at all, even ones with problems. */
    hadLines: boolean;
  } {
    const body: ScriptStatement[] = [];
    let hadLines = false;
    /** The block's first step's indent; a step less indented gets a tip. */
    let indent: number | undefined;
    let tipped = false;
    /** The last step, when it told a character to do something "and go". */
    let rushed: { tell: ScriptTell; line: ScriptLine } | undefined;
    for (const node of nodes) {
      if (node.kind === "note") continue;
      const first = scriptTreeHead(node);
      if (first.cut) continue;
      let line = first.read;
      if (line.tokens.length === 0 && !line.broken) continue;
      if (node.kind === "line" && !line.broken && isElseLine(line)) {
        // "log else if …" logs its check; a plain "else" has none.
        if (line.tokens.length === 1) this.logDoesNothing(line, "else");
        this.error(line, this.say("else.no-if"));
        continue;
      }
      hadLines = true;
      if (block && !tipped && line.tokens.length > 0) {
        // A logged line is as far in as its "log", or its "local".
        const at = scriptLineIndent(line);
        if (indent === undefined) indent = at;
        else if (at < indent) {
          // Indents don't change what a line belongs to, so it may not be
          // where it looks: only a gentle tip, as it may be meant.
          tipped = true;
          this.problems.push({
            line: line.number,
            start: at,
            end: line.text.end,
            severity: "tip",
            ...this.say("block.still-inside", {
              word: block.word,
              line: block.header.number,
            }),
          });
        }
      }
      if (line.broken || isImportLine(this.splat, line, false)) continue;
      line = this.loggedSpyTrigger(line);
      if (!this.triggerValuesFit(line)) continue;
      if (line.local && !this.localFits(line)) continue;
      if (node.kind === "repeat") {
        body.push(...this.parseRepeat(node));
        continue;
      }
      if (node.kind === "if") {
        body.push(...this.parseIf(node));
        continue;
      }
      if (isBreakLine(line)) {
        this.logDoesNothing(line, "stop repeating");
        if (this.repeatDepth > 0)
          body.push({ type: "break", line: line.number });
        else this.error(line, this.say("break.outside-repeat"));
        continue;
      }
      if (
        isWordToken(line.tokens[0], "stop") &&
        isWordToken(line.tokens[1], "triggering") &&
        line.tokens.length === 2
      ) {
        if (this.inHeard && !this.inLearn)
          body.push({ type: "stopTriggering", line: line.number });
        else this.error(line, this.say("stop-triggering.outside-heard"));
        continue;
      }
      if (!this.fileWordsFit(line)) continue;
      // A spy's line names a rule or a function, and uses neither.
      const spy = this.readSpy(line);
      if (spy !== undefined) {
        const call =
          spy && this.hooks.step
            ? this.hooks.step(spy, line, this.reading, "step")
            : spy;
        if (call && line.local) {
          call.args = { ...call.args, local: true };
          this.locals.add(call.args.variable!);
        }
        if (call)
          body.push({
            type: "command",
            ...call,
            ...(line.logged ? { log: line.text.text } : {}),
          });
        continue;
      }
      // The functions the line uses for their values run first.
      const expanded = this.expandCalls(line);
      if (expanded.failed) continue;
      body.push(...expanded.calls);
      line = expanded.line;
      if (isFamilyRuleLine(line)) {
        const read = this.readFamilyRule(line);
        if (read) body.push(read);
        continue;
      }
      if (isWordToken(line.tokens[0], "trigger")) {
        const trigger = this.readTrigger(line);
        if (trigger) {
          body.push(trigger);
          if (trigger.spy === undefined)
            this.triggerSends.push({ trigger, line });
        }
        continue;
      }
      if (
        // A line of the game's that starts with an ID but is a step of the
        // script's own.
        !isWindowSetting(this.splat, line) &&
        !this.hooks.ownStep?.(line, this.reading) &&
        (line.tokens[0]?.type === "id" ||
          // "all {Ghosts} attack": a whole family.
          (isWordToken(line.tokens[0], "all") &&
            line.tokens[1]?.type === "id") ||
          isVariableTell(this.splat, line))
      ) {
        const tell = this.readTell(line);
        if (tell) {
          // Two in a row to one character, the first not waited for: the
          // second takes over before the first is done.
          if (
            rushed &&
            body.at(-1) === rushed.tell &&
            scriptIdKey(rushed.tell.id) === scriptIdKey(tell.id)
          )
            this.problems.push({
              line: rushed.line.number,
              start: rushed.line.text.start,
              end: rushed.line.text.end,
              severity: "tip",
              ...this.say("tell.rushed", {
                who: scriptThingShown(
                  tell.id,
                  this.splat.vocabulary.parts?.own,
                ),
              }),
              suggestion: rushed.line.text.text.replace(/\s+and\s+go\s*$/i, ""),
            });
          const kept = line.logged ? { ...tell, log: line.text.text } : tell;
          rushed = tell.go ? { tell: kept, line } : undefined;
          body.push(kept);
        }
        continue;
      }
      const own = this.readOwnCall(line);
      if (own !== undefined) {
        if (own) body.push(line.logged ? { ...own, log: line.text.text } : own);
        continue;
      }
      // (Said already: readScriptImports.)
      if (isExitOff(this.splat, line)) continue;
      const secret = this.secretNamed(line.tokens);
      if (secret) {
        this.error(
          line,
          secret.family
            ? this.say("call.family-secret", { name: secret.name })
            : this.say("call.shared-secret", { name: secret.name }),
        );
        continue;
      }
      const logged = line.logged ? { log: line.text.text } : {};
      // A "my" line with several settings is several steps.
      if (
        firstWord(line) === "my" &&
        line.tokens.some(
          (token) =>
            token.type === "word" &&
            (token.value === "," || token.value === "and"),
        )
      ) {
        for (const call of readLookLineCalls(
          this.splat,
          line,
          this.owner,
          this.problems,
          ["mode", "step", "look", "remember"],
        )) {
          const kept = this.hooks.step
            ? this.hooks.step(call, line, this.reading, "part")
            : call;
          if (kept) body.push({ type: "command", ...kept, ...logged });
        }
        continue;
      }
      if (isGiveBackLine(line) && line.tokens.length === 2) {
        this.error(line, this.say("give-back.needs-value"));
        continue;
      }
      // "log @count": what the @variable holds now, in the log.
      if (
        line.logged &&
        line.tokens.length === 1 &&
        line.tokens[0].type === "variable"
      ) {
        body.push({
          type: "command",
          word: "log_value",
          args: { value: { variable: line.tokens[0].value } },
          line: line.number,
        });
        continue;
      }
      const call = this.readStep(line);
      if (call?.word === "give_back") {
        if (this.inLearn)
          body.push({
            type: "return",
            value: call.args.value ?? NOTHING,
            line: line.number,
            ...logged,
          });
        else this.error(line, this.say("give-back.outside-function"));
        continue;
      }
      if (call?.word === "write_json") {
        const misnamed = this.fileNameProblem(call.args.text, "json");
        if (misnamed) {
          this.error(line, misnamed);
          continue;
        }
      }
      if (call && line.local) {
        call.args = { ...call.args, local: true };
        this.locals.add(call.args.variable!);
      }
      if (call) body.push({ type: "command", ...call, ...logged });
    }
    return { body, hadLines };
  }

  /**
   * `log trigger @m`, in a rule for testing: after "log" the lexer takes
   * "trigger @m" for a value a trigger brought, which no rule for testing
   * has. It is the line that starts a spy, with "log" in front, and with
   * what the spy is given after it.
   */
  private loggedSpyTrigger(line: ScriptLine): ScriptLine {
    const [only, ...given] = line.tokens;
    if (!line.logged || only?.type !== "variable" || !this.inTesting())
      return line;
    const name = readTriggerVariable(only.value);
    if (name === undefined || !/^[a-z0-9_]+$/i.test(name)) return line;
    const { line: number, start, end } = only;
    return {
      ...line,
      tokens: [
        {
          type: "word",
          value: "trigger",
          line: number,
          start,
          end: start + "trigger".length,
        },
        { ...only, value: name, start: end - name.length - 1 },
        ...given,
      ],
    };
  }

  /**
   * `@spy = spy on when I start`, in a rule for testing: a spy on one of the
   * script's rules, named by its first line. The rule is read as a first
   * line is, so the two are the same rule when they read the same. What
   * doesn't start as a rule does is a function's name: `@spy = spy on bake`.
   * Undefined when the line isn't one; null when it can't be read (the
   * problem is reported).
   */
  private readSpy(line: ScriptLine): ScriptCall | null | undefined {
    const [into, is, spy, on, ...rest] = line.tokens;
    if (
      into?.type !== "variable" ||
      !isWordToken(is, "is") ||
      !isWordToken(spy, "spy") ||
      readTriggerVariable(into.value) !== undefined ||
      readTheirVariable(into.value) ||
      readPropertyVariable(into.value)
    )
      return undefined;
    const variable = scriptVariableShown(this.splat, into.value);
    if (!this.inTesting()) {
      this.error(line, this.say("spy.outside-test"));
      return null;
    }
    const first = rest[0];
    if (!isWordToken(on, "on") || !first) {
      this.error(
        line,
        this.say("spy.needs-rule", { variable, rule: this.examples.rule }),
      );
      return null;
    }
    if (!EVENT_STARTS.has(first.type === "word" ? first.value : ""))
      return this.readFunctionSpy(line, into.value, rest);
    const written = line.text.text.slice(first.start - line.text.start).trim();
    const event = this.readWhen({
      number: line.number,
      tokens: rest,
      broken: false,
      text: { text: written, start: first.start, end: line.text.end },
    });
    if (!event) return null;
    if (SCRIPT_TEST_RULES.has(event.word)) {
      this.error(line, this.say("spy.test-rule", { rule: written }));
      return null;
    }
    const key = scriptRuleKey(event);
    this.spies.push({ key, written, line });
    return {
      word: "set_spy",
      args: { variable: into.value, spies: key, text: written },
      line: line.number,
    };
  }

  /**
   * `@spy = spy on bake`: a spy on one of the functions the script can use,
   * by its name alone. Its values are given when it is started.
   */
  private readFunctionSpy(
    line: ScriptLine,
    into: string,
    rest: readonly PhraseToken[],
  ): ScriptCall | null {
    const after = (token: PhraseToken) =>
      line.text.text.slice(token.start - line.text.start).trim();
    const named = (parts: readonly string[]) =>
      parts.every((part, index) => isWordToken(rest[index], part));
    const word = this.knownByLength.find(({ parts }) => named(parts));
    const more = word && rest[word.parts.length];
    if (!word || (more && !isWordToken(more, "with"))) {
      const secret = this.secretNamed(rest);
      this.error(
        line,
        secret
          ? this.say(
              secret.family ? "call.family-secret" : "call.shared-secret",
              { name: secret.name },
            )
          : this.say("spy.no-function", {
              name: after(rest[0]!),
              rule: this.examples.rule,
            }),
      );
      return null;
    }
    if (more) {
      const values = rest[word.parts.length + 1];
      this.error(
        line,
        this.say("spy.function-values", {
          variable: scriptVariableShown(this.splat, into),
          values: values ? after(values) : "3",
        }),
      );
      return null;
    }
    if (this.inTwoLibraries(word.name, line)) return null;
    return {
      word: "set_spy",
      args: { variable: into, learned: word.name, text: word.name },
      line: line.number,
    };
  }

  /**
   * Whether a "local @line = …" can go here, in a function or a rule,
   * after saying why not: on a line that sets a plain @variable which isn't
   * one of the function's @values already, or a "repeat"'s.
   */
  private localFits(line: ScriptLine): boolean {
    const [into, sets] = line.tokens;
    const name = into?.type === "variable" ? into.value : undefined;
    const problem =
      name === undefined || !/^[a-z0-9_]+$/i.test(name)
        ? this.say("local.not-plain")
        : sets?.type !== "word" || !sets.binding
          ? this.say("local.needs-set", { name })
          : this.ownNames.includes(name)
            ? this.say("local.taken", {
                name,
                where: this.inLearn ? "function" : "rule",
              })
            : undefined;
    if (problem) this.error(line, problem);
    return !problem;
  }

  /**
   * `learn to <name> with @a, @b` ("to" may be left out), its steps, and
   * its "end": a function. Null when it can't be used (the problem is reported).
   */
  protected parseLearn(
    node: Extract<ScriptTreeNode, { kind: "learn" }>,
  ): ScriptOwnWord | null {
    const header = node.head.read;
    const head = readLearnHeader(this.splat, header);
    if ("error" in head) {
      this.error(header, head.error);
      // Its steps are still read, for what's wrong with them.
      this.readBody(node.body);
      this.closeWith(node.end, { word: "learn", header });
      return null;
    }
    const clash =
      builtinClash(this.splat, head.name, this.owner) ??
      (/(^| )and go$/.test(head.name)
        ? this.say("learn.name-and-go")
        : undefined);
    if (clash) this.error(header, clash);
    const twice = this.words.find((word) => word.name === head.name);
    if (twice)
      this.error(
        header,
        this.say("learn.twice", { name: head.name, line: twice.line }),
      );
    // A script that runs after another, as one script: a name the other
    // makes is taken (and the other's one wins).
    const taken =
      !twice &&
      (this.context.taken ?? []).some((word) => word.name === head.name);
    if (taken) this.error(header, this.say("learn.taken", { name: head.name }));
    this.inSharedWord = this.context.lends === true;
    this.inLearn = true;
    this.repeatDepth = 0;
    this.ownNames = [...head.params];
    this.locals = new Set();
    const { body, hadLines } = this.readBody(node.body);
    const locals = [...this.locals];
    this.closeWith(node.end, { word: "learn", header });
    this.ownNames = [];
    this.inSharedWord = false;
    this.inLearn = false;
    if (!node.end)
      this.error(header, this.say("learn.needs-end", { name: head.name }));
    else if (!hadLines)
      this.warn(header, this.say("learn.empty", { name: head.name }));
    if (clash || twice || taken) return null;
    const written = header.text.text
      .replace(/^\s*(?:secret\s+)?learn\s+(?:to\s+)?/i, "")
      .split(/\s+with\s+/i)[0]
      .trim();
    return {
      name: head.name,
      params: head.params,
      ...(locals.length ? { locals } : {}),
      body,
      line: header.number,
      written,
      ...(givesBack(body) ? { gives: true as const } : {}),
      ...(head.secret ? { secret: true as const } : {}),
    };
  }

  /** A line (or a block) with no rule to belong to. */
  protected reportOutsideRule(
    node: Extract<ScriptTreeNode, { kind: "line" | "repeat" | "if" }>,
    endedAt: number | undefined,
  ) {
    const line = scriptTreeHead(node).read;
    if (isEndLine(line)) {
      this.error(line, this.say("end.nothing-to-close"));
      return;
    }
    if (isElseLine(line)) {
      this.error(line, this.say("else.no-if"));
      return;
    }
    // Take a block's lines with it, so they aren't reported one by one.
    if (node.kind === "repeat") {
      this.readBody(node.body);
      this.closeWith(node.end);
    }
    if (node.kind === "if") {
      this.parseIf(node);
      this.error(
        line,
        this.say("if.outside-rule", { rule: this.examples.rule }),
      );
      return;
    }
    if (isEventWithoutWhen(this.splat, line.tokens)) {
      this.error(
        line,
        this.say("when.missing", { line: line.text.text }),
        `when ${line.text.text}`,
      );
      return;
    }
    // A property a step sets ("my row is 2"): a step, though it starts
    // like a line that can go on its own.
    const first = line.tokens[0];
    const place =
      first?.type === "variable"
        ? readPropertyVariable(first.value)
        : undefined;
    this.error(
      line,
      endedAt === undefined && place
        ? this.say("step.property-outside-rule", {
            shown: scriptPropertyShown(this.splat, place),
            rule: this.examples.rule,
          })
        : endedAt === undefined
          ? this.say("step.outside-rule", { rule: this.examples.rule })
          : this.say("step.after-end", { line: endedAt }),
    );
  }
}
