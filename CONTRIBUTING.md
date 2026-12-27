# Contributing

## Setup

You need Node 22.12 or newer. `corepack enable` gets you the right pnpm.

```bash
pnpm install
pnpm check    # format, lint, types, tests, and both packages as npm gets them
```

## Good to know

- **The language knows no game.** Nothing in `packages/splat-script/src` may
  name a Splat Labs word or import from outside `src`. What a game can say
  belongs in its vocabulary. Tests check both.
- **Problems talk to kids.** A message says what is wrong in short, plain
  words, and how to fix it. Each has a `code`, which never changes once
  released.
- **READMEs run.** The `ts` blocks of a package's README are one program,
  which the tests run. The scripts in `examples` are checked too.
- **Changes are noted.** Add a line under `## Unreleased` in the package's
  `CHANGELOG.md`.

The Splat Labs games use this code, and are developed in a private repository. Changes made there are copied here, so some commits hold several
changes at once. Pull requests are welcome, and are copied back the same way.

## Releasing

For maintainers. Releases are made on GitHub, never from a computer:

1. Check that each package you're releasing has notes under `## Unreleased`.
2. Go to **Actions → Publish to npm → Run workflow**.
3. Pick the package, and `patch`, `minor` or `major`. While a version starts
   with `0.`, use `minor` for a breaking change. `major` makes it 1.0.0.

To see what would happen first, tick **Dry run**.

If publishing fails after the version was committed, use **Re-run failed
jobs**. It publishes the same version, without raising it again.

npm trusts this repository's `publish.yml` workflow, so there is no npm token
to look after. If that file is renamed, change its name in both packages'
settings on npm too.
