/**
 * A small game that isn't Splat Labs, for testing that Splat Script reads
 * any game's vocabulary: robots that roll around a warehouse floor. It
 * shares no word with the Splat Labs games on purpose.
 */
import {
  defineVocabulary,
  eachScriptStatement,
  SCRIPT_CORE_WORDS,
  scriptCatalogEntry,
  scriptSaid,
  wordAt,
  type CheckHooks,
  type PhraseHooks,
  type ReviewHook,
  type ScriptOwner,
} from "../../src/index";

/** A roller in the depot, and one out in the yard. */
export const DEPOT_ROLLER: ScriptOwner = {
  traits: { model: "roller", site: "depot" },
};
export const YARD_ROLLER: ScriptOwner = {
  traits: { model: "roller", site: "yard" },
};
/** A lifter in the depot that knows two tunes. */
export const DEPOT_LIFTER: ScriptOwner = {
  traits: { model: "lifter", site: "depot" },
  names: { tunes: ["reveille", "lullaby"] },
};
/** A depot lifter bolted to the floor, granted the yard's horn. */
export const FIXED_LIFTER: ScriptOwner = {
  traits: { model: "lifter", site: "depot" },
  tags: ["bolted"],
  grants: ["horn"],
};

/**
 * The robots' own rules, too particular to be data: a depot's ceiling is
 * low, and "roll home" is the old way of writing "roll toward the {Dock}".
 */
const ROBOT_PHRASE_HOOKS: PhraseHooks = {
  matched(match) {
    if (
      match.word.id === "lift" &&
      match.owner.traits.site === "depot" &&
      typeof match.args.metres === "number" &&
      match.args.metres > 2
    )
      return {
        code: "robots/ceiling",
        data: { metres: match.args.metres },
        span: match.spans.metres,
        suggestion: "lift 2 metres",
      };
    if (match.word.id === "roll_home") return { word: "roll_to_dock" };
    return undefined;
  },
  ended(match) {
    if (match.word.id === "beep") match.args.loud = true;
    return undefined;
  },
  unmatched(stage, { line }) {
    return stage === "first" && line.text.startsWith("fly")
      ? { code: "robots/no-flying" }
      : undefined;
  },
};

/**
 * The robots' own checks that words alone can't say: what a robot
 * carries, by the parcel's name, and a slip only the robots can name.
 */
const ROBOT_CHECK_HOOKS: CheckHooks = {
  lead({ tokens }) {
    return wordAt(tokens, 0) === "robot"
      ? { code: "robots/check-say-i" }
      : undefined;
  },
  check({ splat, tokens }) {
    if (wordAt(tokens, 0) !== "i") return undefined;
    const verb = wordAt(tokens, 1);
    if (verb !== "carry" && verb !== "drop") return undefined;
    const named = tokens[2];
    if (named?.type !== "text" || tokens.length !== 3)
      return { error: { code: "robots/check-carry-what" } };
    const parcel = scriptCatalogEntry(splat, "parcel", named.value);
    if (!parcel)
      return {
        error: { code: "robots/check-no-parcel", data: { name: named.value } },
      };
    // "I drop" is the opposite of "I carry".
    return {
      atom: { kind: "carrying", parcel: parcel.id },
      flip: verb === "drop",
    };
  },
};

/**
 * The robots' own check on a script once it's read: a rule that beeps
 * more than twice is a racket. It runs just before Splat Script checks
 * the script's IDs.
 */
const ROBOT_REVIEW_HOOKS: readonly ReviewHook[] = [
  {
    before: "ids",
    check({ splat, rules }) {
      return rules.flatMap((rule) => {
        const beeps: number[] = [];
        eachScriptStatement(rule.body, (statement) => {
          if (statement.type === "command" && statement.word === "beep")
            beeps.push(statement.line);
        });
        return beeps.slice(2).map((line) => ({
          line,
          start: 0,
          end: 0,
          severity: "warning" as const,
          ...scriptSaid(splat, "robots/racket", { beeps: beeps.length }),
        }));
      });
    },
  },
];

export const ROBOT_VOCABULARY = defineVocabulary({
  name: "robots",
  limits: { lines: 40 },
  entities: [
    { id: "Dock", word: "dock", they: true, type: { pointer: "bay" } },
    { id: "Warehouse" },
    {
      id: "Fleet",
      group: true,
      type: { list: "robot" },
      notOne: "robots/fleet-many",
    },
  ],
  properties: [
    {
      key: "battery",
      words: ["battery"],
      setByStep: true,
      check: { example: "under 20", percent: true },
    },
    {
      key: "lamp",
      words: ["lamp"],
      setByStep: true,
      check: { choicesOf: "my_lamp", choicesMessage: "robots/check-lamp" },
    },
    {
      key: "gear",
      words: ["gear"],
      check: {
        choicesOf: "my_gear",
        // A lifter's gear is a number.
        numberFor: [{ traits: { model: ["lifter"] } }],
      },
    },
    // "my aisle is 3" and "my shelf is 2" one after the other is one move.
    { key: "aisle", words: ["aisle"], assignable: true, beat: true },
    { key: "shelf", words: ["shelf"], assignable: true, beat: true },
    { key: "serial", words: ["serial", "number"] },
    {
      key: "reach",
      words: ["reach"],
      owners: [{ traits: { model: ["lifter", "crane"] } }],
      wrongOwner: "robots/reach-lifters",
    },
    { key: "gap", words: ["gap"], to: ["to", "from"], assignable: true },
    { key: "stock", words: ["stock", "list"], of: { entity: "Warehouse" } },
    {
      key: "factory.top speed",
      words: ["top", "speed"],
      of: { lead: "factory" },
    },
    { key: "factory.speed", words: ["speed"], of: { lead: "factory" } },
  ],
  propertySteps: [{ words: ["recharge", "my"], line: "holds" }],
  triggerValues: [
    { key: "aisle", words: ["aisle"] },
    {
      key: "parcel-size",
      words: ["parcel", "size"],
      choices: ["small", "big"],
    },
  ],
  parts: { own: "robot", whole: "chassis", names: "arms" },
  ownerTraits: [
    {
      key: "model",
      values: {
        roller: { name: "rollers", one: "a roller", thing: "robot" },
        lifter: { name: "lifters", one: "a lifter", thing: "robot" },
        crane: { name: "cranes", among: { site: ["yard"] } },
      },
      other: "this robot",
    },
    {
      key: "site",
      values: { depot: { name: "Depot" }, yard: { name: "Yard" } },
      granted: true,
      message: "robots/wrong-site",
    },
  ],
  argKinds: {
    metres: {
      type: "number",
      units: ["metre", "metres", "m"],
      unit: ["metre", "metres"],
      limits: { min: 0, max: 50 },
      needs: "how many metres",
      step: 0.5,
      example: "3 metres",
    },
    /** How much room is left above the fork: metres too, after "under". */
    headroom: {
      type: "number",
      units: ["metre", "metres", "m"],
      limits: { min: 0, max: 1 },
      needs: "how much headroom",
      where: { line: "lift", after: "under" },
    },
    /** How far an arm swings: "swing 45" is 45 degrees. */
    angle: {
      type: "number",
      units: ["degree", "degrees"],
      limits: { min: -90, max: 90 },
      needs: "an angle",
      bare: true,
      example: "45 degrees",
    },
    credits: {
      type: "number",
      units: ["credit", "credits"],
      unit: ["credit", "credits"],
      limits: { min: 1, max: 500 },
      whole: true,
      price: true,
      needs: "how many credits",
    },
    parcel: {
      type: "catalog",
      entries: [
        { id: "small_box", label: "Small box" },
        { id: "long_tube", label: "Long tube" },
      ],
      needs: "a parcel's name in quotes",
    },
    tune: {
      type: "name",
      names: "tunes",
      also: ["silence"],
      needs: "a tune",
      messages: { unknown: "robots/tune-unknown" },
    },
  },
  thingKinds: [
    { id: "robot", name: ["a robot", "robots"], parent: "thing", listed: true },
    {
      id: "shelf",
      name: ["a shelf", "shelves"],
      parent: "thing",
      listed: true,
    },
    { id: "aisle", name: ["an aisle", "aisles"], parent: "zone" },
    { id: "bay", name: ["a loading bay", "loading bays"], parent: "zone" },
    { id: "zone", name: ["a zone", "zones"] },
  ],
  checks: [
    {
      id: "battery",
      example: "if my battery is under 20",
      help: "Check how full my battery is, in percent.",
    },
    {
      id: "docked",
      example: "if I am docked",
      help: "Whether I am plugged in at the dock.",
      owners: { model: ["roller"] },
      hiddenFrom: [{ tags: ["bolted"] }],
      patterns: ["I am docked", "I am at the {Dock}"],
      opposite: ["I am undocked", "I am rolling free"],
    },
    {
      id: "shelf_is",
      example: "if the {Shelf 3} is full",
      help: "Whether the shelf with this ID has no room left.",
      patterns: ["{id} is full"],
      opposite: ["{id} is empty"],
      gives: { level: "full" },
    },
    {
      id: "dock_busy",
      example: "if the {Dock} is busy",
      help: "Whether another robot is charging.",
      owners: { site: ["depot"] },
      patterns: ["the {Dock} is busy"],
      message: "robots/check-dock-site",
    },
  ],
  checkUnits: ["percent", "%", "metre", "metres"],
  checkThingWords: ["full", "busy", { word: "empty", needs: "now" }],
  words: [
    {
      id: "my_gear",
      kind: "look",
      patterns: ["my gear is {choice}"],
      example: "my gear is low",
      help: "How hard my motor works.",
      choices: ["low", "high", "turbo"],
      choiceOwners: { turbo: { site: ["yard"] } },
    },
    {
      id: "powered_on",
      kind: "event",
      patterns: ["when I power on"],
      example: "when I power on",
      help: "When I am switched on.",
    },
    {
      id: "bumped",
      kind: "event",
      patterns: ["when I bump a shelf"],
      example: "when I bump a shelf",
      help: "When I roll into a shelf.",
      owners: { model: ["roller"] },
    },
    {
      id: "roll_to_dock",
      kind: "mode",
      patterns: ["roll toward the {Dock}"],
      example: "roll toward the {Dock}",
      help: "Keep rolling to the dock.",
      owners: { model: ["roller"] },
      beat: true,
    },
    {
      id: "roll_home",
      kind: "mode",
      patterns: ["roll home"],
      example: "roll home",
      help: "The old way of writing it.",
      owners: { model: ["roller"] },
      retired: true,
    },
    {
      id: "lift",
      kind: "step",
      patterns: [
        "lift {metres}",
        "raise the fork {metres}",
        "lift {metres} under {headroom}",
      ],
      example: "lift 1 metre",
      help: "Raise my fork.",
      owners: { model: ["lifter", "crane"] },
      hiddenFrom: [{ tags: ["bolted"] }],
      limits: { metres: { min: 0, max: 3 } },
      timed: true,
      beat: true,
    },
    {
      id: "swing",
      kind: "step",
      patterns: [
        "swing {angle}",
        "swing my arm {angle}",
        "swing {angle} out {metres}",
      ],
      example: "swing 45 degrees",
      help: "Swing my arm round.",
    },
    {
      id: "duck",
      kind: "step",
      patterns: ["I duck"],
      example: "I duck",
      help: "Fold down flat. Add “and go” to carry on while folding.",
      timed: true,
      andGo: true,
    },
    {
      id: "lock_up",
      kind: "step",
      patterns: ["{Warehouse} lock up"],
      example: "{Warehouse} lock up",
      help: "The warehouse shuts its doors.",
    },
    {
      // Read by the game's own code, as a real game's line hook would.
      id: "barter",
      kind: "step",
      patterns: [],
      example: 'barter "Small box" for 3 credits',
      help: "Swap a parcel for credits.",
    },
    {
      id: "horn",
      kind: "step",
      patterns: ["sound the horn"],
      example: "sound the horn",
      help: "Honk.",
      owners: { site: ["yard"] },
    },
    {
      id: "beep",
      kind: "step",
      patterns: ["beep {count} times", "beep"],
      example: "beep 2 times",
      help: "Beep.",
    },
    {
      id: "fetch",
      kind: "step",
      patterns: ["fetch {parcel}", "fetch a {parcel}"],
      example: 'fetch a "Small box"',
      help: "Bring a parcel.",
    },
    {
      id: "sell",
      kind: "step",
      patterns: ["sell {parcel} for {credits}"],
      example: 'sell "Long tube" for 10 credits',
      help: "Sell a parcel.",
    },
    {
      id: "my_lamp",
      kind: "look",
      patterns: ["my lamp is {choice}"],
      example: "my lamp is green",
      help: "The color of my lamp.",
      choices: ["red", "green", "amber"],
      choiceOwners: { amber: { site: ["yard"] } },
      choiceFromValue: true,
    },
    {
      id: "my_glow",
      kind: "look",
      patterns: ["my glow is {percent}"],
      example: "my glow is 50%",
      help: "How bright I am.",
      glides: true,
    },
    {
      id: "my_tune",
      kind: "look",
      patterns: ["my tune is {tune}"],
      example: "my tune is silence",
      help: "What I hum.",
      hiddenFrom: [{ withoutNames: ["tunes"] }],
    },
    {
      id: "own_note",
      kind: "look",
      patterns: ["my {variable} is {value}"],
      example: "my @load is 0",
      help: "A @variable of my own.",
      sets: true,
      own: true,
    },
    {
      id: "depot_note",
      kind: "look",
      patterns: ["{variable} begins as {value}"],
      example: "@orders begins as 0",
      help: "What a @variable every robot shares holds at first.",
      sets: true,
      variableType: "value",
      declares: true,
    },
    {
      id: "count_parcels",
      kind: "remember",
      patterns: ["{variable} is the parcels on {id}"],
      example: "@stock is the parcels on the {Shelf 3}",
      help: "Count the parcels on a shelf.",
      sets: true,
      variableType: "number",
    },
    {
      id: "restock",
      kind: "step",
      patterns: ["restock {id}", "restock the {id}"],
      example: "restock the {Shelf 3}",
      help: "Fill a shelf.",
      things: { kinds: ["shelf"], what: "shelves can be restocked" },
    },
    {
      id: "park_at",
      kind: "step",
      patterns: ["park at {id}", "park at the {id}"],
      example: "park at the {Dock}",
      help: "Roll to a loading bay and stop.",
      oneThing: "robots/park-one",
    },
    {
      ...SCRIPT_CORE_WORDS.wait,
      example: "wait 2 seconds",
      help: "Stand still a while, humming.",
    },
  ],
  colors: {
    units: ["deep"],
    checks: ["docked", "busy", "full"],
    checkFunctions: ["parcels on"],
    valueOptions: ["aboard"],
  },
  examples: { rule: "when I power on" },
  messages: {
    "robots/low-battery": "My battery is at ${percent}%. Dock me!",
    "robots/wrong-site": '"${line}" only works in the ${allowedAnd}.',
    "robots/ceiling":
      "The depot's ceiling is too low to lift ${metres} metres.",
    "robots/no-flying": "Robots can't fly.",
    "robots/tune-unknown":
      'I don\'t know the tune "${name}". I know ${allowed}.',
    "robots/check-say-i": 'A robot calls itself "I", like "I am docked".',
    "robots/check-carry-what":
      'Say what I carry by its name in quotes, like "I carry "Small box"".',
    "robots/check-no-parcel": 'There\'s no parcel called "${name}".',
    "robots/check-lamp":
      'My lamp can be ${choices}. "${shown}" is one of them.',
    "robots/check-dock-site": 'Only the ${allowed} has a dock: "${example}".',
    "check.empty": '"if" needs something to check, like "if I am docked".',
    "robots/racket": "${beeps} beeps in one rule is a racket.",
    "robots/fleet-many": "{${id}} is every robot, so it has no one place.",
    "robots/reach-lifters": 'Only a robot with a fork has "${shown}".',
    "robots/park-one": "A robot parks at one bay: pick one.",
    "robots/no-stock-here": 'Only a depot robot can read "${shown}".',
  },
  hooks: {
    phrases: ROBOT_PHRASE_HOOKS,
    checks: ROBOT_CHECK_HOOKS,
    review: ROBOT_REVIEW_HOOKS,
    // The warehouse's stock list is the depot's to read.
    property: (value, { splat, owner, shown }) =>
      value.property === "stock" && owner.traits.site !== "depot"
        ? scriptSaid(splat, "robots/no-stock-here", { shown })
        : undefined,
    retired: {
      wordings: [
        { old: /\bhonk\b/i, now: () => "sound the horn" },
        {
          old: /\bwhen I boot\b/i,
          now: () => "when I power on",
          owners: [{ traits: { model: ["roller"] } }],
        },
      ],
    },
  },
});
