# Contributing

## Setup

You need Node 22.12 or newer. `corepack enable` gets you the right pnpm.

```bash
pnpm install
pnpm check    # format, lint, types, tests, and each package as it is published
```

## Good to know

- **The language knows no game.** Nothing in `packages/splat-script/src` may
  name a Splat Labs word or import from outside `src`. What a game can say
  belongs in its vocabulary. Tests check both.
- **Problems talk to kids.** A message says what is wrong in short, plain
  words, and how to fix it. Each has a `code`, which never changes once
  released.
- **The specification comes along.** When you change what a script means, how
  it is read or how it runs, change its page in
  [`packages/splat-script/spec`](packages/splat-script/spec/README.md) in the same
  pull request. Every script on the pages is read by the tests: the comment
  above one says which problems it gives, and what it logs when it runs.
  `pnpm spec:tables`, run in `packages/splat-script`, writes the tables from the code,
  and what each script gives from its comment.
- **READMEs run.** The `ts` blocks of a package's README are one program,
  which the tests run. The scripts in `examples` are checked too.
- **Changes are noted.** Add a line under `## Unreleased` in the package's
  `CHANGELOG.md`.

The Splat Labs games use the language and its vocabulary, and are developed in a
private repository. Changes made to those two there are copied here, so some
commits hold several changes at once. Pull requests are welcome, and are copied
back the same way.

## When the language changes

These all know the language, so look at each one before a release. The first
four are here:

- [ ] The specification, and `packages/splat-script/README.md`.
- [ ] The vocabulary's words and limits, if they changed.
- [ ] The colors: add new words to `packages/splat-script-highlight`, in
      `src/rules.ts` and the tests' `TOUR`, and run `pnpm grammar`. See
      [The colors](#the-colors).
- [ ] The VS Code extension, which has the parser inside it. It needs a release
      of its own, with notes in its changelog, even when only the language
      changed. It has a copy of the `splat` command's words too, which `pnpm words`
      in `packages/vscode` makes again. See
      [The VS Code extension](#the-vs-code-extension).

And these are elsewhere, for maintainers. They get what is new once it is
released:

- [ ] [splatscript.com](https://splatscript.com): `pnpm spec` copies the
      specification. Raise the highlighter's version, and look at the tutorials.
- [ ] Splat Labs: its copy of the two packages, its help pages, what its AI
      helper is told about the language, and the blog's highlighter.
- [ ] splathub.dev: the versions of the language and the highlighter.

## Releasing

For maintainers. Releases are usually made on GitHub:

1. Check that each package you're releasing has notes under `## Unreleased`.
2. Go to **Actions**, then **Publish to npm** or **Publish the VS Code
   extension**, then **Run workflow**.
3. Pick `patch`, `minor` or `major`, and for npm the package. While a version starts
   with `0.`, use `minor` for a breaking change. `major` makes it 1.0.0.

To see what would happen first, tick **Dry run**.

If publishing fails after the version was committed, use **Re-run failed
jobs**. It publishes the same version, without raising it again.

npm trusts this repository's `publish.yml` workflow. The VS Code Marketplace and
[Open VSX](https://open-vsx.org), which editors like Cursor and VSCodium use,
trust `publish-vscode.yml`. So there are no tokens to look after. If one of those
files is renamed, change its name there too: in each package's settings on npm,
or on the Trusted Publishing page of the other two.

### Publishing to npm by hand

From an up-to-date `main`, signed in with `npm login`. For `splat-script`:

```bash
node scripts/release.mjs --package splat-script --bump patch
pnpm check
git commit -am "Release @splatlabsgames/splat-script 0.3.1"
git tag splat-script@0.3.1
git push origin main splat-script@0.3.1
cd packages/splat-script
pnpm publish
```

The first line raises the version and dates the changelog. Use the version it
prints in the commit and the tag. The next release compares with that tag, so
don't skip it. `pnpm publish --dry-run` shows what would be sent.

Use `pnpm publish`, not `npm publish`. In this repository the packages point at
each other and at their TypeScript source. pnpm changes that to real versions
and the built `dist` folder, and npm doesn't, so what npm sends can't be used.

The extension has the parser inside it, and the highlighter a list of the words.
When Splat Script learns new words, release those two as well, so they color
them.

## The colors

`packages/splat-script-highlight` has the rules that color a script without the
parser, in `src/rules.ts`, and what each part asks a theme for, in
`src/looks.ts`. The highlight.js language, the Shiki grammar and the VS Code
extension's grammar are all made from them. After changing those files, or any
game word, run `pnpm grammar` and commit what it writes. A test fails until you
do.

## The VS Code extension

It is in `packages/vscode`. To try it, open that folder in VS Code, run
`pnpm build`, and press F5.

`src/terminal` is a copy of the words of the
[`splat` command](https://github.com/splatlabsgames/cli), for the scripts it runs. When
they change there, run `pnpm words` in `packages/vscode`, with that repository beside
this one, and commit what it writes. The copy has to fit the language here: after a
change to the language that the command needs changing for, change the command first.
