import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";
import {
  createSplatScript,
  SCRIPT_FEATURES,
} from "@splatlabsgames/splat-script";
import * as vscode from "vscode";

import { COLORED_ROLES, tokenTypeOf } from "./roles";
import { roleTokens } from "./tokens";

const LANGUAGE = "splatscript";

/**
 * Colors a script by what Splat Script itself reads each part as. The
 * grammar in `syntaxes` colors it until this has run.
 */
export function activate(context: vscode.ExtensionContext) {
  // Splat Labs turns some of the language off, and other hosts don't. A file
  // doesn't say whose it is, so all of it gets its colors.
  const splat = createSplatScript(SPLAT_LABS, { features: SCRIPT_FEATURES });
  const legend = new vscode.SemanticTokensLegend(
    COLORED_ROLES.map(tokenTypeOf),
  );
  context.subscriptions.push(
    vscode.languages.registerDocumentSemanticTokensProvider(
      { language: LANGUAGE },
      {
        provideDocumentSemanticTokens(document) {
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
    ),
  );
}
