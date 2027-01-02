import { ROLE_LOOKS, type ColoredRole } from "./looks";
import type {
  HighlightRules,
  RuleGroup,
  RulePart,
  StretchRule,
  WordRule,
} from "./rules";

/** One of highlight.js's modes, with the few settings used here. */
export type HighlightjsMode = {
  scope?: string | Record<number, string>;
  match?: string | string[];
  begin?: string | string[];
  beginScope?: Record<number, string>;
  end?: string;
  /** "self" is the mode this is in. */
  contains?: (HighlightjsMode | "self")[];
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

/** A part's color, unless what it is in has it already. */
const scopeIn = (role: ColoredRole | undefined, within?: ColoredRole) =>
  role && role !== within ? { scope: ROLE_LOOKS[role].highlightjs } : {};

const word = (rule: WordRule, within?: ColoredRole): HighlightjsMode => {
  const [pattern, role] = rule[0]!;
  return rule.length > 1
    ? { scope: scopes(rule), match: patterns(rule) }
    : { ...scopeIn(role, within), match: pattern };
};

export function toHighlightjs(rules: HighlightRules): HighlightjsLanguage {
  // A list can hold a record that holds a list, so each is made once for
  // what it is in, and found again from inside itself.
  const made = new Map<
    StretchRule,
    Map<ColoredRole | undefined, HighlightjsMode>
  >();
  const stretch = (rule: StretchRule, within?: ColoredRole) => {
    const known =
      made.get(rule) ?? new Map<ColoredRole | undefined, HighlightjsMode>();
    made.set(rule, known);
    const before = known.get(within);
    if (before) return before;
    const fresh: HighlightjsMode = {
      ...scopeIn(rule.role, within),
      begin: rule.begin,
      end: rule.end,
    };
    known.set(within, fresh);
    fresh.contains = rule.inside.flatMap((group) =>
      rules.groups[group].map((each) =>
        each === rule ? "self" : mode(each, rule.role),
      ),
    );
    return fresh;
  };
  const mode = (
    rule: WordRule | StretchRule,
    within?: ColoredRole,
  ): HighlightjsMode =>
    "begin" in rule ? stretch(rule, within) : word(rule, within);
  const inside = (groups: readonly RuleGroup[]) =>
    groups.flatMap((group) => rules.groups[group].map((rule) => mode(rule)));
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
          // A comma separates values on this line; it does not continue a setting.
          end: "$",
          contains: inside(groups),
        };
      }),
      ...inside(rules.otherLines),
    ],
  };
}
