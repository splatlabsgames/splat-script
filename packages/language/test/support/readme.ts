import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Runs a README's code, so what it shows a host is what happens. Its `ts`
 * blocks are one program, in order. Each package the program imports by
 * name is read from the source file given for it in `packages`, and what
 * the program makes (the names in `made`) is given back to look at.
 */
export async function runReadme(
  readmeFile: string,
  packages: Readonly<Record<string, string>>,
  made: readonly string[],
): Promise<Record<string, unknown>> {
  const code = readmeCode(fs.readFileSync(readmeFile, "utf8"));
  let program = code;
  for (const [name, source] of Object.entries(packages)) {
    const quoted = JSON.stringify(name);
    assert.ok(program.includes(quoted), `the README imports ${name}`);
    program = program
      .split(quoted)
      .join(JSON.stringify(pathToFileURL(source).href));
  }
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "splat-readme-"));
  try {
    const file = path.join(folder, "readme.mts");
    fs.writeFileSync(file, `${program}\nexport { ${made.join(", ")} };\n`);
    return (await import(pathToFileURL(file).href)) as Record<string, unknown>;
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** A README's `ts` blocks, joined in order. */
export function readmeCode(readme: string): string {
  const blocks = [...readme.matchAll(/```ts\n([\s\S]*?)```/g)].map(
    (match) => match[1],
  );
  assert.ok(blocks.length > 0, "the README has code blocks");
  return blocks.join("\n");
}
