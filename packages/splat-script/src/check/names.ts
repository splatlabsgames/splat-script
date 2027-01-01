/**
 * Checks on the names a script uses once it's read: IDs, properties,
 * other scripts' @variables and messages, against what the game has.
 */
import { idParts, scriptIdKey, scriptThingShown } from "../ids";
import type { SplatScript } from "../language";
import {
  commentStart,
  readPropertyVariable,
  sameScriptWho,
  scriptPropertyShown,
  type ScriptWho,
  THEIR_VARIABLE_IN_WORDS,
  SCRIPT_TAKEN_IDS,
  FAMILY_ID_KEY,
  SIBLINGS_ID_KEY,
} from "../lexer";
import type { ScriptLine } from "../lines";
import { scriptMathVariables } from "../math";
import { variablesRead } from "../paths";
import { editDistance, scriptAndList } from "../phrases";
import { type ScriptProblem, type ScriptSaid, scriptSaid } from "../problems";
import type { ScriptIds, ScriptMessageIndex } from "../reading";
import { scriptMessageKey } from "../read/statement-helpers";
import type { ScriptBroadcast } from "../ast";
import type { ScriptToken } from "../tokens";
import type { EntityDef } from "../vocabulary";
import { scriptOwnerIs, type ScriptOwner } from "../words";

/** The vocabulary's entities, by scriptIdKey of each way to write one. */
function entitiesByKey(splat: SplatScript): ReadonlyMap<string, EntityDef> {
  return splat.kept("check.entities", () => {
    const byKey = new Map<string, EntityDef>();
    for (const entity of splat.vocabulary.entities ?? [])
      for (const id of [entity.id, ...(entity.also ?? [])])
        byKey.set(scriptIdKey(id), entity);
    return byKey;
  });
}

/** The entity an ID names (`{Hero}`), if it is one of the vocabulary's. */
export function scriptEntityOf(
  splat: SplatScript,
  id: string,
): EntityDef | undefined {
  return entitiesByKey(splat).get(scriptIdKey(id));
}

/**
 * An ID every game has, never a thing's: an entity (`{Hero}`), `{me}`, or
 * one of the language's others (`{sender}`, `{message target}`,
 * `{Family}`, `{Siblings}`).
 */
function isBuiltInId(splat: SplatScript, id: string): boolean {
  const key = scriptIdKey(id);
  return (
    SCRIPT_TAKEN_IDS.has(key) || key === "me" || entitiesByKey(splat).has(key)
  );
}

/** The messages a script's own lines send, hear and read. */
export type ScriptOwnMessages = {
  broadcastSends: readonly { broadcast: ScriptBroadcast; line: ScriptLine }[];
  messageHears: readonly { name: string; line: ScriptLine }[];
  messageReads: readonly { key: string; name: string; line: ScriptLine }[];
};

/**
 * Tips for messages nobody hears, `when`s nothing sets off, and values a
 * `when` reads that no message sends, against the whole game's messages
 * and this script's own (it may be newer than the game's copy).
 */
export function messageTips(
  splat: SplatScript,
  own: ScriptOwnMessages,
  index: ScriptMessageIndex,
): ScriptProblem[] {
  const tips: ScriptProblem[] = [];
  const heard = new Set([
    ...index.heard,
    ...own.messageHears.map((hear) => scriptMessageKey(hear.name)),
  ]);
  const sent = new Map<string, Set<string> | null>();
  for (const [key, names] of index.sent)
    sent.set(key, names === null ? null : new Set(names));
  for (const { broadcast } of own.broadcastSends) {
    const key = scriptMessageKey(broadcast.name);
    const before = sent.get(key);
    if (!broadcast.names && broadcast.values.length) sent.set(key, null);
    else if (before !== null)
      sent.set(key, new Set([...(before ?? []), ...(broadcast.names ?? [])]));
  }
  const tip = (line: ScriptLine, said: ScriptSaid, suggestion?: string) =>
    tips.push({
      line: line.number,
      start: line.text.start,
      end: line.text.end,
      severity: "tip",
      ...said,
      ...(suggestion ? { suggestion } : {}),
    });
  /** A name in `names` close to `name`, for "Did you mean". */
  const near = (name: string, names: Iterable<string>) => {
    const most = name.length >= 5 ? 2 : 1;
    return [...names].find(
      (other) => other !== name && editDistance(other, name, most) <= most,
    );
  };
  for (const { broadcast, line } of own.broadcastSends) {
    const key = scriptMessageKey(broadcast.name);
    if (heard.has(key)) continue;
    const better = near(key, heard);
    tip(
      line,
      better
        ? scriptSaid(splat, "broadcast.no-when-meant", {
            name: broadcast.name,
            better,
          })
        : scriptSaid(splat, "broadcast.no-when", { name: broadcast.name }),
      better
        ? line.text.text.replace(`"${broadcast.name}"`, `"${better}"`)
        : undefined,
    );
  }
  for (const { name, line } of own.messageHears) {
    const key = scriptMessageKey(name);
    if (sent.has(key)) continue;
    const better = near(key, sent.keys());
    tip(
      line,
      better
        ? scriptSaid(splat, "when.no-broadcast-meant", { name, better })
        : scriptSaid(splat, "when.no-broadcast", { name }),
      better ? line.text.text.replace(`"${name}"`, `"${better}"`) : undefined,
    );
  }
  for (const { key, name, line } of own.messageReads) {
    const names = sent.get(key);
    if (!names || names.has(name)) continue;
    const better = near(name, names);
    tip(
      line,
      better
        ? scriptSaid(splat, "message.not-sent-meant", { name, better })
        : scriptSaid(splat, "message.not-sent", { name }),
    );
  }
  return tips;
}

/**
 * Each `{ID}` a script names that the game doesn't have (with the nearest
 * one it does), or that two things share (the script can't tell which).
 */
export function idProblems(
  splat: SplatScript,
  tokens: readonly ScriptToken[],
  lines: readonly string[],
  ids: ScriptIds,
  owner: ScriptOwner,
): ScriptProblem[] {
  const problems: ScriptProblem[] = [];
  const parts = splat.vocabulary.parts;
  /** The ID for the script's own whole thing: the game checks it itself. */
  const isOwnWhole = (id: string) =>
    parts !== undefined && scriptIdKey(id) === scriptIdKey(parts.own);
  const ownParts =
    parts?.names === undefined ? undefined : owner.names?.[parts.names];
  for (const token of tokens) {
    if (token.type !== "id") continue;
    const [head, part] = idParts(token.value);
    if (isOwnWhole(head)) continue;
    const known = ids.get(scriptIdKey(head));
    const span = { line: token.line, start: token.start, end: token.end };
    const error = (said: ScriptSaid, suggestion?: string) =>
      problems.push({
        ...span,
        severity: "error",
        ...said,
        ...(suggestion === undefined ? {} : { suggestion }),
      });
    if (scriptIdKey(head) === "me" && known) {
      error(scriptSaid(splat, "id.me-taken"));
      continue;
    }
    if (SCRIPT_TAKEN_IDS.has(scriptIdKey(head)) && known) {
      error(scriptSaid(splat, "id.family-taken", { id: known.id }));
      continue;
    }
    // An entity is every game's own.
    if (!known && part === undefined && isBuiltInId(splat, head)) continue;
    if (known && part !== undefined) {
      const has = known.parts ?? [];
      if (!has.some((name) => scriptIdKey(name) === scriptIdKey(part)))
        error(
          has.length
            ? scriptSaid(splat, "id.no-part", {
                id: known.id,
                part,
                parts: scriptAndList(has),
              })
            : scriptSaid(splat, "id.no-parts", { id: known.id }),
        );
      continue;
    }
    if (known && known.where.length > 1) {
      error(
        scriptSaid(splat, "id.shared", {
          id: known.id,
          where: known.where.join(", "),
        }),
      );
      continue;
    }
    if (known) continue;
    const written = lines[token.line - 1] ?? "";
    const indent = written.length - written.trimStart().length;
    const fixed = (better: string) =>
      (written.slice(0, token.start) + better + written.slice(token.end)).slice(
        indent,
      );
    // "{boss's left head}": "my {left head}" is how to name a part.
    const possessive = /^(.+?)['’]s\s+(.+)$/.exec(token.value);
    const owned = possessive && ids.get(scriptIdKey(possessive[1]!));
    if (possessive && (owned || isOwnWhole(possessive[1]!))) {
      const better = scriptThingShown(
        `${owned ? owned.id : parts!.own}, ${possessive[2]!.trim()}`,
        parts?.own,
      );
      error(
        scriptSaid(splat, "id.unknown-part-meant", {
          id: token.value,
          better,
        }),
        fixed(better),
      );
      continue;
    }
    // "{left head}" in its own script: the part, without its "my".
    const own =
      part === undefined
        ? ownParts?.find((name) => scriptIdKey(name) === scriptIdKey(head))
        : undefined;
    if (own && parts) {
      const better = scriptThingShown(`${parts.own}, ${own}`, parts.own);
      error(
        scriptSaid(splat, "id.unknown-meant", { id: head, better }),
        fixed(better),
      );
      continue;
    }
    const wanted = scriptIdKey(head);
    const close = Math.max(2, Math.round(wanted.length * 0.4));
    let best: { id: string; distance: number }[] = [];
    for (const [key, entry] of ids) {
      // Too different in length to be close: not worth comparing.
      if (Math.abs(key.length - wanted.length) > close) continue;
      const distance = editDistance(wanted, key, close);
      if (!best.length || distance < best[0]!.distance)
        best = [{ id: entry.id, distance }];
      else if (distance === best[0]!.distance)
        best.push({ id: entry.id, distance });
    }
    const near =
      best.length === 1 && best[0]!.distance <= close ? best[0]!.id : undefined;
    error(
      near
        ? scriptSaid(splat, "id.unknown-meant", {
            id: head,
            better: `{${near}}`,
          })
        : scriptSaid(splat, "id.unknown", { id: head }),
      near
        ? fixed(
            scriptThingShown(
              part === undefined ? near : `${near}, ${part}`,
              parts?.own,
            ),
          )
        : undefined,
    );
  }
  return problems;
}

/**
 * Each property a script reads ("my row", "the {Guard}'s column", "my
 * distance to {Door}") that can't be: one this script's owner doesn't
 * have, a family or a place by its ID, and a distance from something to
 * itself. An ID the game doesn't have is idProblems', like any other.
 */
export function propertyProblems(
  splat: SplatScript,
  tokens: readonly ScriptToken[],
  lines: readonly string[],
  owner: ScriptOwner,
  context: { ids?: ScriptIds; self?: string },
): ScriptProblem[] {
  const problems: ScriptProblem[] = [];
  const properties = splat.kept(
    "check.properties",
    () =>
      new Map(
        (splat.vocabulary.properties ?? []).map((each) => [each.key, each]),
      ),
  );
  const own = splat.vocabulary.hooks?.property;
  const sentence = (text: string) =>
    text.replace(/^./, (first) => first.toUpperCase());
  for (const token of tokens) {
    if (token.type !== "variable" && token.type !== "math") continue;
    const names = (
      token.type === "variable"
        ? [token.value]
        : scriptMathVariables(token.value)
    ).flatMap(variablesRead);
    for (const name of names) {
      const value = readPropertyVariable(name);
      if (!value) continue;
      const span = { line: token.line, start: token.start, end: token.end };
      const error = (said: ScriptSaid) =>
        problems.push({ ...span, severity: "error", ...said });
      const shown = scriptPropertyShown(splat, value);
      const whos: ScriptWho[] =
        value.to === undefined ? [value.who] : [value.who, value.to];
      // A property only some owners' scripts have.
      const property = properties.get(value.property);
      if (
        property?.owners &&
        !property.owners.some((test) => scriptOwnerIs(owner, test))
      ) {
        error(
          scriptSaid(splat, property.wrongOwner ?? "property.wrong-owner", {
            shown,
          }),
        );
        continue;
      }
      // Whatever else the game's own properties can't have here.
      const why = own?.(value, { splat, owner, shown });
      if (why) {
        error(why);
        continue;
      }
      if (value.to !== undefined && sameScriptWho(value.who, value.to)) {
        error(
          scriptSaid(splat, "property.always-zero", { shown: sentence(shown) }),
        );
        continue;
      }
      for (const who of whos) {
        if (typeof who === "string") continue;
        const self = context.self;
        if (self && scriptIdKey(self) === scriptIdKey(who.id)) {
          const mine = scriptPropertyShown(splat, {
            ...value,
            who: sameScriptWho(value.who, who) ? "me" : value.who,
            ...(value.to === undefined
              ? {}
              : { to: sameScriptWho(value.to, who) ? "me" : value.to }),
          });
          const written = lines[token.line - 1] ?? "";
          const indent = written.length - written.trimStart().length;
          problems.push({
            ...span,
            severity: "tip",
            ...scriptSaid(splat, "property.own-script", { id: who.id, mine }),
            ...(token.type === "variable"
              ? {
                  suggestion: (
                    written.slice(0, token.start) +
                    mine +
                    written.slice(token.end)
                  ).slice(indent),
                }
              : {}),
          });
          continue;
        }
        // An entity that is many things isn't in one place.
        const entity = entitiesByKey(splat).get(scriptIdKey(who.id));
        if (entity?.notOne) {
          error(scriptSaid(splat, entity.notOne, { id: who.id }));
          continue;
        }
        const known = context.ids?.get(scriptIdKey(who.id));
        // {Family} stands for no thing, and {Siblings} for many.
        if (scriptIdKey(who.id) === FAMILY_ID_KEY)
          error(scriptSaid(splat, "family.not-a-value"));
        else if (scriptIdKey(who.id) === SIBLINGS_ID_KEY)
          error(scriptSaid(splat, "property.family", { id: who.id.trim() }));
        else if (known?.family)
          error(scriptSaid(splat, "property.family", { id: known.id }));
        // A place is everywhere in itself.
        else if (known?.everywhere && known.where.length === 1)
          error(
            scriptSaid(splat, "property.everywhere", {
              id: known.id,
              kind: known.where[0]!,
            }),
          );
      }
    }
  }
  return problems;
}

/**
 * Each "the {Guard} @blocks" a script names (outside comments, words in
 * quotes too): an ID the game has, with a @variable of that name that
 * isn't secret.
 */
export function theirVariableProblems(
  splat: SplatScript,
  lines: readonly string[],
  ids: ScriptIds,
  self: string | undefined,
): ScriptProblem[] {
  const problems: ScriptProblem[] = [];
  lines.forEach((written, index) => {
    const comment = commentStart(written);
    const code = comment < 0 ? written : written.slice(0, comment);
    if (!code.includes("{")) return;
    const indent = written.length - written.trimStart().length;
    for (const match of code.matchAll(THEIR_VARIABLE_IN_WORDS)) {
      const [whole, id, rawName] = match;
      const name = rawName!.toLowerCase();
      const start = match.index;
      const span = { line: index + 1, start, end: start + whole.length };
      const fixed = (better: string) =>
        (code.slice(0, start) + better + code.slice(span.end)).slice(indent);
      const error = (said: ScriptSaid, suggestion?: string) =>
        problems.push({
          ...span,
          severity: "error",
          ...said,
          ...(suggestion === undefined ? {} : { suggestion }),
        });
      if (self && scriptIdKey(self) === scriptIdKey(id!)) {
        problems.push({
          ...span,
          severity: "tip",
          ...scriptSaid(splat, "their.own-script", { id: id!, name }),
          suggestion: fixed(`@${name}`),
        });
        continue;
      }
      const known = ids.get(scriptIdKey(id!));
      // Many things have no one @variable to read.
      if (scriptIdKey(id!) === SIBLINGS_ID_KEY) {
        error(scriptSaid(splat, "their.no-variables", { id: id!.trim() }));
        continue;
      }
      // An entity's own @variables are its own script's to say.
      if (!known && isBuiltInId(splat, id!)) continue;
      // An ID the game doesn't have: idProblems' checks say so for the
      // braces alone, so the same is said here.
      if (!known) {
        error(scriptSaid(splat, "id.unknown", { id: id! }));
        continue;
      }
      if (known.where.length > 1) {
        error(
          scriptSaid(splat, "id.shared", {
            id: known.id,
            where: known.where.join(", "),
          }),
        );
        continue;
      }
      if (!known.variables) {
        error(scriptSaid(splat, "their.no-variables", { id: known.id }));
        continue;
      }
      const own = known.variables.find((variable) => variable.name === name);
      if (own?.secret) {
        error(scriptSaid(splat, "their.secret", { name, id: known.id }));
        continue;
      }
      if (own) continue;
      const open = known.variables.filter((variable) => !variable.secret);
      const most = name.length >= 8 ? 2 : 1;
      const near = open.filter(
        (variable) => editDistance(variable.name, name, most) <= most,
      );
      error(
        near.length === 1
          ? scriptSaid(splat, "their.unknown-meant", {
              id: known.id,
              name,
              near: near[0]!.name,
            })
          : open.length
            ? scriptSaid(splat, "their.unknown-has", {
                id: known.id,
                name,
                variables: scriptAndList(
                  open.map((variable) => `@${variable.name}`),
                ),
              })
            : scriptSaid(splat, "their.unknown", { id: known.id, name }),
        near.length === 1
          ? fixed(whole.replace(/@[a-z0-9_]+$/i, `@${near[0]!.name}`))
          : undefined,
      );
    }
  });
  return problems;
}
