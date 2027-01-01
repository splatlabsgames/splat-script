/**
 * A game's window: what the one script that is the window's can say ("my
 * title", "when I resize"), and what any other script can say to it
 * (`{Window} title = …`). It is a feature a host turns on, in a game that
 * says whose script the window's is (Vocabulary.window). The words are the
 * language's own, so every game with a window has the same ones.
 *
 * What a window looks like, and how it is opened, is the game's. This file
 * only reads what scripts say of it. (The reader's phrases use it, so it
 * uses little itself: what looks through a whole script is check/window.ts.)
 */
import type { ParsedScript, ScriptCommand } from "./ast";
import type { SplatScript } from "./language";
import { SCRIPT_RESULT_MARK } from "./lexer";
import type { ScriptLine } from "./lines";
import type { PhraseHookMatch, PhraseHookProblem } from "./phrases";
import type { Vocabulary } from "./vocabulary";
import type { ArgKindDef, WordDef } from "./words";

/** Whose a game's window is, among its scripts (Vocabulary.window). */
export type ScriptWindowDef = {
  /**
   * Whose script is the window's: for each trait named, the owner's must be
   * one of these. Only it has "my title" and "when I open".
   */
  owner: Readonly<Record<string, readonly string[]>>;
  /**
   * Whose scripts can change the window by its name, `{Window} title = …`.
   * Absent: everyone's.
   */
  others?: Readonly<Record<string, readonly string[]>>;
  /**
   * Whose scripts are things the window shows, each at a place: an owner
   * any of these traits pick out has "my picture", "my column", "my row"
   * and "my direction". Absent: no script has them.
   */
  placed?: Readonly<Record<string, readonly string[]>>;
};

/** Which way a thing the window shows can face. */
export const SCRIPT_WINDOW_DIRECTIONS = [
  "left",
  "right",
  "up",
  "down",
] as const;
export type ScriptWindowDirection = (typeof SCRIPT_WINDOW_DIRECTIONS)[number];

/**
 * What a thing the window shows says of itself: what it looks like, which
 * cell it is in, and which way it faces.
 */
export type ScriptWindowPlaced = {
  /** The name of its picture. Which pictures there are is the game's. */
  picture: string;
  /** Its cell. How cells are counted is the game's. */
  column: number;
  row: number;
  direction: ScriptWindowDirection;
};

export type ScriptWindowPlace = keyof ScriptWindowPlaced;

/** What a window can be: as it opened, put away, or as big as the screen. */
export const SCRIPT_WINDOW_STATES = [
  "normal",
  "minimized",
  "maximized",
] as const;
export type ScriptWindowState = (typeof SCRIPT_WINDOW_STATES)[number];

/** Where the viewer can be: `my perspective = "top-down"`. */
export const SCRIPT_WINDOW_PERSPECTIVES = ["top-down", "side"] as const;
export type ScriptWindowPerspective =
  (typeof SCRIPT_WINDOW_PERSPECTIVES)[number];

/**
 * How a window is laid out: how many cells it shows, how big one is, and
 * where the viewer is. It is written at the top of the window's script and
 * stays as it is for the whole game.
 */
export type ScriptWindowLayout = {
  columns: number;
  rows: number;
  tileSize: number;
  perspective: ScriptWindowPerspective;
};

/** What a script can change of a window while the game is played. */
export type ScriptWindowSettings = {
  /** What the top of the window says. */
  title: string;
  /** The small picture it has: the name of a PNG file of the game's. */
  icon: string;
  /** The color behind all it shows, as CSS writes it: "green", "#ff0000". */
  background: string;
  /** How wide and how tall it is, in dots of the screen. */
  width: number;
  height: number;
  /** How far its left side and its top are from the screen's corner. */
  x: number;
  y: number;
  state: ScriptWindowState;
};

export type ScriptWindowSetting = keyof ScriptWindowSettings;

/**
 * The limits on a window's numbers: the cells it has across or down, the
 * dots one cell can be, how wide or tall it can be asked to be, and how far
 * from the screen's corner it can be put, in dots.
 */
export const SCRIPT_WINDOW_LIMITS = {
  cells: { min: 1, max: 200 },
  tileSize: { min: 4, max: 256 },
  size: { min: 100, max: 8000 },
  place: { min: -8000, max: 16_000 },
} as const;
const {
  cells: CELLS,
  tileSize: TILE,
  size: WIDE,
  place: SPOT,
} = SCRIPT_WINDOW_LIMITS;
/** The most letters a title keeps, and the name of an icon's file. */
export const SCRIPT_WINDOW_TITLE_LETTERS = 60;
const FILE_NAME = { min: 1, max: 1000 };
/** The most letters a picture's name has. */
export const SCRIPT_WINDOW_PICTURE_LETTERS = 64;
const PICTURE_NAME = { min: 1, max: SCRIPT_WINDOW_PICTURE_LETTERS };

/** The window's own kinds of number, as `argKinds` has them. */
const SLOTS = {
  window_cells: {
    type: "number",
    limits: CELLS,
    whole: true,
    needs: "how many cells",
  },
  window_cell: {
    type: "number",
    limits: CELLS,
    whole: true,
    needs: "which cell",
  },
  window_dots: {
    type: "number",
    limits: TILE,
    whole: true,
    needs: "how many dots of the screen",
  },
  window_wide: {
    type: "number",
    limits: WIDE,
    whole: true,
    needs: "how many dots of the screen",
  },
  window_spot: {
    type: "number",
    limits: SPOT,
    whole: true,
    needs: "how many dots from the screen's corner",
  },
} as const satisfies Record<string, ArgKindDef>;

type Slot = keyof typeof SLOTS | "text";

const quoted = (words: readonly string[], join: string) =>
  words
    .map((one) => `“${one}”`)
    .join(", ")
    .replace(/, ([^,]*)$/, ` ${join} $1`);

/** The layout's words, each with the slot it takes and the part it sets. */
export const WINDOW_LAYOUT = {
  window_columns: {
    said: "my columns",
    slot: "window_cells",
    sets: "columns",
    example: "16",
    help: "How many cells the window shows across. It is set once, at the top of the script.",
  },
  window_rows: {
    said: "my rows",
    slot: "window_cells",
    sets: "rows",
    example: "12",
    help: "How many cells the window shows down. It is set once, at the top of the script.",
  },
  window_tile_size: {
    said: "my tile size",
    slot: "window_dots",
    sets: "tileSize",
    example: "32",
    help: "How big one cell is, in dots of the screen, before the window is made bigger or smaller. It is set once, at the top of the script.",
  },
  window_perspective: {
    said: "my perspective",
    slot: "text",
    sets: "perspective",
    example: '"top-down"',
    help: `Where the viewer is: ${quoted(SCRIPT_WINDOW_PERSPECTIVES, "or")}. It is set once, at the top of the script.`,
  },
} as const satisfies Record<
  string,
  {
    said: string;
    slot: Slot;
    sets: keyof ScriptWindowLayout;
    example: string;
    help: string;
  }
>;

type LayoutWord = keyof typeof WINDOW_LAYOUT;
export const isWindowLayoutWord = (word: string): word is LayoutWord =>
  Object.hasOwn(WINDOW_LAYOUT, word);

/** Each setting, with the slot it takes and what the help says of it. */
const SETTING = {
  title: {
    slot: "text",
    example: '"Adventure Game"',
    help: "What the top of the window says.",
  },
  icon: {
    slot: "text",
    example: '"icons/game.png"',
    help: "The small picture the window has: a PNG file of the game's.",
  },
  background: {
    slot: "text",
    example: '"green"',
    help: "The color behind everything the window shows: a color’s name, like “green”, or its code, like “#FF0000”.",
  },
  width: {
    slot: "window_wide",
    example: "800",
    help: "How wide the window is, in dots of the screen.",
  },
  height: {
    slot: "window_wide",
    example: "600",
    help: "How tall the window is, in dots of the screen.",
  },
  x: {
    slot: "window_spot",
    example: "100",
    help: "How far the window's left side is from the left of the screen, in dots.",
  },
  y: {
    slot: "window_spot",
    example: "50",
    help: "How far the window's top is from the top of the screen, in dots.",
  },
  state: {
    slot: "text",
    example: '"maximized"',
    help: `How the window is: ${quoted(SCRIPT_WINDOW_STATES, "or")}.`,
  },
} as const satisfies Record<
  ScriptWindowSetting,
  { slot: Slot; example: string; help: string }
>;

/** Every setting, in the order a word list shows them. */
export const SCRIPT_WINDOW_SETTINGS = Object.keys(
  SETTING,
) as readonly ScriptWindowSetting[];

/**
 * What can be read of a window, by its property's key: its settings, and
 * how many cells it shows.
 */
export const SCRIPT_WINDOW_FACTS = [
  "columns",
  "rows",
  ...SCRIPT_WINDOW_SETTINGS,
] as const;
export type ScriptWindowFact = (typeof SCRIPT_WINDOW_FACTS)[number];

/** Each thing a placed script says of itself, as a setting is above. */
const PLACED = {
  picture: {
    slot: "text",
    example: '"goblin"',
    help: "What I look like: the name of a picture of the game's, written out in quotes.",
  },
  column: {
    slot: "window_cell",
    example: "4",
    help: "Which column of cells I am in.",
  },
  row: {
    slot: "window_cell",
    example: "3",
    help: "Which row of cells I am in.",
  },
  direction: {
    slot: "text",
    example: '"left"',
    help: `Which way I face: ${quoted(SCRIPT_WINDOW_DIRECTIONS, "or")}.`,
  },
} as const satisfies Record<
  ScriptWindowPlace,
  { slot: Slot; example: string; help: string }
>;

/** What a placed script says of itself, in the order a word list has them. */
export const SCRIPT_WINDOW_PLACED = Object.keys(
  PLACED,
) as readonly ScriptWindowPlace[];

/** The id of the word that sets one of them: "window_my_column". */
export const scriptWindowPlaces = (what: ScriptWindowPlace): string =>
  `window_my_${what}`;

/** What a word sets of a placed thing, by the word's id, if it sets any. */
const placeOf = (word: string): ScriptWindowPlace | undefined =>
  SCRIPT_WINDOW_PLACED.find((what) => scriptWindowPlaces(what) === word);

/** A placed thing's part as a property: "window.column". */
export const scriptWindowPlacedProperty = (what: ScriptWindowPlace) =>
  `window.${what}`;

/** A fact's key as a property: "window.title". */
export const scriptWindowProperty = (fact: ScriptWindowFact) =>
  `window.${fact}`;

/**
 * The rules a game starts for what happens to its window, by what
 * happened: `turn.fire(SCRIPT_WINDOW_EVENTS.resize)`.
 */
export const SCRIPT_WINDOW_EVENTS = {
  open: "window_opens",
  close: "window_closes",
  minimize: "window_minimizes",
  maximize: "window_maximizes",
  resize: "window_resizes",
} as const;

/** The step that shows the window. */
export const SCRIPT_WINDOW_SHOW = "window_show";

/** The id of the word that sets one, in the window's script or another's. */
export const scriptWindowSets = (
  setting: ScriptWindowSetting,
  own: boolean,
): string => (own ? `window_my_${setting}` : `window_${setting}`);

/** The setting a word sets, by the word's id, if it sets one. */
function settingOf(word: string): ScriptWindowSetting | undefined {
  const named = word.replace(/^window_(?:my_)?/, "");
  return word.startsWith("window_") &&
    SCRIPT_WINDOW_SETTINGS.includes(named as ScriptWindowSetting) &&
    !isWindowLayoutWord(word)
    ? (named as ScriptWindowSetting)
    : undefined;
}

const pattern = (slot: Slot) => `{${slot}}`;

/**
 * The window's words, for the script that is the window's and for others,
 * in the order a line is tried against them and a word list shows them.
 */
export function scriptWindowWords({
  owner,
  others,
  placed,
}: ScriptWindowDef): WordDef[] {
  const own = { owners: owner };
  const theirs = others ? { owners: others } : {};
  const event = (
    id: string,
    patterns: readonly string[],
    help: string,
  ): WordDef => ({
    id,
    kind: "event",
    patterns,
    example: patterns[0]!,
    help,
    ...own,
  });
  return [
    event(
      SCRIPT_WINDOW_EVENTS.open,
      ["when I open"],
      "When the window comes onto the screen.",
    ),
    event(
      SCRIPT_WINDOW_EVENTS.close,
      ["when I close"],
      "When the window is closed, as the game is left. The window is gone by then.",
    ),
    event(
      SCRIPT_WINDOW_EVENTS.minimize,
      ["when I minimize", "when I am minimized"],
      "When the window is put away, off the screen.",
    ),
    event(
      SCRIPT_WINDOW_EVENTS.maximize,
      ["when I maximize", "when I am maximized"],
      "When the window is made as big as the screen.",
    ),
    event(
      SCRIPT_WINDOW_EVENTS.resize,
      ["when I resize", "when I am resized"],
      "When the window gets wider, narrower, taller or shorter.",
    ),
    ...Object.entries(WINDOW_LAYOUT).map(
      ([id, { said, slot, example, help }]): WordDef => ({
        id,
        kind: "look",
        patterns: [`${said} = ${pattern(slot)}`],
        example: `${said} = ${example}`,
        help,
        ...own,
      }),
    ),
    {
      id: SCRIPT_WINDOW_SHOW,
      kind: "step",
      patterns: ["show", "show me", "show myself"],
      example: "show",
      help: "Show the window. It shows by itself when the game starts.",
      ...own,
    },
    ...SCRIPT_WINDOW_SETTINGS.flatMap((key): WordDef[] => {
      const { slot, example, help } = SETTING[key];
      const limits =
        key === "icon" ? { limits: { text: FILE_NAME } } : undefined;
      return [
        {
          id: scriptWindowSets(key, true),
          kind: "look",
          patterns: [`my ${key} = ${pattern(slot)}`],
          example: `my ${key} = ${example}`,
          help,
          ...limits,
          ...own,
        },
        {
          id: scriptWindowSets(key, false),
          kind: "step",
          patterns: [`{Window} ${key} = ${pattern(slot)}`],
          example: `{Window} ${key} = ${example}`,
          help,
          ...limits,
          ...theirs,
        },
      ];
    }),
    ...(placed
      ? SCRIPT_WINDOW_PLACED.map((key): WordDef => {
          const { slot, example, help } = PLACED[key];
          return {
            id: scriptWindowPlaces(key),
            kind: "look",
            patterns: [`my ${key} = ${pattern(slot)}`],
            example: `my ${key} = ${example}`,
            help,
            owners: placed,
          };
        })
      : []),
  ];
}

/** The window a game's language has: the game has one, and the feature is on. */
export function scriptWindowOf(
  splat: SplatScript,
): ScriptWindowDef | undefined {
  const { window } = splat.vocabulary;
  return window && splat.features.has("window") ? window : undefined;
}

/** Whether a word is one of the window's, which the language does itself. */
export function isScriptWindowWord(splat: SplatScript, id: string): boolean {
  return (
    scriptWindowOf(splat) !== undefined &&
    splat
      .kept(
        "window-words",
        () =>
          new Set(
            scriptWindowWords({ owner: {}, placed: {} }).map((word) => word.id),
          ),
      )
      .has(id)
  );
}

/**
 * A vocabulary with the window's words in it, for a game that has a window
 * (its `window` says whose). Any other vocabulary is given back as it came.
 * The words come after the game's own, so a line is tried against the
 * game's first.
 */
export function withScriptWindow<V extends Vocabulary>(vocabulary: V): V {
  const { window } = vocabulary;
  if (!window) return vocabulary;
  return {
    ...vocabulary,
    thingKinds: [
      ...(vocabulary.thingKinds ?? []),
      { id: "window", name: ["the window", "windows"] },
    ],
    entities: [
      ...(vocabulary.entities ?? []),
      {
        id: "Window",
        type: { pointer: "window" },
        ...(window.others ? { owners: window.others } : {}),
      },
    ],
    argKinds: { ...vocabulary.argKinds, ...SLOTS },
    properties: [
      ...(vocabulary.properties ?? []),
      // Anyone can name these, and only the window has them.
      ...SCRIPT_WINDOW_FACTS.map((fact) => ({
        key: scriptWindowProperty(fact),
        words: [fact],
        setByStep: true as const,
      })),
      // Anyone can name these too, and only a placed thing has them.
      ...(window.placed ? SCRIPT_WINDOW_PLACED : []).map((what) => ({
        key: scriptWindowPlacedProperty(what),
        words: [what],
        setByStep: true as const,
      })),
    ],
    words: [...(vocabulary.words ?? []), ...scriptWindowWords(window)],
    // "when I resize" mustn't cut off a rule that is waiting.
    everyRule: [...(vocabulary.everyRule ?? []), { traits: window.owner }],
  };
}

/** Every color CSS has a name for. */
const COLOR_NAMES = new Set(
  `aliceblue antiquewhite aqua aquamarine azure beige bisque black
  blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate
  coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod
  darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange
  darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray
  darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey
  dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold
  goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory
  khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral
  lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink
  lightsalmon lightseagreen lightskyblue lightslategray lightslategrey
  lightsteelblue lightyellow lime limegreen linen magenta maroon
  mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen
  mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue
  mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange
  orangered orchid palegoldenrod palegreen paleturquoise palevioletred
  papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red
  rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna
  silver skyblue slateblue slategray slategrey snow springgreen steelblue tan
  teal thistle tomato turquoise violet wheat white whitesmoke yellow
  yellowgreen`.split(/\s+/),
);

/** "#F00", "#FF0000", and either with how see-through it is after it. */
const COLOR_CODE = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/;

/**
 * The color some words name, as CSS writes it: "lightblue", "#ff0000".
 * Capitals don't count, and a name can have its spaces: "light blue".
 * Undefined when they name none.
 */
export function scriptWindowColor(words: string): string | undefined {
  const written = words.trim().toLowerCase();
  if (COLOR_CODE.test(written)) return written;
  const name = written.replace(/[\s-]+/g, "");
  return COLOR_NAMES.has(name) ? name : undefined;
}

/** What some words say a window is, or undefined when it can't be that. */
export const scriptWindowState = (
  words: string,
): ScriptWindowState | undefined =>
  SCRIPT_WINDOW_STATES.find((one) => one === words.trim().toLowerCase());

/** Where some words say the viewer is. */
const perspectiveIn = (words: string): ScriptWindowPerspective | undefined =>
  SCRIPT_WINDOW_PERSPECTIVES.find(
    (one) => one === words.trim().toLowerCase().replace(/\s+/g, "-"),
  );

/** Which way some words say a thing faces. */
export const scriptWindowDirection = (
  words: string,
): ScriptWindowDirection | undefined =>
  SCRIPT_WINDOW_DIRECTIONS.find((one) => one === words.trim().toLowerCase());

/** A picture's name as a game is given it, or undefined when it can be none. */
export function scriptWindowPicture(words: string): string | undefined {
  const name = words.trim();
  const letters = Array.from(name).length;
  return letters >= PICTURE_NAME.min &&
    letters <= PICTURE_NAME.max &&
    !/\p{Cc}/u.test(name)
    ? name
    : undefined;
}

/** Whether a file can be a window's icon, going by its name. */
export const isScriptWindowIcon = (name: string) => /\.png$/i.test(name.trim());

/** A title as a window keeps it: on one line, and not too long. */
export const scriptWindowTitle = (words: string): string =>
  Array.from(
    words
      .replace(/\p{Cc}/gu, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
    .slice(0, SCRIPT_WINDOW_TITLE_LETTERS)
    .join("");

const orList = (words: readonly string[]) =>
  words
    .map((one) => `"${one}"`)
    .join(", ")
    .replace(/, ([^,]*)$/, " or $1");

/** What a message is told of each list of choices. */
const STATES_SAID = orList(SCRIPT_WINDOW_STATES);
const PERSPECTIVES_SAID = orList(SCRIPT_WINDOW_PERSPECTIVES);
const DIRECTIONS_SAID = orList(SCRIPT_WINDOW_DIRECTIONS);

/** With something to fill in, "(@color)", words are known when they run. */
const isFilledIn = (words: string) =>
  /[@{]/.test(words) || words.includes(SCRIPT_RESULT_MARK);

/**
 * What is wrong with the words one of the window's settings is given, when
 * they are written out and so can be checked before anything runs.
 */
export function windowWordProblem(
  splat: SplatScript,
  { word, args }: Pick<PhraseHookMatch, "word" | "args">,
): PhraseHookProblem | undefined {
  if (!isScriptWindowWord(splat, word.id)) return undefined;
  const { text } = args;
  // A game knows every picture before it starts, wherever the line is.
  if (word.id === scriptWindowPlaces("picture")) {
    const written = windowWritten({ args }, "text");
    if (typeof written !== "string")
      return {
        code: "window.written-out",
        data: { said: "my picture", example: PLACED.picture.example },
      };
    return scriptWindowPicture(written) === undefined && written.trim()
      ? { code: "window.no-picture", data: { written: written.trim() } }
      : undefined;
  }
  if (typeof text !== "string" || isFilledIn(text)) return undefined;
  if (word.id === scriptWindowPlaces("direction"))
    return scriptWindowDirection(text)
      ? undefined
      : {
          code: "window.no-direction",
          data: { written: text, directions: DIRECTIONS_SAID },
        };
  if (word.id === "window_perspective")
    return perspectiveIn(text)
      ? undefined
      : {
          code: "window.no-perspective",
          data: { written: text, perspectives: PERSPECTIVES_SAID },
        };
  switch (settingOf(word.id)) {
    case "background":
      return scriptWindowColor(text)
        ? undefined
        : { code: "window.no-color", data: { written: text } };
    case "state":
      return scriptWindowState(text)
        ? undefined
        : {
            code: "window.no-state",
            data: { written: text, states: STATES_SAID },
          };
    case "icon":
      return isScriptWindowIcon(text) ? undefined : { code: "window.icon-png" };
    default:
      return undefined;
  }
}

const isId = (token: ScriptLine["tokens"][number] | undefined, id: string) =>
  token?.type === "id" && token.value.trim().toLowerCase() === id;

/** Whether a line starts `{Window}` and one of its settings. */
export const namesWindowSetting = ({ tokens }: Pick<ScriptLine, "tokens">) => {
  const second = tokens[1];
  return (
    isId(tokens[0], "window") &&
    second?.type === "word" &&
    SCRIPT_WINDOW_SETTINGS.some((key) => key === second.value)
  );
};

/**
 * Whether a line that starts with `{Window}` sets something of the window's,
 * and so is a step of the script's own and no telling.
 */
export function isWindowSetting(splat: SplatScript, line: ScriptLine): boolean {
  return scriptWindowOf(splat) !== undefined && namesWindowSetting(line);
}

/** A number or words written out on a line, with nothing to fill in. */
export function windowWritten(
  { args }: Pick<ScriptCommand, "args">,
  slot: Slot,
): string | number | undefined {
  const value = args[slot];
  const refs = args.refs as Readonly<Record<string, unknown>> | undefined;
  if (refs?.[slot] !== undefined) return undefined;
  if (typeof value === "number") return value;
  return typeof value === "string" && !isFilledIn(value) ? value : undefined;
}

/**
 * How the top of a window's script says the window is as it opens: its
 * layout, and each setting written out there. A part the script leaves
 * out, or gives something that can't be read before the game starts, is
 * left out here. `parsed` is the script as its owner's (SplatScript.parse).
 */
export function scriptWindowOpening({
  setup,
}: Pick<ParsedScript, "setup">): Partial<
  ScriptWindowLayout & ScriptWindowSettings
> {
  const opening: Partial<
    Record<keyof (ScriptWindowLayout & ScriptWindowSettings), string | number>
  > = {};
  for (const command of setup) {
    const { word } = command;
    if (isWindowLayoutWord(word)) {
      const { slot, sets } = WINDOW_LAYOUT[word];
      const value = windowWritten(command, slot);
      const kept = typeof value === "string" ? perspectiveIn(value) : value;
      if (kept !== undefined) opening[sets] = kept;
      continue;
    }
    const setting = settingOf(word);
    if (setting === undefined) continue;
    const value = windowWritten(command, SETTING[setting].slot);
    if (value === undefined) continue;
    if (typeof value === "number") {
      opening[setting] = value;
      continue;
    }
    const kept = {
      title: scriptWindowTitle(value),
      icon: isScriptWindowIcon(value) ? value.trim() : undefined,
      background: scriptWindowColor(value),
      state: scriptWindowState(value),
    }[setting as "title" | "icon" | "background" | "state"];
    if (kept !== undefined) opening[setting] = kept;
  }
  return opening as Partial<ScriptWindowLayout & ScriptWindowSettings>;
}

/**
 * What the top of a placed thing's script says of it, written out: its
 * picture, its cell and the way it faces. A part the script leaves out, or
 * gives something that can't be read before the game starts, is left out
 * here. `parsed` is the script as its owner's (SplatScript.parse).
 */
export function scriptWindowPlaced({
  setup,
}: Pick<ParsedScript, "setup">): Partial<ScriptWindowPlaced> {
  const said: Partial<Record<ScriptWindowPlace, string | number>> = {};
  for (const command of setup) {
    const what = placeOf(command.word);
    if (what === undefined) continue;
    const value = windowWritten(command, PLACED[what].slot);
    const kept =
      typeof value !== "string"
        ? value
        : what === "picture"
          ? scriptWindowPicture(value)
          : scriptWindowDirection(value);
    if (kept !== undefined) said[what] = kept;
  }
  return said as Partial<ScriptWindowPlaced>;
}

/** The picture a line names, if it is one that sets a thing's picture. */
export function windowPictureNamed(
  command: Pick<ScriptCommand, "word" | "args">,
): string | undefined {
  if (command.word !== scriptWindowPlaces("picture")) return undefined;
  const written = windowWritten(command, "text");
  return typeof written === "string" ? scriptWindowPicture(written) : undefined;
}
