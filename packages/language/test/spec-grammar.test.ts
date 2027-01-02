import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { createSplatScript, SCRIPT_FEATURES } from "../src/index";
import scriptsRead from "./fixtures/scripts.json";
import { ARENA_VOCABULARY, FLAT_GUARD } from "./fixtures/arena-vocabulary";
import {
  SPEC_GAME,
  SPEC_IDS,
  SPEC_OWNERS,
  type SpecOwner,
} from "./fixtures/spec-game";
import { specOwnerOf, specPages, specScripts } from "../spec-tools/pages";
import {
  readSpecGrammar,
  specGrammarAllows,
  specGrammarNames,
  specTokens,
  withOldLists,
} from "./support/spec-grammar";
import { specGrammar } from "./support/spec-tables";

// The grammar in the language specification is run on real scripts: it
// must allow every one the parser reads with no error, and not one whose
// shape the parser says is wrong.

const SPEC = path.join(path.dirname(fileURLToPath(import.meta.url)), "../spec");

/** What the parser says of a script the grammar must not allow. */
// Legacy spellings remain in the corpus only as rejection cases. Current
// positive fixtures were converted with execution-tree equivalence checks.
const WRONG_SHAPE = new Set([
  "end.nothing-to-close",
  "else.no-if",
  "if.one-else",
  "if.else-alone",
  "if.outside-rule",
  "learn.needs-end",
  "learn.needs-name",
  "learn.values-commas",
  "repeat.needs-end",
  "check.empty",
  "check.and-or",
  "check.missing-part",
  "strict.block.end",
  "strict.end.stray",
  "strict.end.label",
  "strict.else.stray",
]);

const pages = specPages(SPEC);
const onPage = readSpecGrammar(specGrammar(pages));
// The old scripts in the tests have lists with bare commas, which still
// read. The page has only lists in square brackets.
const grammar = readSpecGrammar(withOldLists(specGrammar(pages)));
const village = createSplatScript(SPEC_GAME, { features: SCRIPT_FEATURES });
const arena = createSplatScript(ARENA_VOCABULARY);

const allows = (source: string) =>
  specGrammarAllows(grammar, specTokens(source));

test("every rule of the grammar is used, and every one used is there", () => {
  const named = specGrammarNames(onPage);
  assert.equal(onPage.has("old-list"), false);
  assert.deepEqual(
    [...onPage.keys()].filter((name) => name !== "script" && !named.has(name)),
    [],
  );
  assert.deepEqual(
    [...named].filter((name) => !onPage.has(name)),
    [],
  );
});

for (const [file, page] of pages)
  for (const {
    at,
    owner,
    scripts,
    libraries,
    families,
    skipsGrammar,
  } of specScripts(file, page)) {
    if (skipsGrammar) continue;
    test(`${at} fits the grammar if it reads`, () => {
      const sources = [
        ...scripts.map(({ who, source }) => ({
          source,
          owner: specOwnerOf(who, owner),
        })),
        ...[...libraries.values(), ...families.values()].map((source) => ({
          source,
          owner,
        })),
      ];
      for (const { source, owner: whose } of sources) {
        const { problems } = village.parseStrict(source, {
          owner: SPEC_OWNERS[whose as SpecOwner],
          ids: SPEC_IDS,
          sources: (name) => libraries.get(name),
        });
        const wrong = problems.find(({ code }) => WRONG_SHAPE.has(code!));
        const errors = problems.some(({ severity }) => severity === "error");
        if (wrong) assert.equal(allows(source).allowed, false, wrong.code!);
        else if (!errors) assert.deepEqual(allows(source), { allowed: true });
      }
    });
  }

test("the grammar says what the parser says of the tests' scripts", () => {
  let read = 0;
  let refused = 0;
  for (const source of scriptsRead) {
    const parsed = [
      village.parseStrict(source, { owner: SPEC_OWNERS.person }),
      village.parseStrict(source, { owner: SPEC_OWNERS.village }),
      arena.parseStrict(source, { owner: FLAT_GUARD }),
    ];
    const allowed = allows(source);
    if (
      parsed.some(({ problems }) =>
        problems.every(({ severity }) => severity !== "error"),
      )
    ) {
      read += 1;
      assert.deepEqual(allowed, { allowed: true }, source);
    } else if (
      parsed.every(({ problems }) =>
        problems.some(({ code }) => WRONG_SHAPE.has(code!)),
      )
    ) {
      refused += 1;
      assert.equal(allowed.allowed, false, source);
    }
  }
  assert.ok(read > 100, `${read} scripts read`);
  assert.ok(refused > 20, `${refused} scripts refused`);
});
