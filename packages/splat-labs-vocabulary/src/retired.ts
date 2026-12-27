/**
 * Wordings the Splat Labs games no longer have: contractions ("can't",
 * "I'm"), which young readers are still learning, the words that went
 * with them ("I can move" for "I can't move"), "the number of {Ghosts}
 * left", now "the remaining {Ghosts}", giving or taking without "{Game}"
 * in front ("give the hero 5 coins"), "game is won" and the game's other
 * words, now "{Game} is won", and "the hero", now "{Hero}". A line that
 * still writes one gets a red note with the new wording, and a one-click
 * fix.
 */
import type {
  RetiredWording,
  RetiredWords,
} from "@splatlabsgames/splat-script";

import { heroScriptMoved } from "./hero-moves";

/** The written words after a leading phrase: "give the hero 5 coins" → "5 coins". */
function after(written: string, lead: RegExp): string {
  return written.replace(lead, "").trim();
}

/** "{Heroes}", "{Hero}", "{Ghosts}": a told character, kept as written. */
const TOLD = String.raw`(\{[^{}]+\})`;
const CANT = String.raw`(?:can'?t|cannot|can not)`;

const RETIRED: readonly RetiredWording[] = [
  {
    old: new RegExp(String.raw`\bI ${CANT} move\b`, "i"),
    now: () => "I freeze",
  },
  { old: /\bI can move\b/i, now: () => "I unfreeze" },
  {
    old: new RegExp(String.raw`${TOLD} ${CANT} move\b`, "i"),
    now: (match) => `${match[1]} freeze`,
  },
  {
    old: new RegExp(String.raw`${TOLD} can move\b`, "i"),
    now: (match) => `${match[1]} unfreeze`,
  },
  {
    old: new RegExp(String.raw`\bI ${CANT} (attack|jump)\b`, "i"),
    now: (match) => `my ${match[1].toLowerCase()} is off`,
  },
  {
    old: /\bI can (attack|jump)( again)?\b/i,
    now: (match) => `my ${match[1].toLowerCase()} is on`,
  },
  {
    old: new RegExp(String.raw`${TOLD} ${CANT} (attack|jump)\b`, "i"),
    now: (match) => `${match[1]} ${match[2].toLowerCase()} is off`,
  },
  {
    old: new RegExp(String.raw`${TOLD} can (attack|jump)( again)?\b`, "i"),
    now: (match) => `${match[1]} ${match[2].toLowerCase()} is on`,
  },
  { old: /\b(don'?t|do not) attack\b/i, now: () => "stop attacking" },
  {
    old: /\bmy shots? (doesn'?t|don'?t|does not|do not) spin\b/i,
    now: () => "my shot spin is off",
  },
  {
    old: new RegExp(
      String.raw`\bI (?:don'?t|do not|${CANT}) walk down stairs\b`,
      "i",
    ),
    now: () => "my walk down stairs is off",
  },
  {
    old: new RegExp(
      String.raw`\bI (?:don'?t|do not|${CANT}) see (the )?hero\b`,
      "i",
    ),
    now: () => "the hero is out of sight",
  },
  { old: /\b(the )?game isn'?t online\b/i, now: () => "the game is offline" },
  { old: /\bI'?m\b/i, now: () => "I am" },
  // A jump's height is one of its parts, after a comma: "jump left 3
  // blocks, up 3 blocks", and straight up, "jump up 4 blocks".
  {
    old: /\bjump(?: up)? (-?\d+(?:\.\d+)?|@\w+)(?: blocks?)? high\b/i,
    now: (match) =>
      `jump up ${match[1]} ${match[1] === "1" ? "block" : "blocks"}`,
  },
  {
    old: / (-?\d+(?:\.\d+)?|@\w+)(?: blocks?)? high\b/i,
    now: (match) => `, up ${match[1]} ${match[1] === "1" ? "block" : "blocks"}`,
  },
  // Every enemy is a family of its own: "{Enemies}".
  {
    old: /\bwhen (?:every enemy is|all (?:the )?enemies are) beaten\b/i,
    now: () => "when all {Enemies} are beaten",
  },
  // A boss's part is its boss's, like "the {Guard}'s row": "{Big Flower}'s
  // {right head}".
  {
    old: /(?:\bthe )?(\{[^{}]+\}) of (?:the )?(\{[^{}]+\})/i,
    now: (match) => `${match[2]}'s ${match[1]}`,
  },
  // "is" sets, as it sets a setting ("my size is 150%"): "@count is 3".
  // "gets" only means receives.
  {
    old: /((?:shared )?@\w+|\{[^{}]+\}(?:'s)?\s*@\w+) gets\b/i,
    now: (match) => `${match[1]} is`,
  },
  { old: /\bmy (row|column) gets\b/i, now: (match) => `my ${match[1]} is` },
  // A check says what its "when" says: "I see the hero".
  { old: /\bI can see\b/i, now: () => "I see" },
  // The same or smaller is "at most", and the same or bigger "at least":
  // no comparison has an "or" in it, so every "or" joins two checks.
  {
    old: /\b(?:(?:less|fewer) than or equals?(?: to)?|equals?(?: to)? or (?:less|fewer) than|no (?:more|greater) than)\b/i,
    now: () => "at most",
  },
  {
    old: /\b(?:(?:more|greater) than or equals?(?: to)?|equals?(?: to)? or (?:more|greater) than|no (?:less|fewer) than)\b/i,
    now: () => "at least",
  },
  {
    old: /\b(-?\d+(?:\.\d+)?%?|@\w+)((?: (?:blocks?|tiles?|percent|degrees?|coins?))?) or (less|fewer|more)\b/i,
    now: (match) =>
      `${/^(less|fewer)$/i.test(match[3]) ? "at most" : "at least"} ${match[1]}${match[2]}`,
  },
  // "not" goes in front of the check, or after "is": "@count is not 3".
  { old: /(?<!\bis )\bnot equals\b/i, now: () => "is not" },
  // The game gives and takes, everywhere, the thing first and then who:
  // "{Game} give 5 coins to the {Hero}", "{Game} take 5 coins from the {Hero}". Quoted
  // words are blanked out in the match, so the fix reads what's written.
  {
    old: /\bgive (?:the hero|\{hero\}) my gift\b/i,
    now: () => "give my gift to the {Hero}",
  },
  {
    old: /(?:\{game\} |\bgame )?\bgive (?:the hero\b|\{hero\})(?! my gift).*$/i,
    now: (_, written) =>
      `{Game} give ${after(written, /^(?:\{game\} |game )?give (?:the hero|\{hero\})/i)} to the {Hero}`,
  },
  {
    // The look ahead comes first: looking back from every letter of a
    // very long line is slow.
    old: /(?=the hero|\{hero\})(?<=^\s*(?:log\s+)?)(?:the hero|\{hero\}) gets\b.*$/i,
    now: (_, written) =>
      `{Game} give ${after(written, /^(?:the hero|\{hero\}) gets/i)} to the {Hero}`,
  },
  {
    old: /(?<!game |\{game\} )\btake(?: away)?\b.*\bfrom (?:the hero|\{hero\})\s*$/i,
    now: (_, written) =>
      `{Game} take ${after(written, /^take(?: away)?/i).replace(/\s*from (?:the hero|\{hero\})\s*$/i, "")} from the {Hero}`,
  },
  // The game's other words have "{Game}" in front: "{Game} is won",
  // "{Game} give 5 coins to the {Hero}".
  {
    old: /(?=game )(?<=^\s*(?:log\s+)?)game (give|take|is won|is lost|boss music|win music|starting lives)\b/i,
    now: (match) => `{Game} ${match[1].toLowerCase()}`,
  },
  // A deal says what, then who: "offer "Health egg" to the {Hero} for 10 coins".
  {
    old: /\boffer (?:the hero\b|\{hero\}).*\bfor\b/i,
    now: (_, written) =>
      `offer ${after(written, /^offer (?:the hero|\{hero\})/i).replace(/\s*for$/i, "")} to the {Hero} for`,
  },
  // A game's or level's "when" about a hero is about any of them: "when
  // any {Heroes} enters"; inside the rule, {Hero} is the one.
  {
    old: /\bwhen the hero\b/i,
    now: () => "when any {Heroes}",
    owners: [{ traits: { character: ["game", "level"] } }],
  },
  // The hero is "{Hero}", like any other ID.
  { old: /\bthe hero's\b/i, now: () => "the {Hero}'s" },
  {
    old: /\b(the )?number of (\{[^{}]+\}) left\b/i,
    now: (match) => `the remaining ${match[2]}`,
  },
  // Last, so a line with something older on it gets that fix first.
  { old: /\bthe hero\b/i, now: () => "{Hero}" },
];

export const SPLAT_LABS_RETIRED: RetiredWords = {
  wordings: RETIRED,
  // A line the hero script has now ("when the hero gets hurt") says so,
  // which tells more than a new wording.
  skips: (code, owner) =>
    heroScriptMoved(code, owner.traits.character ?? "") !== undefined,
};
