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
import { asLegacyReading, legacyMigrationLanguage } from "./structure";

type RelatedSource = { source: string; owner: ScriptOwner };
export type MigrationSources = {
  shared?: RelatedSource;
  own?: RelatedSource;
  family?: { source: string; name?: string };
};

/** Convert dependencies first, retaining separate old and current scope trees. */
export function prepareMigrationContext(
  context: MigrationContext,
  sources: MigrationSources,
) {
  if (!context.reading)
    throw new Error("A script owner is required for related sources.");
  const current = createSplatScript(
    context.vocabulary ?? { name: "migration" },
  );
  const legacy = legacyMigrationLanguage(context.vocabulary);
  const reading = { ...context.reading, scopes: { ...context.reading.scopes } };
  const oldReading = context.legacyReading ?? context.reading;
  const legacyReading = { ...oldReading, scopes: { ...oldReading.scopes } };
  const results: { kind: keyof MigrationSources; result: MigrationResult }[] =
    [];
  for (const kind of ["shared", "own", "family"] as const) {
    const source = sources[kind];
    if (!source?.source.trim()) continue;
    const owner = "owner" in source ? source.owner : reading.owner;
    const scope =
      kind === "family"
        ? { isFamily: true, shared: reading.scopes.shared }
        : { lends: true };
    const oldScope =
      kind === "family"
        ? { isFamily: true, shared: legacyReading.scopes.shared }
        : { lends: true };
    const result = convertScript(source.source, {
      ...context,
      reading: { owner, scopes: scope },
      legacyReading: { owner, scopes: oldScope },
    });
    results.push({ kind, result });
    if (!result.verified || !["current", "converted"].includes(result.status))
      continue;
    const after = current.parseStrict(result.converted, {
      owner,
      scopes: scope,
    });
    const before =
      result.status === "current"
        ? after
        : legacy.parse(
            source.source,
            asLegacyReading({ owner, scopes: oldScope }),
          );
    if (kind === "family") {
      const name = sources.family?.name;
      reading.scopes.family = {
        name,
        words: after.words,
        rules: new Set(after.rules.map((rule) => scriptRuleKey(rule.event))),
        variables: scriptOwnVariables(current, result.converted),
      };
      legacyReading.scopes.family = {
        name,
        words: before.words,
        // (The two readers' events differ only in the values they could hold.)
        rules: new Set(
          before.rules.map((rule) =>
            legacyRuleKey(rule.event as Parameters<typeof legacyRuleKey>[0]),
          ),
        ),
        variables: legacyVariables(legacy, source.source),
      };
    } else {
      reading.scopes[kind] = after.words;
      legacyReading.scopes[kind] = before.words;
    }
  }
  return {
    context: { ...context, reading, legacyReading },
    results,
    ready: results.every(
      ({ result }) =>
        result.verified && ["current", "converted"].includes(result.status),
    ),
  };
}
