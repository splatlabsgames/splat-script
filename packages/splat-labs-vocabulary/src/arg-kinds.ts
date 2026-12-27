/**
 * The Splat Labs games' own kinds of slot: what a word's pattern can ask
 * for besides the ones every Splat Script has. `{blocks}` and `{height}`
 * are distances on the map, `{coins}` a price, `{column}` and `{row}` a
 * spot, `{item}` one of an Adventure's items by name, and `{pose}` one of
 * the poses the owner's art has.
 */
import {
  SCRIPT_CORE_ARG_LIMITS,
  type ArgKindDef,
  type ScriptArgLimits,
  type ScriptCoreArgKind,
} from "@splatlabsgames/splat-script";

import { SCRIPT_ITEM_NAMES } from "./names";

const BLOCK_UNITS = ["block", "blocks", "tile", "tiles"] as const;

export const SPLAT_LABS_ARG_KINDS = {
  blocks: {
    type: "number",
    units: BLOCK_UNITS,
    unit: ["block", "blocks"],
    limits: { min: 0, max: 20 },
    needs: "how many blocks",
    example: "3 blocks",
  },
  /** How high a jump goes, in blocks ("up 2 blocks"). */
  height: {
    type: "number",
    units: BLOCK_UNITS,
    unit: ["block", "blocks"],
    limits: { min: 0.5, max: 6 },
    needs: "how many blocks high",
    // "jump toward the {Hero} up 2 blocks": the blocks after "up".
    where: { line: "jump", after: "up" },
  },
  /** A number that can be below 0. */
  degrees: {
    type: "number",
    units: ["degree", "degrees"],
    limits: { min: -180, max: 180 },
    needs: "a number",
    // "turn 90" is 90 degrees.
    bare: true,
    example: "90 degrees",
  },
  /** How fast a spin goes, in turns a second ("2 turns a second"). */
  turns: {
    type: "number",
    units: ["turn", "turns"],
    unit: ["turn", "turns"],
    limits: { min: 0.1, max: 5 },
    needs: "how many turns a second",
    step: 0.5,
    example: "2 turns",
  },
  coins: {
    type: "number",
    unit: ["coin", "coins"],
    limits: { min: 1, max: 999 },
    whole: true,
    price: true,
    needs: "how many coins",
    example: "5",
  },
  /**
   * A spot on the map, "touch 5, 2": its column, counted from 1 at the
   * left, and its row, counted from 1 at the bottom. 0 is off the map, so
   * a spot worked out as "my row - 1" on the bottom row touches nothing.
   */
  column: {
    type: "number",
    limits: { min: 0, max: 9999 },
    whole: true,
    needs: "a column",
  },
  row: {
    type: "number",
    limits: { min: 0, max: 9999 },
    whole: true,
    needs: "a row",
  },
  /** An item's name in quotes, as the bag shows it. */
  item: {
    type: "catalog",
    entries: SCRIPT_ITEM_NAMES,
    needs: "an item's name in quotes",
  },
  /** One of the owner's own poses, by name (see SplatLabsOwner.poses). */
  pose: {
    type: "name",
    names: "poses",
    also: ["normal"],
    needs: "one of my art's poses",
    messages: {
      unknown: "splat-labs/pose-unknown",
      none: "splat-labs/pose-none",
    },
  },
} as const satisfies Record<string, ArgKindDef>;

/**
 * A number or words a phrase takes, written `{blocks}` and so on in it:
 * the language's own slots and the games'.
 */
export type ScriptArgKind =
  ScriptCoreArgKind | keyof typeof SPLAT_LABS_ARG_KINDS;

/** The usual limits for each kind of number; text is a count of letters. */
export const SCRIPT_ARG_LIMITS: Record<ScriptArgKind, ScriptArgLimits> = {
  ...SCRIPT_CORE_ARG_LIMITS,
  blocks: SPLAT_LABS_ARG_KINDS.blocks.limits,
  height: SPLAT_LABS_ARG_KINDS.height.limits,
  degrees: SPLAT_LABS_ARG_KINDS.degrees.limits,
  turns: SPLAT_LABS_ARG_KINDS.turns.limits,
  coins: SPLAT_LABS_ARG_KINDS.coins.limits,
  column: SPLAT_LABS_ARG_KINDS.column.limits,
  row: SPLAT_LABS_ARG_KINDS.row.limits,
  // An item and a pose are names; they have no number.
  item: { min: 0, max: 0 },
  pose: { min: 0, max: 0 },
};
