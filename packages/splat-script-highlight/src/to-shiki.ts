import { ROLE_LOOKS, type ColoredRole } from "./looks";
import type { HighlightRules, RuleGroup, WordRule } from "./rules";

type Scope = { name: string };

/** One of a TextMate grammar's rules, with the few settings used here. */
export type TextMateRule = {
  name?: string;
  match?: string;
  captures?: Record<string, Scope>;
  begin?: string;
  beginCaptures?: Record<string, Scope>;
  end?: string;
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

const scope = (role: ColoredRole) =>
  `${ROLE_LOOKS[role].scopes[0]}.splatscript`;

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
  return rule.length === 1 && role
    ? { name: scope(role), match: `(?i)${only}` }
    : { match: `(?i)${pattern(rule)}`, captures: captures(rule) };
};

export function toShiki(rules: HighlightRules): ShikiLanguage {
  const include = (groups: readonly RuleGroup[]) =>
    groups.map((group) => ({ include: `#${group}` }));
  return {
    name: "splatscript",
    displayName: "Splat Script",
    aliases: ["splat-script"],
    scopeName: "source.splatscript",
    patterns: [
      ...rules.lines.map(({ starts, rest, inside }) => ({
        begin: `(?i)^[ \\t]*${pattern(starts)}`,
        beginCaptures: captures(starts),
        // A line that ends in a comma carries on over the next. These
        // grammars see the line break too, which isn't an end of its own.
        end: "(?<![,\\n])$",
        ...(rest ? { contentName: scope(rest) } : {}),
        patterns: include(inside),
      })),
      ...include(rules.otherLines),
    ],
    repository: Object.fromEntries(
      Object.entries(rules.groups).map(([group, words]) => [
        group,
        { patterns: words.map(word) },
      ]),
    ),
  };
}
