import type { ScriptSources, SplatScript } from "@splatlabsgames/splat-script";
import * as vscode from "vscode";

import { libraryFolders, loadLibraries } from "./libraries";
import { fileProblems, type FileProblem } from "./problems";
import type { Vocabularies } from "./vocabularies";

export const LANGUAGE = "splatscript";

/** How long to wait after a change, so a script isn't read at every key. */
const WAIT = 300;

const SEVERITIES: Record<
  FileProblem["severity"],
  keyof typeof vscode.DiagnosticSeverity
> = { error: "Error", warning: "Warning", tip: "Information" };

/** The libraries a file imports: other files, as they are in the editor or saved. */
export function librariesOf(
  splat: SplatScript,
  document: vscode.TextDocument,
): Promise<ScriptSources> {
  const { uri } = document;
  const folder = uri.path.slice(0, uri.path.lastIndexOf("/"));
  const root = vscode.workspace.getWorkspaceFolder(uri)?.uri.path ?? folder;
  return loadLibraries(splat, document.getText(), async (name) => {
    // One that isn't saved yet is in no folder.
    if (document.isUntitled) return undefined;
    for (const each of libraryFolders(folder, root)) {
      const file = uri.with({ path: `${each}/${name}.splatscript` });
      const open = vscode.workspace.textDocuments.find(
        (other) => other.uri.toString() === file.toString(),
      );
      if (open) return open.getText();
      try {
        const bytes = await vscode.workspace.fs.readFile(file);
        return new TextDecoder().decode(bytes);
      } catch {
        // Not in this folder.
      }
    }
    return undefined;
  });
}

/** Shows the problems of every script that is open, and keeps them right. */
export class Checker implements vscode.Disposable {
  private readonly shown =
    vscode.languages.createDiagnosticCollection(LANGUAGE);
  private readonly waiting = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly parts: vscode.Disposable[];

  constructor(private readonly vocabularies: Vocabularies) {
    const files = vscode.workspace.createFileSystemWatcher("**/*.splatscript");
    const importers = () => this.checkAll(importsSome);
    files.onDidCreate(importers);
    files.onDidChange(importers);
    files.onDidDelete(importers);
    this.parts = [
      this.shown,
      files,
      vocabularies.onDidChange(() => this.checkAll()),
      vscode.workspace.onDidOpenTextDocument((document) =>
        this.check(document, 0),
      ),
      vscode.workspace.onDidChangeTextDocument(({ document }) => {
        if (document.languageId !== LANGUAGE) return;
        this.check(document);
        // It may be a library of another one that is open.
        this.checkAll((other) => other !== document && importsSome(other));
      }),
      vscode.workspace.onDidCloseTextDocument((document) => {
        this.stop(document);
        this.shown.delete(document.uri);
      }),
    ];
    this.checkAll(() => true, 0);
  }

  private checkAll(
    which: (document: vscode.TextDocument) => boolean = () => true,
    wait = WAIT,
  ) {
    for (const document of vscode.workspace.textDocuments)
      if (document.languageId === LANGUAGE && which(document))
        this.check(document, wait);
  }

  private check(document: vscode.TextDocument, wait = WAIT) {
    if (document.languageId !== LANGUAGE) return;
    // The old side of a comparison can't be put right.
    if (vscode.workspace.fs.isWritableFileSystem(document.uri.scheme) === false)
      return;
    this.stop(document);
    const key = document.uri.toString();
    const timer = setTimeout(() => {
      this.waiting.delete(key);
      void this.show(document);
    }, wait);
    this.waiting.set(key, timer);
  }

  private stop(document: vscode.TextDocument) {
    const key = document.uri.toString();
    clearTimeout(this.waiting.get(key));
    this.waiting.delete(key);
  }

  private async show(document: vscode.TextDocument) {
    const { version } = document;
    const splat = await this.vocabularies.of(document);
    const sources = splat && (await librariesOf(splat, document));
    // Closed or changed since: what it says now is checked by itself.
    if (document.isClosed || document.version !== version) return;
    this.shown.set(
      document.uri,
      splat
        ? fileProblems(splat, document.getText(), sources).map(diagnostic)
        : [],
    );
  }

  dispose() {
    for (const timer of this.waiting.values()) clearTimeout(timer);
    this.waiting.clear();
    for (const part of this.parts) part.dispose();
  }
}

function importsSome(document: vscode.TextDocument): boolean {
  return /^[ \t]*(?:(?:log|debug)[ \t]+)?import\b/im.test(document.getText());
}

function diagnostic(problem: FileProblem): vscode.Diagnostic {
  const { line, start, end, message, severity, code } = problem;
  const shown = new vscode.Diagnostic(
    new vscode.Range(line, start, line, end),
    message,
    vscode.DiagnosticSeverity[SEVERITIES[severity]],
  );
  shown.source = "Splat Script";
  if (code) shown.code = code;
  return shown;
}
