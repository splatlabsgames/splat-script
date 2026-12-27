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

The Splat Labs games use the two npm packages, and are developed in a private
repository. Changes made there are copied here, so some commits hold several
changes at once. Pull requests are welcome, and are copied back the same way.

## Releasing

For maintainers. Releases are made on GitHub, never from a computer:

1. Check that each package you're releasing has notes under `## Unreleased`.
2. Go to **Actions**, then **Publish to npm** or **Publish to the VS Code
   Marketplace**, then **Run workflow**.
3. Pick `patch`, `minor` or `major`, and for npm the package. While a version starts
   with `0.`, use `minor` for a breaking change. `major` makes it 1.0.0.

To see what would happen first, tick **Dry run**.

If publishing fails after the version was committed, use **Re-run failed
jobs**. It publishes the same version, without raising it again.

npm trusts this repository's `publish.yml` workflow, and the VS Code
Marketplace trusts `publish-vscode.yml`, so there are no tokens to look after.
If one of those files is renamed, change its name there too: in both packages'
settings on npm, or on the publisher's Trusted Publishing page.

The extension has the parser inside it. When Splat Script learns new words,
release the extension too, so it colors them.

## The VS Code extension

It is in `packages/vscode`. To try it, open that folder in VS Code, run
`pnpm build`, and press F5. `pnpm grammar` writes the files in `syntaxes`, and
the token names in `package.json`, from `src/roles.ts` and the vocabulary.
