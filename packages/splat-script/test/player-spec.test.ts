import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { RUNNING_RULES } from "../spec-tools/running-rules";
import type { SpecOwner } from "./fixtures/spec-game";
import { specOwnerOf, specPages, specScripts } from "../spec-tools/pages";
import { playVillage } from "./support/village-player";

// The specification says what its examples write with `log`, and when. The
// player is held to it, playing them as the village it was written for.

const SPEC = path.join(path.dirname(fileURLToPath(import.meta.url)), "../spec");

/** What the player writes by itself, about a step it couldn't do. */
const PLAYERS_OWN =
  /^Dividing by 0 can't be done|, so nothing was (added|changed|taken out)| wasn't changed: /;

/** A time to the millisecond, as the pages have them. */
const timed = (seconds: number) => Math.round(seconds * 1000) / 1000;

let played = 0;
for (const [file, page] of specPages(SPEC))
  for (const {
    at,
    owner,
    scripts,
    libraries,
    files,
    families,
    seconds,
    logs,
  } of specScripts(file, page)) {
    if (!logs) continue;
    played += 1;
    test(`${at} writes what the page says`, () => {
      const lines = playVillage(
        scripts.map((each) => ({
          ...each,
          owner: specOwnerOf(each.who, owner) as SpecOwner,
        })),
        seconds,
        libraries,
        files,
        families,
      ).filter(({ text }) => !PLAYERS_OWN.test(text));
      assert.deepEqual(
        lines.map(({ text, seconds: was }, index) => ({
          text,
          // A line that doesn't say when can come at any time.
          ...(logs[index]?.seconds === undefined
            ? {}
            : { seconds: timed(was) }),
        })),
        logs,
      );
    });
  }

test("the specification has scripts that say what they write", () => {
  assert.ok(played >= 30, `${played} of them`);
});

for (const { name, scripts, seconds, logs } of RUNNING_RULES)
  test(name, () => {
    assert.deepEqual(
      playVillage(
        scripts.map(({ owner = "person", ...each }) => ({ ...each, owner })),
        seconds,
      ).map((line) => `${timed(line.seconds)}s ${line.who}: ${line.text}`),
      logs,
    );
  });
