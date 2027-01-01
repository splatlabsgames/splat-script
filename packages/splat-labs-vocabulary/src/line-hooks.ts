/**
 * Where the Splat Labs games join in as a script's lines are read: the
 * lines only they have (a villager's offer, a bag's count), where their
 * own words can and can't go, and how the hero and blocks are told what
 * to do.
 */
import {
  idParts,
  isWordToken,
  readScriptPhrase,
  readTheirVariable,
  scriptIdKey,
  scriptReadWords,
  scriptVariableShown,
  scriptWordFits,
  scriptWordOf,
  MESSAGE_TARGET_KEY,
  SENDER_ID_KEY,
  type LineHooks,
  type LineReading,
  type PhraseToken,
  type ScriptCall,
  type ScriptLine,
  type ScriptOwner as LanguageOwner,
  type ScriptProblem,
  type ScriptSaid,
  type ScriptTold,
  type ScriptToldRead,
  type ScriptWordKind,
} from "@splatlabsgames/splat-script";

import {
  readDealSide,
  splatLabsItemByName,
  type ScriptBagCount,
} from "./deals";
import {
  isBlocksKey,
  isGameKey,
  isHeroesKey,
  isHeroKey,
  isUnitBlockKey,
  THIS_ONE_KEY,
} from "./entities";
import { SCRIPT_WORDS } from "./words";

/** Every word, for reading a step for a character that isn't known. */
const ALL_WORD_IDS: readonly string[] = SCRIPT_WORDS.map((word) => word.id);

/** A villager's steps that ask the hero talking to them something. */
export const VILLAGER_ASKS: ReadonlySet<string> = new Set([
  "ask_answer",
  "ask_typed",
  "offer",
  "offer_answer",
  "show_scroll",
]);

/**
 * A villager's rules that can run while the hero talks to them: talking,
 * Make offer, and a message, which a talk rule may broadcast.
 */
export const VILLAGER_TALK_RULES: ReadonlySet<string> = new Set([
  "talked_to",
  "hero_makes_offer",
  "helped",
  "heard",
]);

/** What "restore my …" can change back slowly, with "over 2 seconds". */
const RESTORE_GLIDES_MY: ReadonlySet<string> = new Set([
  "opacity",
  "hue",
  "size",
  "angle",
]);

/** What "restore level …" can change back slowly. */
const RESTORE_GLIDES_LEVEL: ReadonlySet<string> = new Set([
  "darkness",
  "gravity",
  "traction",
]);

/** Restore choices that put back both sides a script can set apart. */
const RESTORE_SIDES: Readonly<Record<string, readonly string[]>> = {
  "walk distance": ["walk distance", "walk left", "walk right"],
  "notice distance": ["notice distance", "notice left", "notice right"],
};

/** Whose script it is: an enemy's, the game's… */
function characterOf(owner: LanguageOwner): string | undefined {
  return owner.traits.character;
}

/** A game's or a level's script, not a character's. */
function isPlace(owner: LanguageOwner): boolean {
  const character = characterOf(owner);
  return character === "game" || character === "level";
}

function failed(problems: readonly ScriptProblem[]): boolean {
  return problems.some((problem) => problem.severity === "error");
}

/**
 * Why this script can't restore a setting, or undefined: it puts back what
 * the "my … is" (or "level … is") line sets, so it's for whoever can write
 * that line. A setting with no such line isn't checked.
 */
function restoreProblem(
  lead: "my" | "level",
  choice: string,
  reading: LineReading,
): ScriptSaid | undefined {
  // A pose is set only by a character with named poses, but any can go
  // back to walking and standing.
  if (choice === "pose") return undefined;
  // A distance is set as one, or as its two sides ("my walk left is …").
  const named = RESTORE_SIDES[choice] ?? [choice];
  const setters = scriptReadWords(reading.splat).filter((word) =>
    word.patterns.some((pattern) =>
      named.some((name) =>
        ["=", "is"].some((binding) =>
          pattern.startsWith(`${lead} ${name} ${binding} `),
        ),
      ),
    ),
  );
  if (setters.length === 0) return undefined;
  if (
    setters.some((word) => scriptWordFits(reading.splat, word, reading.owner))
  )
    return undefined;
  return reading.say("splat-labs/restore-cant-set", { lead, choice });
}

/**
 * `offer "Health egg" to the {Hero} for 3 "Sack of apples"`, and `@deal
 * is offer …` to keep the hero's answer. Undefined when the line isn't
 * one; null when it can't be read (the problem is reported).
 */
function readOfferLine(
  line: ScriptLine,
  reading: LineReading,
): ScriptCall | null | undefined {
  const { splat } = reading;
  let tokens = line.tokens;
  let into: string | undefined;
  const [first, is, offer] = tokens;
  if (
    first?.type === "variable" &&
    isWordToken(is, "is") &&
    isWordToken(offer, "offer")
  ) {
    into = first.value;
    tokens = tokens.slice(2);
  }
  if (!isWordToken(tokens[0], "offer")) return undefined;
  const word = scriptWordOf(
    splat,
    into === undefined ? "offer" : "offer_answer",
  );
  if (!scriptWordFits(splat, word, reading.owner)) {
    reading.error(line, reading.say("splat-labs/offer-owner"));
    return null;
  }
  const example = word.example;
  // "offer "Health egg" to the {Hero} for 10 coins": what, who, then "for"
  // and what they give.
  const to = tokens.findIndex((token) => isWordToken(token, "to"));
  const who = to < 0 ? undefined : tokens[to + 1];
  if (
    to < 0 ||
    !(
      isWordToken(who, "hero") ||
      (who?.type === "id" && isHeroKey(scriptIdKey(who.value)))
    )
  ) {
    reading.error(
      line,
      reading.say("splat-labs/offer-who", { example }),
      example,
    );
    return null;
  }
  const rest = [...tokens.slice(1, to), ...tokens.slice(to + 2)];
  const split = rest.findIndex((token) => isWordToken(token, "for"));
  if (split < 0) {
    reading.error(
      line,
      reading.say("splat-labs/offer-for", { example }),
      example,
    );
    return null;
  }
  const side = (part: PhraseToken[], whose: string) => {
    const read = readDealSide(splat, part, reading.say);
    if (read === null)
      reading.error(
        line,
        reading.say("splat-labs/offer-side", { whose, example }),
        example,
      );
    else if ("error" in read) reading.error(line, read.error);
    return read === null || "error" in read ? null : read;
  };
  const dealGets = side(rest.slice(0, split), "gets");
  const dealGives = dealGets && side(rest.slice(split + 1), "gives");
  if (!dealGets || !dealGives) return null;
  if ("coins" in dealGets && "coins" in dealGives) {
    reading.error(
      line,
      reading.say("splat-labs/offer-coins-for-coins", { example }),
      example,
    );
    return null;
  }
  return {
    word: word.id,
    args: {
      deal: { gets: dealGets, gives: dealGives },
      ...(into === undefined ? {} : { variable: into }),
    },
    line: line.number,
  };
}

/**
 * `@apples is the number of "Sack of apples" in the {Hero}'s bag`, `… in
 * my bag`, and `@coins is the number of {Hero}'s coins` (shards, goal
 * keys). Undefined when the line isn't one ("the remaining {Ghosts}" is
 * another word's); null when it can't be read (the problem is reported).
 */
function readBagCount(
  line: ScriptLine,
  reading: LineReading,
): ScriptCall | null | undefined {
  const { splat, owner } = reading;
  const [into, is, number, of, ...rest] = line.tokens.filter(
    (token) => !isWordToken(token, "a") && !isWordToken(token, "an"),
  );
  if (
    into?.type !== "variable" ||
    !isWordToken(is, "is") ||
    !isWordToken(number, "number") ||
    !isWordToken(of, "of")
  )
    return undefined;
  const thing = rest[0];
  // Whose: "the {Hero}'s" (an ID and "s"), "hero's", or "my". Its length in tokens.
  const whoseAt = (at: number): "hero" | "me" | { id: string } | undefined => {
    const token = rest[at];
    if (isWordToken(token, "hero's")) return "hero";
    if (isWordToken(token, "my")) return "me";
    if (token?.type === "id" && isWordToken(rest[at + 1], "s"))
      return isHeroKey(scriptIdKey(token.value)) ? "hero" : { id: token.value };
    return undefined;
  };
  const whoseLength = (at: number) => (rest[at]?.type === "id" ? 2 : 1);
  const word = scriptWordOf(splat, "set_bag_count");
  const example = word.example;
  const variable = into.value;
  const adventure = owner.traits.game === "adventure";
  const villager = characterOf(owner) === "villager";
  const done = (bagCount: ScriptBagCount): ScriptCall | null => {
    if (!scriptWordFits(splat, word, owner)) {
      reading.error(line, reading.say("splat-labs/bag-count-owner"));
      return null;
    }
    return {
      word: "set_bag_count",
      args: { variable, bagCount },
      line: line.number,
    };
  };
  const unknownItem = (name: string) => {
    reading.error(line, reading.say("splat-labs/deal-item-unknown", { name }));
    return null;
  };

  // "the number of "Sack of apples" in the offer", "… coins in the
  // offer": what the hero offers a villager (Make offer).
  const inOffer =
    rest.length === 3 &&
    isWordToken(rest[1], "in") &&
    isWordToken(rest[2], "offer");
  if (inOffer) {
    if (!villager || !adventure) {
      reading.error(line, reading.say("splat-labs/bag-offer-villager"));
      return null;
    }
    if (isWordToken(thing, "coins") || isWordToken(thing, "coin"))
      return done({ whose: "offer", what: "coins" });
    if (thing?.type === "text") {
      const item = splatLabsItemByName(splat, thing.value);
      return item ? done({ whose: "offer", item }) : unknownItem(thing.value);
    }
  }

  // "the number of "Sack of apples" in the {Hero}'s bag"
  if (thing?.type === "text") {
    const whose = whoseAt(2);
    if (
      !isWordToken(rest[1], "in") ||
      !whose ||
      !isWordToken(rest[2 + whoseLength(2)], "bag") ||
      rest.length !== 3 + whoseLength(2)
    ) {
      reading.error(
        line,
        reading.say("splat-labs/bag-whose", {
          example,
          variable: scriptVariableShown(splat, variable),
          item: thing.value,
        }),
        example,
      );
      return null;
    }
    if (!adventure) {
      reading.error(line, reading.say("splat-labs/bag-adventure-only"));
      return null;
    }
    const item = splatLabsItemByName(splat, thing.value);
    if (!item) return unknownItem(thing.value);
    // A villager's bag by their ID: the game's and levels' to count.
    if (typeof whose === "object" && !isPlace(owner)) {
      reading.error(
        line,
        reading.say("splat-labs/bag-other-villager"),
        example,
      );
      return null;
    }
    if (whose === "me" && !villager) {
      reading.error(line, reading.say("splat-labs/bag-own-villager"));
      return null;
    }
    return done({ whose, item });
  }

  // "the number of the {Hero}'s coins", "… shards", "… goal keys"
  const whose = whoseAt(0);
  if (!whose) return undefined;
  const after = rest.slice(whoseLength(0));
  const unit = after.map((token) => (token.type === "word" ? token.value : ""));
  const what =
    unit.length === 1 && (unit[0] === "coins" || unit[0] === "coin")
      ? "coins"
      : unit.length === 1 && (unit[0] === "shards" || unit[0] === "shard")
        ? "shards"
        : unit.length === 2 &&
            unit[0] === "goal" &&
            (unit[1] === "keys" || unit[1] === "key")
          ? "goal_keys"
          : undefined;
  if (isWordToken(after[0], "bag")) {
    reading.error(
      line,
      reading.say("splat-labs/bag-what", { example }),
      example,
    );
    return null;
  }
  if (!what) return undefined;
  if (whose !== "hero") {
    reading.error(
      line,
      whose === "me"
        ? reading.say("splat-labs/bag-villager-coins")
        : reading.say("splat-labs/bag-hero-unit", {
            unit: unit.join(" "),
            variable: scriptVariableShown(splat, variable),
          }),
    );
    return null;
  }
  if (what !== "coins" && !adventure) {
    reading.error(
      line,
      reading.say("splat-labs/bag-platformer-unit", { unit: unit.join(" ") }),
    );
    return null;
  }
  return done({ whose, what });
}

/**
 * Whether the script opens a scroll anywhere, and puts one away: a
 * game's or level's `say` writes only on one.
 */
function scrolls(reading: LineReading): { shows: boolean; hides: boolean } {
  return reading.kept("splat-labs/scrolls", () => ({
    shows: reading.tree.lines.some((line) =>
      /^\s*show\s+(a\s+|the\s+)?scroll\b/i.test(line.text.text),
    ),
    hides: reading.tree.lines.some((line) =>
      /^\s*(hide|close)\s+(the\s+|a\s+)?scroll\b/i.test(line.text.text),
    ),
  }));
}

/** Words that set something up once: they go at the top, not in a rule. */
function topOnlyProblem(
  call: ScriptCall,
  line: ScriptLine,
  reading: LineReading,
): ScriptSaid | undefined {
  if (call.word === "game_starting_lives")
    return reading.say("splat-labs/starting-lives-top", {
      line: line.text.text,
    });
  if (call.word === "variable_starts_at")
    return reading.say("splat-labs/starts-at-top", {
      line: line.text.text,
      variable: call.args.variable ?? "goal",
    });
  if (call.word === "my_variable" || call.word === "secret_my_variable")
    return reading.say("splat-labs/my-variable-top", {
      line: line.text.text,
      variable: call.args.variable ?? "range",
    });
  return undefined;
}

/**
 * Why a step can't go where it is, when it's one that shows something:
 * a villager asks only the hero talking to them, and a game's or level's
 * words and pictures need a scroll to go on.
 */
function shownProblem(
  call: ScriptCall,
  reading: LineReading,
): ScriptSaid | undefined {
  const { owner } = reading;
  // A villager asks only the hero talking to them: anywhere else the
  // question would never show, and the answer would be nothing.
  if (
    VILLAGER_ASKS.has(call.word) &&
    characterOf(owner) === "villager" &&
    !reading.inFunction &&
    reading.ruleWord !== undefined &&
    !VILLAGER_TALK_RULES.has(reading.ruleWord)
  )
    return call.word === "offer" || call.word === "offer_answer"
      ? reading.say("splat-labs/villager-offer-talk")
      : call.word === "show_scroll"
        ? reading.say("splat-labs/villager-scroll-talk")
        : reading.say("splat-labs/villager-ask-talk");
  // A game or level says things only on a scroll; one with no scroll
  // would show nothing. A function can say anything: the characters that
  // use it speak it.
  if (
    call.word === "say" &&
    isPlace(owner) &&
    !reading.inFunction &&
    !scrolls(reading).shows
  )
    return reading.say("splat-labs/say-needs-scroll");
  // A picture goes on a scroll; with none there's nowhere to show it.
  if (
    (call.word === "show_addon" ||
      call.word === "show_picture" ||
      call.word === "show_hero" ||
      call.word === "show_my_picture") &&
    !reading.inFunction &&
    !scrolls(reading).shows
  )
    return reading.say("splat-labs/picture-needs-scroll");
  return undefined;
}

/** A step once it's read: the step to keep, or null (reported). */
function readStep(
  read: ScriptCall,
  line: ScriptLine,
  reading: LineReading,
  where: "step" | "part",
): ScriptCall | null {
  // One setting of a "my" line with several: only a @variable's can't be.
  if (where === "part") {
    if (read.word !== "my_variable" && read.word !== "secret_my_variable")
      return read;
    reading.error(
      line,
      reading.say("splat-labs/my-variable-top-short", {
        variable: read.args.variable ?? "range",
      }),
    );
    return null;
  }
  let call = read;
  // `say my id` and other single readable values keep the value itself.
  // The ordinary text form still handles quoted words and interpolation.
  if (
    call.word === "say" &&
    line.tokens.length === 2 &&
    line.tokens[1]?.type === "variable"
  )
    call = {
      ...call,
      args: { ...call.args, value: { variable: line.tokens[1].value } },
    };
  if (call.word === "restore_my" || call.word === "restore_level") {
    const lead = isWordToken(line.tokens[1], "level") ? "level" : "my";
    const choice = call.args.choice ?? "";
    const why = restoreProblem(lead, choice, reading);
    if (why) {
      reading.error(line, why);
      return null;
    }
    if (
      call.args.overSeconds !== undefined &&
      !(
        call.word === "restore_level" ? RESTORE_GLIDES_LEVEL : RESTORE_GLIDES_MY
      ).has(choice)
    )
      reading.warn(
        line,
        reading.say("splat-labs/restore-at-once", {
          whose: call.word === "restore_level" ? "The level's" : "My",
          choice,
        }),
      );
  }
  const top = topOnlyProblem(call, line, reading);
  if (top) {
    reading.error(line, top);
    return null;
  }
  // "the number of {Ghosts}": only heroes are counted beaten or not, so a
  // family is "the remaining {Ghosts}".
  if (
    call.word === "set_count" &&
    call.args.id !== undefined &&
    !isHeroesKey(scriptIdKey(idParts(call.args.id)[0]))
  ) {
    reading.error(
      line,
      reading.say("splat-labs/count-heroes-only", {
        variable: call.args.variable ?? "left",
        id: call.args.id,
      }),
      `@${call.args.variable ?? "left"} = the remaining {${call.args.id}}`,
    );
    return null;
  }
  const shown = shownProblem(call, reading);
  if (shown) {
    reading.error(line, shown);
    return null;
  }
  // A scroll left open keeps the heroes still for good.
  if (call.word === "show_scroll" && !scrolls(reading).hides)
    reading.warn(line, reading.say("splat-labs/scroll-left-open"));
  return call;
}

/** "all {Enemies} are beaten", "the {Slimy} is beaten": the thing, then just that. */
function isBeatenLine(line: ScriptLine): boolean {
  const at = isWordToken(line.tokens[0], "all") ? 1 : 0;
  return (
    line.tokens.length === at + 3 &&
    line.tokens[at]?.type === "id" &&
    (isWordToken(line.tokens[at + 1], "is") ||
      isWordToken(line.tokens[at + 1], "are")) &&
    isWordToken(line.tokens[at + 2], "beaten")
  );
}

/** A telling's words read as a step of `owner`'s, with a word put in front if one is given. */
function readTold(
  told: ScriptTold,
  reading: LineReading,
  owner: LanguageOwner,
  problems: ScriptProblem[],
  lead?: string,
  kinds: readonly ScriptWordKind[] = ["mode", "step"],
): ScriptCall | null {
  const first = told.rest[0];
  const tokens: readonly PhraseToken[] =
    lead && first
      ? [{ ...first, type: "word", value: lead } as PhraseToken, ...told.rest]
      : told.rest;
  return readScriptPhrase(
    reading.splat,
    tokens,
    lead ? { ...told.text, lead } : told.text,
    kinds,
    owner,
    problems,
  );
}

/** An owner of this script's game: the hero, a block, any enemy. */
function ownerLike(
  reading: LineReading,
  character: string,
  everyWord = false,
): LanguageOwner {
  return reading.kept(`splat-labs/owner ${character} ${everyWord}`, () => ({
    traits: {
      character,
      ...(reading.owner.traits.game === undefined
        ? {}
        : { game: reading.owner.traits.game }),
    },
    names: {},
    ...(everyWord ? { grants: ALL_WORD_IDS } : {}),
  }));
}

/**
 * The hero's steps are written "I freeze" and "my health is 50%" in its
 * own script, so "the {Hero} freeze" and "the {Hero} health is 50%" read
 * them with the "I" or "my" put back.
 */
function readAsHero(
  told: ScriptTold,
  reading: LineReading,
  problems: ScriptProblem[],
): ScriptCall | null {
  const hero = ownerLike(reading, "hero");
  for (const lead of [undefined, "i", "my"]) {
    const scratch: ScriptProblem[] = [];
    const call = readTold(told, reading, hero, scratch, lead);
    if (call && !failed(scratch)) {
      problems.push(...scratch);
      return call;
    }
  }
  return null;
}

/** Blocks remember together: one of them can't be told to. */
function memoryIsWhole(told: ScriptTold, reading: LineReading): null {
  reading.error(
    told.line,
    reading.say("splat-labs/block-memory-whole", { said: told.text.text }),
  );
  return null;
}

/**
 * In a block's script, one of its unit's blocks ({message target} in a rule
 * at a block, {this one}, {First Block}…, or all {Blocks}) takes a "my"
 * setting or a block's step: "{message target} pose = Used".
 */
function tellOwn(
  told: ScriptTold,
  reading: LineReading,
): ScriptCall | null | undefined {
  const headKey = scriptIdKey(told.head);
  const ownBlock = told.all
    ? isBlocksKey(headKey)
    : headKey === MESSAGE_TARGET_KEY ||
      headKey === SENDER_ID_KEY ||
      headKey === THIS_ONE_KEY ||
      isUnitBlockKey(headKey);
  if (characterOf(reading.owner) !== "block" || !ownBlock) return undefined;
  for (const lead of ["my", undefined]) {
    const scratch: ScriptProblem[] = [];
    const call = readTold(
      told,
      reading,
      reading.owner,
      scratch,
      lead,
      lead ? ["look"] : ["step"],
    );
    if (call && !failed(scratch)) {
      if (call.word === "my_memory") return memoryIsWhole(told, reading);
      reading.keep(scratch);
      return call;
    }
  }
  // Who sent a rule can be a character: read on.
  if (told.all || headKey !== SENDER_ID_KEY) {
    reading.error(
      told.line,
      reading.say("splat-labs/block-tell-shape", { who: told.shown }),
    );
    return null;
  }
  return undefined;
}

/**
 * A telling of something not known (in play, or a @variable says who):
 * an enemy's or a villager's step, the hero's, or a block's for a family.
 */
function tellUnknown(
  told: ScriptTold,
  reading: LineReading,
): ScriptCall | undefined {
  for (const character of ["enemy", "villager"]) {
    const scratch: ScriptProblem[] = [];
    const call = readTold(
      told,
      reading,
      ownerLike(reading, character, true),
      scratch,
    );
    if (call && !failed(scratch)) return call;
  }
  const headKey = scriptIdKey(told.head);
  if (isHeroKey(headKey) || isHeroesKey(headKey)) {
    const call = readAsHero(told, reading, []);
    if (call) return call;
  }
  // A family of blocks: a block's step, or a "my" setting without the "my".
  if (told.all) {
    const block = ownerLike(reading, "block");
    for (const lead of [undefined, "my"]) {
      const scratch: ScriptProblem[] = [];
      const call = readTold(
        told,
        reading,
        block,
        scratch,
        lead,
        lead ? ["look"] : ["step"],
      );
      if (call && !failed(scratch)) return call;
    }
  }
  return undefined;
}

/** A telling of one of the game's things, read as a step of its owner's. */
function tellKnown(
  told: ScriptTold,
  target: LanguageOwner,
  reading: LineReading,
): ScriptToldRead | null {
  const problems: ScriptProblem[] = [];
  const call =
    characterOf(target) === "hero"
      ? readAsHero(told, reading, problems)
      : readTold(told, reading, target, problems);
  if (call && !failed(problems)) return { call, problems };
  // Blocks take a "my" setting without the "my": "all {Crumbly} hue is 25".
  if (characterOf(target) === "block") {
    const looked: ScriptProblem[] = [];
    const look = readTold(told, reading, target, looked, "my", ["look"]);
    if (look && !failed(looked))
      return look.word === "my_memory"
        ? memoryIsWhole(told, reading)
        : { call: look, problems: looked };
  }
  return { call, problems };
}

export const SPLAT_LABS_LINE_HOOKS: LineHooks = {
  read(line, reading) {
    const offer = readOfferLine(line, reading);
    return offer !== undefined ? offer : readBagCount(line, reading);
  },
  step: readStep,
  // A line at the top sets one of the script's own @variables.
  setup(call, line, reading) {
    const theirs = readTheirVariable(call.args.variable ?? "");
    if (!theirs) return true;
    reading.error(
      line,
      reading.say(
        call.word === "variable_starts_at"
          ? "splat-labs/starts-at-theirs"
          : "splat-labs/my-variable-theirs",
        { id: theirs.id, name: theirs.name },
      ),
    );
    return false;
  },
  // "if message is from a boss": a check on who sent it.
  fits(line, reading) {
    // A sign's own words are "my message", which is no check.
    const checks = line.tokens.some(
      (token, index) =>
        index > 0 &&
        (isWordToken(token, "message") || isWordToken(token, "sender")) &&
        !isWordToken(line.tokens[index - 1], "my") &&
        line.tokens[index - 1]?.type !== "id" &&
        isWordToken(line.tokens[index + 1], "is"),
    );
    if (!checks || (reading.inHeard && !reading.inFunction)) return true;
    reading.error(line, reading.say("splat-labs/message-from-outside-heard"));
    return false;
  },
  // "all {Enemies} are beaten" is the game's own step, and so is
  // "{Game} give …": not a telling.
  ownStep(line, reading) {
    if (
      isBeatenLine(line) &&
      scriptWordFits(
        reading.splat,
        scriptWordOf(reading.splat, "beat_thing"),
        reading.owner,
      )
    )
      return true;
    const first = line.tokens[0];
    return first?.type === "id" && isGameKey(scriptIdKey(first.value));
  },
  // A weather's own name can have an "and": "my weather is wind and
  // snow". So can a level's effect, the one name that has one: "my
  // effect is black and white".
  andInName(line) {
    const [first, second] = line.tokens;
    if (!isWordToken(first, "my")) return false;
    if (isWordToken(second, "weather")) return true;
    return (
      isWordToken(second, "effect") &&
      line.tokens
        .map((token) => (token.type === "word" ? token.value : ""))
        .join(" ")
        .includes("black and white")
    );
  },
  tellOwn,
  tellUnknown,
  tellKnown,
};
