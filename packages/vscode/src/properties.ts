/**
 * Properties the words don't have, like `my attack damage`. What comes after
 * "my" or "{Hero}'s" is a property, whichever word it is, and which there are is
 * up to the game. So not knowing one is no error, but the rest of its line can
 * still have one. To see which it is, the line is read again with a @variable in
 * the property's place: one that could be anything, as the property could.
 */

/**
 * Problems that not knowing a property can be behind: each is one that a line
 * has for `my mood` where it has none for a property the words do have.
 */
export const NOT_KNOWING: ReadonlySet<string> = new Set([
  "phrase.unknown-word",
  "phrase.unknown-word-meant",
  "phrase.not-understood",
  "phrase.not-understood-meant",
  "remember.how",
  "remember.like",
  "call.needs-with",
  "check.not-understood",
  "check.against-value",
  "math.sign-needs-sides",
  "math.sign-needs-value",
  "math.function-in-math",
  "text.needs-quotes",
  "repeat.needs-times",
  "trigger.values-after-with",
  "broadcast.values-after-with",
  "splat-labs/check-my-unknown",
  "splat-labs/check-hero-is",
]);

/** A @variable in a property's place. */
export type Swap = {
  /** Where the property is on its line, and what is written there. */
  at: number;
  was: string;
  /** What is there instead, and the @variable in it. */
  now: string;
  variable: string;
};

type Place = {
  at: number;
  /** What it is a property of, as written: "my " or "{Hero}'s ". */
  owner: string;
  /** Each way it could end, the longest first: "attack damage", "attack". */
  names: string[];
};

/** A word of a property's name, which stops before these of the language's. */
const WORD =
  "(?!(?:is|and|or|then|than|with|if|not|my)\\b)[a-z][a-z'’]*(?:-[a-z][a-z'’]*)*";
const NAME = `${WORD}(?: +${WORD})*`;
const PROPERTY = new RegExp(
  `(?<![\\w@.'’-])(my +|\\{[^{}]*\\}(?:['’]s)? +)(${NAME})( +\\{[^{}]*\\})?`,
  "gi",
);

/** Set to something: `my mood = 3`, and not `my mood == 3`. */
const SET = /^\s*=(?!=)/;
/** What is beside `{Window} title` when it is a value, and no check or step. */
const VALUE_AFTER = /^\s*(?:[=<>!+\-*/×÷),\]]|$)/;
const VALUE_BEFORE = /[=<>+\-*/×÷(,[]\s*$/;
/** Around one checked against nothing, which no property can be. */
const CHECK_BEFORE = /\b(?:if|not|and|or|until|while|whether)\s*$/i;
const CHECK_AFTER = /^\s*(?:(?:and|or)\b|$)/i;

/**
 * Each way to read a line with @variables for its properties, likeliest first,
 * or none if it has no property. `variable` makes a name no script has.
 */
export function waysToSwap(line: string, variable: () => string): Swap[][] {
  const places = placesIn(line);
  const most = Math.max(0, ...places.map((place) => place.names.length));
  const ways: Swap[][] = [];
  for (let cut = 0; cut < most; cut += 1)
    // `my @x = 5` is right at the top of a script, and `@x = 5` in a rule.
    for (const keepMy of [false, true]) {
      if (keepMy && !/^\s*my\s/i.test(line)) continue;
      ways.push(
        places.map(({ at, owner, names }) => {
          const name = names[Math.min(cut, names.length - 1)]!;
          const swapped = variable();
          const mine = /^my\s/i.test(owner);
          const before = !mine
            ? `${owner.trimEnd().replace(/['’]s$/i, "")}'s `
            : keepMy && !line.slice(0, at).trim()
              ? owner
              : "";
          return {
            at,
            was: owner + name,
            now: before + swapped,
            variable: swapped,
          };
        }),
      );
    }
  return ways;
}

function placesIn(line: string): Place[] {
  const code = withoutWords(line);
  const places: Place[] = [];
  for (const found of code.matchAll(PROPERTY)) {
    const [, owner = "", name = "", thing = ""] = found;
    const at = found.index;
    const before = code.slice(0, at);
    const after = code.slice(at + owner.length + name.length);
    if (CHECK_BEFORE.test(before) && CHECK_AFTER.test(after)) continue;
    // "{Guard} jumps" isn't a property, and "{Window} title" is.
    if (/\}\s+$/.test(owner)) {
      if (!VALUE_AFTER.test(after)) continue;
      if (!after.trim() && !VALUE_BEFORE.test(before)) continue;
    }
    // What a line starts with is a property only if the line sets it: "my
    // friend jumps" would be a step for whoever is in "@friend jumps".
    const starts = !before.replace(/\bthe\s*$/i, "").trim();
    if (starts && !SET.test(after)) continue;

    const names = [...name.matchAll(/\S+/g)]
      .map((word) => name.slice(0, word.index + word[0].length))
      .reverse();
    // "my distance to the {Door}" has a thing in its name.
    if (/ (?:to|from)(?: +the)?$/i.test(name)) names.unshift(name + thing);
    places.push({ at, owner, names: starts ? [name] : names });
  }
  return places;
}

/** A line with spaces for its words in quotes and its comment. */
function withoutWords(line: string): string {
  return line.replace(/["“”](?:\\.|[^"“”\\])*(?:["“”]|$)|#.*$/g, (each) =>
    " ".repeat(each.length),
  );
}

export function swapped(line: string, swaps: readonly Swap[]): string {
  let text = "";
  let from = 0;
  for (const { at, was, now } of swaps) {
    text += line.slice(from, at) + now;
    from = at + was.length;
  }
  return text + line.slice(from);
}

/** Where something on a swapped line is on the line as written. */
export function placeWritten(
  place: number,
  swaps: readonly Swap[],
  end: boolean,
): number {
  let moved = 0;
  for (const { at, was, now } of swaps) {
    const start = at + moved;
    if (place <= start) break;
    if (place < start + now.length) return end ? at + was.length : at;
    moved += now.length - was.length;
  }
  return place - moved;
}

/** What a problem says, with the properties as written. */
export function saidOfProperties(
  message: string,
  swaps: readonly Swap[],
): string {
  return swaps.reduce(
    (said, { was, now, variable }) =>
      said.replaceAll(now, was).replaceAll(variable, was),
    message,
  );
}
