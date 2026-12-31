import * as vscode from "vscode";

import { Checker, LANGUAGE, librariesOf } from "./checker";
import { completionsAt, type Completion } from "./complete";
import { hoverAt } from "./hover";
import { COLORED_ROLES, tokenTypeOf } from "./roles";
import { registerRunning } from "./run";
import { registerTesting } from "./testing";
import { roleTokens } from "./tokens";
import { Vocabularies } from "./vocabularies";
import { helpMarkdown } from "./words";

const SELECTOR: vscode.DocumentSelector = { language: LANGUAGE };

export function activate(context: vscode.ExtensionContext) {
  const vocabularies = new Vocabularies();
  context.subscriptions.push(
    vocabularies,
    new Checker(vocabularies),
    colors(vocabularies),
    autocomplete(vocabularies),
    vscode.languages.registerHoverProvider(SELECTOR, {
      async provideHover(document, { line, character }) {
        const splat = await vocabularies.of(document);
        if (!splat) return undefined;
        const found = hoverAt(
          splat,
          document.getText(),
          line,
          character,
          await librariesOf(splat, document),
        );
        return (
          found &&
          new vscode.Hover(
            found.help.map(
              (help) => new vscode.MarkdownString(helpMarkdown(help)),
            ),
            new vscode.Range(line, found.start, line, found.end),
          )
        );
      },
    }),
    ...registerRunning(),
    // The words for testing are the language's, so any game's words find them.
    ...registerTesting(vocabularies.splatLabs),
  );
}

/**
 * Colors a script by what Splat Script itself reads each part as. The
 * grammar in `syntaxes` colors it until this has run.
 */
function colors(vocabularies: Vocabularies): vscode.Disposable {
  const legend = new vscode.SemanticTokensLegend(
    COLORED_ROLES.map(tokenTypeOf),
  );
  return vscode.languages.registerDocumentSemanticTokensProvider(
    SELECTOR,
    {
      onDidChangeSemanticTokens: vocabularies.onDidChange,
      async provideDocumentSemanticTokens(document) {
        const splat =
          (await vocabularies.of(document)) ?? vocabularies.splatLabs;
        const builder = new vscode.SemanticTokensBuilder(legend);
        for (const token of roleTokens(splat, document.getText()))
          builder.push(
            token.line,
            token.start,
            token.length,
            COLORED_ROLES.indexOf(token.role),
          );
        return builder.build();
      },
    },
    legend,
  );
}

const KINDS: Record<
  Completion["kind"],
  keyof typeof vscode.CompletionItemKind
> = {
  event: "Event",
  step: "Method",
  setting: "Property",
  check: "Value",
  function: "Function",
  shape: "Keyword",
  variable: "Variable",
  id: "Reference",
};

function autocomplete(vocabularies: Vocabularies): vscode.Disposable {
  return vscode.languages.registerCompletionItemProvider(
    SELECTOR,
    {
      async provideCompletionItems(document, { line, character }) {
        const splat = await vocabularies.of(document);
        if (!splat) return [];
        const found = completionsAt(
          splat,
          document.getText(),
          line,
          character,
          await librariesOf(splat, document),
        );
        return found.map((each, index) => {
          const item = new vscode.CompletionItem(
            each.label,
            vscode.CompletionItemKind[KINDS[each.kind]],
          );
          item.insertText = new vscode.SnippetString(each.insert);
          item.range = new vscode.Range(line, each.start, line, each.end);
          item.sortText = String(index).padStart(4, "0");
          if (each.help)
            item.documentation = new vscode.MarkdownString(
              helpMarkdown(each.help),
            );
          return item;
        });
      },
    },
    // Phrases have spaces in them, and each word narrows what can follow.
    " ",
    "@",
    "{",
  );
}
