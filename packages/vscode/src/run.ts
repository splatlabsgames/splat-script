import * as vscode from "vscode";

import {
  commandFrom,
  isMissingCommand,
  isSafeName,
  jobFor,
  wordOf,
  type Verb,
} from "./command-line";

const INSTALL = "https://github.com/splatlabsgames/cli#install";
const SOURCE = "Splat Script";

/** Run and Test, which hand a script to the splat command in a terminal. */
export function registerRunning(): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand("splatScript.run", (uri?: vscode.Uri) =>
      start("run", uri),
    ),
    vscode.commands.registerCommand("splatScript.test", (uri?: vscode.Uri) =>
      start("test", uri),
    ),
    vscode.tasks.onDidEndTaskProcess(({ execution, exitCode }) => {
      if (execution.task.source === SOURCE && isMissingCommand(exitCode))
        void sayMissing();
    }),
  ];
}

async function start(verb: Verb, given?: vscode.Uri) {
  const uri = given ?? vscode.window.activeTextEditor?.document.uri;
  if (!uri) return;
  if (uri.scheme !== "file") {
    void vscode.window.showWarningMessage(
      "Save this script on your computer first. The splat command reads it from there.",
    );
    return;
  }
  if (!(await saveScripts())) return;

  const job = await jobFor(verb, uri.path, async (path) => {
    try {
      const entries = await vscode.workspace.fs.readDirectory(
        uri.with({ path }),
      );
      return entries.map(([name]) => name);
    } catch {
      return []; // A folder that can't be read has no game to play.
    }
  });
  if (!job.args.every(isSafeName)) {
    void vscode.window.showWarningMessage(
      "This script has a quote mark, a “%” or “${” in its file name. Rename it to run or test it here.",
    );
    return;
  }

  const project = vscode.workspace.getWorkspaceFolder(uri);
  const task = new vscode.Task(
    { type: "splatscript", command: verb },
    project ?? vscode.TaskScope.Workspace,
    `${verb} ${uri.path.slice(uri.path.lastIndexOf("/") + 1)}`,
    SOURCE,
    new vscode.ShellExecution(quoted(commandOf(uri)), job.args.map(quoted), {
      cwd: uri.with({ path: job.folder }).fsPath,
    }),
  );
  task.presentationOptions = {
    // A script can ask for something to be typed.
    focus: verb === "run",
    clear: true,
  };
  await vscode.tasks.executeTask(task);
}

/** Saves every script, as a game reads its others too. False: one wasn't. */
export async function saveScripts(): Promise<boolean> {
  const unsaved = vscode.workspace.textDocuments.filter(
    (each) =>
      each.isDirty &&
      each.uri.scheme === "file" &&
      each.languageId === "splatscript",
  );
  const saved = await Promise.all(unsaved.map((each) => each.save()));
  return !saved.includes(false);
}

/** The splat command to use for a script, from the setting. */
export function commandOf(uri: vscode.Uri): string {
  const project = vscode.workspace.getWorkspaceFolder(uri);
  return commandFrom(
    vscode.workspace
      .getConfiguration("splatScript", uri)
      .get<string>("splatPath", ""),
    (path) => (project ? vscode.Uri.joinPath(project.uri, path).fsPath : path),
  );
}

function quoted(text: string): string | vscode.ShellQuotedString {
  const word = wordOf(text);
  return word.quote
    ? { value: word.text, quoting: vscode.ShellQuoting.Strong }
    : word.text;
}

export async function sayMissing() {
  const setting = "Open the setting";
  const install = "How to install it";
  const picked = await vscode.window.showErrorMessage(
    "The splat command wasn't found. Install it, or say where it is in the setting “splatScript.splatPath”.",
    install,
    setting,
  );
  if (picked === setting)
    await vscode.commands.executeCommand(
      "workbench.action.openSettings",
      "splatScript.splatPath",
    );
  if (picked === install)
    await vscode.env.openExternal(vscode.Uri.parse(INSTALL));
}
