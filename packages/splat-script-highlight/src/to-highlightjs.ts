import { ROLE_LOOKS } from "./looks";
import type { HighlightRules, RuleGroup, RulePart, WordRule } from "./rules";

/** One of highlight.js's modes, with the few settings used here. */
export type HighlightjsMode = {
  scope?: string | Record<number, string>;
  match?: string | string[];
  begin?: string[];
  beginScope?: Record<number, string>;
  end?: string;
  contains?: HighlightjsMode[];
};

export type HighlightjsLanguage = {
  name: string;
  aliases: string[];
  case_insensitive: boolean;
  disableAutodetect: boolean;
  contains: HighlightjsMode[];
};

/** What `hljs.registerLanguage` takes. */
export type HighlightjsLanguageFn = () => HighlightjsLanguage;

const patterns = (rule: WordRule) => rule.map(([pattern]) => pattern);

/** Names for a rule's parts, which highlight.js counts from 1. */
const scopes = (rule: WordRule) =>
  Object.fromEntries(
    rule.flatMap(([, role], at) =>
      role ? [[at + 1, ROLE_LOOKS[role].highlightjs]] : [],
    ),
  );

const word = (rule: WordRule): HighlightjsMode => {
  const [pattern, role] = rule[0]!;
  return rule.length === 1 && role
    ? { scope: ROLE_LOOKS[role].highlightjs, match: pattern }
    : { scope: scopes(rule), match: patterns(rule) };
};

export function toHighlightjs(rules: HighlightRules): HighlightjsLanguage {
  const inside = (groups: readonly RuleGroup[]) =>
    groups.flatMap((group) => rules.groups[group].map(word));
  return {
    name: "Splat Script",
    aliases: ["splat-script"],
    case_insensitive: true,
    // It reads like English, so it would claim plain writing as its own.
    disableAutodetect: true,
    contains: [
      ...rules.lines.map(({ starts, rest, inside: groups }) => {
        // The indent stays out of the line's own color.
        const begin = starts.map(([pattern, role], at): RulePart => [
          at ? pattern : `(?<=^[ \\t]*)${pattern}`,
          role === rest ? undefined : role,
        ]);
        return {
          ...(rest ? { scope: ROLE_LOOKS[rest].highlightjs } : {}),
          begin: patterns(begin),
          beginScope: scopes(begin),
          // A line that ends in a comma carries on over the next. Windows
          // ends lines with \r\n, and JavaScript sees an end before each.
          end: "(?<![,\\r])$",
          contains: inside(groups),
        };
      }),
      ...inside(rules.otherLines),
    ],
  };
}
