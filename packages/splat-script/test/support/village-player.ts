/**
 * The specification's village (test/fixtures/spec-game.ts), playing: what
 * its words do, given to the player as any game would. It uses only what
 * the package exports, and is as small as a whole game can be.
 */
import {
  createSplatScript,
  SCRIPT_FEATURES,
  scriptIdKey,
  type ScriptPointer,
  type SplatScript,
} from "../../src/index";
import {
  createScriptPlayer,
  type ScriptPlayerOptions,
  type ScriptTurn,
} from "../../src/player/index";
import { SPEC_GAME, SPEC_OWNERS, type SpecOwner } from "../fixtures/spec-game";

/** What a script in the village can see. */
export type VillageWorld = {
  health: number;
  heroNear: boolean;
  heroTalks: boolean;
  open: ReadonlySet<string>;
};

export type Village = {
  world: VillageWorld;
  args: { steps?: number; percent?: number };
  state: { color?: string; opacity?: number };
  effect:
    | { kind: "say"; text: string }
    | { kind: "walk"; steps: number }
    | { kind: "wave" }
    | { kind: "open"; id: string };
};

const SECONDS_A_STEP = 0.5;
const DOOR: ScriptPointer = {
  pointer: "door",
  ref: "Mill door",
  name: "Mill door",
};

export const village = createSplatScript(SPEC_GAME);

const VILLAGE: ScriptPlayerOptions<Village> = {
  starts(turn) {
    if (!turn.fresh) return;
    turn.fire("when_start");
    turn.fire("when_game_starts");
  },
  events(turn) {
    if (turn.world.heroTalks) turn.fire("when_talks");
  },
  steps: {
    say(turn, { text }) {
      turn.effect({ kind: "say", text: turn.filledIn(text ?? "") });
      turn.wait(1);
    },
    walk(turn, { steps = 0 }) {
      turn.effect({ kind: "walk", steps });
      turn.wait(steps * SECONDS_A_STEP);
    },
    wave: (turn) => turn.effect({ kind: "wave" }),
    open_door: (turn, { id }) => turn.effect({ kind: "open", id: id ?? "" }),
    my_color(turn, { choice }) {
      turn.state.color = choice;
    },
    my_opacity(turn, { percent }) {
      turn.state.opacity = percent;
    },
  },
  checks: {
    near: { holds: (turn) => turn.world.heroNear },
    open: {
      holds: (turn, check: { id: string }) =>
        turn.world.open.has(turn.thing(check.id)),
    },
  },
  properties: {
    health: {
      get: (turn: ScriptTurn<Village>) => turn.world.health,
      percent: true,
    },
  },
  things: {
    find: (_turn, ref) =>
      scriptIdKey(ref) === scriptIdKey(DOOR.ref) ? DOOR : undefined,
  },
};

export const villagePlayer = createScriptPlayer<Village>(village, VILLAGE);

/** The same village with every feature on, whose scripts can import these. */
function wholePlayer(
  libraries: ReadonlyMap<string, string>,
  given: ReadonlyMap<string, string>,
) {
  const files = new Map(given);
  const whole: SplatScript = createSplatScript(SPEC_GAME, {
    features: SCRIPT_FEATURES,
  });
  return createScriptPlayer<Village>(whole, {
    ...VILLAGE,
    exit() {
      // The stage stops by itself.
    },
    sources: (name) => libraries.get(name),
    files: {
      read: ({ name }) => ({ text: files.get(name) ?? null }),
      write({ name, text }) {
        files.set(name, text);
        return { written: true };
      },
    },
  });
}

export const QUIET: VillageWorld = {
  health: 100,
  heroNear: false,
  heroTalks: false,
  open: new Set(),
};

export type VillageScript = { who: string; owner: SpecOwner; source: string };

/** The village's scripts as its stage has them. */
export function villageCast(scripts: readonly VillageScript[]) {
  return scripts.map(({ who, owner, source }) => ({
    id: who,
    source,
    owner: SPEC_OWNERS[owner],
  }));
}

/** Plays scripts on their own, and gives what they write with `log`. */
export function playVillage(
  scripts: readonly VillageScript[],
  seconds: number,
  /** The scripts they can import, by name. Absent: every feature is off. */
  libraries?: ReadonlyMap<string, string>,
  /** The files they can read, by name. */
  files: ReadonlyMap<string, string> = new Map(),
): { seconds: number; who: string; text: string }[] {
  const player = libraries ? wholePlayer(libraries, files) : villagePlayer;
  const lines: { seconds: number; who: string; text: string }[] = [];
  const stop = player.log.listen(({ who, text, seconds }) =>
    lines.push({ who: who.replace(/[{}]/g, ""), text, seconds }),
  );
  try {
    const stage = player.stage(villageCast(scripts), {
      random: () => 0.5,
    });
    while (stage.tick < seconds * 20) stage.step(() => QUIET);
  } finally {
    stop();
  }
  return lines;
}
