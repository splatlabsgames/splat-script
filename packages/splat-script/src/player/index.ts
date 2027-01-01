/**
 * Splat Script's player: it runs scripts in a game.
 *
 * Everything a host can use is named here. A file in this folder that
 * isn't exported from this one is private, and can change at any time.
 */
export { createScriptPlayer } from "./player";
export { ScriptStopsGameError } from "./stage";
export type { ScriptPlayer } from "./player";
export type {
  ScriptCastMember,
  ScriptStage,
  ScriptStageOptions,
  ScriptStageSave,
  ScriptStageSees,
  ScriptStageTurn,
  ScriptStopping,
} from "./stage";
export {
  ScriptStateUpgradeError,
  newScriptVariables,
  scriptHearing,
  scriptToldStatus,
  scriptVariableForOthers,
  setScriptVariableFromOthers,
  takeScriptEffects,
  takeScriptWrites,
  tellScript,
} from "./state";
export type {
  ScriptCheckHandler,
  ScriptFiles,
  ScriptLastingStep,
  ScriptPlayerOptions,
  ScriptPropertyHandler,
  ScriptStart,
  ScriptStepHandler,
  ScriptThings,
  ScriptTurn,
} from "./options";
export type { ScriptWindow } from "./window";
export type {
  ScriptArgsOf,
  ScriptAsking,
  ScriptCoreEffect,
  ScriptDoing,
  ScriptEffect,
  ScriptEvent,
  ScriptFrame,
  ScriptGame,
  ScriptGameEffect,
  ScriptGameWorld,
  ScriptLogPending,
  ScriptMode,
  ScriptPaused,
  ScriptRun,
  ScriptSender,
  ScriptState,
  ScriptTellEffect,
  ScriptSpying,
  ScriptTelling,
  ScriptTheirVariableEffect,
  ScriptTold,
  ScriptToldStatus,
  ScriptTrack,
  ScriptBroadcastEffect,
  ScriptBroadcasting,
  ScriptValueOf,
  ScriptVariables,
  ScriptWorld,
} from "./types";

export {
  SCRIPT_COMPILER_VERSION,
  hashText,
  scriptInstructionLine,
} from "./program";
export type {
  ScriptCheckPart,
  ScriptInstruction,
  ScriptOwnerMarks,
  ScriptProgram,
  ScriptProgramWith,
} from "./program";

export { createScriptLog, createScriptTests } from "./log";
export type {
  ScriptLog,
  ScriptLogLine,
  ScriptLogListener,
  ScriptTestListener,
  ScriptTestResult,
  ScriptTests,
} from "./log";
export { scriptLogDuration, scriptLogNumber, scriptLogValue } from "./reports";
export { scriptGlideValue } from "./glide";
export type { ScriptGlide } from "./glide";

export { scriptAllToldStatus } from "./run";
export { SCRIPT_MESSAGE_DEPTH } from "./execute";
export { SCRIPT_SPY_ERRORS, SCRIPT_SPY_SECONDS } from "./spies";
export {
  idOfWho,
  SCRIPT_NO_THING,
  SCRIPT_SEED,
  SCRIPT_SHARED_VARIABLES_MOST,
  SCRIPT_SPIED_RULE,
  SCRIPT_TOLD_RULE,
} from "./turn";
