import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../cli/migrate.ts", import.meta.url));
const legacy = 'when "go"\n  @n is 1\n  log "@n"';

test("the CLI converts stdin with the shared converter", () => {
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", cli, "--from", "1"],
    { input: legacy, encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'when "go"\n  @n = 1\n  log "@n"\nend\n');
});

test("the CLI takes a script of generation 2 unless it is told otherwise", () => {
  const run = (...flags: string[]) =>
    spawnSync(process.execPath, ["--import", "tsx", cli, ...flags], {
      input: 'when "go"\n  trigger "gone" with trigger @n\nend',
      encoding: "utf8",
      timeout: 10_000,
    });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    'when "go"\n  broadcast "gone" with message @n\nend\n',
  );
  assert.equal(run("--from", "2").stdout, result.stdout);
  const wrong = run("--from", "3");
  assert.equal(wrong.status, 1);
  assert.equal(wrong.stderr, "--from is 1 or 2.\n");
});

test("the CLI preserves existing files and refuses unvalidated output", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "splat-cli-"));
  try {
    const output = path.join(directory, "personal.splat");
    writeFileSync(output, "keep this original");
    const exists = spawnSync(
      process.execPath,
      ["--import", "tsx", cli, "--from", "1", "--out", output],
      { input: legacy, encoding: "utf8", timeout: 10_000 },
    );
    assert.equal(exists.status, 1);
    assert.equal(readFileSync(output, "utf8"), "keep this original");
    const invalid = spawnSync(
      process.execPath,
      ["--import", "tsx", cli, "--out", output],
      {
        input: 'when "go"\n  unknown step\nend',
        encoding: "utf8",
        timeout: 10_000,
      },
    );
    assert.equal(invalid.status, 2, invalid.stderr);
    assert.equal(readFileSync(output, "utf8"), "keep this original");
    assert.equal(invalid.stdout, "");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the CLI loads an explicit owner vocabulary and reports original text", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "splat-cli-context-"));
  try {
    const context = path.join(directory, "context.mjs");
    writeFileSync(
      context,
      'export default { vocabulary: { name: "toy", words: [{ id: "wave", kind: "step", patterns: ["wave"], example: "wave", help: "Wave." }] }, reading: { owner: { traits: {} } } };',
    );
    const source = 'when "go"\n  wave';
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", cli, "--from", "1", "--context", context, "--json"],
      { input: source, encoding: "utf8", timeout: 10_000 },
    );
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.source, source);
    assert.equal(report.status, "converted");
    assert.equal(report.converted, source + "\nend");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
