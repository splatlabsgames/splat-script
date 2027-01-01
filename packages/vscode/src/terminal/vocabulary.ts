// Copied from the splat command by `pnpm words`. Don't change it here.
/**
 * What scripts can say in a terminal, besides the language's own words.
 * Where Splat Labs has a word for it, it is the same one here, so a script
 * can move between them.
 */
import {
  type CheckHookLine,
  type CheckHooks,
  defineVocabulary,
  isWordToken,
  type LineHooks,
  type LineReading,
  type PhraseToken,
  type ScriptCall,
  scriptIdKey,
  type ScriptLine,
  type ScriptOwner,
  scriptWordFits,
  scriptWordOf,
  vocabularyData,
  wordAt,
  type WordDef,
} from "@splatlabsgames/splat-script";

import { ALL_COLORS, COLOR_HOOKS } from "./colors";

/** Whose a script can be. The window's is only in a game that has one. */
export type Kind = "script" | "game" | "hero" | "level" | "thing" | "window";

export const ownerOf = (kind: Kind): ScriptOwner => ({ traits: { kind } });
/** A library's functions may be used by any script, so it can say it all. */
export const ANYONE: ScriptOwner = { traits: {} };

const only = (...kind: Kind[]): Pick<WordDef, "owners"> => ({
  owners: { kind },
});
/** All of a game folder's scripts. */
const IN_GAME = only("game", "hero", "level", "thing");
const FIGHTERS = only("hero", "thing");

/** The most letters in a line, a question and an answer. */
const LINE = { min: 1, max: 1000 };
export const ANSWER_LETTERS = 1000;

/** The rule a script by itself and a thing start with, and a window too. */
const whenStart = (...kind: Kind[]): WordDef => ({
  id: "when_start",
  kind: "event",
  patterns: ["when I start"],
  example: "when I start",
  help: "As the script starts.",
  ...only("script", "thing", ...kind),
});

const STARTS: readonly WordDef[] = [
  {
    id: "game_starts",
    kind: "event",
    patterns: ["when the game starts", "when the game begins"],
    example: "when the game starts",
    help: "Once, before anything else.",
    ...only("game"),
  },
  {
    id: "hero_join",
    kind: "event",
    patterns: ["when I join", "when I join the game"],
    example: "when I join",
    help: "When the hero comes into the game, before the first level.",
    ...only("hero"),
  },
  {
    id: "level_starts",
    kind: "event",
    patterns: ["when the level starts", "when the level begins"],
    example: "when the level starts",
    help: "The first time the hero comes to the level.",
    ...only("level"),
  },
  {
    id: "hero_enters",
    kind: "event",
    patterns: ["when any {Heroes} enters"],
    example: "when any {Heroes} enters",
    help: "Each time the hero comes to a level.",
    ...only("game", "level"),
  },
];

const HAPPENS: readonly WordDef[] = [
  {
    id: "talked_to",
    kind: "event",
    patterns: ["when the {Hero} talks to me"],
    example: "when the {Hero} talks to me",
    help: "When the player picks “Talk to” in the menu.",
    ...only("thing"),
  },
  {
    id: "looked_at",
    kind: "event",
    patterns: ["when the {Hero} looks at me"],
    example: "when the {Hero} looks at me",
    help: "When the player picks “Look at” in the menu.",
    ...only("thing"),
  },
  {
    id: "hurt",
    kind: "event",
    patterns: ["when I get hurt", "when I am hurt", "when I get hit"],
    example: "when I get hurt",
    help: "Each time an attack takes some of my health.",
    ...FIGHTERS,
  },
  {
    id: "beaten",
    kind: "event",
    patterns: ["when I am beaten", "when I get beaten"],
    example: "when I am beaten",
    help: "When my health is gone. It is the last rule of mine to run.",
    ...FIGHTERS,
  },
  {
    id: "thing_beaten",
    kind: "event",
    patterns: ["when {id} is beaten", "when {id} gets beaten"],
    example: "when the {boss} is beaten",
    help: "When the health of the one with this ID is gone.",
    ...IN_GAME,
  },
];

const TALKS: readonly WordDef[] = [
  {
    id: "say",
    kind: "step",
    patterns: ["say {text}", "say {text}, {value}"],
    example: 'say "Hello!"',
    help: `Write words in the terminal. A color can go after them, like say “Hello!”, “green”: ${ALL_COLORS}.`,
    limits: { text: LINE },
  },
  {
    id: "cry",
    kind: "step",
    patterns: ["cry {text}", "cry {text}, {value}"],
    example: 'cry "It broke"',
    help: "Write words where a terminal keeps what went wrong (stderr), apart from what say writes. A color can go after them, as with say.",
    limits: { text: LINE },
  },
  {
    id: "clear_screen",
    kind: "step",
    patterns: ["terminal clear", "clear the screen"],
    example: "terminal clear",
    help: "Take away all that was written, and put the cursor at the top left.",
  },
  {
    id: "cursor_column",
    kind: "step",
    patterns: ["terminal cursor column = {value}"],
    example: "terminal cursor column = 5",
    help: "Move the cursor to this column of the row it is in. Column 1 is the left edge.",
  },
  {
    id: "cursor_row",
    kind: "step",
    patterns: ["terminal cursor row = {value}"],
    example: "terminal cursor row = 5",
    help: "Move the cursor to this row, in the column it is in. Row 1 is the top.",
  },
  {
    id: "ask_answer",
    sets: true,
    variableType: "answer",
    kind: "remember",
    patterns: ["{variable} = the answer to {text} with {answers}"],
    example: '@answer = the answer to "Would you like some?" with yes, no',
    help: "Ask the player to pick an answer, and wait for it. The answers are yes and no, words in quotes, or a list.",
    limits: { text: LINE },
  },
  {
    id: "ask_typed",
    sets: true,
    variableType: "mixed",
    kind: "remember",
    patterns: [
      "{variable} = the typed answer to {text}",
      "{variable} = the typed answer to {text} with {count}",
      "{variable} = the typed answer to {text} with {count}, {value}",
      "{variable} = the typed answer to {text} with @letters = {count}",
      "{variable} = the typed answer to {text} with @default = {value}",
      "{variable} = the typed answer to {text} with @letters = {count}, @default = {value}",
      "{variable} = the typed answer to {text} with @default = {value}, @letters = {count}",
    ],
    example: '@name = the typed answer to "What\'s your name?"',
    help:
      "Ask the player something, and wait for what they type. “with @letters = 30” is the most letters to keep, and “@default = " +
      '"Hero"” is the answer when they type nothing.',
    limits: { text: LINE, count: { min: 1, max: ANSWER_LETTERS } },
  },
];

const SETTINGS: readonly WordDef[] = [
  {
    id: "my_variable",
    kind: "look",
    patterns: ["my {variable} = {value}"],
    example: "my @visits = 0",
    help: "A @variable of my own.",
    sets: true,
    own: true,
    variableType: "value",
  },
  {
    // ("my" after a line's first word is dropped before it is read.)
    id: "secret_my_variable",
    kind: "look",
    patterns: ["secret {variable} = {value}"],
    example: 'secret my @plan = "run"',
    help: "A @variable of my own that no other script can see.",
    sets: true,
    own: true,
    secret: true,
    variableType: "value",
  },
  {
    id: "my_name",
    kind: "look",
    patterns: ["my name = {text}"],
    example: 'my name = "Old Tom"',
    help: "What the menu calls me. Until I set it, it's my file's name.",
    ...only("hero", "level", "thing"),
  },
  {
    id: "my_color",
    kind: "look",
    patterns: ["my color = {value}"],
    example: 'my color = "blue"',
    help: `The color of what I say, and of my name in the menu: ${ALL_COLORS}.`,
    ...only("level", "thing"),
  },
  {
    id: "my_health",
    kind: "look",
    patterns: ["my health = {health}"],
    example: "my health = 5",
    help: "How much health I have. A thing that has some can be attacked.",
    ...FIGHTERS,
  },
  {
    id: "my_attack_damage",
    kind: "look",
    patterns: ["my attack damage = {damage}"],
    example: "my attack damage = 2",
    help: "How much health my attack takes. It is 1 until I set it.",
    ...FIGHTERS,
  },
  {
    // Read before the game starts, from the top of the script (reading.ts):
    // as a step it does nothing.
    id: "my_family",
    kind: "look",
    patterns: ["my family = {id}"],
    example: "my family = {goblins}",
    help: "The family I am in: a script in the families folder, whose rules and functions are mine too.",
    ...only("thing"),
  },
  {
    id: "leads_to",
    kind: "look",
    patterns: ["I lead to {id}"],
    example: "I lead to the {forest}",
    help: "A way out of this level, for the menu.",
    ...only("level"),
  },
];

const DOES: readonly WordDef[] = [
  {
    id: "play",
    kind: "step",
    patterns: ["play {id}"],
    example: "play the {forest}",
    help: "Go to a level. The one the hero leaves stays as it is.",
    things: { kinds: ["level"], what: "levels can be played" },
    ...IN_GAME,
  },
  {
    id: "hide_me",
    kind: "step",
    patterns: ["hide me", "hide myself"],
    example: "hide me",
    help: "Take me out of the menu, until I am brought back.",
    ...only("thing"),
  },
  {
    id: "bring_me_back",
    kind: "step",
    patterns: ["bring me back", "bring back me"],
    example: "bring me back",
    help: "Put me back in the menu.",
    ...only("thing"),
  },
  {
    id: "hide_thing",
    things: { kinds: ["thing"], what: "things in a level can be hidden" },
    kind: "step",
    patterns: ["hide {id}"],
    example: "hide the {barrel}",
    help: "Take the thing with this ID out of the menu, until it is brought back.",
    ...IN_GAME,
  },
  {
    id: "bring_back",
    things: { kinds: ["thing"], what: "things in a level can be brought back" },
    kind: "step",
    patterns: ["bring back {id}"],
    example: "bring back the {barrel}",
    help: "Put a hidden thing back in the menu.",
    ...IN_GAME,
  },
  {
    id: "lock_thing",
    things: { kinds: ["level"], what: "levels lock" },
    kind: "step",
    patterns: ["lock {id}"],
    example: "lock the {cellar}",
    help: "Lock the level with this ID: no menu has the way to it. “play” still goes there.",
    ...IN_GAME,
  },
  {
    id: "unlock_thing",
    things: { kinds: ["level"], what: "levels unlock" },
    kind: "step",
    patterns: ["unlock {id}"],
    example: "unlock the {cellar}",
    help: "Take the lock off the level with this ID, so the ways to it are in the menu.",
    ...IN_GAME,
  },
  {
    id: "attack",
    kind: "step",
    patterns: ["attack the {Hero}", "attack"],
    example: "attack the {Hero}",
    help: "Take some of the hero's health: my attack damage.",
    ...only("thing"),
  },
  {
    id: "give_coins",
    kind: "step",
    patterns: [
      "{Game} give {coins} coins to the {Hero}",
      "{Game} give {coins} coin to the {Hero}",
    ],
    example: "{Game} give 5 coins to the {Hero}",
    help: "Give the hero coins.",
    ...IN_GAME,
  },
  {
    id: "take_coins",
    kind: "step",
    patterns: [
      "{Game} take {coins} coins from the {Hero}",
      "{Game} take {coins} coin from the {Hero}",
    ],
    example: "{Game} take 5 coins from the {Hero}",
    help: "Take coins from the hero, or all there are when there are fewer.",
    ...IN_GAME,
  },
  {
    id: "give_item",
    kind: "step",
    patterns: [
      "{Game} give {text} to the {Hero}",
      "{Game} give a {text} to the {Hero}",
      "{Game} give an {text} to the {Hero}",
    ],
    example: '{Game} give a "Map" to the {Hero}',
    help: "Put something in the hero's bag. Any name will do.",
    ...IN_GAME,
  },
  {
    id: "take_item",
    kind: "step",
    patterns: [
      "{Game} take {text} from the {Hero}",
      "{Game} take a {text} from the {Hero}",
      "{Game} take an {text} from the {Hero}",
    ],
    example: '{Game} take the "Map" from the {Hero}',
    help: "Take one of something out of the hero's bag, if it is there.",
    ...IN_GAME,
  },
  {
    // Read by `readBagCount`.
    id: "set_bag_count",
    sets: true,
    variableType: "number",
    kind: "remember",
    patterns: [],
    example: '@maps = the number of "Map" in the {Hero}\'s bag',
    help: "How many of something the hero has.",
    ...IN_GAME,
  },
  {
    id: "game_won",
    kind: "step",
    patterns: ["{Game} is won", "{Game} is won with {text}"],
    example: '{Game} is won with "You found the crown!"',
    help: "The game is over, and the player won.",
    limits: { text: LINE },
    ...IN_GAME,
  },
  {
    id: "game_lost",
    kind: "step",
    patterns: ["{Game} is lost", "{Game} is lost with {text}"],
    example: '{Game} is lost with "The bridge fell."',
    help: "The game is over, and the player lost.",
    limits: { text: LINE },
    ...IN_GAME,
  },
];

/**
 * The steps that only work on some kinds of thing, with which and why:
 * "lock" is for a level. The check of a game's folder reads this.
 */
export const KINDS_FOR: ReadonlyMap<
  string,
  NonNullable<WordDef["things"]>
> = new Map(DOES.flatMap(({ id, things }) => (things ? [[id, things]] : [])));

const isA = (token: PhraseToken | undefined, id: string) =>
  token?.type === "id" && scriptIdKey(token.value) === scriptIdKey(id);

/** `@maps = the number of "Map" in the {Hero}'s bag`. */
function readBagCount(
  line: ScriptLine,
  reading: LineReading,
): ScriptCall | null | undefined {
  const [into, is, number, of, thing, ...rest] = line.tokens;
  if (
    into?.type !== "variable" ||
    !isWordToken(is, "is") ||
    !isWordToken(number, "number") ||
    !isWordToken(of, "of") ||
    thing?.type !== "text"
  )
    return undefined;
  const { splat, owner } = reading;
  const word = scriptWordOf(splat, "set_bag_count");
  const whose = isWordToken(rest[1], "hero's")
    ? rest.slice(2)
    : isA(rest[1], "Hero") && isWordToken(rest[2], "s")
      ? rest.slice(3)
      : undefined;
  if (
    !isWordToken(rest[0], "in") ||
    whose?.length !== 1 ||
    !isWordToken(whose[0], "bag") ||
    !scriptWordFits(splat, word, owner)
  ) {
    const { example } = word;
    reading.error(
      line,
      reading.say("terminal/bag-count", { example }),
      example,
    );
    return null;
  }
  return {
    word: word.id,
    args: { variable: into.value, text: thing.value },
    line: line.number,
  };
}

const LINE_HOOKS: LineHooks = {
  read: readBagCount,
  // Anything else said to {Game} tells the game's script to do it.
  ownStep: ({ tokens }) =>
    isA(tokens[0], "Game") &&
    ["give", "take", "is"].some((word) => isWordToken(tokens[1], word)),
};

/** What `the {Hero} has …` asks: coins, or something by its name. */
export type HasCheck = { count: number; item?: string };

/** `the {Hero} has at least 3 coins`, `the {Hero} doesn't have "Map"`. */
function readHas({ tokens, owner }: CheckHookLine) {
  const verb = [1, 2, 3].map((at) => wordAt(tokens, at) ?? "").join(" ");
  const said = [
    { start: "has not ", length: 2, flip: true },
    { start: "has ", length: 1, flip: false },
    { start: "does not have", length: 3, flip: true },
    { start: "doesn't have ", length: 2, flip: true },
  ].find(({ start }) => verb.startsWith(start));
  if (wordAt(tokens, 0) !== "hero" || !said) return undefined;
  const wrong = { error: { code: "terminal/has" } };
  if (owner.traits.kind === "script") return wrong;
  const rest = tokens.slice(1 + said.length);
  const [at, least, number] = rest;
  const counted = isWordToken(at, "at") && isWordToken(least, "least");
  if (counted && number?.type !== "number") return wrong;
  const count = counted && number?.type === "number" ? number.value : 1;
  const [thing, ...more] = counted ? rest.slice(3) : rest;
  if (more.length) return wrong;
  if (thing?.type === "text")
    return {
      atom: { kind: "has", count, item: thing.value },
      flip: said.flip,
    };
  return counted && (isWordToken(thing, "coins") || isWordToken(thing, "coin"))
    ? { atom: { kind: "has", count }, flip: said.flip }
    : wrong;
}

const CHECK_HOOKS: CheckHooks = { check: readHas };

/**
 * The terminal's words. With `windowed`, one more script is the window's: the
 * window's own words are the language's, which adds them for a game that
 * says whose they are and has the "window" feature on (reading.ts).
 */
const vocabulary = (windowed: boolean) =>
  defineVocabulary({
    name: "terminal",
    ownerTraits: [
      {
        key: "kind",
        values: {
          script: { name: "scripts run by themselves", one: "a script" },
          game: { name: "the game script", one: "the game script" },
          hero: {
            name: "the hero script",
            one: "the hero script",
            thing: "thing",
          },
          level: {
            name: "level scripts",
            one: "a level script",
            thing: "level",
          },
          thing: {
            name: "things in a level",
            one: "a thing in a level",
            thing: "thing",
          },
          ...(windowed
            ? {
                window: {
                  name: "the window script",
                  one: "the window script",
                },
              }
            : {}),
        },
      },
    ],
    thingKinds: [
      { id: "level", name: ["a level", "levels"], listed: true },
      { id: "game", name: ["the game", "games"] },
    ],
    entities: [
      {
        id: "Hero",
        word: "hero",
        plainWord: "hero",
        they: true,
        one: true,
        type: { pointer: "thing" },
      },
      { id: "Heroes", also: ["Heros"], group: true, type: { list: "thing" } },
      { id: "Game", type: { pointer: "game" } },
      { id: "Levels", group: true, type: { list: "level" } },
    ],
    argKinds: {
      coins: {
        type: "number",
        unit: ["coin", "coins"],
        limits: { min: 0, max: 999_999 },
        whole: true,
        needs: "how many coins",
        example: "5 coins",
      },
      health: {
        type: "number",
        limits: { min: 0, max: 999_999 },
        needs: "how much health",
      },
      damage: {
        type: "number",
        limits: { min: 0, max: 999_999 },
        needs: "how much health it takes",
      },
    },
    properties: [
      { key: "health", words: ["health"], setByStep: true },
      { key: "coins", words: ["coins"] },
      { key: "level", words: ["level"], of: { entity: "Game" } },
      // Where the terminal writes next. They are set by the steps above.
      {
        key: "cursor.column",
        words: ["cursor", "column"],
        of: { lead: "terminal" },
      },
      { key: "cursor.row", words: ["cursor", "row"], of: { lead: "terminal" } },
    ],
    checks: [
      {
        id: "has",
        example: "if the {Hero} has at least 3 coins",
        help: "Whether the hero has this many coins, or something in the bag.",
        ...IN_GAME,
      },
      {
        id: "locked",
        example: "if the {cellar} is locked",
        help: "Whether the level with this ID is locked.",
        patterns: ["{id} is locked"],
        opposite: ["{id} is unlocked"],
        ...IN_GAME,
      },
      {
        id: "hidden",
        example: "if the {barrel} is hidden",
        help: "Whether the thing with this ID is hidden. A thing can ask “if I am hidden”.",
        patterns: ["{id} is hidden", "I am hidden"],
        ...IN_GAME,
      },
    ],
    checkThingWords: ["locked", "unlocked", "hidden"],
    words: [
      windowed ? whenStart("window") : whenStart(),
      ...STARTS,
      ...HAPPENS,
      ...TALKS,
      ...SETTINGS,
      ...DOES,
    ],
    // Its script is the window's, and any of the game's can name {Window}.
    ...(windowed
      ? {
          window: {
            owner: { kind: ["window"] },
            others: { kind: ["game", "hero", "level", "thing"] },
          },
        }
      : {}),
    everyRule: [{ traits: { kind: ["game", "hero", "level"] } }],
    // Only a thing in a level can be in a family.
    familyRules: {
      notFor: [
        {
          traits: {
            kind: [
              "script",
              "game",
              "hero",
              "level",
              ...(windowed ? (["window"] as const) : []),
            ],
          },
        },
      ],
    },
    examples: {
      check: "the {Hero} has at least 3 coins",
      group: "{Levels}",
      rule: "when I start",
      step: 'say "Hello!"',
    },
    colors: {
      checks: ["has", "beaten", "locked", "unlocked", "hidden"],
      checkFunctions: ["number of"],
      valueOptions: ["in", "bag"],
    },
    messages: {
      "terminal/no-color": '"${written}" isn\'t a color here. Use ${colors}.',
      "terminal/color-quotes": 'A color goes in quotes, like "${color}".',
      "terminal/bag-count":
        "Count what is in the hero's bag like this: ${example}",
      "terminal/has":
        'Ask what the hero has like this: the {Hero} has at least 3 coins, or the {Hero} has "Map".',
    },
    hooks: { lines: LINE_HOOKS, checks: CHECK_HOOKS, phrases: COLOR_HOOKS },
  });

/** What a script can say in a terminal. */
export const TERMINAL = vocabulary(false);
/** And in a game with a window.splatscript, where the window is one more. */
export const WINDOWED = vocabulary(true);

/**
 * All of the words, as JSON, for a tool that reads scripts. What it needs a
 * hook for it can't check: a hook is code.
 */
export const WORDS_AS_DATA = JSON.stringify(vocabularyData(WINDOWED));
