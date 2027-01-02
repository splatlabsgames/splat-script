/**
 * Checks what npm would get, not what the workspace uses: packs a package,
 * installs the tarball into an empty project in a temp folder, and uses it
 * there as a customer would (import, require, and TypeScript types).
 *
 * The workspace reads `src` directly, so only this catches a build or an
 * `exports` map that doesn't work once published. Each package's
 * `scripts/smoke-packed.mjs` says what to run.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

import ts from "typescript";

function run(command, args, cwd) {
  try {
    return execFileSync(command, args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    process.stderr.write(`${error.stdout ?? ""}${error.stderr ?? ""}`);
    throw new Error(`${command} ${args.join(" ")} failed`);
  }
}

/** A program without its types, for a Node that can't leave them out. */
function withoutTypes(program) {
  return ts.transpileModule(program, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
}

function step(label) {
  console.log(`smoke: ${label}`);
}

function packageJson(dir) {
  return JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
}

/** Packs a package (which builds it first) and gives its tarball's path. */
function pack(packageDir, into) {
  const before = new Set(fs.readdirSync(into));
  run("pnpm", ["pack", "--pack-destination", into], packageDir);
  const tarball = fs
    .readdirSync(into)
    .find((file) => file.endsWith(".tgz") && !before.has(file));
  if (!tarball) throw new Error(`pnpm pack made no tarball in ${packageDir}`);
  return path.join(into, tarball);
}

/**
 * A README's `ts` code blocks, joined in order: one program, which the
 * smoke check runs against the package as published.
 */
export function readmeProgram(packageDir) {
  const readme = fs.readFileSync(path.join(packageDir, "README.md"), "utf8");
  const blocks = [...readme.matchAll(/```ts\n([\s\S]*?)```/g)];
  if (!blocks.length) throw new Error("the README has no ts code blocks");
  return blocks.map((block) => block[1]).join("\n");
}

/**
 * Packs the package in `packageDir`, installs it in an empty project and
 * runs each program given there.
 *
 * - `withPackages`: folders of the workspace packages it depends on, which
 *   are packed and installed beside it. It may depend on nothing else.
 * - `esm`: a program for an ES module. It can have TypeScript types.
 * - `cjs`: a program for CommonJS, which gets the package by `require`.
 * - `types`: a TypeScript program, which is only type-checked.
 * - `folders`: folders it publishes beside `dist`.
 */
export function smokePacked({
  packageDir,
  withPackages = [],
  esm,
  cjs,
  types,
  folders = [],
}) {
  const { name } = packageJson(packageDir);
  const allowed = withPackages.map((dir) => packageJson(dir).name);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "splat-script-smoke-"));
  try {
    step("packing (this builds dist first)");
    const others = withPackages.map((dir) => pack(dir, temp));
    const tarball = pack(packageDir, temp);

    const consumer = path.join(temp, "consumer");
    fs.mkdirSync(consumer);
    fs.writeFileSync(
      path.join(consumer, "package.json"),
      JSON.stringify({ name: "consumer", private: true, type: "module" }),
    );
    step(`installing ${path.basename(tarball)} into an empty project`);
    // Everything it needs is a tarball here, so nothing is fetched:
    // --offline proves it.
    run(
      "npm",
      [
        "install",
        "--offline",
        "--no-audit",
        "--no-fund",
        "--ignore-scripts",
        ...others,
        tarball,
      ],
      consumer,
    );

    const installed = path.join(consumer, "node_modules", ...name.split("/"));
    const files = fs
      .readdirSync(installed, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        path
          .relative(installed, path.join(entry.parentPath, entry.name))
          .split(path.sep)
          .join("/"),
      )
      .sort();
    step(`published files: ${files.join(", ")}`);
    const stray = files.filter(
      (file) =>
        !file.startsWith("dist/") &&
        !folders.some((folder) => file.startsWith(`${folder}/`)) &&
        !["package.json", "README.md", "LICENSE", "CHANGELOG.md"].includes(
          file,
        ),
    );
    if (stray.length)
      throw new Error(`files that shouldn't be published: ${stray.join(", ")}`);
    for (const needed of [
      "README.md",
      "LICENSE",
      "dist/index.js",
      "dist/index.d.ts",
    ])
      if (!files.includes(needed))
        throw new Error(`${needed} wasn't published`);
    const published = packageJson(installed);
    if (JSON.stringify(published.exports).includes("src/"))
      throw new Error("the published exports still point at src");
    for (const [dependency, range] of Object.entries(
      published.dependencies ?? {},
    )) {
      if (!allowed.includes(dependency))
        throw new Error(`the published package depends on ${dependency}`);
      if (String(range).startsWith("workspace:"))
        throw new Error(`${dependency} is still a workspace dependency`);
    }

    step("import from an ES module");
    fs.writeFileSync(path.join(consumer, "check.mjs"), withoutTypes(esm));
    run(process.execPath, ["check.mjs"], consumer);

    // Node can require() an ES module from 22.12 on.
    const [major, minor] = process.versions.node.split(".").map(Number);
    if (major > 22 || (major === 22 && minor >= 12)) {
      step("require() from CommonJS");
      fs.writeFileSync(path.join(consumer, "check.cjs"), cjs);
      run(process.execPath, ["check.cjs"], consumer);
    } else
      step("require() from CommonJS: skipped, this Node is older than 22.12");

    step("TypeScript types, as Node resolves them");
    fs.writeFileSync(path.join(consumer, "check.ts"), types);
    fs.writeFileSync(
      path.join(consumer, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          lib: ["ES2022"],
          types: [],
          module: "nodenext",
          moduleResolution: "nodenext",
          strict: true,
          noUncheckedIndexedAccess: true,
          noEmit: true,
          // The packages' own .d.ts files are checked too.
          skipLibCheck: false,
        },
        include: ["check.ts"],
      }),
    );
    const tsc = createRequire(path.join(packageDir, "package.json")).resolve(
      "typescript/bin/tsc",
    );
    run(process.execPath, [tsc, "-p", "tsconfig.json"], consumer);

    console.log(`smoke: ${name}@${published.version} works as published.`);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
