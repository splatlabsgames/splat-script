export {
  convertScript,
  type MigrationContext,
  type MigrationEdit,
  type MigrationNote,
  type MigrationResult,
  type MigrationStatus,
} from "./convert";

export { migrateScriptState } from "./state";

export { migrationExecutionMatches } from "./equivalence";

export {
  legacyMigrationLanguage,
  previousMigrationLanguage,
} from "./structure";

export { prepareMigrationContext, type MigrationSources } from "./context";
