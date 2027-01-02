/**
 * Splat Script: a plain-words scripting language for games.
 *
 * Everything a host can use is named here. A file in this package that
 * isn't exported from this one is private, and can change at any time.
 */
export { createSplatScript, SCRIPT_SYNTAX_VERSION } from "./language";
export type { ScriptLanguageOptions, SplatScript } from "./language";
export { SCRIPT_EXIT_CODES } from "./exits";
export type { ScriptEnding } from "./exits";
export { SCRIPT_FEATURES } from "./imports";
export type { ScriptFeature, ScriptSources } from "./imports";
export {
  isScriptFileNameWorkedOut,
  SCRIPT_FILE_ENDINGS,
  scriptFileNameProblem,
  scriptFileUses,
} from "./files";
export type { ScriptFileAs, ScriptFileRead, ScriptFileUse } from "./files";
export {
  isScriptWindowIcon,
  SCRIPT_WINDOW_DIRECTIONS,
  SCRIPT_WINDOW_EVENTS,
  SCRIPT_WINDOW_FACTS,
  SCRIPT_WINDOW_LIMITS,
  SCRIPT_WINDOW_PERSPECTIVES,
  SCRIPT_WINDOW_PICTURE_LETTERS,
  SCRIPT_WINDOW_PLACED,
  SCRIPT_WINDOW_SETTINGS,
  SCRIPT_WINDOW_SHOW,
  SCRIPT_WINDOW_STATES,
  SCRIPT_WINDOW_TITLE_LETTERS,
  scriptWindowColor,
  scriptWindowDirection,
  scriptWindowOpening,
  scriptWindowPicture,
  scriptWindowPlaced,
  scriptWindowState,
  scriptWindowTitle,
  scriptWindowWords,
} from "./window";
export { scriptWindowPictures } from "./check/window";
export type {
  ScriptWindowDef,
  ScriptWindowDirection,
  ScriptWindowFact,
  ScriptWindowLayout,
  ScriptWindowPerspective,
  ScriptWindowPlace,
  ScriptWindowPlaced,
  ScriptWindowSetting,
  ScriptWindowSettings,
  ScriptWindowState,
} from "./window";
export { strictSyntaxProblems } from "./strict-validation";
export type { StrictSyntaxProblem } from "./strict-validation";

export {
  defineVocabulary,
  SCRIPT_DEFAULT_LIMITS,
  vocabularyData,
  vocabularyProblems,
} from "./vocabulary";
export type {
  ColorsDef,
  EntityDef,
  PartsDef,
  PropertyDef,
  PropertyStepDef,
  ScriptLimits,
  ThingKindDef,
  MessageValueDef,
  Vocabulary,
  VocabularyHooks,
} from "./vocabulary";

export {
  fillScriptMessage,
  isHostMessageCode,
  isScriptLostProblem,
  scriptSaid,
} from "./problems";
export type {
  ScriptMessages,
  ScriptProblem,
  ScriptProblemData,
  ScriptSaid,
} from "./problems";
export { SCRIPT_MESSAGES, scriptOwnWords } from "./messages";
export type { ScriptMessageCode, ScriptSay } from "./messages";

export {
  SCRIPT_ANSWER_MAX_LETTERS,
  SCRIPT_CORE_ARG_LIMITS,
  SCRIPT_GLIDE_LIMITS,
  SCRIPT_GLIDES,
  SCRIPT_MODE_FOR_LIMITS,
  SCRIPT_REPEAT_FOREVER,
  SCRIPT_REPEAT_LIMITS,
  SCRIPT_VALUE_MAX_LETTERS,
  scriptArgLimits,
  scriptKindLimits,
  scriptListedWords,
  scriptOwnerIs,
  scriptOwnerKey,
  scriptOwnerOne,
  scriptOwnerThing,
  scriptOwnerTraits,
  scriptReadWords,
  scriptWordFits,
  scriptWordOf,
  scriptWordReads,
  scriptWordsFor,
  scriptWordWrongTrait,
} from "./words";
export type {
  ArgKindDef,
  OwnerTest,
  OwnerTraitDef,
  ScriptArgLimits,
  ScriptCoreArgKind,
  ScriptOwner,
  ScriptWordKind,
  WordDef,
} from "./words";

export {
  isScriptCoreWord,
  SCRIPT_CORE_WORD_LIST,
  SCRIPT_TEST_RULES,
  SCRIPT_CORE_WORDS,
} from "./core-words";
export type { ScriptCoreWordId } from "./core-words";

export {
  isNothing,
  isScriptList,
  isScriptNumeric,
  isScriptPointer,
  isScriptRecord,
  NOTHING,
  SCRIPT_LIST_MOST,
  scriptListHas,
  scriptListIndex,
  scriptListThings,
  scriptNameIndex,
  scriptNumber,
  scriptPointer,
  scriptValueKidName,
  scriptValuesCompare,
  scriptValueText,
  scriptValueType,
  scriptValueWritten,
} from "./values";
export type {
  ScriptList,
  ScriptListItem,
  ScriptLiteral,
  ScriptPointer,
  ScriptRecord,
  ScriptRecordValue,
  ScriptValue,
  ScriptValueCompare,
  ScriptValueType,
} from "./values";

export {
  SCRIPT_RECORD_DEPTH,
  SCRIPT_RECORD_MOST,
  scriptInside,
  scriptKeyOf,
  scriptValueJson,
  scriptWith,
  scriptWithout,
} from "./records";
export type { ScriptKey } from "./records";

export { pathVariable, readPathVariable, variablesRead } from "./paths";
export type { ScriptPath, ScriptPathStep } from "./paths";

export {
  amountText,
  clampAmount,
  editDistance,
  EVENT_STARTS,
  isEventWithoutWhen,
  isScriptValueAsIs,
  phraseTokens,
  readEmptyList,
  readScriptPhrase,
  SCRIPT_VALUE_WORDS,
  scriptAndList,
  scriptCatalogEntry,
  scriptCatalogNearest,
  scriptListOfNames,
  scriptChoicesFor,
  scriptOrList,
  scriptPhraseTrace,
  scriptSlotInPattern,
  SKIPPED_WORDS,
  wordAt,
} from "./phrases";
export type {
  LineText,
  PatternToken,
  PhraseHookLine,
  PhraseHookMatch,
  PhraseHookProblem,
  PhraseHooks,
  PhraseToken,
  ScriptArgs,
  ScriptCall,
  ScriptCoreArgs,
  ScriptNumberRef,
  ScriptPatternPart,
  ScriptPlainValue,
  ScriptValueArg,
} from "./phrases";

export {
  cleanScriptId,
  cleanScriptThing,
  idParts,
  SCRIPT_ID_MAX,
  SCRIPT_ME_ID,
  scriptIdKey,
  scriptThingKey,
  scriptThingShown,
  scriptVariableId,
  variableOfScriptId,
} from "./ids";

export {
  commentStart,
  lexScript,
  lexStrictScript,
  PROPERTY_VARIABLE,
  propertyVariable,
  readPropertyVariable,
  readTheirVariable,
  readMessageVariable,
  sameScriptWho,
  SCRIPT_PLAIN_AT,
  SCRIPT_PLAIN_BRACKET,
  SCRIPT_PLAIN_WORD,
  SCRIPT_RESULT_MARK,
  SCRIPT_VARIABLE_MAX,
  SCRIPT_WRITTEN_MARK,
  scriptLongQuoteIndents,
  scriptLongQuotes,
  scriptMaskedLines,
  scriptMaskedSource,
  scriptPropertyShown,
  scriptQuotedParts,
  scriptQuotedText,
  scriptMessageValues,
  scriptVariableShown,
  scriptWhoOfId,
  scriptWhoShown,
  scriptWords,
  SHARED_VARIABLE,
  THEIR_VARIABLE,
  THEIR_VARIABLE_IN_WORDS,
  theirVariable,
  SENDER_ID_KEY,
  MESSAGE_TARGET_KEY,
  FAMILY_ID_KEY,
  SIBLINGS_ID_KEY,
  SCRIPT_TAKEN_IDS,
  MESSAGE_VARIABLE,
  messageOwnOf,
  messageOwnRead,
  messageWrittenRead,
  messageWrittenSource,
  messageValueOf,
  messageVariableShown,
} from "./lexer";
export type {
  ScriptLexed,
  ScriptLongQuote,
  ScriptPropertyValue,
  ScriptWho,
  ScriptWritten,
  ScriptWrittenSpan,
  StrictScriptLexed,
} from "./lexer";

export type {
  FunctionArg,
  ScriptLexProblem,
  ScriptRawToken,
  ScriptSymbolToken,
  ScriptToken,
  StrictScriptLexProblem,
  StrictScriptOperator,
  StrictScriptToken,
} from "./tokens";

export {
  foldScriptMath,
  isScriptCallGroup,
  isScriptMath,
  SCRIPT_MATH_MAX_DEPTH,
  scriptMathDividesByZero,
  scriptMathShown,
  scriptMathValue,
  scriptMathVariables,
  scriptTokenVariables,
} from "./math";
export type {
  ScriptCallGroup,
  ScriptMath,
  ScriptMathSide,
  ScriptMathSign,
} from "./math";

export {
  isTimingKeyword,
  readTimingFunction,
  SCRIPT_TIMING_FUNCTIONS,
  SCRIPT_TIMING_KEYWORDS,
  SCRIPT_TIMING_WORDS,
  scriptTimingValue,
  timingText,
} from "./timing";
export type {
  ScriptFunctionToken,
  ScriptTiming,
  StepsPosition,
  TimingRead,
} from "./timing";

export {
  compareWords,
  firstWord,
  groupLines,
  isElseLine,
  isEndLine,
  isEventLine,
  isIfLine,
  isLearnLine,
  isLookLine,
  isRepeatLine,
  isWordToken,
  scopedVariables,
  scriptLogLead,
} from "./lines";
export type { ScriptLine } from "./lines";

export {
  readScriptTree,
  scriptTreeHead,
  scriptTreeLines,
  scriptTreeText,
} from "./tree";
export type {
  ScriptTree,
  ScriptTreeBody,
  ScriptTreeLine,
  ScriptTreeNode,
} from "./tree";

export {
  isPlainListOf,
  isScriptListType,
  isThingListType,
  joinScriptTypes,
  SCRIPT_THING,
  scriptItemType,
  scriptListTypeOf,
  scriptThingKindName,
  scriptTypeFits,
  scriptTypeName,
  scriptTypePointer,
} from "./types";
export type { ScriptListOf, ScriptType } from "./types";

export {
  isScriptTimeZone,
  readScriptBuiltin,
  SCRIPT_BUILTINS,
  SCRIPT_FILE_BUILTINS,
  SCRIPT_FILTERS,
  scriptBuiltinName,
  scriptBuiltinNameClash,
  scriptBuiltinSameName,
  scriptBuiltinNamed,
  scriptBuiltinOf,
  scriptBuiltinType,
  scriptBuiltinValue,
  scriptBuiltinWants,
  scriptBuiltinWritten,
  scriptFilterNamed,
  scriptFilterNames,
  scriptFilterWords,
} from "./builtins";
export type {
  ScriptBuiltinId,
  ScriptBuiltinParam,
  ScriptBuiltinWord,
} from "./builtins";

export {
  readScriptCondition,
  scriptConditionValue,
  SCRIPT_COMPARES,
  scriptCheckNumberToEnd,
  scriptChecksFor,
  scriptCoreCheck,
  scriptCompareAt,
} from "./conditions";
export type {
  CheckDef,
  CheckHookLine,
  CheckHookProblem,
  CheckHooks,
  ScriptCheckMarks,
  ScriptCompare,
  ScriptCondition,
  ScriptConditionExpression,
  ScriptConditionAtom,
  ScriptCoreCheck,
  ScriptGameCheck,
} from "./conditions";

export { SCRIPT_WORD_DEPTH } from "./ast";
export type {
  ParsedScript,
  ScriptBreak,
  ScriptCommand,
  ScriptCounter,
  ScriptFamilyRule,
  ScriptOwnRule,
  ScriptRuleStart,
  ScriptIf,
  ScriptLearned,
  ScriptLinePart,
  ScriptOwnCall,
  ScriptLibrary,
  ScriptOwnWord,
  ScriptRepeat,
  ScriptRepeatTimes,
  ScriptReturn,
  ScriptRule,
  ScriptStatement,
  ScriptStopMessage,
  ScriptTell,
  ScriptBroadcast,
} from "./ast";

export type {
  LineHooks,
  LineReading,
  ReviewHook,
  ScriptCheckName,
  ScriptIdEntry,
  ScriptIds,
  ScriptOwnVariable,
  ScriptReadContext,
  ScriptReview,
  ScriptScopes,
  ScriptTold,
  ScriptToldRead,
  ScriptMessageIndex,
} from "./reading";

export { scriptTestLines, scriptTestText } from "./test-text";

export {
  builtinClash,
  readLearnHeader,
  scriptLearnedFunctions,
  scriptLearns,
} from "./read/names";

export {
  scriptLineParts,
  scriptRuleKey,
  scriptMessageKey,
  valuesByName,
} from "./read/statement-helpers";

export { parseScript, scriptOwnVariables, scriptMessageIndex } from "./parse";
export {
  scriptOwnVariableTypes,
  scriptTypeProblems,
  scriptVariableSets,
  settleScriptTypes,
} from "./type-check";
export type {
  ScriptSetType,
  ScriptSettledTypes,
  ScriptTypeContext,
  ScriptTypedParts,
  ScriptTypeIndex,
  ScriptTypeSource,
  ScriptVariableSet,
} from "./type-check";

export { scriptEntityOf } from "./check/names";
export type { ScriptOwnMessages } from "./check/names";
export { eachScriptStatement } from "./check/steps";

export type { ScriptRedLines } from "./red-lines";

export type { RetiredWording, RetiredWords } from "./retired";

export {
  scriptEndsOf,
  scriptLineRoles,
  scriptRoleRuns,
  scriptRoles,
} from "./roles";
export type { ScriptEndOf, ScriptPartRole, ScriptRoleRun } from "./roles";

export { formatScript, SCRIPT_WRAP_LETTERS } from "./format";
export { scriptValueDumped } from "./dump";

export {
  blockKind,
  blockSegments,
  blocksToScript,
  blockTokenStart,
  scriptToBlocks,
} from "./blocks";
export type {
  BlockBody,
  BlockLine,
  BlockSegment,
  ScriptBlock,
  ScriptBlocks,
} from "./blocks";

export {
  blockEndings,
  numberSlot,
  scriptVariables,
  slotNumber,
  withLog,
  withSlot,
  withWords,
} from "./block-edits";
export type { BlockEnding, NumberSlot } from "./block-edits";

export {
  addBranch,
  addWords,
  blockById,
  blockId,
  blockOrder,
  blockPlace,
  blockText,
  canPlace,
  copyBlock,
  dragKind,
  firstLine,
  insertWords,
  moveBlock,
  movePlaces,
  placeNeighbours,
  placesFor,
  removeBlock,
  removeBranch,
  TOP,
  wordsKind,
  wordsToBlocks,
} from "./block-moves";
export type { BlockChange, BlockPlace, DragKind } from "./block-moves";
