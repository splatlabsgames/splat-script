import {
  readPropertyVariable,
  readScriptTree,
  scriptOwnerTraits,
  scriptSlotInPattern,
  type PhraseToken,
  type ScriptBuiltinWord,
  type SplatScript,
  type WordDef,
} from "@splatlabsgames/splat-script";

import type { KnownFunction } from "./language";
import type { Shape } from "./shapes";

/** What the editor says about something a script can say. */
export type Help = {
  example: string;
  /** The ways to write it, when the example alone doesn't show them. */
  written: readonly string[];
  /** Absent for a function with no comment above it. */
  help?: string;
  /** Whose scripts can say it. Absent: everyone's. */
  who?: string;
};

/** A line's tokens as Splat Script reads them: without "the", "a" and comments. */
export function lineTokens(
  splat: SplatScript,
  line: string,
): readonly PhraseToken[] {
  return readScriptTree(splat, line).lines[0]?.tokens ?? [];
}

/** More names than this are cut short. */
const MOST_NAMES = 8;

/**
 * Whose scripts can say a word, as the game names them: "enemies, villagers
 * (Platformer)". Undefined when everyone's can.
 */
export function whoCanSay(
  splat: SplatScript,
  owners: WordDef["owners"],
): string | undefined {
  const parts: string[] = [];
  for (const trait of scriptOwnerTraits(splat)) {
    const allowed = owners?.[trait.key];
    if (!allowed || Object.keys(trait.values).every((v) => allowed.includes(v)))
      continue;
    const names = [
      ...new Set(
        allowed.map(
          (value) => trait.values[value]?.name ?? trait.other ?? value,
        ),
      ),
    ];
    const cut =
      names.length > MOST_NAMES ? names.slice(0, MOST_NAMES - 1) : names;
    parts.push(
      cut.join(", ") +
        (cut.length < names.length
          ? ` and ${names.length - cut.length} more`
          : ""),
    );
  }
  if (!parts.length) return undefined;
  const [first, ...rest] = parts;
  return rest.length ? `${first} (${rest.join("; ")})` : first;
}

/** Help for a word or a check of the game's. */
export function wordHelp(
  splat: SplatScript,
  word: Pick<WordDef, "example" | "help" | "owners"> & {
    patterns?: readonly string[];
  },
): Help {
  const who = whoCanSay(splat, word.owners);
  const written = (word.patterns ?? []).map((pattern) =>
    // A slot, "{blocks}", would look like a thing's ID, "{Hero}".
    pattern.replace(scriptSlotInPattern(splat), (slot) =>
      slot.replace("{", "‹").replace("}", "›"),
    ),
  );
  return {
    example: word.example,
    written: written.filter((each) => each !== word.example),
    help: word.help,
    ...(who ? { who } : {}),
  };
}

export function builtinHelp(word: ScriptBuiltinWord): Help {
  return { example: word.example, written: [], help: word.help };
}

export function shapeHelp(shape: Shape): Help {
  return { example: shape.example, written: [], help: shape.help };
}

export function functionHelp(known: KnownFunction): Help {
  const values = known.params.map((name) => `@${name}`).join(", ");
  const from =
    known.library === undefined ? "" : `From the library “${known.library}”.`;
  const help = [known.note, from].filter(Boolean).join("\n\n");
  return {
    example: `${known.secret ? "secret " : ""}learn to ${known.name}${values ? ` with ${values}` : ""}`,
    written: [],
    ...(help ? { help } : {}),
  };
}

/** Help as Markdown, for a popup. */
export function helpMarkdown({ example, written, help, who }: Help): string {
  return [
    `\`\`\`splatscript\n${example}\n\`\`\``,
    ...(help ? [plain(help)] : []),
    ...(written.length
      ? [`Written: ${written.map((each) => `\`${each}\``).join(", ")}`]
      : []),
    ...(who ? [`For ${plain(who)}.`] : []),
  ].join("\n\n");
}

/** Words as they are, in Markdown. */
function plain(text: string): string {
  return text.replace(/[\\`*_{}[\]<>#|~!]/g, "\\$&").replace(/\n/g, "  \n");
}

/**
 * What a token is, whatever its value: any number is "number", but each word
 * and each property ("my health") is itself. Lines with the same shapes say
 * the same thing with other values.
 */
function tokenShape(token: PhraseToken): string {
  switch (token.type) {
    case "word":
      return token.comparison ? "compares" : `word ${token.value}`;
    case "variable": {
      const property = readPropertyVariable(token.value);
      if (!property) return "variable";
      const whose = property.who === "me" ? "my" : "theirs";
      return `property ${whose} ${property.property}`;
    }
    default:
      return token.type;
  }
}

/** The shapes of a line's tokens. An operator can be a few tokens, but is one here. */
export function lineShape(tokens: readonly PhraseToken[]): string[] {
  return tokens
    .map(tokenShape)
    .filter((shape, at, all) => shape !== "compares" || all[at - 1] !== shape);
}
