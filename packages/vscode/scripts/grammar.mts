/**
 * Writes the grammar, and the parts of package.json that name each token,
 * from the highlighter's rules and the vocabulary: `pnpm grammar`. A test
 * fails when what is committed isn't what this writes.
 *
 * The grammar colors a file before the parser has run, and colors scripts
 * in Markdown. The parser's tokens ask a theme for the same names, so a
 * file doesn't change color when they take over.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";
import {
  ROLE_LOOKS,
  shikiLanguage,
} from "@splatlabsgames/splat-script-highlight";

import { COLORED_ROLES, tokenTypeOf } from "../src/roles";

type Rule = Record<string, unknown>;

export function grammar(): Rule {
  const { displayName, scopeName, patterns, repository } =
    shikiLanguage(SPLAT_LABS);
  return { name: displayName, scopeName, patterns, repository };
}

/** Scripts in a Markdown file: ```splatscript. */
export function markdownGrammar(): Rule {
  return {
    scopeName: "markdown.splatscript.codeblock",
    injectionSelector: "L:text.html.markdown",
    patterns: [{ include: "#splatscript" }],
    repository: {
      splatscript: {
        name: "markup.fenced_code.block.markdown",
        begin:
          "(^|\\G)(\\s*)(`{3,}|~{3,})\\s*(?i:(splatscript)((?:\\s|[,{:?])[^`]*)?$)",
        beginCaptures: {
          3: { name: "punctuation.definition.markdown" },
          4: { name: "fenced_code.block.language.markdown" },
          5: { name: "fenced_code.block.language.attributes.markdown" },
        },
        end: "(^|\\G)(\\2|\\s{0,3})(\\3)\\s*$",
        endCaptures: { 3: { name: "punctuation.definition.markdown" } },
        patterns: [
          {
            begin: "(^|\\G)(\\s*)(.*)",
            while: "(^|\\G)(?!\\s*([`~]{3,})\\s*$)",
            contentName: "meta.embedded.block.splatscript",
            patterns: [{ include: "source.splatscript" }],
          },
        ],
      },
    },
  };
}

/** What package.json's `contributes` says about the parser's tokens. */
export function tokenContributions() {
  return {
    semanticTokenTypes: COLORED_ROLES.map((role) => ({
      id: tokenTypeOf(role),
      description: `Splat Script: ${ROLE_LOOKS[role].description}`,
    })),
    semanticTokenScopes: [
      {
        language: "splatscript",
        scopes: Object.fromEntries(
          COLORED_ROLES.map((role) => [
            tokenTypeOf(role),
            ROLE_LOOKS[role].scopes.map((each) => `${each}.splatscript`),
          ]),
        ),
      },
    ],
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = (file: string) => new URL(`../${file}`, import.meta.url);
  const write = (file: string, value: unknown) =>
    fs.writeFileSync(at(file), `${JSON.stringify(value, null, 2)}\n`);
  write("syntaxes/splatscript.tmLanguage.json", grammar());
  write("syntaxes/markdown.tmLanguage.json", markdownGrammar());
  const manifest = JSON.parse(fs.readFileSync(at("package.json"), "utf8"));
  Object.assign(manifest.contributes, tokenContributions());
  write("package.json", manifest);
}
