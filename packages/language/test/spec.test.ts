import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  createSplatScript,
  SCRIPT_FEATURES,
  SCRIPT_MESSAGES,
  scriptOwnVariables,
  scriptRuleKey,
  type ScriptScopes,
} from "../src/index";
import {
  SPEC_GAME,
  SPEC_IDS,
  SPEC_OWNERS,
  type SpecOwner,
} from "./fixtures/spec-game";
import { specOwnerOf, specPages, specScripts } from "../spec-tools/pages";
import {
  specGrammar,
  specSeverities,
  writeSpecTables,
} from "./support/spec-tables";

// The language specification (spec/*.md) says what this package does, so
// the package is held to it: every script on its pages is read, and gives
// just the problems the page says. player-spec.test.ts plays them.

const SPEC = path.join(path.dirname(fileURLToPath(import.meta.url)), "../spec");

const pages = specPages(SPEC);
const splat = createSplatScript(SPEC_GAME, { features: SCRIPT_FEATURES });
const scripts = [...pages].flatMap(([file, page]) => specScripts(file, page));

/** What a member's script is read with: what its family's script has. */
function shared(name: string, source: string): ScriptScopes {
  const read = splat.parseStrict(source, {
    owner: SPEC_OWNERS.person,
    ids: SPEC_IDS,
    scopes: { isFamily: true },
  });
  return {
    family: {
      name,
      words: read.words,
      rules: new Set(read.rules.map((each) => scriptRuleKey(each.event))),
      variables: scriptOwnVariables(splat, source),
    },
  };
}

/** The notes on a script, as a page writes them. */
function notes(
  source: string,
  owner: SpecOwner,
  libraries: ReadonlyMap<string, string> = new Map(),
  scopes?: ScriptScopes,
): string[] {
  return splat
    .parseStrict(source, {
      owner: SPEC_OWNERS[owner],
      ids: SPEC_IDS,
      variableTypes: [],
      sources: (name) => libraries.get(name),
      ...(scopes ? { scopes } : {}),
    })
    .problems.map(
      ({ severity, code, line }) => `${severity} ${code} on ${line}`,
    );
}

test("the specification has its pages, and scripts on them", () => {
  assert.ok(pages.size > 10);
  assert.ok(scripts.length > 40);
});

for (const {
  at,
  owner,
  scripts: cast,
  libraries,
  families,
  problems,
} of scripts)
  test(`${at} reads as the page says`, () => {
    assert.ok(Object.hasOwn(SPEC_OWNERS, owner), `${owner} owns scripts`);
    assert.deepEqual(
      [
        // A family's script first, then each member's with what it shares.
        ...[...families.values()].flatMap((source) =>
          notes(source, "person", libraries, { isFamily: true }),
        ),
        ...cast.flatMap(({ who, source, family }) =>
          notes(
            source,
            specOwnerOf(who, owner) as SpecOwner,
            libraries,
            family === undefined
              ? undefined
              : shared(family, families.get(family) ?? ""),
          ),
        ),
      ],
      problems,
    );
  });

test("the specification's tables are up to date (pnpm spec:tables)", () => {
  for (const [file, page] of writeSpecTables(pages))
    assert.equal(pages.get(file), page, `${file} has an old table`);
});

test("every note is as serious as the specification says", () => {
  const seen = [...pages.values()].join("\n");
  for (const [, severity, code] of seen.matchAll(
    /\b(error|warning|tip) ([a-z-]+\.[a-z-]+) on \d/g,
  ))
    assert.ok(
      specSeverities(code!).includes(severity as "error"),
      `${code} is listed as ${specSeverities(code!).join(" or ")}`,
    );
});

test("every problem code the pages name is one", () => {
  const files = /\.(md|mjs|ts|com|config)$/;
  const groups = new Set(
    Object.keys(SCRIPT_MESSAGES).map((code) => code.split(".")[0]),
  );
  for (const [file, page] of pages)
    for (const [, code] of page.matchAll(/`([a-z-]+\.[a-z-]+)`/g))
      if (!files.test(code!) && groups.has(code!.split(".")[0]))
        assert.ok(
          Object.hasOwn(SCRIPT_MESSAGES, code!),
          `${file} names ${code}`,
        );
});

test("the reserved words are the ones no function's name can start with", () => {
  const page = pages.get("12-reference.md")!;
  const listed =
    /\*\*These shape a script\*\*[^:]*:\n\n([^\n]*(?:\n[^\n]+)*)/.exec(
      page,
    )![1]!;
  const reserved = new Set(
    [...listed.matchAll(/`([a-z]+)`/g)].map(([, word]) => word!),
  );
  assert.ok(reserved.size > 10);
  // Every word the grammar has, so one that is missing from the list is found.
  const words = new Set(
    [...specGrammar(pages).matchAll(/"([a-z]+)"/g)].map(([, word]) => word!),
  );
  for (const word of [...reserved, ...words]) {
    const found = notes(`learn to ${word} zigzag\n  log "x"\nend`, "person");
    assert.equal(
      found.includes("error learn.name-shape-word on 1"),
      reserved.has(word),
      word,
    );
  }
});

test("every link between the pages leads somewhere", () => {
  const anchors = new Map(
    [...pages].map(([file, page]) => [
      file,
      new Set(
        [
          ...page.replace(/^```[\s\S]*?^```$/gm, "").matchAll(/^#+ (.+)$/gm),
        ].map(([, title]) =>
          title!
            .toLowerCase()
            .replace(/[^\p{L}\p{N} _-]/gu, "")
            .replaceAll(" ", "-"),
        ),
      ),
    ]),
  );
  for (const [file, page] of pages)
    for (const [, link] of page.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https?:|^\.\.\//.test(link!)) continue;
      const [to, anchor] = link!.split("#");
      const target = anchors.get(to || file);
      assert.ok(target, `${file} links to ${to}`);
      if (anchor) assert.ok(target.has(anchor), `${file} links to ${link}`);
    }
});
