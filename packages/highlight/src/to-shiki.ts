import { ROLE_LOOKS, type ColoredRole } from "./looks";
import type { HighlightRules, RuleGroup, StretchRule, WordRule } from "./rules";

type Scope = { name: string };

/** One of a TextMate grammar's rules, with the few settings used here. */
export type TextMateRule = {
  name?: string;
  match?: string;
  captures?: Record<string, Scope>;
  begin?: string;
  beginCaptures?: Record<string, Scope>;
  end?: string;
  endCaptures?: Record<string, Scope>;
  contentName?: string;
  include?: string;
  patterns?: TextMateRule[];
};

/** A TextMate grammar, with the names Shiki asks for. */
export type ShikiLanguage = {
  name: string;
  displayName: string;
  aliases: string[];
  scopeName: string;
  patterns: TextMateRule[];
  repository: Record<string, TextMateRule>;
};

/** All its names, the closest last: a theme goes by the last one it knows. */
const scope = (role: ColoredRole) =>
  ROLE_LOOKS[role].scopes
    .map((each) => `${each}.splatscript`)
    .reverse()
    .join(" ");

/** A rule's parts one after the other, each in brackets of its own. */
const pattern = (rule: WordRule) => rule.map(([each]) => `(${each})`).join("");

const captures = (rule: WordRule) =>
  Object.fromEntries(
    rule.flatMap(([, role], at) =>
      role ? [[String(at + 1), { name: scope(role) }]] : [],
    ),
  );

const word = (rule: WordRule): TextMateRule => {
  const [only, role] = rule[0]!;
  if (rule.length > 1)
    return { match: `(?i)${pattern(rule)}`, captures: captures(rule) };
  return { ...(role ? { name: scope(role) } : {}), match: `(?i)${only}` };
};

export function toShiki(rules: HighlightRules): ShikiLanguage {
  const include = (groups: readonly RuleGroup[]) =>
    groups.map((group) => ({ include: `#${group}` }));
  // Its letters get its name one at a time, and not all it holds at once:
  // some themes have another color for a variable that is in a string.
  const stretch = ({ begin, end, role, inside }: StretchRule) => {
    const named = role ? { "0": { name: scope(role) } } : undefined;
    return {
      begin: `(?i)${begin}`,
      ...(named ? { beginCaptures: named } : {}),
      end,
      ...(named ? { endCaptures: named } : {}),
      patterns: [
        ...include(inside),
        ...(role ? [{ name: scope(role), match: "." }] : []),
      ],
    };
  };
  return {
    name: "splatscript",
    displayName: "Splat Script",
    aliases: ["splat-script"],
    scopeName: "source.splatscript",
    patterns: [
      ...rules.lines.map(({ starts, rest, inside }) => ({
        begin: `(?i)^[ \\t]*${pattern(starts)}`,
        beginCaptures: captures(starts),
        // A comma separates values on this line; it does not continue a setting.
        end: "$",
        ...(rest ? { contentName: scope(rest) } : {}),
        patterns: include(inside),
      })),
      ...include(rules.otherLines),
    ],
    repository: Object.fromEntries(
      Object.entries(rules.groups).map(([group, words]) => [
        group,
        {
          patterns: words.map((rule) =>
            "begin" in rule ? stretch(rule) : word(rule),
          ),
        },
      ]),
    ),
  };
}
