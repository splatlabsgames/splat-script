# Changelog

All notable changes to the Splat Script extension for VS Code are listed here.

## Unreleased

- Color records: `@people.@who.met`, `@doors."Mill door".open` and `remove @people.Baker`.

## 0.3.0 (2026-12-29)

- Color what is new in Splat Script 0.5.0: `import "treasure"`, `local @name = …`, `exit "Bye", 1` and `the words in`.

## 0.2.0 (2026-12-28)

- Color symbolic comparison and binding operators consistently, use bare block endings, and remove retired phrase and multiline-setting grammar rules.

- Color canonical `=` assignments and `==`, `!=`, `<`, `<=`, `>` and `>=`
  comparisons in `.splatscript` files and Markdown code blocks.
- Scripts in Markdown are colored closer to how Splat Script reads them: a line
  that carries on after a comma, settings like "my launch speed is", built-in
  functions, and negative numbers.

## 0.1.0 (2026-12-27)

- Colors `.splatscript` files, and `splatscript` code blocks in Markdown.
- Closes braces and quotes, indents, and folds rules.
