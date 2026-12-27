import fs from "node:fs";
import { createRequire } from "node:module";

import {
  ROLE_LOOKS,
  type ColoredRole,
} from "@splatlabsgames/splat-script-highlight";
import oniguruma from "vscode-oniguruma";
import textmate from "vscode-textmate";

import { COLORED_ROLES } from "../../src/roles";

const require = createRequire(import.meta.url);
const file = (name: string) =>
  fs.readFileSync(new URL(`../../syntaxes/${name}`, import.meta.url), "utf8");

const GRAMMARS: Record<string, string> = {
  "source.splatscript": "splatscript.tmLanguage.json",
  "markdown.splatscript.codeblock": "markdown.tmLanguage.json",
};

/** VS Code's own grammar engine, with this extension's grammars. */
export async function loadGrammar(scopeName: string) {
  const wasm = fs.readFileSync(
    require.resolve("vscode-oniguruma/release/onig.wasm"),
  );
  await oniguruma.loadWASM(wasm);
  const registry = new textmate.Registry({
    onigLib: Promise.resolve({
      createOnigScanner: (sources) => new oniguruma.OnigScanner(sources),
      createOnigString: (text) => new oniguruma.OnigString(text),
    }),
    loadGrammar: async (scope) =>
      GRAMMARS[scope]
        ? textmate.parseRawGrammar(file(GRAMMARS[scope]), "grammar.json")
        : null,
  });
  const grammar = await registry.loadGrammar(scopeName);
  if (!grammar) throw new Error(`no grammar ${scopeName}`);
  /** The scopes of each letter of each line, the outermost first. */
  return (source: string): string[][][] => {
    let state = textmate.INITIAL;
    return source.split("\n").map((line) => {
      const read = grammar.tokenizeLine(line, state);
      state = read.ruleStack;
      return read.tokens.flatMap((token) =>
        Array.from(
          { length: Math.min(token.endIndex, line.length) - token.startIndex },
          () => token.scopes,
        ),
      );
    });
  };
}

const ROLE_OF = new Map(
  COLORED_ROLES.map((role) => [
    `${ROLE_LOOKS[role].scopes[0]}.splatscript`,
    role,
  ]),
);

/** The role a letter's innermost scope stands for. */
export function roleOf(scopes: readonly string[]): ColoredRole | "plain" {
  return ROLE_OF.get(scopes.at(-1)!) ?? "plain";
}
