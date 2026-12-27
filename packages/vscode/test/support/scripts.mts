import fs from "node:fs";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";

const examples = fs.readFileSync(
  new URL("../../../../examples/README.md", import.meta.url),
  "utf8",
);

/** One script that shows most of what a script can say. */
const TOUR = `# The guard by the gate
when I start
  @count is 0
  my size is 2 blocks slowly
  patrol
  log "ready"

when I see the {Hero} within 5 blocks
  if my health is under 50 and @count is at least 3
    say "Stop, @name! # not a note" # a note
  else if @seen is yes
    jump right 3 blocks, up 2 blocks
  end
  chase the {Hero} for 2 seconds
  @count goes up by 1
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

/** The scripts the tests color: whole ones, and every word's own example. */
export const SCRIPTS: readonly string[] = [
  TOUR,
  ...[...examples.matchAll(/```splatscript\n([\s\S]*?)```/g)].map(
    (match) => match[1]!,
  ),
  ...(SPLAT_LABS.words ?? []).map((word) => word.example),
];
