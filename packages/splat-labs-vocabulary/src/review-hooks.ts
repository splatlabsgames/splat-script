/**
 * The Splat Labs games' own checks on a script once its lines are read:
 * a boss's parts, `{Hero}` in a rule no hero set off, what a villager can
 * ask and when, the order a scroll is opened and written on, and a
 * power-up given every time one hatches. Each runs at a set place among
 * Splat Script's own checks, so the notes on one line always come in the
 * same order.
 */
import {
  eachScriptStatement,
  idParts,
  readTheirVariable,
  scriptAndList,
  scriptIdKey,
  scriptSaid,
  type ReviewHook,
  type ScriptProblem,
  type ScriptReview,
  type ScriptSaid,
  type ScriptStatement,
} from "@splatlabsgames/splat-script";

import { isHeroKey } from "./entities";
import { VILLAGER_ASKS, VILLAGER_TALK_RULES } from "./line-hooks";
import { isPlaceOwner, type SplatLabsCharacter } from "./owners";

/** Whose script is being checked. */
function characterOf(script: ScriptReview): SplatLabsCharacter {
  return script.owner.traits.character as SplatLabsCharacter;
}

/** A red note on a whole line, as written. */
function lineNote(
  script: ScriptReview,
  line: number,
  said: ScriptSaid,
): ScriptProblem {
  const written = script.lexed.lines[line - 1] ?? "";
  return {
    line,
    start: written.length - written.trimStart().length,
    end: written.length,
    severity: "error",
    ...said,
  };
}

/**
 * `{boss}` and `my {left head}`: only in a boss's own scripts, and only
 * with a part its boss has.
 */
function bossIdProblems(script: ScriptReview): ScriptProblem[] {
  const { splat, lexed } = script;
  const bossParts = script.owner.names?.bossParts;
  const problems: ScriptProblem[] = [];
  for (const token of [...lexed.tokens, ...lexed.placeIds]) {
    if (token.type !== "id") continue;
    const [head, part] = idParts(token.value);
    if (scriptIdKey(head) !== "boss") continue;
    const span = { line: token.line, start: token.start, end: token.end };
    if (!bossParts) {
      problems.push({
        ...span,
        severity: "error",
        ...(part === undefined
          ? scriptSaid(splat, "splat-labs/boss-only")
          : scriptSaid(splat, "splat-labs/boss-part-only", { part })),
      });
      continue;
    }
    if (
      part !== undefined &&
      !bossParts.some((name) => scriptIdKey(name) === scriptIdKey(part))
    )
      problems.push({
        ...span,
        severity: "error",
        ...(bossParts.length
          ? scriptSaid(splat, "splat-labs/boss-no-part", {
              part,
              parts: scriptAndList(bossParts),
            })
          : scriptSaid(splat, "splat-labs/boss-no-parts")),
      });
  }
  return problems;
}

/**
 * Rules no hero sets off: the game starting, a timer, every hero beaten.
 * In them, {Hero} is the only hero alone, and nobody online.
 */
const NO_HERO_EVENTS: ReadonlySet<string> = new Set([
  "game_starts",
  "level_starts",
  "every",
  "after",
  "family_beaten",
]);

/** A tip on each {Hero} in a game or level rule no hero set off. */
function heroWithoutHeroProblems(script: ScriptReview): ScriptProblem[] {
  if (!isPlaceOwner(characterOf(script))) return [];
  const { splat, rules, words } = script;
  const starts = [
    ...rules.map((rule) => rule.event.line),
    ...words.map((word) => word.line),
  ].sort((a, b) => a - b);
  const problems: ScriptProblem[] = [];
  for (const rule of rules) {
    if (!NO_HERO_EVENTS.has(rule.event.word)) continue;
    const from = rule.event.line;
    const to = starts.find((line) => line > from) ?? Infinity;
    for (const token of script.lexed.tokens) {
      // "{Hero}", or "the {Hero} @karma" (a variable token).
      const id =
        token.type === "id"
          ? idParts(token.value)[0]
          : token.type === "variable"
            ? readTheirVariable(token.value)?.id
            : undefined;
      if (
        id !== undefined &&
        // On the line itself only in a check: "every 3 seconds and the
        // {Hero} is near the {Old well}".
        (token.line > from ||
          (token.line === from && rule.event.args.condition !== undefined)) &&
        token.line < to &&
        isHeroKey(scriptIdKey(id))
      )
        problems.push({
          line: token.line,
          start: token.start,
          end: token.end,
          severity: "tip",
          ...scriptSaid(splat, "splat-labs/hero-without-hero"),
        });
    }
  }
  return problems;
}

/**
 * A villager's function that asks, offers or opens a scroll, called from a
 * rule where nobody is talking to them: the same red note as the question
 * itself gets there. Functions calling such a function ask too.
 */
function talkingCallProblems(script: ScriptReview): ScriptProblem[] {
  if (characterOf(script) !== "villager") return [];
  const words = [...script.words, ...script.outerWords];
  const talks = new Set<string>();
  for (let grew = true; grew;) {
    grew = false;
    for (const word of words) {
      if (talks.has(word.name)) continue;
      let asks = false;
      eachScriptStatement(word.body, (statement) => {
        if (
          (statement.type === "command" && VILLAGER_ASKS.has(statement.word)) ||
          (statement.type === "call" && talks.has(statement.name))
        )
          asks = true;
      });
      if (asks) {
        talks.add(word.name);
        grew = true;
      }
    }
  }
  if (talks.size === 0) return [];
  const problems: ScriptProblem[] = [];
  for (const rule of script.rules) {
    if (VILLAGER_TALK_RULES.has(rule.event.word)) continue;
    eachScriptStatement(rule.body, (statement) => {
      if (statement.type !== "call" || !talks.has(statement.name)) return;
      problems.push(
        lineNote(
          script,
          statement.line,
          scriptSaid(script.splat, "splat-labs/talking-call", {
            name: statement.name,
          }),
        ),
      );
    });
  }
  return problems;
}

/** Steps that write on the scroll: a picture always, a game's "say" too. */
const SCROLL_PICTURES: ReadonlySet<string> = new Set([
  "show_addon",
  "show_picture",
  "show_hero",
  "show_my_picture",
]);

/**
 * A line that writes on the scroll, in a rule that opens its scroll only
 * further down, or after it put the scroll away: the scroll isn't open
 * there, whatever other lines of the script say. Only a rule's own lines
 * in a row open and close it here, as another rule may open it first.
 */
function scrollOrderProblems(script: ScriptReview): ScriptProblem[] {
  const { splat } = script;
  const says = isPlaceOwner(characterOf(script));
  const writes = (statement: ScriptStatement) =>
    statement.type === "command" &&
    (SCROLL_PICTURES.has(statement.word) || (statement.word === "say" && says));
  const problems: ScriptProblem[] = [];
  for (const rule of script.rules) {
    const shownAt = rule.body.find(
      (statement) =>
        statement.type === "command" && statement.word === "show_scroll",
    )?.line;
    let open: boolean | undefined;
    let hiddenAt: number | undefined;
    for (const statement of rule.body) {
      if (statement.type === "command" && statement.word === "show_scroll") {
        open = true;
        continue;
      }
      if (statement.type === "command" && statement.word === "hide_scroll") {
        open = false;
        hiddenAt = statement.line;
        continue;
      }
      eachScriptStatement([statement], (inner) => {
        if (!writes(inner)) return;
        if (open === undefined && shownAt !== undefined)
          problems.push(
            lineNote(
              script,
              inner.line,
              scriptSaid(splat, "splat-labs/scroll-opens-below", {
                line: shownAt,
              }),
            ),
          );
        else if (open === false)
          problems.push(
            lineNote(
              script,
              inner.line,
              scriptSaid(splat, "splat-labs/scroll-put-away", {
                line: hiddenAt ?? 0,
              }),
            ),
          );
      });
    }
  }
  return problems;
}

/** The rules a hatched power-up egg sets off. */
const HATCH_RULES: ReadonlySet<string> = new Set([
  "hero_power_up",
  "heroes_power_up",
]);
/** The steps that give the hero a power-up, whose egg hatches. */
const POWER_STEPS: ReadonlySet<string> = new Set(["hero_power", "give_power"]);

/**
 * A rule for a hatched power-up that gives a power-up every time: the new
 * egg hatches too, which sets the rule off again, without end. A step
 * under an "if" is left alone, since the check can stop it.
 */
function hatchLoopProblems(script: ScriptReview): ScriptProblem[] {
  const problems: ScriptProblem[] = [];
  const walk = (body: readonly ScriptStatement[]) => {
    for (const statement of body) {
      if (statement.type === "repeat") walk(statement.body);
      const word =
        statement.type === "command"
          ? statement.word
          : statement.type === "tell"
            ? statement.command?.word
            : undefined;
      if (!word || !POWER_STEPS.has(word)) continue;
      const written = script.lexed.lines[statement.line - 1] ?? "";
      problems.push({
        line: statement.line,
        start: written.length - written.trimStart().length,
        end: written.trimEnd().length,
        severity: "warning",
        ...scriptSaid(script.splat, "splat-labs/hatch-loop"),
      });
    }
  };
  for (const rule of script.rules)
    if (HATCH_RULES.has(rule.event.word)) walk(rule.body);
  return problems;
}

/** The games' checks, each with the check of Splat Script's it runs before. */
export const SPLAT_LABS_REVIEW_HOOKS: readonly ReviewHook[] = [
  { before: "ids", check: bossIdProblems },
  { before: "messages", check: heroWithoutHeroProblems },
  { before: "lists", check: talkingCallProblems },
  { before: "lists", check: scrollOrderProblems },
  { before: "lists", check: hatchLoopProblems },
];
