/**
 * Gives the chosen packages their next version, and turns each changelog's
 * "Unreleased" notes into that version's. The publishing workflows commit
 * what this changes and publish it.
 *
 *   node scripts/release.mjs --package both --bump patch
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/** In the order they are published: the vocabulary needs the language. */
const LANGUAGE = "splat-script";
const VOCABULARY = "splat-labs-vocabulary";
const HIGHLIGHT = "splat-script-highlight";
const VSCODE = "vscode";
const CHOICES = {
  both: [LANGUAGE, VOCABULARY],
  [LANGUAGE]: [LANGUAGE],
  [VOCABULARY]: [VOCABULARY],
  [HIGHLIGHT]: [HIGHLIGHT],
  // Has the packages inside it, so it goes to the Marketplace alone.
  [VSCODE]: [VSCODE],
};
const BUMPS = ["patch", "minor", "major"];

/** Something the person releasing has to put right first. */
export class ReleaseProblem extends Error {}

export function nextVersion(version, bump) {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!parts)
    throw new ReleaseProblem(`"${version}" isn't a plain x.y.z version.`);
  const [major, minor, patch] = parts.slice(1).map(Number);
  if (bump === "major") return `${major + 1}.0.0`;
  if (bump === "minor") return `${major}.${minor + 1}.0`;
  if (bump === "patch") return `${major}.${minor}.${patch + 1}`;
  throw new ReleaseProblem(`"${bump}" isn't one of: ${BUMPS.join(", ")}.`);
}

/**
 * The changelog with its Unreleased notes under `version`, and an empty
 * Unreleased above them. `fallback` is the note when there are none.
 */
export function datedChangelog(changelog, { version, today, fallback }) {
  const heading = /^## Unreleased[ \t]*$/m.exec(changelog);
  const start = heading ? heading.index : -1;
  const after = heading ? start + heading[0].length : -1;
  const next = heading ? changelog.slice(after).search(/^## /m) : -1;
  const end = next < 0 ? changelog.length : after + next;
  const notes = (heading && changelog.slice(after, end).trim()) || fallback;
  if (!notes) return undefined;
  const released = `## Unreleased\n\n## ${version} (${today})\n\n${notes}\n`;
  if (heading) {
    const rest = changelog.slice(end);
    return `${changelog.slice(0, start)}${released}${rest && `\n${rest}`}`;
  }
  const first = changelog.search(/^## /m);
  const at = first < 0 ? changelog.length : first;
  return `${changelog.slice(0, at)}${released}\n${changelog.slice(at)}`;
}

/** Does Splat Script's code differ from its last release's? */
function languageChanged(root, version) {
  const tag = `${LANGUAGE}@${version}`;
  const { status } = spawnSync(
    "git",
    ["diff", "--quiet", tag, "--", `packages/${LANGUAGE}/src`],
    { cwd: root, stdio: "ignore" },
  );
  if (status === 0 || status === 1) return status === 1;
  throw new ReleaseProblem(`There is no "${tag}" tag to compare with.`);
}

/**
 * Changes the files, once everything has been checked.
 * @returns {{ releases: { folder: string, name: string, version: string, tag: string }[], warnings: string[] }}
 */
export function release({ root, choice, bump, today }) {
  const folders = CHOICES[choice];
  if (!folders)
    throw new ReleaseProblem(
      `"${choice}" isn't one of: ${Object.keys(CHOICES).join(", ")}.`,
    );
  const file = (folder, name) => path.join(root, "packages", folder, name);
  const read = (folder, name) => fs.readFileSync(file(folder, name), "utf8");
  const versionOf = (folder) =>
    JSON.parse(read(folder, "package.json")).version;

  if (
    [VOCABULARY, HIGHLIGHT].includes(choice) &&
    languageChanged(root, versionOf(LANGUAGE))
  )
    throw new ReleaseProblem(
      choice === VOCABULARY
        ? `${LANGUAGE} has changes that aren't on npm, and the vocabulary may need them. Release both.`
        : `${LANGUAGE} has changes that aren't on npm, and ${choice} may need them. Release ${LANGUAGE} first.`,
    );

  const releases = [];
  const writes = [];
  for (const folder of folders) {
    const manifest = read(folder, "package.json");
    const { name: id, version: old } = JSON.parse(manifest);
    const name = folder === VSCODE ? "Splat Script for VS Code" : id;
    const version = nextVersion(old, bump);
    const language = releases[0];
    const changelog = datedChangelog(read(folder, "CHANGELOG.md"), {
      version,
      today,
      fallback: language && `- Uses \`${language.name}\` ${language.version}.`,
    });
    if (!changelog)
      throw new ReleaseProblem(
        `packages/${folder}/CHANGELOG.md has no notes under "## Unreleased". Write what changed there first.`,
      );
    writes.push([
      file(folder, "package.json"),
      manifest.replace(`"version": "${old}"`, `"version": "${version}"`),
    ]);
    writes.push([file(folder, "CHANGELOG.md"), changelog]);
    releases.push({ folder, name, version, tag: `${folder}@${version}` });
  }
  for (const [target, text] of writes) fs.writeFileSync(target, text);

  const left = [VOCABULARY, HIGHLIGHT].filter(
    (each) => !folders.includes(each),
  );
  const warnings =
    folders.includes(LANGUAGE) && bump !== "patch"
      ? left.map(
          (each) =>
            `The ${each} on npm keeps using the older ${LANGUAGE} until it is released too.`,
        )
      : [];
  return { releases, warnings };
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const { values } = parseArgs({
    options: { package: { type: "string" }, bump: { type: "string" } },
  });
  const { releases, warnings } = release({
    root,
    choice: values.package ?? "",
    bump: values.bump ?? "",
    today: new Date().toISOString().slice(0, 10),
  });
  for (const { name, version } of releases) console.log(`${name} ${version}`);
  for (const warning of warnings) console.log(`::warning::${warning}`);
  if (process.env.GITHUB_OUTPUT) {
    const list = (key) => releases.map((each) => each[key]).join(" ");
    const title = releases.map((each) => `${each.name} ${each.version}`);
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `folders=${list("folder")}\ntags=${list("tag")}\ntitle=${title.join(", ")}\n`,
    );
  }
  execFileSync("git", ["--no-pager", "diff", "--", "packages"], {
    cwd: root,
    stdio: "inherit",
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    if (!(error instanceof ReleaseProblem)) throw error;
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
