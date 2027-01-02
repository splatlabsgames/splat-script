/**
 * The words every Splat Script has, whatever the game: rules that hear a
 * message or keep time, waiting, @variables and lists, and notes for the
 * one writing the script. The language reads these itself, so a game
 * can't change how they are written.
 *
 * A game that lists one of them in its vocabulary (by spreading it from
 * here) says where it goes in its word list, who can say it, and how its
 * help reads. One a game leaves out is everyone's, and comes first.
 */
import { SCRIPT_EXIT_CODES } from "./exits";
import type { ScriptFeature } from "./imports";
import { SCRIPT_LIST_MOST } from "./values";
import type { WordDef } from "./words";

export type ScriptCoreWordId =
  | "heard"
  | "every"
  | "after"
  | "becomes_true"
  | "testing"
  | "before_testing"
  | "before_test"
  | "after_test"
  | "after_testing"
  | "wait"
  | "broadcast"
  | "stop_message"
  | "log"
  | "log_value"
  | "dump"
  | "test"
  | "set_variable"
  | "add_to_list"
  | "remove_from_list"
  | "set_item"
  | "remove_item"
  | "set_whether"
  | "set_spy"
  | "set_random"
  | "goes_up_by"
  | "goes_down_by"
  | "give_back"
  | "write_json"
  | "exit";

export const SCRIPT_CORE_WORDS: {
  readonly [Id in ScriptCoreWordId]: WordDef<Id>;
} = {
  heard: {
    id: "heard",
    kind: "event",
    patterns: ["when {text}"],
    example: 'when "alarm"',
    help: "When any script broadcasts a message with this name, like broadcast “alarm”. Read what it brought with message @count, message 1st value, or sender name for who sent it.",
  },
  every: {
    id: "every",
    kind: "event",
    patterns: ["every {seconds}"],
    example: "every 3 seconds",
    help: "Again and again, this long apart. “every 2 to 4 seconds” picks a new time in between each round.",
    limits: { seconds: { min: 0.5, max: 30 } },
    secondsRange: true,
  },
  after: {
    id: "after",
    kind: "event",
    patterns: [
      "after {seconds}",
      "when {seconds} pass",
      "when {seconds} passes",
      "when {seconds} have passed",
      "when {seconds} elapse",
      "when {seconds} elapses",
    ],
    example: "after 3 seconds",
    help: "Once, this long after the script starts.",
    limits: { seconds: { min: 0.5, max: 120 } },
  },
  becomes_true: {
    id: "becomes_true",
    kind: "event",
    // "when" and a check: the parser reads the check itself.
    patterns: [],
    example: "when @apples >= 3",
    help: "When a check comes true. It has to stop being true before it can set the rule off again.",
  },
  // These five start only when a script is tested (SCRIPT_TEST_RULES).
  testing: {
    id: "testing",
    kind: "event",
    patterns: ["when testing", "when testing {text}"],
    example: 'when testing "the sword hurts more"',
    help: "A test of the script: put its “test if” lines here. It starts only when the script is tested, never in a game. A name in quotes makes it one test of several.",
    limits: { text: { min: 1, max: 1000 } },
  },
  before_testing: {
    id: "before_testing",
    kind: "event",
    patterns: ["before testing"],
    example: "before testing",
    help: "Once, before the first test of the script. Make what all its tests need here.",
  },
  before_test: {
    id: "before_test",
    kind: "event",
    patterns: ["before test"],
    example: "before test",
    help: "Before each test of the script. Set up what one test needs here.",
  },
  after_test: {
    id: "after_test",
    kind: "event",
    patterns: ["after test"],
    example: "after test",
    help: "After each test of the script. Take away what “before test” set up here.",
  },
  after_testing: {
    id: "after_testing",
    kind: "event",
    patterns: ["after testing"],
    example: "after testing",
    help: "Once, after the last test of the script. Take away what “before testing” made here.",
  },
  wait: {
    id: "wait",
    kind: "step",
    patterns: ["wait {seconds}", "wait for {seconds}"],
    example: "wait 1 second",
    help: "Do nothing for this long, then go on to the next step. “wait 2 to 4 seconds” picks a time in between.",
    secondsRange: true,
    beat: true,
  },
  broadcast: {
    id: "broadcast",
    kind: "step",
    patterns: ["broadcast {text}"],
    example: 'broadcast "alarm"',
    help: "Send a message to every script. Each one that has a “when” with this name starts it. Send values along after “with”, like broadcast “alarm” with 3.",
  },
  stop_message: {
    id: "stop_message",
    kind: "step",
    patterns: ["stop the message"],
    example: "stop the message",
    help: "Keep a message from the scripts that haven’t got it yet. The steps after this one still run.",
  },
  log: {
    id: "log",
    kind: "step",
    patterns: ["log {text}", "debug {text}"],
    example: 'log "I got here"',
    help: "Write a note only the one making the game sees, to find out what a script is doing.",
  },
  log_value: {
    id: "log_value",
    kind: "step",
    // "log" and a value: the parser reads the value itself.
    patterns: [],
    example: "log @count",
    help: "Write what a value holds right now, in a note only the one making the game sees.",
  },
  dump: {
    id: "dump",
    kind: "step",
    patterns: ["dump {value}"],
    example: "dump @count",
    help: "Write a value the way a script writes it, in a note only the one making the game sees: words in quotes, and a list or a record with everything in it.",
  },
  test: {
    id: "test",
    kind: "step",
    // "test if" and a check: the parser reads the check itself.
    patterns: [],
    example: "test if @count > 3",
    help: "Write whether a check is true right now, in a note only the one making the game sees.",
  },
  set_variable: {
    id: "set_variable",
    kind: "remember",
    sets: true,
    variableType: "value",
    patterns: ["{variable} = {value}"],
    example: "@count = 0",
    help: "Remember a number, words, yes or no, or a thing, under a name of your own.",
  },
  add_to_list: {
    id: "add_to_list",
    kind: "remember",
    sets: true,
    variableType: "list",
    patterns: ["add {value} to {variable}"],
    example: 'add "May" to @months',
    help: "Put a value at the end of a list.",
  },
  remove_from_list: {
    id: "remove_from_list",
    kind: "remember",
    patterns: ["remove {value} from {variable}"],
    example: 'remove "Jan" from @months',
    help: "Take the first value like this one out of a list.",
  },
  set_item: {
    id: "set_item",
    kind: "remember",
    sets: true,
    variableType: "list",
    patterns: ["set item {count} of {variable} to {value}"],
    example: 'set item 2 of @months to "Feb"',
    help: "Change the value at one place in a list, counting from 1.",
    limits: { count: { min: 1, max: SCRIPT_LIST_MOST } },
  },
  remove_item: {
    id: "remove_item",
    kind: "remember",
    // Only a path, "@months.2" (see check/paths.ts).
    patterns: ["remove {variable}"],
    example: "remove @months.2",
    help: "Take a name and its value out of a record, or what's at one place out of a list.",
  },
  set_whether: {
    id: "set_whether",
    kind: "remember",
    sets: true,
    variableType: "yes_no",
    // "@x is whether" and a check: the parser reads the check itself.
    patterns: [],
    example: "@big = whether @count > 3",
    help: "Remember whether a check is true right now, as yes or no.",
  },
  set_spy: {
    id: "set_spy",
    kind: "remember",
    sets: true,
    variableType: "record",
    // "@spy = spy on" and a rule's first line, or a function's name: the
    // parser reads the rule itself.
    patterns: [],
    example: "@spy = spy on when I start",
    help: "In a test: remember a spy on one of the script’s rules, or on one of its functions by name. do @spy starts it, and then the spy holds how it went. Its answers are what the questions it asks get.",
  },
  set_random: {
    id: "set_random",
    kind: "remember",
    sets: true,
    variableType: "number",
    patterns: ["{variable} = a random number from {range}"],
    example: "@roll = a random number from 1 to 100",
    help: "Remember a whole number picked by chance, from the first to the second.",
  },
  goes_up_by: {
    id: "goes_up_by",
    kind: "remember",
    sets: true,
    variableType: "number",
    patterns: [],
    unlisted: true,
    example: "@count = @count + (1)",
    help: "Add to the number a variable holds.",
  },
  goes_down_by: {
    id: "goes_down_by",
    kind: "remember",
    sets: true,
    variableType: "number",
    patterns: [],
    unlisted: true,
    example: "@count = @count - (1)",
    help: "Take away from the number a variable holds.",
  },
  give_back: {
    id: "give_back",
    kind: "remember",
    patterns: ["give back {value}", "gives back {value}"],
    example: "give back @a + @b",
    help: "In a function: hand a value to the line that ran it, and leave the function.",
  },
  // These two only where the game turned the feature on (createSplatScript).
  write_json: {
    id: "write_json",
    kind: "step",
    patterns: ["write the json of {value} to {text}"],
    example: 'write the json of @scores to "scores.json"',
    help: "Keep a value in a file, for the json of to read later. The next step runs when it is written.",
    limits: { text: { min: 1, max: 1000 } },
  },
  exit: {
    id: "exit",
    kind: "step",
    patterns: ["exit", "exit {text}", "exit {text} , {count}", "exit {count}"],
    example: 'exit "Goodbye!"',
    help: "End the game at once. A number after the words, like exit “It broke”, 1, says how it went: 0 is well.",
    limits: { text: { min: 1, max: 1000 }, count: SCRIPT_EXIT_CODES },
  },
};

/**
 * The rules that start only when a script is tested, by id: a test, and the
 * four that go around a script's tests. A game that is played starts none.
 */
export const SCRIPT_TEST_RULES: ReadonlySet<string> = new Set<ScriptCoreWordId>(
  ["before_testing", "before_test", "testing", "after_test", "after_testing"],
);

/** The words that are there only with a feature on, by id. */
export const SCRIPT_WORD_FEATURES: Readonly<
  Record<string, ScriptFeature | undefined>
> = { write_json: "files", exit: "exit" };

/** The language's own words, in the order they come when a game doesn't place them. */
export const SCRIPT_CORE_WORD_LIST: readonly WordDef<ScriptCoreWordId>[] =
  Object.values(SCRIPT_CORE_WORDS);

/** Whether an id is one of the language's own words. */
export function isScriptCoreWord(id: string): id is ScriptCoreWordId {
  return Object.hasOwn(SCRIPT_CORE_WORDS, id);
}
