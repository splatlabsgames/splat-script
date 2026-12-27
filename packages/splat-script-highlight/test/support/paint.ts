import type { ScriptPartRole } from "@splatlabsgames/splat-script";
import hljs from "highlight.js/lib/core";
import { createHighlighterCoreSync } from "shiki/core";
import { createOnigurumaEngine } from "shiki/engine/oniguruma";

import { ROLE_LOOKS } from "../../src/looks";
import type { HighlightjsLanguageFn } from "../../src/to-highlightjs";
import type { ShikiLanguage } from "../../src/to-shiki";

/** The role of each letter of each line. */
export type Painted = ScriptPartRole[][];

const roles = Object.entries(ROLE_LOOKS) as [
  Exclude<ScriptPartRole, "plain">,
  (typeof ROLE_LOOKS)["step"],
][];

/** "title.function.step" is class="hljs-title function_ step__". */
const classOf = (name: string) =>
  name
    .split(".")
    .map((part, at) => (at ? part + "_".repeat(at) : `hljs-${part}`))
    .join(" ");
const BY_CLASS = new Map(
  roles.map(([role, look]) => [classOf(look.highlightjs), role]),
);
const BY_SCOPE = new Map(
  roles.map(([role, look]) => [`${look.scopes[0]}.splatscript`, role]),
);

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#x27;": "'",
};

/** Colors with highlight.js, and reads the roles back from its HTML. */
export function highlightjsPainter(language: HighlightjsLanguageFn) {
  const own = hljs.newInstance();
  own.registerLanguage("splatscript", language);
  return (source: string): Painted => {
    const { value } = own.highlight(source, { language: "splatscript" });
    const open: ScriptPartRole[] = [];
    const lines: Painted = [[]];
    for (const [piece, name] of value.matchAll(
      /<span class="([^"]*)">|<\/span>|&[^;]+;|[^<&]/g,
    )) {
      if (name !== undefined) {
        const role = BY_CLASS.get(name);
        if (!role) throw new Error(`no role has the class "${name}"`);
        open.push(role);
      } else if (piece === "</span>") open.pop();
      else if (piece === "\n") lines.push([]);
      else
        for (let i = 0; i < (ENTITIES[piece] ?? piece).length; i++)
          lines.at(-1)!.push(open.at(-1) ?? "plain");
    }
    return lines;
  };
}

const engine = await createOnigurumaEngine(import("shiki/wasm"));

/** Colors with Shiki, and reads the roles back from its scopes. */
export function shikiPainter(language: ShikiLanguage) {
  const shiki = createHighlighterCoreSync({
    langs: [language],
    themes: [{ name: "plain", settings: [] }],
    engine,
  });
  return (source: string): Painted =>
    shiki
      .codeToTokensBase(source, {
        lang: "splatscript",
        theme: "plain",
        includeExplanation: "scopeName",
      })
      .map((line) =>
        line
          .flatMap((token) => token.explanation ?? [])
          .flatMap(({ content, scopes }) =>
            Array.from(
              { length: content.length },
              () => BY_SCOPE.get(scopes.at(-1)!.scopeName) ?? "plain",
            ),
          ),
      );
}
