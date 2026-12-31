import * as vscode from "vscode";

import { gameAround } from "./command-line";

/** The names of what is in a folder, on the same computer as `uri`. */
export function namesIn(uri: vscode.Uri) {
  return async (path: string): Promise<string[]> => {
    try {
      const entries = await vscode.workspace.fs.readDirectory(
        uri.with({ path }),
      );
      return entries.map(([name]) => name);
    } catch {
      return []; // A folder that can't be read has no game in it.
    }
  };
}

/** Knows which scripts are in a game that the splat command plays. */
export class Games implements vscode.Disposable {
  /** What is in each folder that was looked in. */
  private readonly folders = new Map<string, Promise<string[]>>();
  private readonly changes = new vscode.EventEmitter<void>();
  private readonly watcher = vscode.workspace.createFileSystemWatcher(
    "**/{game.splatscript,levels}",
    false,
    true,
  );
  /** A game has come or gone. */
  readonly onDidChange = this.changes.event;

  constructor() {
    const changed = () => {
      this.folders.clear();
      this.changes.fire();
    };
    this.watcher.onDidCreate(changed);
    this.watcher.onDidDelete(changed);
  }

  async has(document: vscode.TextDocument): Promise<boolean> {
    if (document.isUntitled) return false;
    const { uri } = document;
    const look = namesIn(uri);
    const game = await gameAround(uri.path, (path) => {
      const key = uri.with({ path }).toString();
      let names = this.folders.get(key);
      if (!names) this.folders.set(key, (names = look(path)));
      return names;
    });
    return game !== undefined;
  }

  dispose() {
    this.watcher.dispose();
    this.changes.dispose();
  }
}
