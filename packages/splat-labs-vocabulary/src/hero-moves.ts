/**
 * The hero's own words that moved out of game and level scripts into the
 * hero script. A game or level script that still
 * writes one gets a red note saying where it went, with the `when any
 * {Heroes} …` form when there is one.
 */
import type { ScriptProblemData } from "@splatlabsgames/splat-script";

import type { SplatLabsCharacter } from "./owners";

type Moved = {
  /** The old way of writing it, from the start of the line. */
  old: RegExp;
  /** How the hero script writes it. */
  hero: string;
  /** How a game or level script hears it from any hero, if it can. */
  heroes?: string;
  /**
   * Moved out of enemies' and villagers' scripts too, which tell the hero
   * this way instead.
   */
  told?: string;
};

const MOVED: readonly Moved[] = [
  {
    old: /^when the hero (gets|is) (hurt|hit)\b/,
    hero: "when I get hurt",
    heroes: "when any {Heroes} gets hurt",
  },
  {
    old: /^when the hero (is|gets) beaten\b/,
    hero: "when I am beaten",
    heroes: "when any {Heroes} is beaten",
  },
  {
    old: /^when the hero (comes|is) back\b/,
    hero: "when I come back",
    heroes: "when any {Heroes} comes back",
  },
  {
    old: /^when the hero (collects|gets|picks up|finds) (a )?coins?\b/,
    hero: "when I collect a coin",
    heroes: "when any {Heroes} collects a coin",
  },
  {
    old: /^when the hero (finds|gets|picks up) a shard\b/,
    hero: "when I find a shard",
    heroes: "when any {Heroes} finds a shard",
  },
  {
    old: /^when the hero (gets|finds) a goal key\b/,
    hero: "when I get a goal key",
    heroes: "when any {Heroes} gets a goal key",
  },
  {
    old: /^when the hero (learns|gains) a skill\b/,
    hero: "when I gain a skill",
    heroes: "when any {Heroes} gains a skill",
  },
  {
    old: /^when the hero tills\b/,
    hero: "when I till",
    heroes: "when any {Heroes} tills",
  },
  {
    old: /^when the hero plants\b/,
    hero: "when I plant",
    heroes: "when any {Heroes} plants",
  },
  {
    old: /^when the hero harvests\b/,
    hero: "when I harvest",
    heroes: "when any {Heroes} harvests",
  },
  {
    old: /^when the hero shoos a pest\b/,
    hero: "when I shoo a pest",
    heroes: "when any {Heroes} shoos a pest",
  },
  {
    old: /^when the hero (hatches|gets) a power[- ]up\b/,
    hero: "when I hatch a power-up",
    heroes: "when any {Heroes} hatches a power-up",
  },
  {
    old: /^when the hero gets (an extra|a) life\b/,
    hero: "when I get an extra life",
    heroes: "when any {Heroes} gets an extra life",
  },
  {
    old: /^when the hero('s shield breaks| loses a shield)\b/,
    hero: "when my shield breaks",
    heroes: "when any {Heroes} loses a shield",
  },
  {
    old: /^(the hero waits|the hero can't move|hold the hero)\b/,
    hero: "I freeze",
    heroes: "all {Heroes} freeze",
  },
  {
    old: /^(the hero can move|let the hero (move|go))\b/,
    hero: "I unfreeze",
    heroes: "all {Heroes} unfreeze",
  },
  {
    old: /^(the )?hero'?s? health is\b/,
    hero: "my health is 50%",
    told: "{Hero} health is 50%",
  },
  {
    old: /^(the )?hero'?s? lives (is|are)\b/,
    hero: "my lives is 5",
    told: "{Hero} lives is 5",
  },
];

/**
 * The red note for a line the hero script has now, or undefined: any of
 * these in a game's or level's script, and setting the hero's health or
 * lives in an enemy's or villager's. `text` is the line as written, and
 * `character` whose script it is in. The note is one of the vocabulary's
 * messages, by code, with what fills it in.
 */
export function heroScriptMoved(
  text: string,
  character: SplatLabsCharacter | (string & {}),
): { code: string; data: ScriptProblemData } | undefined {
  if (character === "hero") return undefined;
  const place = character === "game" || character === "level";
  const line = text.trim().toLowerCase().replace(/\s+/g, " ");
  const moved = MOVED.find(
    (one) => one.old.test(line) && (place || one.told !== undefined),
  );
  if (!moved) return undefined;
  const here = moved.heroes ?? moved.told;
  const data = { line: text.trim(), hero: moved.hero };
  return here
    ? { code: "splat-labs/hero-script-moved-here", data: { ...data, here } }
    : { code: "splat-labs/hero-script-moved", data };
}
