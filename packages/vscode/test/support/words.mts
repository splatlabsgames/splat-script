import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";
import {
  scriptChecksFor,
  type SplatScript,
} from "@splatlabsgames/splat-script";

import { ANYONE, splatFor } from "../../src/language";

export const splat: SplatScript = splatFor(SPLAT_LABS);

/** Words whose example only reads in one place, and that place around it. */
const PLACES: Readonly<Record<string, (example: string) => string>> = {
  stop_message: (example) => `when "alarm"\n  ${example}\nend`,
  give_back: (example) => `learn to total with @a, @b\n  ${example}\nend`,
  set_spy: (example) => `when testing "it"\n  ${example}\nend`,
  show_scroll: (example) =>
    `when I start\n  ${example}\n  hide the scroll\nend`,
  // A picture goes on a scroll.
  show_addon: onScroll,
  show_picture: onScroll,
  show_hero: onScroll,
  show_my_picture: onScroll,
  // Said once, at the top.
  game_starting_lives: (example) => example,
  my_variable: (example) => example,
  secret_my_variable: (example) => example,
};

function onScroll(example: string) {
  return `when I start\n  show a scroll\n  ${example}\n  hide the scroll\nend`;
}

/** Some words, in a script where they can go. */
export function wordPlaced(id: string, words: string): string {
  const place = PLACES[id];
  if (place) return place(words);
  const { kind } = splat.words.find((word) => word.id === id)!;
  return kind === "event"
    ? `${words}\n  log "x"\nend`
    : `when I start\n  ${words}\nend`;
}

/** A check, in a script where it can be asked. */
export function checkPlaced(example: string): string {
  const head = example.includes("message is from")
    ? 'when "alarm"'
    : "when I start";
  return `${head}\n  if ${example.replace(/^if /, "")}\n    log "x"\n  end\nend`;
}

export const WORDS = splat.wordsFor(ANYONE);
export const CHECKS = scriptChecksFor(splat, ANYONE);
