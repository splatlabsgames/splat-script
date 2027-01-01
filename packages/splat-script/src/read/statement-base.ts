/**
 * What reading a script's statements keeps track of as it goes, and how
 * it reports problems. The readers in calls.ts, tells.ts, control.ts and
 * statements.ts build on it, one on top of the other, to make the Parser.
 */
import type {
  ScriptCommand,
  ScriptLearned,
  ScriptOwnWord,
  ScriptStatement,
  ScriptBroadcast,
} from "../ast";
import { SCRIPT_TEST_RULES } from "../core-words";
import type { SplatScript } from "../language";
import { isWordToken, type ScriptLine } from "../lines";
import type { PhraseToken } from "../phrases";
import {
  type ScriptProblem,
  type ScriptProblemData,
  type ScriptSaid,
  scriptSaid,
} from "../problems";
import type { LineHooks, LineReading, ScriptIds } from "../reading";
import type { ScriptTree, ScriptTreeBody, ScriptTreeLine } from "../tree";
import {
  scriptListedWords,
  scriptOwnerIs,
  type OwnerTest,
  type ScriptOwner,
  scriptWordFits,
} from "../words";
import { byLength } from "./statement-helpers";

/** What a script's statements are read against. */
export type ReaderContext = {
  /** The game's IDs, when known: who can be told, and what they've learned. */
  ids?: ScriptIds;
  /** This script's own owner's ID, if it has one. */
  self?: string;
  /** The functions of a shared script that any owner can run. */
  sharedWords?: readonly ScriptLearned[];
  /** A shared script's secret functions, which this script can't use. */
  sharedSecrets?: readonly ScriptLearned[];
  /**
   * The functions calls can name that come from libraries, each with the
   * names of the libraries that have it. More than one: a call can't say
   * which it means.
   */
  imported?: ReadonlyMap<string, readonly string[]>;
  /** Its family's secret functions, which only the family's script can use. */
  familySecrets?: readonly ScriptLearned[];
  /**
   * The functions of a script this one runs after, as one script: it
   * can't make one with the same name.
   */
  taken?: readonly ScriptLearned[];
  /**
   * The family's rules (scriptRuleKey), its name, and its functions that
   * aren't secret, when the owner has a family.
   */
  family?: {
    rules: ReadonlySet<string>;
    name?: string;
    words?: readonly ScriptLearned[];
  };
  /** The script being read is a family's own. */
  isFamily?: boolean;
  /** Its functions are every script's to call: a step in one may be any owner's. */
  lends?: boolean;
};

/**
 * A function in brackets in quoted words, "It is (double with 2)": only
 * "(@" and "({" start code there, so it shows just as it's written.
 */
export type ScriptQuotedCall = {
  /** What is in the brackets: "double with 2". */
  code: string;
  /** The script's function it uses. Absent: one of the language's own. */
  name?: string;
  /** Where the brackets are, on the line they're on. */
  line: number;
  start: number;
  end: number;
};

/** Whether any of these tests picks the owner out. */
export function ownerIsAny(
  owner: ScriptOwner,
  tests: readonly OwnerTest[] | undefined,
): boolean {
  return (tests ?? []).some((test) => scriptOwnerIs(owner, test));
}

/** The state and problem reporting every statement reader shares. */
export abstract class StatementReader {
  readonly problems: ScriptProblem[] = [];
  readonly setup: ScriptCommand[] = [];
  readonly words: ScriptOwnWord[] = [];
  /** How many "repeat"s the lines being read are inside. */
  protected repeatDepth = 0;
  /** How many "repeat all {…}"s: the "each" entity only goes inside one. */
  protected eachDepth = 0;
  /** Reading a `when "alarm"` rule: a broadcast starts it. */
  protected inHeard = false;
  /** The message the `when` being read hears (scriptMessageKey). */
  protected heardKey = "";
  /** Reading a rule the game starts: what its message brings ("power-up"). */
  protected brings: readonly string[] | undefined;
  /** This script's messages, for the tips (messageTips). */
  readonly broadcastSends: { broadcast: ScriptBroadcast; line: ScriptLine }[] =
    [];
  readonly messageHears: { name: string; line: ScriptLine }[] = [];
  readonly messageReads: { key: string; name: string; line: ScriptLine }[] = [];
  /**
   * The rules this script's lines start, with `do` or `parent`
   * (scriptRuleKey), and the names of the values each gives its rule. Null:
   * they are given in order, so their names aren't known.
   */
  protected readonly ruleStarts: {
    key: string;
    written: string;
    names: readonly string[] | null;
    /** `parent when …`: the family's rule, not the script's own. */
    family: boolean;
    line: ScriptLine;
  }[] = [];
  /** `message @count` read in a rule no broadcast starts, by the rule's key. */
  protected readonly ruleReads: {
    key: string;
    name: string;
    line: ScriptLine;
  }[] = [];
  /** Reading a function every script can call: any owner's steps will do. */
  protected inSharedWord = false;
  /** Reading a function's steps: "give back" can go here. */
  protected inLearn = false;
  /** That function's @values, and those of the "repeat"s being read in it. */
  protected ownNames: string[] = [];
  /**
   * The @variables the "local" lines have made so far, in the function or
   * the rule being read.
   */
  protected locals = new Set<string>();
  /** The rule being read (scriptRuleKey), and its "when" line as written. */
  protected rule: { key: string; written: string } | undefined;
  /** The word of the rule being read's "when" line. */
  protected ruleWord: string | undefined;
  /** The spies made so far: the rule each is on, for whether there is one. */
  protected readonly spies: {
    key: string;
    written: string;
    line: ScriptLine;
  }[] = [];
  /**
   * Reading a rule that happens at one thing among the owner's:
   * `{message target}` is that thing.
   */
  protected inTarget = false;
  /** The lines whose functions were read (see expandCalls), by number. */
  readonly expanded = new Set<number>();
  /** Functions in brackets in quotes, which show as written (quotedCallTips). */
  readonly quotedCalls: ScriptQuotedCall[] = [];
  /** The game's own code for lines its words can't say. */
  protected readonly hooks: LineHooks;
  /** What the hooks are told about this script, and how they report. */
  protected readonly reading: LineReading;
  /** What messages show as an example: a check, a family, a rule, a step to tell. */
  protected readonly examples: {
    check: string;
    group: string;
    rule: string;
    step?: string;
  };

  constructor(
    protected readonly splat: SplatScript,
    protected readonly tree: ScriptTree,
    protected readonly owner: ScriptOwner,
    /** The functions calls can name: this script's and the ones it shares. */
    known: readonly { name: string; params: string[] }[] = [],
    protected readonly context: ReaderContext = {},
  ) {
    this.knownByLength = byLength(known);
    this.secretsByLength = byLength([
      ...(context.familySecrets ?? []).map((word) => ({
        ...word,
        family: true as const,
      })),
      ...(context.sharedSecrets ?? []),
    ]);
    this.hooks = splat.vocabulary.hooks?.lines ?? {};
    this.examples = {
      check: "@count > 3",
      group: "{Ghosts}",
      rule: 'when "go"',
      ...splat.vocabulary.examples,
    };
    const kept = new Map<string, unknown>();
    // The hooks see the reader's state as it is when they ask.
    const state = {
      inFunction: () => this.inLearn,
      inHeard: () => this.inHeard,
      inTarget: () => this.inTarget,
      ruleWord: () => this.ruleWord,
    };
    this.reading = {
      splat,
      owner,
      tree,
      ids: context.ids,
      self: context.self,
      get inFunction() {
        return state.inFunction();
      },
      get inHeard() {
        return state.inHeard();
      },
      get inTarget() {
        return state.inTarget();
      },
      get ruleWord() {
        return state.ruleWord();
      },
      say: (code, data) => this.say(code, data),
      error: (line, said, suggestion) => this.error(line, said, suggestion),
      warn: (line, said) => this.warn(line, said),
      keep: (problems) => {
        this.problems.push(...problems);
      },
      kept<T>(key: string, make: () => T): T {
        if (!kept.has(key)) kept.set(key, make());
        return kept.get(key) as T;
      },
    };
  }

  /** The shared and family scripts' secret functions, longest name first. */
  protected readonly secretsByLength: readonly (ScriptLearned & {
    parts: string[];
    family?: true;
  })[];

  /** The functions calls can name, longest name first, so it's tried first. */
  protected readonly knownByLength: readonly {
    name: string;
    params: string[];
    parts: string[];
  }[];

  /** A block's "end", if it has one: what it says is checked. */
  protected closeWith(
    end: ScriptTreeLine | undefined,
    open?: { word: string; header: ScriptLine },
  ) {
    if (!end) return;
    this.logDoesNothing(end.read, "end");
    this.checkEndLabel(end.read, open);
  }

  /**
   * "end if" closing a "repeat", or "end if repeat": the "end" still closes
   * what's open, and a yellow note says what that is.
   */
  protected checkEndLabel(
    line: ScriptLine,
    open: { word: string; header: ScriptLine } | undefined,
  ) {
    const labels = line.tokens
      .slice(1)
      .flatMap((token) => (token.type === "word" ? [token.value] : []));
    if (labels.length === 0 || !open) return;
    if (labels.length === 1 && labels[0] === open.word) return;
    this.problems.push({
      line: line.number,
      start: line.text.start,
      end: line.text.end,
      severity: "warning",
      ...(labels.length > 1
        ? this.say("end.names-one", {
            word: open.word,
            line: open.header.number,
          })
        : this.say("end.closes-other", {
            word: open.word,
            line: open.header.number,
            label: labels[0],
          })),
      suggestion: `end ${open.word}`,
    });
  }

  /** A message in the game's words, with its code and facts. */
  /**
   * Whether the steps being read are those of one of the five rules for
   * testing itself, and not of a function.
   */
  protected inTesting(): boolean {
    return !this.inLearn && SCRIPT_TEST_RULES.has(this.ruleWord ?? "");
  }

  protected say(code: string, data?: ScriptProblemData): ScriptSaid {
    return scriptSaid(this.splat, code, data);
  }

  protected error(line: ScriptLine, message: ScriptSaid, suggestion?: string) {
    this.problems.push({
      line: line.number,
      start: line.text.start,
      end: line.text.end,
      severity: "error",
      ...message,
      ...(suggestion === undefined ? {} : { suggestion }),
    });
  }

  /** "log" in front of a line it can't say anything about: a yellow note. */
  protected logDoesNothing(line: ScriptLine, what: string) {
    if (line.logged) this.warn(line, this.say("log.does-nothing", { what }));
  }

  protected warn(line: ScriptLine, message: ScriptSaid) {
    this.problems.push({
      line: line.number,
      start: line.text.start,
      end: line.text.end,
      severity: "warning",
      ...message,
    });
  }

  /** A tip on the line: it changes nothing, and only points something out. */
  protected tip(line: ScriptLine, message: ScriptSaid, suggestion?: string) {
    this.problems.push({
      line: line.number,
      start: line.text.start,
      end: line.text.end,
      severity: "tip",
      ...message,
      ...(suggestion === undefined ? {} : { suggestion }),
    });
  }

  /**
   * Whether this script's owner can use `parent`, `{Family}` or
   * `{Siblings}`, written as `written`: false when it can't have a family
   * (reported). With no family yet, a tip says the line does nothing.
   */
  protected familyWordFits(line: ScriptLine, written: string): boolean {
    const rules = this.splat.vocabulary.familyRules;
    if (ownerIsAny(this.owner, rules?.notFor)) {
      this.error(line, this.say("family.not-for-owner"));
      return false;
    }
    if (
      !this.context.family &&
      !this.context.isFamily &&
      !ownerIsAny(this.owner, rules?.noTip)
    )
      this.tip(line, this.say("family.none-yet", { written }));
    return true;
  }

  /** Whether a function is one of two libraries', after saying so. */
  protected inTwoLibraries(name: string, line: ScriptLine): boolean {
    const [first, second] = this.context.imported?.get(name) ?? [];
    if (first === undefined || second === undefined) return false;
    this.error(line, this.say("import.same-function", { name, first, second }));
    return true;
  }

  /** The shared or family script's secret function a line starts with, if it does. */
  protected secretNamed(tokens: readonly PhraseToken[]) {
    return this.secretsByLength.find((word) =>
      word.parts.every((part, index) => isWordToken(tokens[index], part)),
    );
  }

  /** Where `message power-up` (`thing`) works: the rules that bring it. */
  protected broughtOnly(thing: string): ScriptSaid {
    const rules = scriptListedWords(this.splat).filter((word) =>
      word.brings?.includes(thing),
    );
    const here = rules.filter((word) =>
      scriptWordFits(this.splat, word, this.owner),
    );
    const shown = (here.length ? here : rules).map(
      (word) => `"${word.example}"`,
    );
    return shown.length
      ? this.say("message.brought-only-like", {
          thing,
          rules: shown.join(" or "),
        })
      : this.say("message.brought-only", { thing });
  }

  /** Reads some of the tree's statements; see Parser. */
  protected abstract readBody(
    nodes: ScriptTreeBody,
    block?: { word: "if" | "repeat"; header: ScriptLine },
  ): { body: ScriptStatement[]; hadLines: boolean };
}
