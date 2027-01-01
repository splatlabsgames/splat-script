/** Related sources for the same shared/family scopes hosts already use. */
import {
  scriptOwnVariables as legacyVariables,
  scriptRuleKey as legacyRuleKey,
} from "@splatlabsgames/splat-script-legacy";
import { createSplatScript } from "../language";
import { scriptOwnVariables } from "../parse";
import { scriptRuleKey } from "../read/statement-helpers";
import type { ScriptOwner } from "../words";
import {
  convertScript,
  type MigrationContext,
  type MigrationResult,
} from "./convert";
import {
  scriptOwnVariables as previousVariables,
  scriptRuleKey as previousRuleKey,
} from "@splatlabsgames/splat-script-2";
import {
  asLegacyReading,
  asPreviousReading,
  legacyMigrationLanguage,
  previousMigrationLanguage,
} from "./structure";

type RelatedSource = { source: string; owner: ScriptOwner };
export type MigrationSources = {
  shared?: RelatedSource;
  own?: RelatedSource;
  family?: { source: string; name?: string };
};

/** The scopes one reader has for a script: the functions lent, and its family. */
type Scopes = NonNullable<MigrationContext["reading"]>["scopes"];

/**
 * Convert dependencies first, retaining a tree of scopes for each
 * generation: the script's own (1 or 2), generation 2 when the script is
 * of generation 1, and today's.
 */
export function prepareMigrationContext(
  context: MigrationContext,
  sources: MigrationSources,
) {
  if (!context.reading)
    throw new Error("A script owner is required for related sources.");
  const current = createSplatScript(
    context.vocabulary ?? { name: "migration" },
  );
  const previous = previousMigrationLanguage(
    context.vocabulary,
    context.previous,
  );
  const legacy = legacyMigrationLanguage(context.vocabulary, context.previous);
  const first = context.from === 1;
  const copy = (reading: NonNullable<MigrationContext["reading"]>) => ({
    ...reading,
    scopes: { ...reading.scopes },
  });
  const reading = copy(context.reading);
  const previousReading = copy(context.previousReading ?? context.reading);
  const legacyReading = copy(context.legacyReading ?? context.reading);
  const results: { kind: keyof MigrationSources; result: MigrationResult }[] =
    [];
  for (const kind of ["shared", "own", "family"] as const) {
    const source = sources[kind];
    if (!source?.source.trim()) continue;
    const owner = "owner" in source ? source.owner : reading.owner;
    const scope = (scopes: Scopes) =>
      kind === "family"
        ? { isFamily: true, shared: scopes?.shared }
        : { lends: true };
    const result = convertScript(source.source, {
      ...context,
      reading: { owner, scopes: scope(reading.scopes) },
      previousReading: { owner, scopes: scope(previousReading.scopes) },
      legacyReading: { owner, scopes: scope(legacyReading.scopes) },
    });
    results.push({ kind, result });
    if (!result.verified || !["current", "converted"].includes(result.status))
      continue;
    const after = current.parseStrict(result.converted, {
      owner,
      scopes: scope(reading.scopes),
    });
    // The script as generation 2 has it: as written, or for one of
    // generation 1, as the first step wrote it.
    const middle = first
      ? convertScript(source.source, {
          ...context,
          reading: { owner, scopes: scope(reading.scopes) },
          previousReading: { owner, scopes: scope(previousReading.scopes) },
          legacyReading: { owner, scopes: scope(legacyReading.scopes) },
          stop: 2,
        }).converted
      : source.source;
    const between = previous.parseStrict(
      middle,
      asPreviousReading({ owner, scopes: scope(previousReading.scopes) }),
    );
    const before = first
      ? legacy.parse(
          source.source,
          asLegacyReading({ owner, scopes: scope(legacyReading.scopes) }),
        )
      : undefined;
    if (kind === "family") {
      const name = sources.family?.name;
      reading.scopes.family = {
        name,
        words: after.words,
        rules: new Set(after.rules.map((rule) => scriptRuleKey(rule.event))),
        variables: scriptOwnVariables(current, result.converted),
      };
      // (The readers' trees differ only in what the newer ones can hold.)
      previousReading.scopes.family = {
        name,
        words: between.words,
        rules: new Set(
          between.rules.map((rule) => previousRuleKey(rule.event)),
        ),
        variables: previousVariables(previous, middle),
      } as NonNullable<Scopes>["family"];
      if (before)
        legacyReading.scopes.family = {
          name,
          words: before.words,
          rules: new Set(
            before.rules.map((rule) =>
              legacyRuleKey(rule.event as Parameters<typeof legacyRuleKey>[0]),
            ),
          ),
          variables: legacyVariables(legacy, source.source),
        } as NonNullable<Scopes>["family"];
    } else {
      reading.scopes[kind] = after.words;
      previousReading.scopes[kind] = between.words as typeof after.words;
      if (before)
        legacyReading.scopes[kind] = before.words as typeof after.words;
    }
  }
  return {
    context: { ...context, reading, previousReading, legacyReading },
    results,
    ready: results.every(
      ({ result }) =>
        result.verified && ["current", "converted"].includes(result.status),
    ),
  };
}
