# Changelog

All notable changes to `@splatscript/splat-labs-vocabulary` are listed here.
While the version starts with `0.`, any release may change the API.

## Unreleased

## 0.15.1 (2027-01-02)

- Nothing in the package changed. This is the first version published from GitHub since the repository was renamed `splatscript-language`.

## 0.15.0 (2027-01-02)

- **The package has a new name: `@splatscript/splat-labs-vocabulary`.** It was `@splatlabsgames/splat-labs-vocabulary`, which gets no more versions. Install the new name and change the imports to it. It uses `@splatscript/language`, the language's new name.

## 0.14.0 (2027-01-01)

- **The games' words follow Splat Script's new ones,** where "trigger" is gone: `broadcast "alarm"`, `parent`, `message @count`, `sender name`, `{sender}`, `stop the message`. It needs the release of the language that has them.
- The check on who sent a message is `message is from a boss`, and `sender is making deals`. They were `trigger is from a boss` and `trigger is making deals`. Their codes are `splat-labs/check-message-not`, `splat-labs/check-message-from` and `splat-labs/message-from-outside-heard`.
- What a rule brings is read as `message skill`, `message crop`, `message pest` and `message power-up`.
- In a rule that happens at one block or object among those that share a script, that one is `{message target}`: 12 of the rules have `target`. It was `{trigger id}`.
- `Sender`, `Message target`, `Family` and `Siblings` are reserved IDs. An ID may start with "trigger" again.
- The word list's heading for rules is "Events". It was "Triggers".
- The vocabulary has `was`, which tells Splat Script's converter what the checks above were.

## 0.13.0 (2026-12-31)

- Read a spy on a function and a spy's values, which Splat Script now has: `@spy = spy on double`, and `trigger @spy with 4`. The help of the word says so, and it stays in no word list.

## 0.12.0 (2026-12-31)

- Read a spy, which Splat Script now has for a script's tests: `@spy = spy on when I start`, and `trigger @spy` to start the rule. Like the rules for testing, it is in no word list.

## 0.11.0 (2026-12-31)

- List `dump`, which Splat Script now has, for every script.

## 0.10.0 (2026-12-31)

- Uses `@splatlabsgames/splat-script` 0.12.0, in which `local` goes in a rule. No word of the vocabulary changed.

## 0.9.0 (2026-12-31)

- Read the rules for testing a script, which Splat Script now has: `when testing`, `before test`, `after test`, `before testing` and `after testing`. Any script may have them. No game starts them, so they are in no word list.

## 0.8.0 (2026-12-30)

- Uses `@splatlabsgames/splat-script` 0.10.0.

## 0.7.0 (2026-12-30)

- Add `{Game} timestamp`, the seconds since the game started, with thousandths. Any script can read it, and none can set it: that is the new error `splat-labs/place-timestamp`. The host works it out from the game's own clock, so it stops while the game does. It needs the date and time functions of the next `@splatlabsgames/splat-script`.

## 0.6.0 (2026-12-29)

- Uses `@splatlabsgames/splat-script` 0.8.0.

## 0.5.0 (2026-12-29)

- Uses `@splatlabsgames/splat-script` 0.7.0.

## 0.4.0 (2026-12-29)

- Add `remove @people.Baker`, which takes a name out of a record, or a place out of a list. It needs the records of the next `@splatlabsgames/splat-script`.

- Fix `{Baker} say my row` and `{Game} is won with {Baker}'s row`, which wrote those words and not the number. It needs the next `@splatlabsgames/splat-script`.

## 0.3.0 (2026-12-29)

- Limit one variable's value to 40,000 letters, written as JSON, since variables are saved with a game and sent to its players.

- A list holds up to 1000 values, not 200.

## 0.2.0 (2026-12-28)

- Keep literal game events such as `when the game is over` distinct from value comparison operators.

- Use current named argument bindings in picture/pose help text.

- Convert family-count comparisons in challenge tests while verifying their original execution tree.

- Use symbolic comparisons in setting diagnostics and comma-separated two-part jump instructions.

- Use symbolic assignment and comparison forms in word patterns, examples, and editor suggestions.

## 0.1.4 (2026-12-27)

- Uses `@splatlabsgames/splat-script` 0.3.1.

## 0.1.3 (2026-12-27)

- `secret my @x is …` says `secret: true`, for the player in
  `@splatlabsgames/splat-script/player`.

## 0.1.2 (2026-12-27)

- The help for `when "alarm"` named `trigger who`, which doesn't exist. It is
  `trigger name`.

## 0.1.1 (2026-12-27)

- Uses `@splatlabsgames/splat-script` 0.2.1.

## 0.1.0 (2026-12-26)

The vocabulary of the Splat Labs games, moved out of the Splat Labs game
engine. It needs `@splatlabsgames/splat-script` 0.2.

- `SPLAT_LABS`: the whole vocabulary, for `createSplatScript`.
- Owners: `SplatLabsOwner` (a game and a kind of character),
  `splatLabsOwner` to read a script for one, and the ready-made ones
  (`PLATFORMER_ENEMY`, `ADVENTURE_VILLAGER` and the rest).
- The words (`SCRIPT_WORDS`), what an `if` can ask
  (`SCRIPT_CONDITION_WORDS`), and the names a script can use: weapons,
  items, weather, effects.
- The games' own messages (`SPLAT_LABS_MESSAGES`), each with a code that
  starts `splat-labs/`.
- The games' hooks: lines with a grammar of their own (a shop keeper's
  offers, a villager's questions), the checks that words alone can't say,
  and the old wordings that get a fix to the new one.
