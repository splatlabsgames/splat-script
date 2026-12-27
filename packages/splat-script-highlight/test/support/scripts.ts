import fs from "node:fs";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";

const read = (file: string) =>
  fs.readFileSync(new URL(`../../../../${file}`, import.meta.url), "utf8");

const scriptsIn = (page: string) =>
  [...page.matchAll(/```splatscript\n([\s\S]*?)```/g)].map(
    (match) => match[1]!,
  );

const SPEC = "packages/splat-script/spec";
const chapters = fs
  .readdirSync(new URL(`../../../../${SPEC}`, import.meta.url))
  .filter((file) => file.endsWith(".md"));

/** One script that shows most of what a script can say. */
export const TOUR = `# The guard by the gate
when I start
  @count is 0
  @score = 0
  my size is 2 blocks slowly
  patrol
  log "ready"

when I see the {Hero} within 5 blocks
  if my health is under 50 and @count is at least 3
    say "Stop, @name! # not a note" # a note
  else if @seen is yes
    jump right 3 blocks, up 2 blocks
  end
  if @score >= 3 and @count != 0
    log "canonical"
  end
  chase the {Hero} for 2 seconds
  @count goes up by 1
  shared @alarm is yes
  repeat 3 times
    dance with @count
    stop repeating
  end
  add 3 to @list

learn to dance with @n
  @x is the number of {Heroes}
  {Guard} attack and go
  give back @x
`;

/**
 * The scripts the tests color: whole ones, those in the specification, and
 * the example of every word of the Splat Labs games.
 */
export const SCRIPTS: readonly string[] = [
  TOUR,
  ...scriptsIn(read("examples/README.md")),
  ...chapters.flatMap((file) => scriptsIn(read(`${SPEC}/${file}`))),
  ...(SPLAT_LABS.words ?? []).map((word) => word.example),
];
