#!/usr/bin/env node
/// <reference types="node" />
/** Explicit local conversion. The normal parser and player never import this. */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { convertScript, type MigrationContext } from "../src/migration/convert";

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      json: { type: "boolean" },
      context: { type: "string" },
      from: { type: "string" },
      out: { type: "string" },
    },
  });
  if (values.help) {
    process.stdout.write(
      `Usage: splat-script-migrate [file|-] [--from 1|2] [--context module.mjs] [--out new-file] [--json]\n\nReads a file or stdin. --from is the syntax generation the script is of: 2 (the\ndefault) for one whose rules hear a "trigger", 1 for one written before 0.4.\nA context module exports default { vocabulary, reading },\nincluding the script owner's traits and any IDs or shared functions. It is local\nJavaScript and is executed only when explicitly supplied with --context.\n\nWithout a context, only the language's core words are known.\n--out creates a new file and never overwrites an existing file.\n--json prints the complete conversion report, including the original source.\nA conversion needing review exits with status 2 and is not written to --out.\n`,
    );
  } else {
    if (positionals.length > 1)
      throw new Error("Give one input file, or - for stdin.");
    if (values.json && values.out)
      throw new Error("Use --json or --out, not both.");
    if (values.from !== undefined && !["1", "2"].includes(values.from))
      throw new Error("--from is 1 or 2.");
    const input = positionals[0] ?? "-";
    const source = readFileSync(input === "-" ? 0 : resolve(input), "utf8");
    let context: MigrationContext = { reading: { owner: { traits: {} } } };
    if (values.context) {
      const loaded = await import(pathToFileURL(resolve(values.context)).href);
      if (!loaded.default?.reading?.owner?.traits)
        throw new Error(
          "The context module must export default { vocabulary, reading: { owner: { traits } } }.",
        );
      context = loaded.default;
    }
    const result = convertScript(source, {
      ...context,
      ...(values.from ? { from: Number(values.from) as 1 | 2 } : {}),
    });
    const ready =
      result.verified &&
      (result.status === "current" || result.status === "converted");
    if (values.json)
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    else if (ready) {
      if (values.out)
        writeFileSync(resolve(values.out), result.converted, {
          flag: "wx",
          mode: 0o600,
        });
      else
        process.stdout.write(
          result.converted.endsWith("\n")
            ? result.converted
            : `${result.converted}\n`,
        );
    } else {
      process.stderr.write(
        "Conversion needs review. Use --json to inspect the candidate and its notes.\n",
      );
      for (const note of [...result.notes, ...result.strictProblems])
        process.stderr.write(`Line ${note.line}: ${note.message}\n`);
    }
    if (!ready) process.exitCode = 2;
  }
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}
