/**
 * A whole game in one file: a castle at night, with a thief, a guard and a
 * dog. What they do is up to their scripts (scripts/*.splatscript). What
 * their words mean is up to the game, and that is all this file is:
 *
 *   1. The words the scripts can say: a vocabulary.
 *   2. What each word does: a player.
 *   3. The castle, and one tick of it: the game's own loop.
 *
 * main.ts shows it in a terminal.
 */
import fs from "node:fs";

import {
  createSplatScript,
  defineVocabulary,
  scriptIdKey,
  scriptPointer,
  scriptMessageIndex,
  type ScriptIds,
} from "@splatlabsgames/splat-script";
import {
  createScriptPlayer,
  type ScriptStageSave,
} from "@splatlabsgames/splat-script/player";

// 1. The words.

const CASTLE = defineVocabulary({
  name: "castle",
  ownerTraits: [
    {
      key: "who",
      values: {
        thief: { name: "thieves", one: "a thief", thing: "character" },
        guard: { name: "guards", one: "a guard", thing: "character" },
        dog: { name: "dogs", one: "a dog", thing: "character" },
      },
    },
  ],
  thingKinds: [
    { id: "character", name: ["a character", "characters"] },
    { id: "place", name: ["a place", "places"] },
  ],
  argKinds: {
    paces: {
      type: "number",
      units: ["pace", "paces"],
      unit: ["pace", "paces"],
      limits: { min: 0, max: 10 },
      needs: "how many paces",
    },
  },
  properties: [{ key: "gold", words: ["gold"] }],
  checks: [
    {
      id: "open",
      patterns: ["{id} is open"],
      opposite: ["{id} is shut"],
      example: "the {Gate} is open",
      help: "Whether a gate is open.",
    },
    {
      id: "at",
      patterns: ["I am at {id}"],
      opposite: ["I am not at {id}"],
      example: "I am at the {Gate}",
      help: "Whether I am next to something.",
    },
  ],
  checkThingWords: ["open", "shut"],
  words: [
    {
      id: "when_night",
      kind: "event",
      patterns: ["when the night starts"],
      example: "when the night starts",
      help: "As the game begins.",
    },
    {
      id: "when_see",
      kind: "event",
      patterns: ["when I see {id}"],
      example: "when I see the {Thief}",
      help: "When someone comes near enough to see.",
    },
    {
      id: "when_caught",
      kind: "event",
      patterns: ["when I am caught"],
      example: "when I am caught",
      help: "When the one chasing me gets me.",
    },
    {
      id: "my_speed",
      kind: "look",
      patterns: ["my speed = {paces}"],
      example: "my speed = 3 paces",
      help: "How far I go in a second.",
    },
    {
      id: "chase",
      kind: "mode",
      patterns: ["chase {id}"],
      example: "chase the {Thief}",
      help: "Run after someone, until I catch them.",
      owners: { who: ["guard", "dog"] },
    },
    {
      id: "say",
      kind: "step",
      patterns: ["say {text}"],
      example: 'say "Who goes there?"',
      help: "Say something, for a second.",
    },
    {
      id: "walk_to",
      kind: "step",
      patterns: ["walk to {id}"],
      example: "walk to the {Tower}",
      help: "Go there, or as far as a shut gate.",
    },
    {
      id: "open_gate",
      kind: "step",
      patterns: ["open {id}"],
      example: "open the {Gate}",
      help: "Open a gate next to me. It takes 2 seconds.",
    },
    {
      id: "shut_gate",
      kind: "step",
      patterns: ["shut {id}"],
      example: "shut the {Gate}",
      help: "Shut a gate next to me.",
    },
    {
      id: "take",
      kind: "step",
      patterns: ["take {id}"],
      example: "take the {Treasure}",
      help: "Take the gold that is there.",
      owners: { who: ["thief"] },
    },
  ],
});

export const castleScript = createSplatScript(CASTLE);

// 2. What they do.

/** The castle now: plain values, so it can be saved as JSON. */
export type Castle = {
  /** How far along each of them is, in paces from the woods. */
  at: Record<string, number>;
  gateOpen: boolean;
  gold: Record<string, number>;
  /** Who can see whom, so that seeing them starts only once. */
  sees: string[];
  caught: boolean;
};

/** What the scripts can tell of the castle in one tick. */
type Sees = {
  castle: Readonly<Castle>;
  /** Whom this one has just seen, and whether it has just been caught. */
  seen: readonly string[];
  caught: boolean;
};

type CastleGame = {
  world: Sees;
  args: { paces?: number };
  state: { speed?: number };
  effect:
    | { kind: "say"; text: string }
    | { kind: "gate"; open: boolean }
    | { kind: "take"; id: string };
  kind: "character" | "place";
};

/** The places, which have no scripts of their own. */
const PLACES = { Woods: 0, Gate: 14, Tower: 28, Treasure: 38 };
export const WIDTH = 40;
/** This near, one is next to something. */
const NEXT_TO = 1;
const CAN_SEE = 5;

const gap = (castle: Readonly<Castle>, one: string, other: string) =>
  Math.abs((castle.at[one] ?? Infinity) - (castle.at[other] ?? Infinity));

/** Whether a shut gate is between two of them. */
const shutOff = (castle: Readonly<Castle>, one: string, other: string) =>
  !castle.gateOpen &&
  castle.at[one]! < PLACES.Gate !== castle.at[other]! < PLACES.Gate;

export const castlePlayer = createScriptPlayer<CastleGame>(castleScript, {
  starts(turn) {
    if (turn.fresh) turn.fire("when_night");
  },
  events(turn) {
    const { seen, caught } = turn.world;
    if (caught) turn.fire("when_caught");
    // "when I see the {Thief}": only the rules for the one just seen.
    if (seen.length)
      turn.fire("when_see", (rule) =>
        seen.includes(turn.thing(turn.ruleArgs(rule).id ?? "")),
      );
  },
  steps: {
    my_speed(turn, { paces }) {
      turn.state.speed = paces;
    },
    say(turn, { text = "" }) {
      turn.effect({ kind: "say", text: turn.filledIn(text) });
      turn.wait(1);
    },
    // Over when it is there, or can't go on. Till then `tick` below moves it.
    walk_to: {
      going({ world }, { id = "" }) {
        const stuck =
          isNextTo(world, "Gate") && shutOff(world.castle, world.id ?? "", id);
        return !stuck && !isNextTo(world, id);
      },
    },
    open_gate(turn, { id = "" }) {
      if (id !== "Gate" || !isNextTo(turn.world, id)) return;
      turn.effect({ kind: "gate", open: true });
      turn.wait(2);
    },
    shut_gate(turn, { id = "" }) {
      if (id !== "Gate" || !isNextTo(turn.world, id)) return;
      turn.effect({ kind: "gate", open: false });
      turn.nextTick();
    },
    take(turn, { id = "" }) {
      if (!isNextTo(turn.world, id)) return;
      turn.effect({ kind: "take", id });
      // So that "my gold" on the next line has it.
      turn.nextTick();
    },
  },
  checks: {
    open: {
      holds: (turn, check: { id: string }) =>
        turn.thing(check.id) === "Gate" && turn.world.castle.gateOpen,
    },
    at: {
      holds: (turn, check: { id: string }) =>
        isNextTo(turn.world, turn.thing(check.id)),
    },
  },
  properties: {
    gold: {
      get: (turn, who) => turn.world.castle.gold[turn.whose(who) ?? ""] ?? 0,
    },
  },
  things: {
    find(_turn, ref) {
      const place = Object.keys(PLACES).find(
        (name) => scriptIdKey(name) === scriptIdKey(ref),
      );
      return place ? scriptPointer("place", place, place) : undefined;
    },
  },
});

function isNextTo({ castle, id }: Sees & { id?: string }, other: string) {
  return gap(castle, id ?? "", other) <= NEXT_TO;
}

// 3. The castle.

/** Who is in it, in the order they have their turns, and where they start. */
const CAST = { Thief: 0, Guard: 26, Dog: 33 };

const script = (id: string) =>
  fs.readFileSync(
    new URL(`scripts/${id.toLowerCase()}.splatscript`, import.meta.url),
    "utf8",
  );

export const castleCast = () =>
  Object.keys(CAST).map((id) => ({
    id,
    owner: { traits: { who: id.toLowerCase() } },
    source: script(id),
  }));

/** What is wrong with the scripts, for whoever wrote them. */
export function castleProblems(cast = castleCast()): string[] {
  const ids: ScriptIds = new Map([
    ...cast.map(
      ({ id, owner }) =>
        [scriptIdKey(id), { id, owner, where: ["the castle"] }] as const,
    ),
    ...Object.keys(PLACES).map(
      (id) => [scriptIdKey(id), { id, where: ["the castle"] }] as const,
    ),
  ]);
  const messages = scriptMessageIndex(cast.map(({ source }) => source));
  return cast.flatMap(({ id, owner, source }) =>
    castleScript
      .parseStrict(source, { owner, self: id, ids, messages })
      .problems.map(({ line, message }) => `${id}, line ${line}: ${message}`),
  );
}

export type CastleSave = { castle: Castle; stage: ScriptStageSave<CastleGame> };

export type CastleNight = {
  readonly castle: Readonly<Castle>;
  readonly seconds: number;
  /** What was said and done in this tick. */
  tick(): string[];
  /** How it ended, once it has. */
  ending(): string | undefined;
  save(): CastleSave;
};

const TICKS_PER_SECOND = 20;

/** A night in the castle, from its start or from where one was saved. */
export function startNight(
  given: { random?: () => number; saved?: CastleSave } = {},
): CastleNight {
  const stage = castlePlayer.stage(castleCast(), {
    ticksPerSecond: TICKS_PER_SECOND,
    random: given.random,
    saved: given.saved?.stage,
  });
  const castle: Castle = given.saved?.castle ?? {
    at: { ...PLACES, ...CAST },
    gateOpen: false,
    gold: { Treasure: 100 },
    sees: [],
    caught: false,
  };
  const characters = Object.keys(CAST);

  /** In the woods and in the tower nobody sees anyone. */
  const inSight = (id: string) =>
    gap(castle, id, "Woods") > NEXT_TO && gap(castle, id, "Tower") > NEXT_TO;

  /** Whom each has only now come near enough to see. */
  const look = () => {
    const about = characters.filter(inSight);
    const now = about.flatMap((one) =>
      about
        .filter(
          (other) =>
            other !== one &&
            gap(castle, one, other) <= CAN_SEE &&
            !shutOff(castle, one, other),
        )
        .map((other) => `${one}>${other}`),
    );
    const fresh = now.filter((pair) => !castle.sees.includes(pair));
    castle.sees = now;
    return (id: string) =>
      fresh
        .map((pair) => pair.split(">"))
        .flatMap(([one, other]) => (one === id && other ? [other] : []));
  };

  /** One step nearer to someone or something, as far as a shut gate. */
  const move = (id: string, to: string, speed: number) => {
    const from = castle.at[id]!;
    const goal = castle.at[to];
    if (goal === undefined || gap(castle, id, to) <= NEXT_TO / 2) return;
    if (shutOff(castle, id, to) && gap(castle, id, "Gate") <= NEXT_TO) return;
    castle.at[id] = from + Math.sign(goal - from) * (speed / TICKS_PER_SECOND);
  };

  return {
    castle,
    get seconds() {
      return stage.tick / TICKS_PER_SECOND;
    },
    tick() {
      const happened: string[] = [];
      const seen = look();
      const caughtNow =
        !castle.caught &&
        gap(castle, "Guard", "Thief") <= NEXT_TO &&
        !shutOff(castle, "Guard", "Thief") &&
        stage.state("Guard")?.mode?.word === "chase";
      castle.caught ||= caughtNow;
      const turns = stage.step((id) => ({
        castle,
        seen: seen(id),
        caught: caughtNow && id === "Thief",
      }));
      for (const { id, state, effects } of turns) {
        // What its steps did.
        for (const effect of effects)
          if (effect.kind === "say") happened.push(`${id}: ${effect.text}`);
          else if (effect.kind === "gate") {
            castle.gateOpen = effect.open;
            happened.push(`${id} ${effect.open ? "opens" : "shuts"} the gate.`);
          } else {
            const gold = castle.gold[effect.id] ?? 0;
            castle.gold[effect.id] = 0;
            castle.gold[id] = (castle.gold[id] ?? 0) + gold;
            happened.push(`${id} takes ${gold} gold.`);
          }
        // Where it is off to: a step it is in the middle of, or its mode.
        const goal =
          state.doing?.word === "walk_to"
            ? state.doing.args.id
            : state.mode?.word === "chase"
              ? // Nobody who works here leaves the castle.
                castle.at[String(state.mode.id)]! < PLACES.Gate
                ? "Gate"
                : state.mode.id
              : undefined;
        if (typeof goal === "string" && !castle.caught)
          move(id, goal, state.speed ?? 2);
      }
      return happened;
    },
    ending() {
      if (castle.caught)
        return stage.state("Thief")?.run ? undefined : "The thief is caught.";
      return castle.gold.Thief && gap(castle, "Thief", "Woods") <= NEXT_TO
        ? `The thief is away with ${castle.gold.Thief} gold.`
        : undefined;
    },
    save: () => ({ castle: structuredClone(castle), stage: stage.save() }),
  };
}
