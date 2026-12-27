/**
 * The rules that keep a public Splat Script package free of the private
 * game (see README.md), for that package's own tests. They are about the
 * source files themselves, so they are checked as text.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function sourceFiles(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? sourceFiles(path.join(dir, entry.name))
        : entry.name.endsWith(".ts")
          ? [path.join(dir, entry.name)]
          : [],
    );
}

/**
 * What a file imports or exports from: the text between the quotes. (Not
 * `took over from "${name}"`, in a message.)
 */
function importedFrom(source: string): string[] {
  return [
    ...source.matchAll(/\bfrom\s+["']([^"'${]+)["']/g),
    ...source.matchAll(/\bimport\s*\(\s*["']([^"']+)["']/g),
    ...source.matchAll(/^\s*import\s+["']([^"']+)["']/gm),
  ].map((match) => match[1]!);
}

/** Fails unless `src` has an index.ts: so the other checks check something. */
export function assertHasSource(src: string) {
  assert.ok(sourceFiles(src).some((file) => file.endsWith("index.ts")));
}

/**
 * Fails when a file in `src` imports anything but another file in `src`,
 * or one of the packages in `packages`.
 */
export function assertImportsStayInside(
  src: string,
  packages: readonly string[] = [],
) {
  for (const file of sourceFiles(src)) {
    const name = path.relative(src, file);
    for (const from of importedFrom(fs.readFileSync(file, "utf8"))) {
      if (packages.includes(from)) continue;
      assert.ok(
        from.startsWith("."),
        `${name} imports "${from}": src can import only its own files${packages.length ? ` and ${packages.join(", ")}` : ""}.`,
      );
      const target = path.resolve(path.dirname(file), from);
      assert.ok(
        target.startsWith(src + path.sep),
        `${name} imports "${from}", which is outside src.`,
      );
    }
  }
}

/** Fails when a comment in `src` points at a plan that isn't published. */
export function assertNoPrivatePlans(src: string) {
  for (const file of sourceFiles(src))
    assert.doesNotMatch(
      fs.readFileSync(file, "utf8"),
      /SCRATCH\.md/,
      `${path.relative(src, file)} names a .SCRATCH.md plan. Say what it says in the comment instead.`,
    );
}

/** Fails when a public entry exports with `export *`. */
export function assertEntryNamesExports(src: string, entry = "index.ts") {
  assert.doesNotMatch(
    fs.readFileSync(path.join(src, entry), "utf8"),
    /export\s+\*/,
    `${entry} lists what is public by name: no \`export *\`.`,
  );
}
