/**
 * What the window's words do when they run (see ../window.ts for the words).
 * The player checks what a script gives a setting, and hands the game only
 * what a window can be given. What the window then does is the game's.
 */
import type { ScriptWho } from "../lexer";
import { NOTHING } from "../values";
import {
  isScriptWindowIcon,
  SCRIPT_WINDOW_FACTS,
  SCRIPT_WINDOW_SETTINGS,
  SCRIPT_WINDOW_SHOW,
  scriptWindowColor,
  scriptWindowProperty,
  scriptWindowSets,
  scriptWindowState,
  scriptWindowTitle,
  type ScriptWindowFact,
  type ScriptWindowSetting,
  type ScriptWindowSettings,
} from "../window";
import type {
  ScriptPropertyHandler,
  ScriptStepHandler,
  ScriptTurn,
} from "./options";
import type { ScriptGame } from "./types";

/**
 * A game's window, for the scripts that read and change it. Needed when the
 * game's Splat Script has the "window" feature on and its vocabulary says
 * whose script the window's is.
 *
 * What happens to the window, the game tells its script itself: `turn.fire`
 * with one of SCRIPT_WINDOW_EVENTS, in `events`, on the window's own turn.
 */
export type ScriptWindow<Game extends ScriptGame = ScriptGame> = {
  /**
   * Whether an ID is the window's, as ScriptTurn.whose gives it: its own
   * script's ID, and whatever `{Window}` names in the game. Anything else
   * has no title, width and so on: they read as nothing.
   */
  is(id: string | undefined): boolean;
  /**
   * What something of the window's is now, which the one playing may have
   * changed. Undefined: it isn't known, and reads as nothing.
   */
  read(
    turn: ScriptTurn<Game>,
    what: ScriptWindowFact,
  ): string | number | undefined;
  /**
   * A script changes one of its settings. What it gives has been checked:
   * a color is one CSS knows, a state is one of the three, an icon's name
   * ends in .png, a title is one short line, and a number is within its
   * limits. Whether the file is there, and what a system lets a window do,
   * is the game's to find out.
   */
  set<Setting extends ScriptWindowSetting>(
    turn: ScriptTurn<Game>,
    setting: Setting,
    value: ScriptWindowSettings[Setting],
  ): void;
  /** `show`. Absent: it does nothing, as for a window that always shows. */
  show?(turn: ScriptTurn<Game>): void;
};

type Steps = Record<string, ScriptStepHandler>;
type Properties = Record<string, ScriptPropertyHandler>;

/** What each setting is given, once it's read: undefined after saying why not. */
const CHECKED: {
  [Setting in ScriptWindowSetting]: (
    turn: ScriptTurn,
    args: Readonly<Record<string, unknown>>,
  ) => ScriptWindowSettings[Setting] | undefined;
} = {
  title: (turn, { text }) => scriptWindowTitle(turn.filledIn(words(text))),
  icon(turn, { text }) {
    const name = turn.filledIn(words(text)).trim();
    if (isScriptWindowIcon(name)) return name;
    turn.report(`"${name}" isn't a PNG picture, so the icon stays as it is`);
    return undefined;
  },
  background(turn, { text }) {
    const written = turn.filledIn(words(text));
    const color = scriptWindowColor(written);
    if (color === undefined)
      turn.report(
        `"${written}" isn't a color, so the background stays as it is`,
      );
    return color;
  },
  state(turn, { text }) {
    const written = turn.filledIn(words(text));
    const state = scriptWindowState(written);
    if (state === undefined)
      turn.report(
        `"${written}" isn't something a window can be, so it stays as it is`,
      );
    return state;
  },
  width: (_turn, { window_wide: wide }) => number(wide),
  height: (_turn, { window_wide: wide }) => number(wide),
  x: (_turn, { window_spot: spot }) => number(spot),
  y: (_turn, { window_spot: spot }) => number(spot),
};

const words = (value: unknown) => (typeof value === "string" ? value : "");
const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** The steps and properties of the window's words, for a game's window. */
export function windowParts(window: ScriptWindow): {
  steps: Steps;
  properties: Properties;
} {
  const steps: Steps = {
    // The layout is read before the game starts (scriptWindowOpening).
    window_columns() {},
    window_rows() {},
    window_tile_size() {},
    window_perspective() {},
    [SCRIPT_WINDOW_SHOW]: (turn) => window.show?.(turn),
  };
  const setting = <Setting extends ScriptWindowSetting>(key: Setting) => {
    const step: ScriptStepHandler = (turn, args) => {
      const value = CHECKED[key](turn, args);
      if (value !== undefined) window.set(turn, key, value);
    };
    steps[scriptWindowSets(key, true)] = step;
    steps[scriptWindowSets(key, false)] = step;
  };
  for (const key of SCRIPT_WINDOW_SETTINGS) setting(key);
  const properties: Properties = {};
  for (const fact of SCRIPT_WINDOW_FACTS)
    properties[scriptWindowProperty(fact)] = {
      get: (turn, who: ScriptWho) =>
        window.is(turn.whose(who))
          ? (window.read(turn, fact) ?? NOTHING)
          : NOTHING,
    };
  return { steps, properties };
}
