/**
 * Moving blocks about (see blocks.ts): dragging one to another place,
 * dropping a word in from a list, taking one away, and adding or taking
 * off an "else". Each reads the script into blocks, changes the tree, and
 * writes it back, so only the lines that moved change (and re-indent to
 * where they went).
 *
 * A place is a run of steps ("container") and a position in it. The top of
 * the script is "top"; every other run is named for the line it hangs
 * under: a rule's "when" line, a "repeat", or one way of an "if".
 */
import {
  blocksToScript,
  scriptToBlocks,
  type BlockBody,
  type BlockLine,
  type ScriptBlock,
  type ScriptBlocks,
} from "./blocks";
import type { SplatScript } from "./language";
import { scriptLongQuotes } from "./lexer";
import { scriptWordOf, type ScriptOwner } from "./words";

export const TOP = "top";

export type BlockPlace = { container: string; index: number };

/**
 * Where a block can go: a rule only at the top; a "my" line (setup) at the
 * top before the rules, or in a rule; a note anywhere; a step only in a
 * rule.
 */
export type DragKind = "rule" | "setup" | "note" | "step";

/** A block's first line: its "when", "if", "repeat", step or note. */
export function firstLine(block: ScriptBlock): BlockLine {
  switch (block.kind) {
    case "rule":
    case "repeat":
      return block.head;
    case "if":
      return block.branches[0]!.head;
    case "step":
    case "note":
      return block.line;
  }
}

/** A block's name in this reading of the script: its first line's. */
export function blockId(block: ScriptBlock): string {
  return `L${firstLine(block).number}`;
}

export function dragKind(splat: SplatScript, block: ScriptBlock): DragKind {
  if (block.kind === "rule") return "rule";
  if (block.kind === "note") return "note";
  if (
    block.kind === "step" &&
    block.word &&
    scriptWordOf(splat, block.word).kind === "look"
  )
    return "setup";
  return "step";
}

/** The runs of steps a block holds, by name. */
function heldBodies(block: ScriptBlock): [string, BlockBody][] {
  switch (block.kind) {
    case "rule":
    case "repeat":
      return [[`L${block.head.number}`, block.body]];
    case "if":
      return [
        ...block.branches.map(
          (branch) =>
            [`L${branch.head.number}`, branch.body] as [string, BlockBody],
        ),
        ...(block.otherwise
          ? [
              [`L${block.otherwise.head.number}`, block.otherwise.body] as [
                string,
                BlockBody,
              ],
            ]
          : []),
      ];
    default:
      return [];
  }
}

/** Every run of steps in a script, by name, top first. */
function bodies(script: ScriptBlocks): Map<string, BlockBody> {
  const found = new Map<string, BlockBody>([[TOP, script.blocks]]);
  const walk = (body: BlockBody) => {
    for (const block of body)
      for (const [name, held] of heldBodies(block)) {
        found.set(name, held);
        walk(held);
      }
  };
  walk(script.blocks);
  return found;
}

/** Where a block is: the run it's in, and its place there. */
function findBlock(script: ScriptBlocks, id: string) {
  for (const [container, body] of bodies(script)) {
    const index = body.findIndex((block) => blockId(block) === id);
    if (index >= 0) return { container, body, index, block: body[index]! };
  }
  return undefined;
}

/** Where the block named `id` is: its run of steps, and its place there. */
export function blockPlace(
  script: ScriptBlocks,
  id: string,
): BlockPlace | undefined {
  const found = findBlock(script, id);
  return found && { container: found.container, index: found.index };
}

/** The block named `id` in a reading of a script. */
export function blockById(
  script: ScriptBlocks,
  id: string,
): ScriptBlock | undefined {
  return findBlock(script, id)?.block;
}

/** The runs inside a block (a block can't go inside itself). */
function insideNames(block: ScriptBlock): Set<string> {
  const names = new Set<string>();
  const walk = (each: ScriptBlock) => {
    for (const [name, held] of heldBodies(each)) {
      names.add(name);
      held.forEach(walk);
    }
  };
  walk(block);
  return names;
}

/** Whether a block of this kind can go here. */
export function canPlace(
  script: ScriptBlocks,
  kind: DragKind,
  place: BlockPlace,
  moving?: ScriptBlock,
): boolean {
  if (moving && insideNames(moving).has(place.container)) return false;
  if (place.container !== TOP) return kind !== "rule";
  if (kind === "rule" || kind === "note") return true;
  if (kind === "step") return false;
  // A "my" line at the top only sets up before the rules; after a rule it
  // would be read as that rule's step.
  const firstRule = script.blocks.findIndex(
    (block) => block.kind === "rule" && block !== moving,
  );
  return firstRule < 0 || place.index <= firstRule;
}

/** Every place a block of this kind can go, in the order they're shown. */
export function placesFor(
  script: ScriptBlocks,
  kind: DragKind,
  moving?: ScriptBlock,
): BlockPlace[] {
  const places: BlockPlace[] = [];
  const walk = (container: string, body: BlockBody) => {
    body.forEach((block, index) => {
      places.push({ container, index });
      for (const [name, held] of heldBodies(block)) walk(name, held);
    });
    places.push({ container, index: body.length });
  };
  walk(TOP, script.blocks);
  return places.filter((place) => canPlace(script, kind, place, moving));
}

/**
 * The places the block named `id` can move to, in the order they're shown,
 * and which one it's in now. Just after itself is where it already is, so
 * that place is left out: each step along the list is a real move.
 */
export function movePlaces(
  splat: SplatScript,
  script: ScriptBlocks,
  id: string,
): { list: BlockPlace[]; at: number } | undefined {
  const found = findBlock(script, id);
  if (!found) return undefined;
  const same = (place: BlockPlace, index: number) =>
    place.container === found.container && place.index === index;
  const list = placesFor(
    script,
    dragKind(splat, found.block),
    found.block,
  ).filter((place) => !same(place, found.index + 1));
  const at = list.findIndex((place) => same(place, found.index));
  return at < 0 ? undefined : { list, at };
}

/**
 * Every line that's a block of its own, in the order they're shown: the
 * order the arrow keys walk them in. An "else" counts, as a line of its "if".
 */
export function blockOrder(body: BlockBody): number[] {
  return body.flatMap((block): number[] => {
    switch (block.kind) {
      case "rule":
      case "repeat":
        return [block.head.number, ...blockOrder(block.body)];
      case "if":
        return [
          ...block.branches.flatMap((branch) => [
            branch.head.number,
            ...blockOrder(branch.body),
          ]),
          ...(block.otherwise
            ? [block.otherwise.head.number, ...blockOrder(block.otherwise.body)]
            : []),
        ];
      default:
        return [block.line.number];
    }
  });
}

/**
 * What's round a place, to say where it is: the line it hangs under (none
 * at the top of the script), and the block just before it.
 */
export function placeNeighbours(
  script: ScriptBlocks,
  place: BlockPlace,
): { holder?: BlockLine; before?: ScriptBlock } {
  let holder: BlockLine | undefined;
  const walk = (body: BlockBody) => {
    for (const block of body) {
      const heads =
        block.kind === "rule" || block.kind === "repeat"
          ? [block.head]
          : block.kind === "if"
            ? [
                ...block.branches.map((branch) => branch.head),
                ...(block.otherwise ? [block.otherwise.head] : []),
              ]
            : [];
      for (const head of heads)
        if (`L${head.number}` === place.container) holder = head;
      for (const [, held] of heldBodies(block)) walk(held);
    }
  };
  walk(script.blocks);
  const before = bodies(script).get(place.container)?.[place.index - 1];
  return {
    ...(holder ? { holder } : {}),
    ...(before ? { before } : {}),
  };
}

/** A script with a change made, and where a block it moved now starts. */
export type BlockChange = { source: string; line?: number };

/** Writes a script back, noting where `follow`'s first line went. */
function written(script: ScriptBlocks, follow?: ScriptBlock): BlockChange {
  const start = follow ? firstLine(follow) : undefined;
  let line: number | undefined;
  const source = blocksToScript(script, (each, number) => {
    if (each === start) line = number;
  });
  return line === undefined ? { source } : { source, line };
}

/** Puts blocks at a place, before whatever is there now. */
function putAt(
  script: ScriptBlocks,
  place: BlockPlace,
  blocks: ScriptBlock[],
  before?: ScriptBlock,
) {
  const body = bodies(script).get(place.container);
  if (!body) return false;
  const at = before ? body.indexOf(before) : -1;
  body.splice(at < 0 ? body.length : at, 0, ...blocks);
  return true;
}

/** Moves the block named `id` to a place, if it can go there. */
export function moveBlock(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  id: string,
  place: BlockPlace,
): BlockChange | undefined {
  const script = scriptToBlocks(splat, source, owner);
  const found = findBlock(script, id);
  const body = bodies(script).get(place.container);
  if (!found || !body) return undefined;
  if (!canPlace(script, dragKind(splat, found.block), place, found.block))
    return undefined;
  // Dropped just before or just after itself: it stays where it is.
  if (
    place.container === found.container &&
    (place.index === found.index || place.index === found.index + 1)
  )
    return undefined;
  const before = body[place.index];
  found.body.splice(found.index, 1);
  putAt(script, place, [found.block], before);
  return written(script, found.block);
}

/** Takes the block named `id` away, with everything in it. */
export function removeBlock(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  id: string,
): string | undefined {
  const script = scriptToBlocks(splat, source, owner);
  const found = findBlock(script, id);
  if (!found) return undefined;
  found.body.splice(found.index, 1);
  return written(script).source;
}

/** Every line of a block: its own, its steps', and its "end". */
function blockLines(block: ScriptBlock): BlockLine[] {
  const held = heldBodies(block).flatMap(([, body]) =>
    body.flatMap(blockLines),
  );
  switch (block.kind) {
    case "rule":
    case "repeat":
      return [block.head, ...held, ...(block.end ? [block.end] : [])];
    case "if":
      return [
        ...block.branches.map((branch) => branch.head),
        ...(block.otherwise ? [block.otherwise.head] : []),
        ...held,
        ...(block.end ? [block.end] : []),
      ];
    default:
      return [block.line];
  }
}

/**
 * The block named `id` as text, with everything in it, written from the
 * left edge: what Copy puts on the clipboard.
 */
export function blockText(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  id: string,
): string | undefined {
  const found = findBlock(scriptToBlocks(splat, source, owner), id);
  if (!found) return undefined;
  const numbers = blockLines(found.block).map((line) => line.number);
  const lines = source
    .split("\n")
    .slice(Math.min(...numbers) - 1, Math.max(...numbers));
  const indent = Math.min(
    ...lines
      .filter((line) => line.trim() !== "")
      .map((line) => line.length - line.trimStart().length),
  );
  return lines.map((line) => line.slice(indent)).join("\n");
}

/** Puts a copy of the block named `id` just under it. */
export function copyBlock(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  id: string,
): BlockChange | undefined {
  const here = blockPlace(scriptToBlocks(splat, source, owner), id);
  const text = blockText(splat, source, owner, id);
  if (!here || text === undefined) return undefined;
  return insertWords(splat, source, owner, text, {
    container: here.container,
    index: here.index + 1,
  });
}

/** The blocks a word from the list makes ("repeat 3 times … end"). */
export function wordsToBlocks(
  splat: SplatScript,
  words: string,
  owner: ScriptOwner,
): ScriptBlock[] {
  // (An empty line inside words over several lines is part of the words.)
  const all = words.split("\n");
  const quotes = scriptLongQuotes(all);
  const lines = all.filter(
    (line, at) => line.trim() !== "" || quotes[at]![0]?.opens === false,
  );
  const blocks = scriptToBlocks(splat, lines.join("\n"), owner).blocks;
  // Every line takes the indent of where it goes.
  const fresh = (line: BlockLine | undefined) => {
    if (line) line.depth = -1;
  };
  const walk = (block: ScriptBlock) => {
    switch (block.kind) {
      case "rule":
      case "repeat":
        fresh(block.head);
        block.end ??= newLine("end");
        fresh(block.end);
        block.body.forEach(walk);
        return;
      case "if":
        for (const branch of block.branches) {
          fresh(branch.head);
          branch.body.forEach(walk);
        }
        fresh(block.otherwise?.head);
        block.otherwise?.body.forEach(walk);
        block.end ??= newLine("end");
        fresh(block.end);
        return;
      default:
        fresh(block.line);
    }
  };
  blocks.forEach(walk);
  return blocks;
}

/** What kind of block a word from the list makes. */
export function wordsKind(
  splat: SplatScript,
  words: string,
  owner: ScriptOwner,
): DragKind {
  const [block] = wordsToBlocks(splat, words, owner);
  return block ? dragKind(splat, block) : "step";
}

/** Drops a word from the list at a place, if its block can go there. */
export function insertWords(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  words: string,
  place: BlockPlace,
): BlockChange | undefined {
  const script = scriptToBlocks(splat, source, owner);
  const blocks = wordsToBlocks(splat, words, owner);
  if (!blocks.length) return undefined;
  if (!canPlace(script, dragKind(splat, blocks[0]!), place)) return undefined;
  const before = bodies(script).get(place.container)?.[place.index];
  if (!putAt(script, place, blocks, before)) return undefined;
  return written(script, blocks[0]);
}

/**
 * Adds a word clicked in the list: just under the picked block when it
 * can go there (inside it, when it holds steps), or else at the end of
 * the last rule. A step with no rule to go in gets a rule of its own:
 * the vocabulary's example of one ("when I start").
 */
export function addWords(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  words: string,
  pickedId?: string,
): BlockChange | undefined {
  const script = scriptToBlocks(splat, source, owner);
  const kind = wordsKind(splat, words, owner);
  const tries: BlockPlace[] = [];
  const picked = pickedId ? findBlock(script, pickedId) : undefined;
  if (picked) {
    const [held] = heldBodies(picked.block);
    if (held && kind !== "rule") tries.push({ container: held[0], index: 0 });
    tries.push({ container: picked.container, index: picked.index + 1 });
  }
  const rules = script.blocks.filter((block) => block.kind === "rule");
  const lastRule = rules.at(-1);
  if (kind === "rule" || (kind !== "step" && !lastRule))
    tries.push({
      container: TOP,
      index: kind === "setup" ? 0 : script.blocks.length,
    });
  if (lastRule?.kind === "rule")
    tries.push({ container: blockId(lastRule), index: lastRule.body.length });
  for (const place of tries) {
    const change = insertWords(splat, source, owner, words, place);
    if (change) return change;
  }
  if (kind === "step")
    return insertWords(
      splat,
      source,
      owner,
      `${ruleExample(splat)}\n${words}`,
      {
        container: TOP,
        index: script.blocks.length,
      },
    );
  return undefined;
}

/** A line made in the Blocks view; it takes the indent of where it goes. */
function newLine(raw: string): BlockLine {
  return { number: -1, raw, depth: -1, before: [], tokens: [], broken: false };
}

/** What a new "else if" starts as: a check every game can read. */
const ELSE_IF_EXAMPLE = "else if a 1 in 2 chance";

/** A rule's first line, for a step with no rule to go in. */
function ruleExample(splat: SplatScript): string {
  return splat.vocabulary.examples?.rule ?? 'when "go"';
}

/** Adds "else if …" or "else" to the "if" named `id`. */
export function addBranch(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  id: string,
  which: "else" | "else if",
): string | undefined {
  const script = scriptToBlocks(splat, source, owner);
  const found = findBlock(script, id);
  if (found?.block.kind !== "if") return undefined;
  if (which === "else") {
    if (found.block.otherwise) return undefined;
    found.block.otherwise = { head: newLine("else"), body: [] };
  } else
    found.block.branches.push({ head: newLine(ELSE_IF_EXAMPLE), body: [] });
  return written(script).source;
}

/**
 * Takes off an "else if" or "else" (named by its line) with nothing under
 * it. The first way of an "if" is the "if" itself, so it stays.
 */
export function removeBranch(
  splat: SplatScript,
  source: string,
  owner: ScriptOwner,
  line: number,
): string | undefined {
  const script = scriptToBlocks(splat, source, owner);
  for (const body of bodies(script).values())
    for (const block of body) {
      if (block.kind !== "if") continue;
      if (
        block.otherwise?.head.number === line &&
        !block.otherwise.body.length
      ) {
        delete block.otherwise;
        return written(script).source;
      }
      const index = block.branches.findIndex(
        (branch) => branch.head.number === line,
      );
      if (index > 0 && !block.branches[index]!.body.length) {
        block.branches.splice(index, 1);
        return written(script).source;
      }
    }
  return undefined;
}
