/**
 * What an Adventure's villagers trade and count: one side of a deal
 * (`3 "Sack of apples"`, `10 coins`), and what `@x is the number of …`
 * counts in a bag.
 */
import {
  isWordToken,
  scriptCatalogEntry,
  type PhraseToken,
  type ScriptSaid,
  type SplatScript,
} from "@splatlabsgames/splat-script";

import { SCRIPT_ARG_LIMITS } from "./arg-kinds";
import type { ScriptItemId } from "./checks";

/** One side of a deal: some of an item, or coins. */
export type ScriptDealSide =
  { item: ScriptItemId; count: number } | { coins: number };

/** `offer "Health egg" to the {Hero} for 3 "Sack of apples"`: what the hero gets, and gives for it. */
export type ScriptDeal = { gets: ScriptDealSide; gives: ScriptDealSide };

/** The most of one item a deal can move: a whole bag. */
export const SCRIPT_DEAL_MOST_ITEMS = 10;

/**
 * What `@x is the number of …` counts: an item in the hero's bag or my
 * own (a villager's; a shop keeper's shelves), or the hero's coins, shards
 * or goal keys.
 */
export type ScriptBagCount =
  /**
   * `whose` `{ id }`: in the bag of the villager with this ID, as written;
   * "offer": in what the hero offers me (`… in the offer`).
   */
  | {
      whose: "hero" | "me" | "offer" | { id: string };
      item: ScriptItemId;
    }
  | { whose: "hero"; what: "coins" | "shards" | "goal_keys" }
  | { whose: "offer"; what: "coins" };

/** The item called `name` (capitals don't matter), or undefined. */
export function splatLabsItemByName(
  splat: SplatScript,
  name: string,
): ScriptItemId | undefined {
  return scriptCatalogEntry(splat, "item", name)?.id as
    ScriptItemId | undefined;
}

/**
 * One side of a deal: `3 "Sack of apples"`, `"Health egg"` (one), or
 * `10 coins`. An `error` to say, or null for the usual "write what…".
 */
export function readDealSide(
  splat: SplatScript,
  tokens: readonly PhraseToken[],
  say: (code: string, data?: Record<string, string | number>) => ScriptSaid,
): ScriptDealSide | { error: ScriptSaid } | null {
  const part = tokens.filter(
    (token) => !isWordToken(token, "a") && !isWordToken(token, "an"),
  );
  const [first, second] = part;
  const counted = first?.type === "number" && !first.percent;
  if (
    counted &&
    part.length === 2 &&
    (isWordToken(second, "coins") || isWordToken(second, "coin"))
  ) {
    const { min, max } = SCRIPT_ARG_LIMITS.coins;
    if (
      !Number.isInteger(first.value) ||
      first.value < min ||
      first.value > max
    )
      return { error: say("splat-labs/deal-coins", { min, max }) };
    return { coins: first.value };
  }
  const name = counted ? second : first;
  if (name?.type !== "text" || part.length !== (counted ? 2 : 1)) return null;
  const count = counted ? first.value : 1;
  if (!Number.isInteger(count) || count < 1 || count > SCRIPT_DEAL_MOST_ITEMS)
    return {
      error: say("splat-labs/deal-items", { most: SCRIPT_DEAL_MOST_ITEMS }),
    };
  const item = splatLabsItemByName(splat, name.value);
  if (!item)
    return {
      error: say("splat-labs/deal-item-unknown", { name: name.value }),
    };
  return { item, count };
}
