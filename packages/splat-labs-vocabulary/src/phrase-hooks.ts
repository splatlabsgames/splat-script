/**
 * Where the Splat Labs games join in as a line is read: the rules about
 * their own words that are too particular to be data. Each one only says
 * what is wrong with a line, in one of the vocabulary's messages, but for
 * two: "my row is 2" reads as the step that moves the owner, and a
 * weather's name stands without quotes ("my weather is raining").
 */
import {
  amountText,
  scriptCatalogEntry,
  scriptCatalogNearest,
  scriptIdKey,
  scriptOrList,
  scriptPropertyShown,
  scriptWordFits,
  scriptWordOf,
  wordAt,
  type PhraseHookLine,
  type PhraseHookMatch,
  type PhraseHookProblem,
  type PhraseHooks,
  type PhraseToken,
} from "@splatlabsgames/splat-script";

import { SPLAT_LABS_ARG_KINDS } from "./arg-kinds";
import { isGameKey } from "./entities";
import { heroScriptMoved } from "./hero-moves";
import { SCRIPT_WEATHER_NAMES, scriptWeatherByName } from "./names";
import { placeProperty, readPlaceVariable } from "./place-values";
import {
  SCRIPT_RESTORE_LEVEL_CHOICES,
  SCRIPT_RESTORE_MY_CHOICES,
  SCRIPT_SIZE_LIMITS,
} from "./words";

type Span = { start: number; end: number };

/** What `before` hands on to the later hooks. */
type Carried = {
  /** The line starts "I burrow" or "I emerge". */
  burial: boolean;
};

function carried(line: PhraseHookLine): Carried {
  return (line.carry as Carried | undefined) ?? { burial: false };
}

/**
 * What's wrong with how a spin line ends, if anything. On "I am
 * spinning", "slowly" says how long one turn takes, so "over" and "with"
 * don't fit it. A gradual stop is "I stop spinning slowly": "I am not
 * spinning slowly" reads as "not spinning at a slow speed".
 */
function spinLineProblem(
  match: PhraseHookMatch,
): PhraseHookProblem | undefined {
  const { word, line, args, over, timing, splat } = match;
  if (word.id !== "spin_start" && word.id !== "spin_stop") return undefined;
  const before = (span: Span) =>
    line.text.slice(0, span.start - line.start).trimEnd();
  if (timing)
    return {
      span: timing,
      code:
        word.id === "spin_start"
          ? "splat-labs/spin-with-start"
          : "splat-labs/spin-with-stop",
      suggestion: before(timing),
    };
  if (!over) return undefined;
  const ending = line.text
    .slice(over.start - line.start, over.end - line.start)
    .trim();
  if (word.id === "spin_stop")
    return match.pattern === "I stop spinning"
      ? undefined
      : {
          span: { start: line.start, end: line.end },
          code: "splat-labs/spin-stop-ending",
          data: { ending },
          suggestion: `I stop spinning ${ending}`,
        };
  if (typeof args.turns === "number")
    return {
      span: over,
      code: "splat-labs/spin-speed-once",
      data: { turns: amountText(splat, "turns", args.turns), ending },
      suggestion: before(over),
    };
  if (!/^over\b/i.test(ending)) return undefined;
  // "I am spinning over 2 seconds": a spin goes on until it's stopped, so
  // say it as a speed, one turn in that time.
  const { min, max } = SPLAT_LABS_ARG_KINDS.turns.limits;
  const turns =
    Math.round(
      Math.min(max, Math.max(min, 1 / (args.overSeconds ?? 1))) * 100,
    ) / 100;
  const suggestion = `${before(over)} ${amountText(splat, "turns", turns)} a second`;
  return {
    span: over,
    code: "splat-labs/spin-over",
    data: { suggestion },
    suggestion,
  };
}

/** Sizes said in words, as a kid might try them ("my size is big"). */
const SIZE_WORDS: Readonly<Record<string, number>> = {
  tiny: 25,
  small: 50,
  little: 50,
  big: 150,
  large: 150,
  huge: 200,
  giant: 300,
};

/**
 * A line saying spin, angle or size the way other tools do ("rotate 90",
 * "my scale is 2", "grow 20%"), and what to write instead.
 */
function transformHint({
  splat,
  tokens,
  owner,
}: PhraseHookLine): PhraseHookProblem | undefined {
  if (!scriptWordFits(splat, scriptWordOf(splat, "my_angle"), owner))
    return undefined;
  const hint = (code: string, suggestion: string): PhraseHookProblem => ({
    code,
    data: { suggestion },
    suggestion,
  });
  const word = (index: number) => wordAt(tokens, index);
  const number = tokens.find((token) => token.type === "number");
  const said = number?.type === "number" ? number : undefined;
  // "I rotate 90", "I grow 20%": the same as without the "I".
  const at = word(0) === "i" ? 1 : 0;
  const first = word(at);
  const my = word(0) === "my" ? word(1) : undefined;
  const angle = (value: number, code = "splat-labs/transform-angle") => {
    // -180 to 180: 270 is -90, and 180 stays 180.
    const turned = ((Math.round(value) % 360) + 360) % 360;
    return hint(code, `my angle = ${turned > 180 ? turned - 360 : turned}`);
  };
  // "my tilt" is how far the platform under me has tipped: read, not set.
  if (my === "tilt")
    return angle(said?.value ?? 45, "splat-labs/transform-tilt");
  if (my === "rotation" || my === "rotate") return angle(said?.value ?? 45);
  if (my === "scale" || my === "height" || my === "width" || my === "size") {
    // "my size goes up by 20", "my size grows big": a change by some.
    const goes = word(2) === "goes" ? word(3) : undefined;
    const change =
      goes === "up" || word(2) === "grows"
        ? "up"
        : goes === "down" || word(2) === "shrinks"
          ? "down"
          : undefined;
    if (change)
      return hint(
        "splat-labs/transform-size-change",
        `my size goes ${change} by ${said ? said.value : change === "up" ? 20 : 25}%`,
      );
    const sized = word(3);
    // "my scale is 2" is twice the size; "my scale is 150" is 150%.
    const percent = said
      ? said.percent || said.value > 10
        ? said.value
        : said.value * 100
      : sized !== undefined && Object.hasOwn(SIZE_WORDS, sized)
        ? SIZE_WORDS[sized]
        : 150;
    const { min, max } = SCRIPT_SIZE_LIMITS;
    return hint(
      "splat-labs/transform-size",
      `my size = ${Math.min(max, Math.max(min, Math.round(percent)))}%`,
    );
  }
  if (
    first === "grow" ||
    first === "grows" ||
    first === "shrink" ||
    first === "shrinks"
  ) {
    const grows = first.startsWith("grow");
    return hint(
      "splat-labs/transform-grow",
      `my size goes ${grows ? "up" : "down"} by ${said ? said.value : grows ? 20 : 25}%`,
    );
  }
  if (
    first === "rotate" ||
    first === "rotates" ||
    first === "tilt" ||
    first === "tilts" ||
    ((first === "turn" || first === "turns") && said)
  )
    return said
      ? angle(said.value)
      : {
          code: "splat-labs/transform-rotate-how",
          suggestion: "I am spinning",
        };
  const stop = first === "stop" || first === "stops";
  const start = first === "start" || first === "starts";
  const spin = stop || start ? word(at + 1) : first;
  if (spin === "spin" || spin === "spins" || spin === "spinning") {
    const left = tokens.some(
      (token) => token.type === "word" && token.value === "left",
    );
    return hint(
      "splat-labs/transform-spin",
      stop ? "I stop spinning" : `I am spinning${left ? " left" : ""}`,
    );
  }
  return undefined;
}

/**
 * "game give the hero" with words in quotes that aren't an item's name:
 * which item they most likely meant.
 */
function notAnItem({
  splat,
  tokens,
  kinds,
  owner,
}: PhraseHookLine): PhraseHookProblem | undefined {
  if (!kinds.includes("step") || owner.traits.character !== "villager")
    return undefined;
  const lead = ["give", "hero"];
  if (!lead.every((word, index) => wordAt(tokens, index + 1) === word))
    return undefined;
  if (tokens[0]?.type !== "id" || !isGameKey(scriptIdKey(tokens[0].value)))
    return undefined;
  const article = wordAt(tokens, 3) === "a" || wordAt(tokens, 3) === "an";
  const name: PhraseToken | undefined = tokens[article ? 4 : 3];
  if (name?.type !== "text" || tokens.length !== (article ? 5 : 4))
    return undefined;
  if (scriptCatalogEntry(splat, "item", name.value)) return undefined;
  const near = scriptCatalogNearest(splat, "item", name.value)?.label;
  const span = { start: name.start, end: name.end };
  return near
    ? {
        span,
        code: "splat-labs/item-unknown-meant",
        data: { name: name.value, near },
        suggestion: `{Game} give a "${near}" to the {Hero}`,
      }
    : { span, code: "splat-labs/item-unknown", data: { name: name.value } };
}

/**
 * A line that sets a place value ("my row is 2", "the hero's row is 2"):
 * the step that moves the owner, or why it can't be set.
 */
function placeSet(
  match: PhraseHookMatch,
): PhraseHookProblem | { word: string } | undefined {
  const { splat, word, args, owner } = match;
  const settable = args.variable;
  const place =
    settable === undefined || word.kind !== "remember"
      ? undefined
      : readPlaceVariable(settable);
  if (!place) return undefined;
  const shown = scriptPropertyShown(splat, placeProperty(place));
  const Shown = shown.charAt(0).toUpperCase() + shown.slice(1);
  if (place.kind === "distance")
    return { code: "splat-labs/place-measured", data: { shown: Shown } };
  if (place.kind === "labels")
    return { code: "splat-labs/place-labels", data: { shown: Shown } };
  if (place.kind === "timestamp")
    return { code: "splat-labs/place-timestamp", data: { shown: Shown } };
  if (place.who !== "me")
    return {
      code: "splat-labs/place-others",
      data: { kind: place.kind, shown },
    };
  // The hero script reads its row, but the hero is moved by the player.
  if (owner.traits.character === "hero")
    return { code: "splat-labs/place-hero" };
  if (word.id === "ask_answer" || word.id === "ask_typed")
    return { code: "splat-labs/place-answer", data: { shown: Shown } };
  // "my row is 2" moves me: "is", as my other settings are written. Only
  // my own row and column can be set.
  return word.id === "set_variable"
    ? { word: place.kind === "row" ? "my_row" : "my_column" }
    : undefined;
}

export const SPLAT_LABS_PHRASE_HOOKS: PhraseHooks = {
  before({ tokens, line, owner }) {
    const burial =
      wordAt(tokens, 0) === "i" &&
      ["burrow", "emerge"].includes(wordAt(tokens, 1) ?? "");
    if (burial && owner.tags?.includes("attached-part"))
      return { problem: { code: "splat-labs/burrow-attached-part" } };
    // The hero's own words moved to the hero script.
    const moved = heroScriptMoved(line.text, owner.traits.character);
    if (moved) return { problem: moved };
    const carry: Carried = { burial };
    return { carry };
  },

  matched(match) {
    const { word, args, owner } = match;
    const { character, game } = owner.traits;
    if (
      word.id === "thing_beaten" &&
      character === "enemy" &&
      game === "adventure" &&
      // A boss's scripts can: they watch their own parts.
      !owner.tags?.includes("boss")
    )
      return { code: "splat-labs/thing-beaten-adventure" };
    // An Adventure's walkway blocks stay where they were laid.
    if (
      game === "adventure" &&
      character === "block" &&
      word.id === "move_direction"
    )
      return { code: "splat-labs/walkway-blocks" };
    if (
      game === "platformer" &&
      // Blocks move every way.
      !(character === "block" && word.id === "move_direction") &&
      (word.id === "my_direction" || word.id === "move_direction") &&
      (args.choice === "up" || args.choice === "down")
    )
      return word.id === "my_direction"
        ? {
            code: "splat-labs/platformer-face",
            suggestion: "my direction = left",
          }
        : {
            code: "splat-labs/platformer-walk",
            suggestion: "move left 3 blocks",
          };
    const placed = placeSet(match);
    if (placed && "code" in placed) return placed;
    if (
      word.id === "level_weather" &&
      args.text !== undefined &&
      !scriptWeatherByName(args.text)
    )
      return {
        code: "splat-labs/weather-unknown-quoted",
        data: {
          name: args.text,
          weathers: scriptOrList(
            SCRIPT_WEATHER_NAMES.map((weather) => `"${weather.label}"`),
          ),
        },
      };
    return placed;
  },

  ended(match) {
    const { args, timing } = match;
    const spin = spinLineProblem(match);
    if (spin) return spin;
    const { burial } = carried(match);
    if (
      burial &&
      (timing ||
        args.overSecondsTo !== undefined ||
        (args.overSeconds !== undefined &&
          !args.refs?.overSeconds &&
          (args.overSeconds < 0 || args.overSeconds > 30)))
    )
      return { code: "splat-labs/burial-ending" };
    return undefined;
  },

  unmatched(stage, line) {
    if (stage === "first") return notAnItem(line);
    // `the typed answer to "…" with "Hero"`: the first value is how many
    // letters, so a default on its own goes by its name.
    if (stage === "remember")
      return /\btyped answer to\b/i.test(line.line.text)
        ? { code: "splat-labs/typed-answer-order" }
        : undefined;
    // "rotate 90", "my scale is 2", "my size is big": said another way.
    if (stage === "look")
      return line.kinds.includes("look") ? transformHint(line) : undefined;
    // "restore my health": not a setting the builder gives.
    if (!/^\s*restore\b/i.test(line.line.text)) return undefined;
    const { character } = line.owner.traits;
    return character === "game" || character === "level"
      ? {
          code: "splat-labs/restore-place",
          data: { choices: SCRIPT_RESTORE_LEVEL_CHOICES.join(", ") },
        }
      : {
          code: "splat-labs/restore-mine",
          data: { choices: SCRIPT_RESTORE_MY_CHOICES.join(", ") },
        };
  },

  unquoted(found, { line }): PhraseHookProblem | { accept: true } | undefined {
    // A weather's name needs no quotes: "my weather is raining".
    if (found.word.id !== "level_weather") return undefined;
    if (scriptWeatherByName(found.text)) {
      // It changes at once, so it can't fade.
      if (!found.over) return { accept: true };
      return {
        code: "splat-labs/weather-at-once",
        data: {
          line: line.text.slice(0, found.over.start - line.start).trim(),
        },
      };
    }
    if (found.lone) return undefined;
    // "my weather is banana": its words go without quotes; say what fits.
    return {
      span: { start: found.start, end: line.end },
      code: "splat-labs/weather-unknown",
      data: {
        name: line.text.slice(found.start - line.start).trim(),
        weathers: scriptOrList(
          SCRIPT_WEATHER_NAMES.map((weather) =>
            weather.label.toLowerCase().replace("&", "and"),
          ),
        ),
      },
    };
  },
};
