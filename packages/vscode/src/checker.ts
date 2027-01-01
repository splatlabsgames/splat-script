import type { ScriptSources, SplatScript } from "@splatlabsgames/splat-script";
import * as vscode from "vscode";

import { gameAround } from "./command-line";
import { type Family, familyFile, familyFrom, familyNamed } from "./families";
import { namesIn } from "./games";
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

/** What is in a script: as it is in the editor, or else saved. */
async function textAt(file: vscode.Uri): Promise<string | undefined> {
  const open = vscode.workspace.textDocuments.find(
    (other) => other.uri.toString() === file.toString(),
  );
  if (open) return open.getText();
  try {
    const bytes = await vscode.workspace.fs.readFile(file);
    return new TextDecoder().decode(bytes);
  } catch {
    return undefined; // It isn't there.
  }
}

/** The libraries a file imports, which are other files. */
export function librariesOf(
  splat: SplatScript,
  document: vscode.TextDocument,
): Promise<ScriptSources> {
  // One that isn't saved yet is in no folder.
  return librariesFor(
    splat,
    document.getText(),
    document.isUntitled ? undefined : document.uri,
  );
}

function librariesFor(
  splat: SplatScript,
  text: string,
  uri: vscode.Uri | undefined,
): Promise<ScriptSources> {
  return loadLibraries(splat, text, async (name) => {
    if (!uri) return undefined;
    const folder = uri.path.slice(0, uri.path.lastIndexOf("/"));
    const root = vscode.workspace.getWorkspaceFolder(uri)?.uri.path ?? folder;
    for (const each of libraryFolders(folder, root)) {
      const found = await textAt(
        uri.with({ path: `${each}/${name}.splatscript` }),
      );
      if (found !== undefined) return found;
    }
    return undefined;
  });
}

/** The family a file's script is in, from the "families" folder of its game. */
async function familyOf(
  splat: SplatScript,
  document: vscode.TextDocument,
): Promise<Family | undefined> {
  const name = familyNamed(splat, document.getText());
  if (name === undefined || document.isUntitled) return undefined;
  const { uri } = document;
  const look = namesIn(uri);
  const game = await gameAround(uri.path, look);
  if (game === undefined) return undefined;
  const folder = vscode.Uri.joinPath(uri.with({ path: game }), "families");
  const file = familyFile(name, await look(folder.path));
  if (file === undefined) return undefined;
  const found = vscode.Uri.joinPath(folder, file);
  const text = await textAt(found);
  if (text === undefined) return undefined;
  const sources = await librariesFor(splat, text, found);
  return familyFrom(splat, name, text, sources);
}

/** Shows the problems of every script that is open, and keeps them right. */
export class Checker implements vscode.Disposable {
  private readonly shown =
    vscode.languages.createDiagnosticCollection(LANGUAGE);
  private readonly waiting = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly parts: vscode.Disposable[];

  constructor(private readonly vocabularies: Vocabularies) {
    const files = vscode.workspace.createFileSystemWatcher("**/*.splatscript");
    const readers = () => this.checkAll(readsOthers);
    files.onDidCreate(readers);
    files.onDidChange(readers);
    files.onDidDelete(readers);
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
        // It may be a library or the family of another one that is open.
        this.checkAll((other) => other !== document && readsOthers(other));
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
    const [sources, family] = splat
      ? await Promise.all([
          librariesOf(splat, document),
          familyOf(splat, document),
        ])
      : [];
    // Closed or changed since: what it says now is checked by itself.
    if (document.isClosed || document.version !== version) return;
    this.shown.set(
      document.uri,
      splat
        ? fileProblems(splat, document.getText(), sources, family).map(
            diagnostic,
          )
        : [],
    );
  }

  dispose() {
    for (const timer of this.waiting.values()) clearTimeout(timer);
    this.waiting.clear();
    for (const part of this.parts) part.dispose();
  }
}

/** Whether a script is read with another: a library, or its family's. */
function readsOthers(document: vscode.TextDocument): boolean {
  return /^[ \t]*(?:(?:(?:log|debug)[ \t]+)?import|my[ \t]+family)\b/im.test(
    document.getText(),
  );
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
