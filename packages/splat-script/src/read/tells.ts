/**
 * Reading lines that reach other scripts: `broadcast "alarm"`, what a
 * message brings, and telling another script's owner what to do
 * ("{Baker} wave").
 */
import type { ScriptLearned, ScriptTell, ScriptBroadcast } from "../ast";
import {
  idParts,
  scriptIdKey,
  scriptThingShown,
  scriptVariableId,
} from "../ids";
import {
  readPropertyVariable,
  readTheirVariable,
  readMessageVariable,
  scriptMessageValues,
  scriptVariableShown,
  messageOwnOf,
  messageOwnRead,
  messageVariableShown,
  messageWrittenSource,
  FAMILY_ID_KEY,
  MESSAGE_TARGET_KEY,
  SENDER_ID_KEY,
  SENDER_OWN,
  SIBLINGS_ID_KEY,
} from "../lexer";
import { isWordToken, type ScriptLine } from "../lines";
import { scriptMathVariables } from "../math";
import { variablesRead } from "../paths";
import {
  editDistance,
  readScriptPhrase,
  type PhraseToken,
  type ScriptCall,
  type ScriptValueArg,
} from "../phrases";
import {
  isScriptLostProblem,
  type ScriptProblem,
  type ScriptSaid,
} from "../problems";
import type { ScriptIdEntry, ScriptTold, ScriptToldRead } from "../reading";
import type { EntityDef } from "../vocabulary";
import { scriptListedWords, scriptWordFits, type ScriptOwner } from "../words";
import { CallReader } from "./calls";
import { byLength, callValues, pointsAt } from "./statement-helpers";

/** An owner nothing is known about: every word is one it may have. */
const ANY_OWNER: ScriptOwner = { traits: {} };

export abstract class TellReader extends CallReader {
  /**
   * "message @count = 3", "message power-up = super flight", "sender name =
   * …": what a message brought can't be changed. True when the line is one
   * (reported).
   */
  protected setsMessage(line: ScriptLine): boolean {
    const lead = line.tokens[0];
    if (!isWordToken(lead, "message") && !isWordToken(lead, "sender"))
      return false;
    const tokens = line.tokens.slice(1);
    const setAt = tokens.findIndex(
      (token) => isWordToken(token, "is") || isWordToken(token, "goes"),
    );
    if (setAt < 1) return false;
    const before = tokens.slice(0, setAt);
    const own = before.every((token) => token.type === "word")
      ? messageOwnRead(
          this.splat,
          before.map((token) => (token as { value: string }).value).join(" "),
        )
      : undefined;
    const shown =
      own !== undefined
        ? messageVariableShown(own)
        : setAt === 1 && before[0]!.type === "variable"
          ? `message ${scriptVariableShown(this.splat, (before[0] as { value: string }).value)}`
          : undefined;
    if (
      shown === undefined ||
      shown.split(" ")[0] !== (lead as { value: string }).value
    )
      return false;
    this.error(line, this.say("message.read-only", { shown }));
    return true;
  }

  /**
   * "do @spy", in a rule for testing: the spy in @spy starts its rule or its
   * function. Null when it can't be read (the problem is reported).
   */
  protected readSpyStart(line: ScriptLine): ScriptBroadcast | null {
    let tokens = line.tokens.slice(1);
    const go =
      tokens.length >= 2 &&
      isWordToken(tokens.at(-2), "and") &&
      isWordToken(tokens.at(-1), "go");
    if (go) tokens = tokens.slice(0, -2);
    const name = tokens[0] as { type: "variable"; value: string };
    if (
      !this.inTesting() ||
      readMessageVariable(name.value) !== undefined ||
      readTheirVariable(name.value) ||
      readPropertyVariable(name.value)
    ) {
      this.error(line, this.say("do.needs-rule", { rule: this.examples.rule }));
      return null;
    }
    const variable = scriptVariableShown(this.splat, name.value);
    // What it is given comes after "with", as a broadcast's values do.
    const given = isWordToken(tokens[1], "with") ? tokens.slice(2) : null;
    const read =
      tokens.length === 1
        ? { values: [] }
        : given && given.length > 0
          ? callValues(given)
          : null;
    if (go || !read) {
      this.error(line, this.say("spy.do-alone", { variable }));
      return null;
    }
    const twice = read.names?.find(
      (each, index) => read.names!.indexOf(each) !== index,
    );
    if (twice) {
      this.error(line, this.say("call.value-twice", { name: twice }));
      return null;
    }
    return {
      type: "broadcast",
      name: "",
      values: read.values,
      ...(read.names ? { names: read.names } : {}),
      spy: name.value,
      line: line.number,
      ...(line.logged ? { log: line.text.text } : {}),
    };
  }

  /**
   * `broadcast "alarm"`: a message with a name, for every script. Null when
   * it can't be read (the problem is reported).
   */
  protected readBroadcast(line: ScriptLine): ScriptBroadcast | null {
    let tokens = line.tokens.slice(1);
    const go =
      tokens.length >= 2 &&
      isWordToken(tokens.at(-2), "and") &&
      isWordToken(tokens.at(-1), "go");
    if (go) tokens = tokens.slice(0, -2);
    const name = tokens[0];
    if (name?.type !== "text" || !name.value.trim()) {
      this.error(line, this.say("broadcast.needs-name"));
      return null;
    }
    if (name.value.includes("\n")) {
      this.error(line, this.say("broadcast.name-one-line"));
      return null;
    }
    const rest = tokens.slice(1);
    let read: ReturnType<typeof callValues> = { values: [] };
    if (rest.length > 0) {
      const given = isWordToken(rest[0], "with") ? rest.slice(1) : null;
      read = given && given.length > 0 ? callValues(given) : null;
      if (!read) {
        this.error(
          line,
          given?.some((token) => isWordToken(token, "is"))
            ? this.say("broadcast.values-named")
            : this.say("broadcast.values-after-with", { name: name.value }),
        );
        return null;
      }
      const names = read.names ?? [];
      const twice = names.find((each, index) => names.indexOf(each) !== index);
      if (twice) {
        this.error(line, this.say("call.value-twice", { name: twice }));
        return null;
      }
    }
    return {
      type: "broadcast",
      name: name.value,
      values: read.values,
      ...(read.names ? { names: read.names } : {}),
      ...(go ? { go: true as const } : {}),
      line: line.number,
      ...(line.logged ? { log: line.text.text } : {}),
    };
  }

  /**
   * `message @count` and the like are read in a rule, not in a function,
   * and never set: false when the line uses one where it can't (reported).
   */
  protected messageValuesFit(line: ScriptLine): boolean {
    const used = line.tokens
      .flatMap((token) =>
        token.type === "variable"
          ? variablesRead(token.value)
          : token.type === "math"
            ? scriptMathVariables(token.value).flatMap(variablesRead)
            : [],
      )
      .filter((name) => readMessageVariable(name) !== undefined);
    // In words in quotes they are filled in, so they are read there too.
    if (!this.inLearn)
      for (const token of line.tokens)
        if (token.type === "text")
          for (const match of token.value.matchAll(this.messageWritten))
            if (match[1] !== undefined)
              this.noteMessageRead(match[1].toLowerCase(), line);
    const each = this.eachDepth === 0 ? this.entityOn(line, "each") : undefined;
    if (each) {
      this.error(
        line,
        this.say("each.outside-repeat", {
          id: each.entity.id,
          group: this.examples.group,
        }),
      );
      return false;
    }
    // An entity only some owners have ({Blocks}, a block's own unit).
    const others = this.entityOn(line, "owners");
    if (others) {
      this.error(
        line,
        this.say(others.entity.message ?? "entity.wrong-owner", {
          id: others.written.trim(),
        }),
      );
      return false;
    }
    // Who sent a rule, and what it happened at, are the rule's to know.
    if (this.inLearn && pointsAt(line.tokens, SENDER_ID_KEY)) {
      this.error(line, this.say("sender.in-function"));
      return false;
    }
    if (
      pointsAt(line.tokens, MESSAGE_TARGET_KEY) &&
      (this.inLearn || !this.inTarget)
    ) {
      this.error(line, this.targetOutside());
      return false;
    }
    const bare = line.tokens.findIndex(
      (token, index) =>
        isWordToken(token, "message") &&
        isWordToken(line.tokens[index + 1], "target"),
    );
    if (bare >= 0) {
      const from = line.tokens[bare]!.start - line.text.start;
      const to = line.tokens[bare + 1]!.end - line.text.start;
      const { text } = line.text;
      this.error(
        line,
        this.say("message.target-needs-braces"),
        `${text.slice(0, from)}{message target}${text.slice(to)}`,
      );
      return false;
    }
    if (!this.familyIdsFit(line)) return false;
    // Whatever else the game's own words can't have here.
    if (this.hooks.fits && !this.hooks.fits(line, this.reading)) return false;
    const first = used.find((name) => readMessageVariable(name) !== undefined);
    if (first === undefined) return true;
    const shown = messageVariableShown(readMessageVariable(first)!);
    for (const name of used) {
      const read = readMessageVariable(name)!;
      const own = messageOwnOf(read);
      // "message power-up": only in a rule the game starts that brings it.
      if (own !== undefined && this.brought.has(own)) {
        if (!this.inLearn && this.brings?.includes(own)) continue;
        this.error(line, this.broughtOnly(own));
        return false;
      }
      // Every rule has a sender and a message. A function has neither.
      if (!this.inLearn) continue;
      this.error(
        line,
        own !== undefined && SENDER_OWN.has(own)
          ? this.say("sender.in-function")
          : this.say("message.in-function", {
              written: messageVariableShown(read),
            }),
      );
      return false;
    }
    for (const name of used)
      this.noteMessageRead(readMessageVariable(name)!, line);
    const lead = line.tokens[0];
    if (
      lead?.type === "variable" &&
      readMessageVariable(lead.value) !== undefined &&
      (isWordToken(line.tokens[1], "is") || isWordToken(line.tokens[1], "goes"))
    ) {
      this.error(line, this.say("message.read-only", { shown }));
      return false;
    }
    return true;
  }

  /**
   * "the {Baker} say hello": another character told what to do. Null when it
   * can't be read (the problem is reported).
   */
  protected readTell(line: ScriptLine): ScriptTell | null {
    // "all {Ghosts} attack": every member of a family. "@boss attack",
    // "all @ghosts attack": what a @variable points at.
    const all = isWordToken(line.tokens[0], "all");
    const idToken = line.tokens[all ? 1 : 0];
    const held = idToken?.type === "variable" ? idToken.value : undefined;
    if (idToken?.type !== "id" && held === undefined) return null;
    const idValue =
      held !== undefined
        ? scriptVariableId(held)
        : (idToken as { value: string }).value;
    let rest = line.tokens.slice(all ? 2 : 1);
    const go =
      rest.length >= 2 &&
      isWordToken(rest.at(-2), "and") &&
      isWordToken(rest.at(-1), "go");
    if (go) rest = rest.slice(0, -2);
    const [head, part] = held !== undefined ? [idValue] : idParts(idValue);
    const parts = this.splat.vocabulary.parts;
    const shown =
      held !== undefined
        ? scriptVariableShown(this.splat, held)
        : scriptThingShown(idValue, parts?.own);
    const ownWhole = parts !== undefined && scriptIdKey(head) === parts.own;
    if (part === undefined && ownWhole) {
      this.error(line, this.say("parts.whole-not-told", { own: parts.own }));
      return null;
    }
    const first = rest[0];
    const last = rest.at(-1);
    if (!first || !last) {
      const step = this.examples.step;
      this.error(
        line,
        step === undefined
          ? this.say("tell.needs-step", { who: shown })
          : this.say("tell.needs-step-like", { who: shown, step }),
        step === undefined ? undefined : `${shown} ${step}`,
      );
      return null;
    }
    if (first.type === "id") {
      this.error(
        line,
        this.say("tell.one-at-a-time", {
          who: shown,
          next: scriptThingShown(first.value, parts?.own),
        }),
      );
      return null;
    }
    const text = {
      text: line.text.text.slice(
        first.start - line.text.start,
        last.end - line.text.start,
      ),
      start: first.start,
      end: last.end,
      number: line.number,
    };
    const made = (
      what: Pick<ScriptTell, "name" | "values" | "command">,
    ): ScriptTell => ({
      type: "tell",
      id: idValue,
      said: text.text,
      ...what,
      ...(go ? { go: true as const } : {}),
      ...(all ? { all: true as const } : {}),
      line: line.number,
    });
    const failed = (problems: readonly ScriptProblem[]) =>
      problems.some((problem) => problem.severity === "error");
    const telling: ScriptTold = {
      line,
      all,
      head,
      part,
      held: held !== undefined,
      shown,
      rest,
      text,
    };
    // One of the script's own things may be told in a way of its own.
    const ownStep = this.hooks.tellOwn?.(telling, this.reading);
    if (ownStep === null) return null;
    if (ownStep)
      return made({ command: { word: ownStep.word, args: ownStep.args } });
    const { ids } = this.context;
    if (!ids || held !== undefined) {
      // The game's characters aren't known (in play), or a @variable says
      // who: keep every reading, and the character told takes the one it
      // can do.
      const with_ = rest.findIndex((token) => isWordToken(token, "with"));
      // One value can come with no "with": "the {Baker} wave 2".
      const bare = with_ < 0 && rest.length > 1 && rest.at(-1)?.type !== "word";
      const at = bare ? rest.length - 1 : with_;
      const nameTokens = at < 0 ? rest : rest.slice(0, at);
      const read =
        at < 0
          ? { values: [] as ScriptValueArg[] }
          : callValues(rest.slice(bare ? at : at + 1));
      const named =
        read && nameTokens.every((token) => token.type === "word")
          ? {
              name: nameTokens
                .map((token) => (token.type === "word" ? token.value : ""))
                .join(" "),
              values: read.values,
              ...(read.names ? { names: read.names } : {}),
            }
          : {};
      // Who it is isn't known, so neither is what it can do: the game
      // says how it may read, or else any word will do.
      const step = this.hooks.tellUnknown
        ? this.hooks.tellUnknown(telling, this.reading)
        : this.readToldAs(telling, ANY_OWNER).call;
      const command: ScriptTell["command"] = step
        ? { word: step.word, args: step.args }
        : undefined;
      if (bare && !command) {
        this.error(line, this.say("call.needs-with"));
        return null;
      }
      if (!("name" in named) && !command) {
        this.error(
          line,
          this.say("phrase.not-understood", { line: text.text }),
        );
        return null;
      }
      return made({ ...named, ...(command ? { command } : {}) });
    }

    // The others in the family are told as one of them is: they have what
    // this script's own thing has.
    const siblings =
      part === undefined && scriptIdKey(head) === SIBLINGS_ID_KEY;
    const target: ScriptIdEntry | undefined = siblings
      ? { id: head.trim(), where: [], family: true, owner: this.owner }
      : ids.get(
          scriptIdKey(ownWhole && this.context.self ? this.context.self : head),
        );
    // An ID the game doesn't have is reported with the other IDs.
    if (!target) return null;
    const partTarget =
      part === undefined
        ? undefined
        : target.partCharacters?.[scriptIdKey(part)];
    const told =
      part === undefined
        ? `{${target.id}}`
        : ownWhole
          ? `my {${part}}`
          : `{${target.id}}'s {${part}}`;
    // A family is told as one, "all {Ghosts} …"; anything else on its own.
    if (target.family && !all) {
      this.error(
        line,
        this.say("tell.family-needs-all", { told, said: text.text }),
        `all ${told} ${text.text}${go ? " and go" : ""}`,
      );
      return null;
    }
    if (all && !target.family) {
      this.error(
        line,
        this.say("tell.all-not-family", { told, said: text.text }),
        `${told} ${text.text}${go ? " and go" : ""}`,
      );
      return null;
    }
    const targetOwner = partTarget?.owner ?? target.owner;
    if (!targetOwner) {
      this.error(line, this.say("tell.not-character", { told }));
      return null;
    }
    const self =
      this.context.self !== undefined &&
      scriptIdKey(this.context.self) === scriptIdKey(head);
    if (self && !siblings)
      this.problems.push({
        line: line.number,
        start: line.text.start,
        end: line.text.end,
        severity: "tip",
        ...this.say("tell.self", { told, said: text.text }),
        suggestion: text.text,
      });
    const own = partTarget?.words ?? target.words ?? [];
    // Telling itself, it can use every function this script can, as written
    // now (the game's list of its functions is from when it was last saved),
    // but a library's: only a script that imports one can use it, and a
    // telling can come from any.
    const functions: readonly (ScriptLearned & { parts: string[] })[] =
      self || siblings
        ? this.knownByLength.filter(
            (word) => !this.context.imported?.has(word.name),
          )
        : byLength([
            ...own,
            ...(this.context.sharedWords ?? []).filter(
              (word) => !own.some((each) => each.name === word.name),
            ),
          ]);
    const secret = functions.find(
      (word) =>
        !self &&
        word.secret &&
        word.parts.every((each, index) => isWordToken(rest[index], each)),
    );
    if (secret) {
      this.error(line, this.say("tell.secret", { name: secret.name, told }));
      return null;
    }
    const call = this.readCallOf(rest, functions, line);
    if (call) return made(call);
    if (call === null) return null;
    const read = this.hooks.tellKnown
      ? this.hooks.tellKnown(telling, targetOwner, this.reading)
      : this.readToldAs(telling, targetOwner);
    if (read === null) return null;
    if (read.call && !failed(read.problems)) {
      this.problems.push(...read.problems);
      return made({ command: { word: read.call.word, args: read.call.args } });
    }
    const scratch = read.problems;
    // A mistake in a step it does know ("wait" with no time) says more.
    const lost = scratch.every(
      (problem) => problem.severity !== "error" || isScriptLostProblem(problem),
    );
    if (!lost) {
      this.problems.push(...scratch);
      return null;
    }
    // "{Baker}'s health = 3": only its own script sets a property.
    const sets = rest.findIndex((token) => isWordToken(token, "is"));
    if (isWordToken(first, "s") && sets > 1) {
      this.error(
        line,
        this.say("tell.their-property", {
          told,
          property: line.text.text
            .slice(
              rest[1]!.start - line.text.start,
              rest[sets - 1]!.end - line.text.start,
            )
            .trim(),
        }),
      );
      return null;
    }
    const written = rest
      .map((token) => (token.type === "word" ? token.value : ""))
      .filter(Boolean)
      .join(" ");
    const near = functions
      .filter((word) => !word.secret)
      .map((word) => {
        // No more than 20, however long the names are.
        const most = Math.min(
          20,
          Math.max(2, Math.floor(word.name.length / 3)),
        );
        return { word, far: editDistance(word.name, written, most) };
      })
      .filter(({ far }) => far < Infinity)
      .sort((a, b) => a.far - b.far)[0]?.word;
    const example = this.examples.step;
    this.error(
      line,
      near
        ? this.say("tell.unknown-meant", {
            told,
            said: text.text,
            name: near.name,
          })
        : example === undefined
          ? this.say("tell.unknown", { told, said: text.text })
          : this.say("tell.unknown-like", {
              told,
              said: text.text,
              step: example,
            }),
      near ? `${told} ${near.name}${go ? " and go" : ""}` : undefined,
    );
    return null;
  }

  /** A telling's words read as a step of this owner's. */
  protected readToldAs(told: ScriptTold, owner: ScriptOwner): ScriptToldRead {
    const problems: ScriptProblem[] = [];
    const call: ScriptCall | null = readScriptPhrase(
      this.splat,
      told.rest,
      told.text,
      ["mode", "step"],
      owner,
      problems,
    );
    return { call, problems };
  }

  /** `message @count`, read in a rule: kept for the tip when nothing brings it. */
  private noteMessageRead(read: string, line: ScriptLine) {
    if (
      this.inLearn ||
      read.startsWith("#") ||
      messageOwnOf(read) !== undefined
    )
      return;
    if (this.inHeard)
      this.messageReads.push({ key: this.heardKey, name: read, line });
    else if (this.rule)
      this.ruleReads.push({ key: this.rule.key, name: read, line });
  }

  /** `message @count` and the like, as words in quotes hold them. */
  private get messageWritten(): RegExp {
    return this.splat.kept(
      "reader.message-written",
      () => new RegExp(messageWrittenSource(this.splat), "gi"),
    );
  }

  /** Why `{message target}` can't go here, with a rule where it can. */
  private targetOutside(): ScriptSaid {
    const rule = scriptListedWords(this.splat).find(
      (word) =>
        word.target === true && scriptWordFits(this.splat, word, this.owner),
    );
    return rule
      ? this.say("message.target-outside-like", { example: rule.example })
      : this.say("message.target-outside");
  }

  /**
   * `{Family}` and `{Siblings}` on a line: false when one can't go where it
   * is (reported). `{Family}` only goes after "is in".
   */
  private familyIdsFit(line: ScriptLine): boolean {
    const { tokens } = line;
    const keyOf = (token: PhraseToken | undefined) =>
      token?.type === "id"
        ? scriptIdKey(token.value)
        : token?.type === "variable"
          ? scriptIdKey(readTheirVariable(token.value)?.id ?? "")
          : "";
    const at = tokens.findIndex((token) =>
      [FAMILY_ID_KEY, SIBLINGS_ID_KEY].includes(keyOf(token)),
    );
    if (at < 0) return true;
    const token = tokens[at]!;
    const written = `{${token.type === "id" ? token.value.trim() : readTheirVariable((token as { value: string }).value)!.id.trim()}}`;
    if (!this.familyWordFits(line, written)) return false;
    const family = tokens.find((each) => keyOf(each) === FAMILY_ID_KEY);
    if (!family) return true;
    const place = tokens.indexOf(family);
    const before = tokens[place - 1];
    if (
      family.type === "id" &&
      isWordToken(before, "in") &&
      !isWordToken(tokens[0], "repeat")
    )
      return true;
    const { text } = line.text;
    const swap = (to: string) =>
      text.slice(0, family.start - line.text.start) +
      to +
      text.slice(family.end - line.text.start);
    if (family.type === "id" && place === 0) {
      const now = swap("parent");
      this.error(line, this.say("family.use-parent", { now }), now);
    } else if (
      family.type === "id" &&
      (isWordToken(before, "all") ||
        isWordToken(before, "in") ||
        isWordToken(before, "of"))
    )
      this.error(line, this.say("family.not-a-list"), swap("{Siblings}"));
    else this.error(line, this.say("family.not-a-value"));
    return false;
  }

  /** What a message can bring only in a rule the game starts: the things with choices. */
  protected get brought(): ReadonlySet<string> {
    return this.splat.kept(
      "reader.brought",
      () =>
        new Set(
          scriptMessageValues(this.splat)
            .filter((value) => value.choices)
            .map((value) => value.key),
        ),
    );
  }

  /**
   * The first entity a line names that is marked `each`, or that this
   * owner can't name (`owners`): the entity, and the ID as written.
   */
  protected entityOn(
    line: ScriptLine,
    what: "each" | "owners",
  ): { entity: EntityDef; written: string } | undefined {
    const entities = this.splat.kept("reader.entities", () => {
      const byKey = new Map<string, EntityDef>();
      for (const entity of this.splat.vocabulary.entities ?? [])
        for (const id of [entity.id, ...(entity.also ?? [])])
          byKey.set(scriptIdKey(id), entity);
      return byKey;
    });
    const wanted = (entity: EntityDef | undefined) =>
      entity !== undefined &&
      (what === "each"
        ? entity.each === true
        : entity.owners !== undefined &&
          !Object.entries(entity.owners).every(([trait, values]) => {
            const mine = this.owner.traits[trait];
            return mine === undefined || values.includes(mine);
          }));
    for (const token of line.tokens) {
      const written =
        token.type === "id"
          ? token.value
          : token.type === "variable" && what === "each"
            ? readTheirVariable(token.value)?.id
            : undefined;
      if (written === undefined) continue;
      const entity = entities.get(scriptIdKey(written));
      if (entity && wanted(entity)) return { entity, written };
    }
    return undefined;
  }
}
