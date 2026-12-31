import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";
import type { SplatScript } from "@splatlabsgames/splat-script";
import * as vscode from "vscode";

import { Games } from "./games";
import { splatFor, splatFromJson } from "./language";
import { WINDOWED } from "./terminal/vocabulary";

const SECTION = "splatScript";
const SETTING = "vocabulary";

/** Splat Script for each file, with the words of the game it is for. */
export class Vocabularies implements vscode.Disposable {
  readonly splatLabs = splatFor(SPLAT_LABS);
  /** For the scripts that the splat command runs. */
  private readonly terminal = splatFor(WINDOWED);

  private readonly games = new Games();

  private readonly loaded = new Map<string, Promise<SplatScript | undefined>>();
  private readonly watchers = new Map<string, vscode.Disposable>();
  private readonly changes = new vscode.EventEmitter<void>();
  private readonly settings: vscode.Disposable;
  /** The words files can be read with aren't what they were. */
  readonly onDidChange = this.changes.event;

  constructor() {
    this.games.onDidChange(() => this.changes.fire());
    this.settings = vscode.workspace.onDidChangeConfiguration((change) => {
      if (!change.affectsConfiguration(`${SECTION}.${SETTING}`)) return;
      this.forget();
      this.changes.fire();
    });
  }

  /** Splat Script for a file, or undefined when its game's words can't be read. */
  async of(document: vscode.TextDocument): Promise<SplatScript | undefined> {
    const path = vscode.workspace
      .getConfiguration(SECTION, document.uri)
      .get<string>(SETTING, "")
      .trim();
    if (path === "splat") return this.terminal;
    if (path === "splat-labs") return this.splatLabs;
    const folder = vscode.workspace.getWorkspaceFolder(document.uri);
    // Nobody has said, but only the splat command has games in folders.
    if (!path || !folder)
      return (await this.games.has(document)) ? this.terminal : this.splatLabs;
    const uri = vscode.Uri.joinPath(folder.uri, path);
    const key = uri.toString();
    let splat = this.loaded.get(key);
    if (!splat) {
      this.watch(uri);
      this.loaded.set(key, (splat = this.load(uri, path)));
    }
    return splat;
  }

  private async load(
    uri: vscode.Uri,
    path: string,
  ): Promise<SplatScript | undefined> {
    try {
      const bytes = await vscode.workspace.fs.readFile(uri);
      return splatFromJson(new TextDecoder().decode(bytes));
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      void vscode.window.showWarningMessage(
        `Splat Script can't read the vocabulary "${path}", so scripts aren't checked. ${why}`,
      );
      return undefined;
    }
  }

  private watch(uri: vscode.Uri) {
    const key = uri.toString();
    if (this.watchers.has(key)) return;
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(
        vscode.Uri.joinPath(uri, ".."),
        uri.path.slice(uri.path.lastIndexOf("/") + 1),
      ),
    );
    const changed = () => {
      this.loaded.delete(key);
      this.changes.fire();
    };
    watcher.onDidChange(changed);
    watcher.onDidCreate(changed);
    watcher.onDidDelete(changed);
    this.watchers.set(key, watcher);
  }

  private forget() {
    this.loaded.clear();
    for (const watcher of this.watchers.values()) watcher.dispose();
    this.watchers.clear();
  }

  dispose() {
    this.forget();
    this.settings.dispose();
    this.games.dispose();
    this.changes.dispose();
  }
}
