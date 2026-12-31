import type { SplatScript } from "@splatlabsgames/splat-script";
import * as vscode from "vscode";

import { jobFor } from "./command-line";
import { canStart, start } from "./computer";
import { commandOf, saveScripts, sayMissing } from "./run";
import {
  isOldSplat,
  lineReader,
  reportFrom,
  saysOf,
  testsIn,
  type Problem,
  type Tested,
} from "./tests";

const SCRIPTS = "**/*.splatscript";

/** The Testing panel: finds scripts' tests, and has splat run them. */
export function registerTesting(splat: SplatScript): vscode.Disposable[] {
  if (!canStart) return [];
  const panel = vscode.tests.createTestController(
    "splatscript",
    "Splat Script",
  );

  /** Lists the tests of a script as it is now, or takes it off the list. */
  function list(uri: vscode.Uri, text: string) {
    const tests = uri.scheme === "file" ? testsIn(splat, text) : [];
    if (!tests.length) return panel.items.delete(uri.toString());
    const file =
      panel.items.get(uri.toString()) ??
      panel.createTestItem(
        uri.toString(),
        vscode.workspace.asRelativePath(uri),
        uri,
      );
    file.children.replace(
      tests.map(({ name, line }) => {
        const id = name === undefined ? "when testing" : `"${name}"`;
        const item =
          file.children.get(id) ??
          panel.createTestItem(id, name ?? "when testing", uri);
        item.range = new vscode.Range(line - 1, 0, line - 1, 0);
        return item;
      }),
    );
    panel.items.add(file);
  }

  async function listFile(uri: vscode.Uri) {
    // What is typed counts, before it is saved.
    const open = vscode.workspace.textDocuments.find(
      (each) => each.uri.toString() === uri.toString(),
    );
    try {
      list(
        uri,
        open?.getText() ??
          new TextDecoder().decode(await vscode.workspace.fs.readFile(uri)),
      );
    } catch {
      panel.items.delete(uri.toString());
    }
  }

  async function listAll() {
    const found = await vscode.workspace.findFiles(
      SCRIPTS,
      "**/{node_modules,.*}/**",
    );
    await Promise.all(found.map(listFile));
  }

  const watcher = vscode.workspace.createFileSystemWatcher(SCRIPTS);
  const isListed = ({ path }: vscode.Uri) =>
    !/\/(node_modules|\.[^/]*)\//.test(path);
  const changed = (uri: vscode.Uri) => {
    if (isListed(uri)) void listFile(uri);
  };
  const typed = (document: vscode.TextDocument) => {
    if (document.languageId === "splatscript" && isListed(document.uri))
      list(document.uri, document.getText());
  };
  watcher.onDidCreate(changed);
  watcher.onDidChange(changed);
  watcher.onDidDelete((uri) => panel.items.delete(uri.toString()));
  vscode.workspace.textDocuments.forEach(typed);
  panel.refreshHandler = listAll;
  void listAll();

  panel.createRunProfile(
    "Run",
    vscode.TestRunProfileKind.Run,
    (request, token) => runAll(panel, request, token),
    true,
  );
  return [
    panel,
    watcher,
    vscode.workspace.onDidOpenTextDocument(typed),
    vscode.workspace.onDidChangeTextDocument(({ document }) => typed(document)),
  ];
}

/** A script to test: the tests in it that were asked for. */
type Wanted = { file: vscode.TestItem; tests: vscode.TestItem[] };

/** What a request asks for, script by script. */
function wantedOf(
  panel: vscode.TestController,
  { include, exclude = [] }: vscode.TestRunRequest,
): Wanted[] {
  const all = new Map<string, Wanted>();
  const add = (item: vscode.TestItem) => {
    if (exclude.includes(item)) return;
    if (!item.parent) return item.children.forEach(add);
    const file = item.parent;
    if (exclude.includes(file)) return;
    const wanted = all.get(file.id) ?? { file, tests: [] };
    if (!wanted.tests.includes(item)) wanted.tests.push(item);
    all.set(file.id, wanted);
  };
  if (include) include.forEach(add);
  else panel.items.forEach(add);
  return [...all.values()];
}

async function runAll(
  panel: vscode.TestController,
  request: vscode.TestRunRequest,
  token: vscode.CancellationToken,
) {
  if (!vscode.workspace.isTrusted) {
    void vscode.window.showWarningMessage(
      "Trust this folder first, to test the scripts in it.",
    );
    return;
  }
  if (!(await saveScripts())) return;
  const run = panel.createTestRun(request);
  const wanted = wantedOf(panel, request);
  wanted.forEach(({ tests }) => tests.forEach((test) => run.enqueued(test)));
  try {
    for (const { file, tests } of wanted) {
      // Each script starts splat once, unless only some of its tests are wanted.
      const goes =
        tests.length === file.children.size
          ? [tests]
          : tests.map((test) => [test]);
      for (const go of goes) {
        if (token.isCancellationRequested) return;
        if (!(await runSome(run, token, file, go))) return;
      }
    }
  } finally {
    run.end();
  }
}

/**
 * Tests a script: all of its tests at once, or one of them.
 * False: splat can't be used, so there is no point in going on.
 */
async function runSome(
  run: vscode.TestRun,
  token: vscode.CancellationToken,
  file: vscode.TestItem,
  tests: vscode.TestItem[],
): Promise<boolean> {
  const whole = tests.length === file.children.size;
  const uri = file.uri!;
  const job = await jobFor("test", uri.path, async () => []);
  const folder = uri.with({ path: job.folder });
  const placeOf = (name: string, line: number, from = 1, to = from) =>
    new vscode.Location(
      vscode.Uri.joinPath(folder, name.replace(/\\/g, "/")),
      new vscode.Range(line - 1, from - 1, line - 1, to - 1),
    );
  const byLine = new Map(
    tests.map((test) => [test.range!.start.line + 1, test]),
  );
  const write = (text: string) => run.appendOutput(`${text}\r\n`);
  const fail = (text: string) =>
    tests.forEach((test) => run.errored(test, new vscode.TestMessage(text)));
  tests.forEach((test) => run.started(test));
  /** What went wrong in each item. One that went well has nothing here. */
  const wrong = new Map<vscode.TestItem, vscode.TestMessage[]>();
  const done = new Set<vscode.TestItem>();
  const problems: vscode.TestMessage[] = [];

  const take = ({ file: script, tests: went }: Tested) => {
    for (const test of went) {
      write(`${script}: ${test.passed ? "passed" : "failed"}  ${test.name}`);
      // A family's tests, and the rules around a script's, are the script's.
      const isHere =
        !test.around && placeOf(test.file, 1).uri.toString() === uri.toString();
      const item = isHere ? byLine.get(test.line) : undefined;
      if (item) done.add(item);
      if (test.passed) continue;
      const messages = test.checks.flatMap((check) => {
        const says = saysOf(check);
        if (says === undefined) return [];
        const message = new vscode.TestMessage(says);
        message.location = check.file
          ? placeOf(check.file, check.line ?? 1)
          : placeOf(test.file, test.line);
        return [message];
      });
      if (test.why) {
        const message = new vscode.TestMessage(
          item ? test.why : `${test.name}: ${test.why}`,
        );
        message.location = placeOf(test.file, test.line);
        messages.unshift(message);
      }
      messages.forEach(({ message }) => write(`    ${String(message)}`));
      const at = item ?? file;
      wrong.set(at, [...(wrong.get(at) ?? []), ...messages]);
    }
  };
  const takeProblem = (problem: Problem) => {
    const message = new vscode.TestMessage(
      problem.suggestion
        ? `${problem.message}\nTry: ${problem.suggestion.trim()}`
        : problem.message,
    );
    if (problem.line)
      message.location = placeOf(
        problem.file,
        problem.line,
        problem.column,
        problem.endColumn,
      );
    problems.push(message);
    write(`${problem.file}:${problem.line ?? 1}: ${problem.message}`);
  };
  const lines = lineReader((line) => {
    const report = reportFrom(line);
    if (report?.is === "tested") take(report);
    else if (report?.is === "problem") takeProblem(report);
    else if (report?.is === "line") write(report.text);
  });

  const [verb, ...rest] = job.args;
  let stopping: vscode.Disposable | undefined;
  const ended = await start(
    commandOf(uri),
    [
      verb!,
      "--json",
      "--debug",
      ...(whole ? [] : ["--line", String(tests[0]!.range!.start.line + 1)]),
      ...rest,
    ],
    folder.fsPath,
    (text) => lines.add(text),
    (stop) => {
      stopping = token.onCancellationRequested(stop);
      if (token.isCancellationRequested) stop();
    },
  );
  lines.end();
  stopping?.dispose();

  if (token.isCancellationRequested) {
    tests.forEach((test) => run.skipped(test));
    return false;
  }
  if (ended.missing) {
    fail("The splat command wasn't found.");
    void sayMissing();
    return false;
  }
  if (isOldSplat(ended.said)) {
    fail(
      "This splat command is too old to be tested with here. Update it: npm install --global splatscript@latest",
    );
    return false;
  }
  if (ended.said) write(ended.said.trim().replace(/\n/g, "\r\n"));
  for (const test of tests) {
    const messages = wrong.get(test);
    if (messages) run.failed(test, messages);
    else if (done.has(test)) run.passed(test);
    else
      run.errored(
        test,
        problems.length
          ? problems
          : new vscode.TestMessage(ended.said.trim() || "It wasn't tested."),
      );
  }
  const others = wrong.get(file);
  if (others) run.failed(file, others);
  return true;
}
