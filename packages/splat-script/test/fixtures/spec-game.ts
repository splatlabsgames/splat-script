/**
 * The tiny game the language specification's examples are written for
 * (spec/README.md says what is in it): people in a village who can say,
 * walk and ask, and a village with a script of its own. It has just enough
 * words to show each rule of the language, so no rule quietly leans on
 * Splat Labs.
 */
import {
  defineVocabulary,
  scriptIdKey,
  SCRIPT_CORE_WORDS,
  type ScriptIdEntry,
  type ScriptIds,
  type ScriptOwner,
  type ScriptScopes,
} from "../../src/index";

/**
 * Whose script an example is: a person's, the village's own, or the
 * window's (with the "window" feature on).
 */
export const SPEC_OWNERS = {
  person: { traits: { who: "person" } },
  village: { traits: { who: "village" } },
  window: { traits: { who: "window" } },
} satisfies Record<string, ScriptOwner>;

export type SpecOwner = keyof typeof SPEC_OWNERS;

const PEOPLE = { who: ["person"] };

export const SPEC_GAME = defineVocabulary({
  name: "village",
  entities: [
    {
      id: "Hero",
      word: "hero",
      plainWord: "hero",
      they: true,
      one: true,
      type: { pointer: "person" },
    },
    { id: "this one", each: true, type: { pointer: "person" } },
  ],
  ownerTraits: [
    {
      key: "who",
      values: {
        person: { name: "people", one: "a person", thing: "person" },
        village: { name: "the village", one: "the village" },
        window: { name: "the window", one: "the window" },
      },
    },
  ],
  thingKinds: [
    {
      id: "person",
      name: ["a person", "people"],
      parent: "thing",
      listed: true,
    },
    { id: "door", name: ["a door", "doors"], parent: "thing", listed: true },
  ],
  argKinds: {
    steps: {
      type: "number",
      units: ["step", "steps"],
      unit: ["step", "steps"],
      limits: { min: 0, max: 50 },
      needs: "how many steps",
      whole: true,
      example: "3 steps",
    },
  },
  properties: [
    { key: "health", words: ["health"], check: { percent: true } },
    { key: "distance", words: ["distance"], to: ["to", "from"] },
  ],
  checkThingWords: ["near", "open", "shut"],
  checkUnits: ["percent", "%", "step", "steps"],
  checks: [
    {
      id: "near",
      example: "if the {Hero} is near",
      help: "Whether the hero is close to me.",
      patterns: ["the {Hero} is near", "{id} is near"],
    },
    {
      id: "open",
      example: "if the {Mill door} is open",
      help: "Whether a door is open.",
      patterns: ["{id} is open"],
      opposite: ["{id} is shut"],
    },
  ],
  words: [
    {
      id: "when_start",
      kind: "event",
      patterns: ["when I start"],
      example: "when I start",
      help: "When my script starts.",
      owners: PEOPLE,
    },
    {
      id: "when_game_starts",
      kind: "event",
      patterns: ["when the game starts"],
      example: "when the game starts",
      help: "When the game starts.",
      owners: { who: ["village"] },
    },
    {
      id: "when_talks",
      kind: "event",
      patterns: ["when the {Hero} talks to me"],
      example: "when the {Hero} talks to me",
      help: "When the hero talks to me.",
      owners: PEOPLE,
    },
    {
      // One ID can be several people's, who share its script: the village
      // says which of them was visited.
      id: "when_visited",
      kind: "event",
      patterns: ["when someone visits me"],
      example: "when someone visits me",
      help: "When a person visits me, or one of us who share my ID.",
      owners: PEOPLE,
      target: true,
    },
    {
      id: "visit",
      kind: "step",
      patterns: ["visit {id}"],
      example: "visit the {Baker}",
      help: "Visit the nearest person with that ID.",
      owners: PEOPLE,
      things: { kinds: ["person"], what: "people are visited" },
    },
    {
      id: "say",
      kind: "step",
      patterns: ["say {text}"],
      example: 'say "Hello"',
      help: "Show words in a speech bubble.",
      owners: PEOPLE,
      beat: true,
    },
    {
      id: "walk",
      kind: "step",
      patterns: ["walk {choice} {steps}", "walk {steps}"],
      example: "walk left 3 steps",
      help: "Walk a few steps.",
      owners: PEOPLE,
      choices: ["left", "right"],
      timed: true,
      andGo: true,
      beat: true,
    },
    {
      id: "wave",
      kind: "step",
      patterns: ["wave"],
      example: "wave",
      help: "Wave.",
      owners: PEOPLE,
    },
    {
      id: "follow",
      kind: "mode",
      patterns: ["follow the {Hero}"],
      example: "follow the {Hero}",
      help: "Keep walking after the hero.",
      owners: PEOPLE,
    },
    {
      id: "open_door",
      kind: "step",
      patterns: ["open {id}"],
      example: "open the {Mill door}",
      help: "Open a door.",
      things: { kinds: ["door"], what: "doors open" },
    },
    {
      id: "ask",
      kind: "step",
      patterns: ["ask {text} with {answers}"],
      example: 'ask "Ready?" with yes, no',
      help: "Ask the hero to pick an answer.",
      owners: PEOPLE,
    },
    {
      id: "my_color",
      kind: "look",
      patterns: ["my color = {choice}"],
      example: "my color = red",
      help: "What color I am.",
      owners: PEOPLE,
      choices: ["red", "green", "blue"],
    },
    {
      id: "my_opacity",
      kind: "look",
      patterns: ["my opacity = {percent}"],
      example: "my opacity = 50%",
      help: "How solid I look.",
      owners: PEOPLE,
      limits: { percent: { min: 0, max: 100 } },
      glides: true,
    },
    // A @variable of the script's own, and one that starts the game with a
    // value: a game that wants these lists them, spelled like this.
    {
      id: "own_variable",
      kind: "look",
      patterns: ["my {variable} = {value}"],
      example: "my @visits = 0",
      help: "A @variable of my own.",
      sets: true,
      own: true,
      variableType: "value",
    },
    // "my" after a line's first word is dropped, so the pattern has none.
    {
      id: "secret_variable",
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
      id: "starting_variable",
      kind: "look",
      patterns: ["{variable} = {value}"],
      example: "@coins = 10",
      help: "What a shared @variable holds when the game starts.",
      sets: true,
      declares: true,
      variableType: "value",
    },
    // Only the ones that see checks come true all the time can say it.
    { ...SCRIPT_CORE_WORDS.becomes_true },
  ],
  window: {
    owner: { who: ["window"] },
    others: { who: ["person", "village"] },
    placed: { who: ["person"] },
  },
  everyRule: [{ traits: { who: ["village"] } }],
  familyRules: { notFor: [{ traits: { who: ["village"] } }] },
  examples: {
    check: "the {Hero} is near",
    group: "{Guards}",
    rule: "when I start",
    step: "wave",
  },
});

const PERSON: Pick<ScriptIdEntry, "owner" | "type"> = {
  owner: SPEC_OWNERS.person,
  type: { pointer: "person" },
};

const THINGS: readonly ScriptIdEntry[] = [
  {
    id: "Baker",
    where: ["the bakery"],
    ...PERSON,
    words: [
      { name: "bake", params: ["count"] },
      { name: "hide key", params: [], secret: true },
    ],
    variables: [
      { name: "loaves", type: "number" },
      { name: "recipe", secret: true, type: "words" },
    ],
  },
  { id: "Miller", where: ["the mill"], ...PERSON, words: [], variables: [] },
  // Two people with one ID and one script, on purpose.
  {
    id: "Twins",
    where: ["the bakery and the mill"],
    ...PERSON,
    words: [],
  },
  { id: "Mill door", where: ["the mill"], type: { pointer: "door" } },
  {
    id: "Guards",
    where: ["the gate"],
    family: true,
    owner: SPEC_OWNERS.person,
    type: { list: "person" },
    words: [],
  },
];

/** What the examples' game has in it, by ID. */
export const SPEC_IDS: ScriptIds = new Map(
  THINGS.map((thing) => [scriptIdKey(thing.id), thing]),
);

/** The scripts an example shares with, when it says it has a family. */
export const SPEC_FAMILY: ScriptScopes["family"] = {
  name: "Guards",
  words: [],
  rules: new Set(["when_start\n{}"]),
  variables: [{ name: "alert", type: "yes_no" }],
};
