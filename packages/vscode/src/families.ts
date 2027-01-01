import {
  scriptIdKey,
  scriptOwnVariables,
  scriptRuleKey,
  type ScriptScopes,
  type ScriptSources,
  type SplatScript,
} from "@splatlabsgames/splat-script";

import { ANYONE, plainLineEnds } from "./language";

/** What a family's script gives each script in the family. */
export type Family = NonNullable<ScriptScopes["family"]>;

const MY_FAMILY = /^[ \t]*my[ \t]+family\b/im;

/** The family a script's `my family = {goblins}` names, at its top. */
export function familyNamed(
  splat: SplatScript,
  text: string,
): string | undefined {
  if (!MY_FAMILY.test(text)) return undefined;
  const { setup } = splat.parse(plainLineEnds(text), { owner: ANYONE });
  const id = setup.find(({ word }) => word === "my_family")?.args.id;
  return typeof id === "string" ? id : undefined;
}

/** The family with a script, which its members are read against. */
export function familyFrom(
  splat: SplatScript,
  name: string,
  text: string,
  sources?: ScriptSources,
): Family {
  const source = plainLineEnds(text);
  const { words, rules } = splat.parse(source, {
    owner: ANYONE,
    sources,
    scopes: { isFamily: true },
  });
  return {
    name,
    words,
    rules: new Set(rules.map(({ event }) => scriptRuleKey(event))),
    variables: scriptOwnVariables(splat, source),
  };
}

/**
 * A family's file, among the names in a game's "families" folder. As splat has
 * it, a "-" or "_" in a file's name is a space in the family's.
 */
export function familyFile(
  family: string,
  names: readonly string[],
): string | undefined {
  const ending = ".splatscript";
  return names.find(
    (name) =>
      name.endsWith(ending) &&
      !name.startsWith(".") &&
      scriptIdKey(name.slice(0, -ending.length).replace(/[-_]/g, " ")) ===
        scriptIdKey(family),
  );
}
