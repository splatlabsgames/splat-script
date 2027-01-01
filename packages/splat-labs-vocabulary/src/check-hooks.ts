/**
 * Reads the Splat Labs games' own checks on an "if" line: how near things
 * are ("the {Hero} is near", "{Door} is within 5 blocks of me"), what the
 * hero carries, whether a door is locked or a switch on, who sent a
 * message, how many of a family are left, and what "I am" (underground,
 * tilting, spinning, below the map). Their grammar is too irregular for
 * patterns, and each slip has its own advice, so they are code. Splat
 * Script reads everything else: values, lists, chance, "and", "or", "not".
 */
import {
  editDistance,
  sameScriptWho,
  scriptCatalogEntry,
  scriptCheckNumberToEnd,
  scriptCompareAt,
  scriptIdKey,
  scriptWhoOfId,
  wordAt,
  type CheckHookLine,
  type CheckHookProblem,
  type CheckHooks,
  type PhraseToken,
  type ScriptCompare,
  type ScriptProblemData,
} from "@splatlabsgames/splat-script";

import {
  SCRIPT_HERO_NEAR_BLOCKS,
  SCRIPT_MESSAGE_FROM,
  SPLAT_LABS_CHECK_UNITS,
  type ScriptBurrowPhase,
  type ScriptHeroHas,
  type ScriptItemId,
  type SplatLabsCheck,
} from "./checks";
import { isHeroesKey } from "./entities";
import {
  isPlaceOwner,
  SCRIPT_OWNER_NAMES,
  type SplatLabsCharacter,
} from "./owners";
import type { SplatLabsWho } from "./place-values";

type Read =
  { atom: SplatLabsCheck; flip?: boolean } | { error: CheckHookProblem };

function wrong(code: string, data?: ScriptProblemData): Read {
  return { error: { code: `splat-labs/${code}`, ...(data ? { data } : {}) } };
}

/** "The game script" or "A level script", which have no place of their own. */
function placeOwnerName(character: string): string {
  return character === "game" ? "The game script" : "A level script";
}

/** How messages name the scripts of an owner's kind: "level scripts". */
function ownerScripts(character: string): string {
  return SCRIPT_OWNER_NAMES[character as SplatLabsCharacter] ?? character;
}

const UNITS: ReadonlySet<string> = new Set(SPLAT_LABS_CHECK_UNITS);
/** Units a distance can have after its number. */
const BLOCK_UNITS = new Set(["block", "blocks", "tile", "tiles"]);

/** Who the token at `index` names: "me", "the hero" ("the" is left out), or an ID. */
function whoAt(
  { splat, tokens }: CheckHookLine,
  index: number,
): SplatLabsWho | undefined {
  const token = tokens[index];
  if (token?.type === "id")
    return token.value.includes(",")
      ? undefined
      : (scriptWhoOfId(splat, token.value) as SplatLabsWho);
  const word = wordAt(tokens, index);
  return word === "me" ? "me" : word === "hero" ? "hero" : undefined;
}

/**
 * "near", "near the {Door}", "within 5 blocks", "within 5 blocks of me", from
 * `index` to the end: how near, in blocks, and to whom (absent when the
 * check doesn't say). Null when it isn't written that way. "far", "far
 * away", "far from the {Door}" are "not near": `far` says so, and the
 * check turns round.
 */
function readNearness(
  line: CheckHookLine,
  index: number,
): { blocks: number; to?: SplatLabsWho; far?: true } | null {
  const { tokens } = line;
  let at = index;
  let blocks: number;
  let far = false;
  if (wordAt(tokens, at) === "near") {
    blocks = SCRIPT_HERO_NEAR_BLOCKS;
    at += 1;
  } else if (wordAt(tokens, at) === "far") {
    blocks = SCRIPT_HERO_NEAR_BLOCKS;
    far = true;
    at += 1;
    if (wordAt(tokens, at) === "away") at += 1;
    if (at === tokens.length) return { blocks, far: true };
    // "far from the {Door}": "from" before what it's far from.
    if (wordAt(tokens, at) !== "from" || at + 1 === tokens.length) return null;
    at += 1;
  } else if (wordAt(tokens, at) === "within") {
    const amount = tokens[at + 1];
    if (amount?.type !== "number" || amount.percent || !(amount.value > 0))
      return null;
    blocks = amount.value;
    at += 2;
    if (BLOCK_UNITS.has(wordAt(tokens, at) ?? "")) at += 1;
    if (wordAt(tokens, at) === "of") {
      at += 1;
      if (at === tokens.length) return null;
    }
  } else return null;
  if (at === tokens.length) return { blocks };
  const to = whoAt(line, at);
  return to && tokens.length === at + 1
    ? { blocks, to, ...(far ? { far: true as const } : {}) }
    : null;
}

/**
 * A "my" left on the line is a slip: "my health" and "my row" are values,
 * which Splat Script joins into one before this, and reads itself.
 */
function mySlip({
  tokens,
  owner,
}: CheckHookLine): CheckHookProblem | undefined {
  if (wordAt(tokens, 0) !== "my") return undefined;
  const { character } = owner.traits;
  const what = wordAt(tokens, 1);
  if (isPlaceOwner(character as SplatLabsCharacter))
    return {
      code: "splat-labs/check-my-place",
      data: {
        scripts: ownerScripts(character),
        character,
        what: what ?? "",
      },
    };
  // "my rows", "my colum": "my row" and "my column" are one value, so a
  // slip in them lands here.
  const place =
    what === undefined
      ? undefined
      : editDistance(what, "row", 1) <= 1
        ? "row"
        : what.startsWith("col") || editDistance(what, "column", 2) <= 2
          ? "column"
          : undefined;
  if (place && what !== undefined)
    return { code: "splat-labs/check-my-meant", data: { what, place } };
  return { code: "splat-labs/check-my-unknown", data: { what: what ?? "" } };
}

/**
 * "the {North door} is locked", "the {Chest} isn't open", "the {Gate} is
 * closed", "{Switch 1} is on". And how near it is: "the {Door} is within 5
 * blocks of me", "{Goblin} is near {Door}".
 */
function readThing(line: CheckHookLine, id: string, place: boolean): Read {
  const { splat, tokens: rest, owner } = line;
  let flip = false;
  let at = 1;
  if (wordAt(rest, at) !== "is")
    return wrong(place ? "check-id-is-locked" : "check-id-is-near", { id });
  at += 1;
  if (wordAt(rest, at) === "not") {
    flip = !flip;
    at += 1;
  }
  const near = wordAt(rest, at);
  if (near === "near" || near === "within" || near === "far") {
    if (isHeroesKey(scriptIdKey(id))) return wrong("check-heroes-near", { id });
    const who = scriptWhoOfId(splat, id) as SplatLabsWho;
    const read = readNearness(line, at);
    if (!read)
      return wrong("check-how-near", {
        id,
        near: place ? "the hero" : "me",
        of: place ? "{Old well}" : "me",
      });
    if (!read.to && place) return wrong("check-near-what", { id });
    const to = read.to ?? "me";
    if (place && to === "me")
      return wrong("check-no-place-thing", {
        script: placeOwnerName(owner.traits.character),
        id,
      });
    if (sameScriptWho(who, to)) return wrong("check-near-itself", { id });
    if (read.far) flip = !flip;
    return { atom: { kind: "within", who, to, blocks: read.blocks }, flip };
  }
  // "{Switch 1} is on", "{Switch 1} is off": any script can ask.
  const lever = wordAt(rest, at);
  if ((lever === "on" || lever === "off") && rest.length === at + 1) {
    if (lever === "off") flip = !flip;
    return { atom: { kind: "switch_is", id }, flip };
  }
  if (!place) return wrong("check-locked-place-only", { id });
  const state = wordAt(rest, at);
  const states: Record<string, ["locked" | "open", boolean]> = {
    locked: ["locked", false],
    unlocked: ["locked", true],
    open: ["open", false],
    opened: ["open", false],
    closed: ["open", true],
    shut: ["open", true],
  };
  const read =
    state === undefined || !Object.hasOwn(states, state)
      ? undefined
      : states[state];
  if (!read || rest.length !== at + 1)
    return wrong("check-thing-states", { id });
  if (read[1]) flip = !flip;
  return { atom: { kind: "thing_is", id, what: read[0] }, flip };
}

/**
 * "the remaining {Ghosts} is 0": a family's enemies still standing in the
 * hero's level. For {Heroes}, every hero in play, and "the number of
 * {Heroes}" every hero in the game.
 */
function readFamilyLeft(
  { splat, tokens: rest }: CheckHookLine,
  family: string,
  remaining: boolean,
  place: boolean,
  heroOwn: boolean,
): Read {
  let flip = false;
  const heroes = isHeroesKey(scriptIdKey(family));
  const every = !remaining;
  const counted = every
    ? `the number of {${family}}`
    : `the remaining {${family}}`;
  const example = `${counted} is ${every ? 2 : 0}`;
  if (every && !heroes)
    return wrong("check-number-of-heroes-only", { id: family });
  if (!place && !(heroes && heroOwn))
    return wrong("check-count-place-only", {
      counting: every ? "the number of {…}" : "the remaining {…}",
    });
  let at = every ? 3 : 2;
  if (wordAt(rest, at) !== "is")
    return wrong("check-count-is", { id: family, example });
  at += 1;
  if (wordAt(rest, at) === "not") {
    flip = !flip;
    at += 1;
  }
  let op: ScriptCompare = "eq";
  const compare = scriptCompareAt(rest, at);
  if (compare) {
    op = compare.op;
    at += compare.words.length;
  }
  const value = scriptCheckNumberToEnd(splat, rest, at);
  if (value === null) return wrong("check-count-number", { counted, example });
  return {
    atom: {
      kind: "family_left",
      id: family,
      op,
      value,
      ...(every ? { every: true as const } : {}),
    },
    flip,
  };
}

/**
 * "the {Hero} has at least 10 coins", "the {Hero} has "Sack of apples"",
 * "… {Gold key}".
 */
function readHeroHas({ splat, tokens: rest }: CheckHookLine): Read {
  let flip = false;
  let at = 2;
  if (wordAt(rest, at) === "not") {
    flip = !flip;
    at += 1;
  }
  // A count says "at least": "the {Hero} has at least 10 coins". With no
  // count, "the {Hero} has "Sack of apples"" is one or more.
  const least = wordAt(rest, at) === "at" && wordAt(rest, at + 1) === "least";
  if (least) at += 2;
  const counted = rest[at];
  let count = 1;
  if (counted?.type === "number" && !counted.percent) {
    if (!least)
      return wrong("check-hero-has-at-least", {
        count: counted.value,
        coins: counted.value === 1 ? "coin" : "coins",
      });
    count = counted.value;
    at += 1;
  } else if (least) return wrong("check-hero-has-number");
  const thing = rest[at];
  const after = rest.length === at + 1;
  const unit = wordAt(rest, at);
  const unitOf: Record<string, ScriptHeroHas> = {
    coin: "coins",
    coins: "coins",
    shard: "shards",
    shards: "shards",
  };
  if (unit && Object.hasOwn(unitOf, unit) && after)
    return { atom: { kind: "hero_has", what: unitOf[unit], count }, flip };
  if (
    unit === "goal" &&
    (wordAt(rest, at + 1) === "key" || wordAt(rest, at + 1) === "keys") &&
    rest.length === at + 2
  )
    return { atom: { kind: "hero_has", what: "goal_keys", count }, flip };
  if (thing?.type === "text" && after) {
    const item = scriptCatalogEntry(splat, "item", thing.value)?.id;
    if (item === undefined)
      return wrong("check-hero-has-item", { name: thing.value });
    return {
      atom: {
        kind: "hero_has",
        what: "item",
        count,
        item: item as ScriptItemId,
      },
      flip,
    };
  }
  if (thing?.type === "id" && after)
    return {
      atom: { kind: "hero_has", what: "id", count, id: thing.value },
      flip,
    };
  return wrong("check-hero-has-what");
}

/**
 * "all {Heroes} are near the {Gate}", "… within 5 blocks of the {Gate}":
 * every hero in play, wherever they are.
 */
function readAllHeroes({ tokens: rest }: CheckHookLine, team: string): Read {
  const example = `all {${team}} are near the {Gate}`;
  let at = 2;
  const is = wordAt(rest, at);
  if (is !== "are" && is !== "is")
    return wrong("check-all-heroes-are", { id: team, example });
  at += 1;
  if (wordAt(rest, at) === "far")
    return wrong("check-all-heroes-far", { example });
  const last = rest.at(-1);
  if (last?.type !== "id")
    return wrong("check-all-heroes-near-what", { example });
  if (wordAt(rest, at) === "near" && rest.length === at + 2)
    return {
      atom: {
        kind: "near_thing",
        id: last.value,
        blocks: SCRIPT_HERO_NEAR_BLOCKS,
        every: true,
      },
    };
  if (wordAt(rest, at) === "within") {
    const amount = rest[at + 1];
    let of = at + 2;
    if (UNITS.has(wordAt(rest, of) ?? "")) of += 1;
    if (
      amount?.type === "number" &&
      amount.value > 0 &&
      wordAt(rest, of) === "of" &&
      rest.length === of + 2
    )
      return {
        atom: {
          kind: "near_thing",
          id: last.value,
          blocks: amount.value,
          every: true,
        },
      };
  }
  return wrong("check-all-heroes-how", { example, id: team });
}

/**
 * "the {Hero} is near", "the {Hero} is not near", "the {Hero} is far",
 * "the {Hero} is within 5 blocks". In a game or level script, near a
 * thing: "the {Hero} is near the {Old well}".
 */
function readHeroNear(line: CheckHookLine, place: boolean): Read {
  const { tokens: rest, owner } = line;
  const { character } = owner.traits;
  let flip = false;
  let at = 1;
  if (wordAt(rest, at) !== "is")
    return wrong(place ? "check-hero-near-id" : "check-hero-is");
  at += 1;
  if (wordAt(rest, at) === "not") {
    flip = !flip;
    at += 1;
  }
  const read = readNearness(line, at);
  if (read?.far) flip = !flip;
  if (place) {
    if (read?.to === "me")
      return wrong("check-no-place-hero", {
        script: placeOwnerName(character),
      });
    if (read && typeof read.to === "object")
      return {
        atom: { kind: "within", who: "hero", to: read.to, blocks: read.blocks },
        flip,
      };
    if (read)
      return wrong("check-hero-near-what", {
        scripts: ownerScripts(character),
      });
    return wrong("check-hero-near-thing");
  }
  // "the {Hero} is near the {Door}": the hero and a thing, not me.
  if (read && typeof read.to === "object")
    return {
      atom: { kind: "within", who: "hero", to: read.to, blocks: read.blocks },
      flip,
    };
  if (read && read.to === "hero") return wrong("check-hero-near-hero");
  if (read) return { atom: { kind: "hero_within", blocks: read.blocks }, flip };
  if (wordAt(rest, at) === "within") return wrong("check-hero-within-blocks");
  return wrong("check-hero-near-far");
}

/**
 * "I am underground", "I am near the {Door}", "I am below the map", "I am
 * tilting", "I am spinning", each with "not" after "am" for its opposite.
 * Undefined when it is none of them.
 */
function readIAm(line: CheckHookLine, place: boolean): Read | undefined {
  const { tokens: rest, owner } = line;
  const { character, game } = owner.traits;
  let flip = false;
  let at = 2;
  if (wordAt(rest, at) === "not") {
    flip = !flip;
    at += 1;
  }
  const burial = rest
    .slice(at)
    .map((token) => (token.type === "word" ? token.value : ""))
    .join(" ");
  if (
    ["underground", "above ground", "emerging", "burrowing"].includes(burial)
  ) {
    if (character !== "enemy" || owner.tags?.includes("attached-part"))
      return wrong("check-burrow-owner");
    return {
      atom: { kind: "burrow_phase", phase: burial as ScriptBurrowPhase },
      flip,
    };
  }
  // "I am near the {Door}", "I am within 5 blocks of the {Hero}".
  const near = wordAt(rest, at);
  if (near === "near" || near === "within" || near === "far") {
    if (place)
      return wrong("check-no-place-me", { script: placeOwnerName(character) });
    const read = readNearness(line, at);
    if (!read)
      return wrong(
        near === "far" ? "check-far-from-write" : "check-me-how-near",
      );
    if (!read.to || read.to === "me")
      return wrong(
        near === "far" ? "check-far-from-what" : "check-me-near-what",
      );
    if (read.far) flip = !flip;
    if (read.to === "hero")
      return { atom: { kind: "hero_within", blocks: read.blocks }, flip };
    return {
      atom: { kind: "within", who: "me", to: read.to, blocks: read.blocks },
      flip,
    };
  }
  // "I am below the map".
  if (wordAt(rest, at) === "below" && wordAt(rest, at + 1) === "map") {
    if (character !== "block") return wrong("check-below-map-owner");
    if (rest.length !== at + 2) return wrong("check-below-map-write");
    return { atom: { kind: "below_map" }, flip };
  }
  if (
    (wordAt(rest, at) === "tilting" || wordAt(rest, at) === "tilted") &&
    rest.length === at + 1
  ) {
    if (character !== "enemy" || game !== "platformer")
      return wrong("check-tilting-owner");
    return { atom: { kind: "tilting" }, flip };
  }
  // "I am spinning", "I am not spinning".
  if (wordAt(rest, at) === "spinning" && rest.length === at + 1) {
    if (place)
      return wrong("check-spinning-owner", {
        script: placeOwnerName(character),
      });
    return { atom: { kind: "spinning" }, flip };
  }
  return undefined;
}

/** "I see the {Hero}", the same words as "when I see the {Hero}". */
function readISee(line: CheckHookLine): Read | undefined {
  const { tokens: rest, owner } = line;
  const { character } = owner.traits;
  const at = 1;
  if (
    wordAt(rest, at) === "see" &&
    wordAt(rest, at + 1) === "hero" &&
    rest.length === at + 2
  ) {
    if (character !== "enemy") return wrong("check-see-owner");
    return { atom: { kind: "see_hero" } };
  }
  // "I see the {Hero} within 5 blocks", as the event reads it: how near
  // the hero is, whatever my view.
  if (
    wordAt(rest, at) === "see" &&
    wordAt(rest, at + 1) === "hero" &&
    wordAt(rest, at + 2) === "within"
  ) {
    if (character !== "enemy") return wrong("check-see-within-owner");
    const read = readNearness(line, at + 2);
    if (read && read.to === undefined)
      return { atom: { kind: "hero_within", blocks: read.blocks } };
    const amount: PhraseToken | undefined = rest[at + 3];
    return wrong(
      amount?.type === "variable" || amount?.type === "math"
        ? "check-see-within-plain"
        : "check-see-within-blocks",
    );
  }
  return undefined;
}

/** One of the games' own checks, why it can't be read, or undefined. */
function readCheck(line: CheckHookLine): Read | undefined {
  const { tokens: rest, owner } = line;
  const { character, game } = owner.traits;
  const first = wordAt(rest, 0);
  const place = isPlaceOwner(character as SplatLabsCharacter);
  const heroOwn = character === "hero";

  if (rest[0]?.type === "id") return readThing(line, rest[0].value, place);

  // "message is from a boss", "not message is from me", "sender is making
  // deals": who sent the message a `when "…"` heard.
  if ((first === "message" || first === "sender") && wordAt(rest, 1) === "is") {
    if (wordAt(rest, 2) === "not") return wrong("check-message-not");
    const said = rest
      .slice(2)
      .map((token) => (token.type === "word" ? token.value : "\u0000"))
      .filter((word) => word !== "a" && word !== "an" && word !== "the")
      .join(" ");
    const from = SCRIPT_MESSAGE_FROM.get(said);
    // A message is from someone, and it is the sender who makes deals.
    if (!from || (from === "deals") !== (first === "sender")) {
      return wrong("check-message-from");
    }
    return { atom: { kind: "message_from", from } };
  }

  // "the game is online", "the game is offline".
  if (
    first === "game" &&
    wordAt(rest, 1) === "is" &&
    (wordAt(rest, 2) === "online" || wordAt(rest, 2) === "offline") &&
    rest.length === 3
  ) {
    if (!place && !heroOwn) return wrong("check-online-owner");
    return { atom: { kind: "online" }, flip: wordAt(rest, 2) === "offline" };
  }

  const remaining = first === "remaining";
  const family = remaining
    ? rest[1]
    : first === "number" && wordAt(rest, 1) === "of"
      ? rest[2]
      : undefined;
  if (family?.type === "id")
    return readFamilyLeft(line, family.value, remaining, place, heroOwn);

  if (first === "hero" && wordAt(rest, 1) === "has") {
    // Villagers read the bag of the hero talking to them, to make deals.
    if (!place && !(character === "villager" && game === "adventure"))
      return wrong("check-hero-has-owner");
    return readHeroHas(line);
  }

  const team = rest[1];
  if (
    (first === "all" || first === "every") &&
    team?.type === "id" &&
    isHeroesKey(scriptIdKey(team.value)) &&
    place
  )
    return readAllHeroes(line, team.value);

  // "the {Hero} is out of sight": an enemy's "I see the {Hero}", the other way.
  if (
    first === "hero" &&
    wordAt(rest, 1) === "is" &&
    wordAt(rest, 2) === "out" &&
    wordAt(rest, 3) === "of" &&
    wordAt(rest, 4) === "sight" &&
    rest.length === 5
  ) {
    if (character !== "enemy") return wrong("check-out-of-sight-owner");
    return { atom: { kind: "see_hero" }, flip: true };
  }

  if (first === "hero") return readHeroNear(line, place);

  if (first === "i" && wordAt(rest, 1) === "am") {
    const read = readIAm(line, place);
    if (read) return read;
  }
  if (first === "i") return readISee(line);
  return undefined;
}

export const SPLAT_LABS_CHECK_HOOKS: CheckHooks = {
  lead: mySlip,
  check: readCheck,
};
