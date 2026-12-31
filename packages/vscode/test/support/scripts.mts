import fs from "node:fs";

import { SPLAT_LABS } from "@splatlabsgames/splat-labs-vocabulary";

const examples = fs.readFileSync(
  new URL("../../../../examples/README.md", import.meta.url),
  "utf8",
);

/** One script that shows most of what a script can say. */
const TOUR = `# The guard by the gate
import "lib/treasure"

when I start
  @count = 0
  my size = 2 blocks slowly
  patrol
  log "ready"
end

when I see the {Hero} within 5 blocks
  if my health < 50 and @count >= 3
    say "Stop, @name! # not a note" # a note
  else if @seen == yes
    jump right 3 blocks, up 2 blocks
  end
  chase the {Hero} for 2 seconds
  @count = @count + 1
  repeat 3 times
    dance with @count
    stop repeating
  end
  add 3 to @list
end

learn to dance with @n
  @x = the number of {Heroes}
  {Guard} attack and go
  give back @x
end

learn to leave with @place
  local @parts = the words in @place
  if @parts == nothing
    exit "Nowhere to go", 1
  end
  exit the cave
end

learn to keep with @who
  @people = the json of "people.json"
  @story = the lines of "story.txt"
  say "Hi @who, or \\@who: (@people.@who.met) {Guard}'s @coins"
  write the json of @people to "people.json"
end
`;

/** The scripts in the examples. */
export const EXAMPLES: readonly string[] = [
  ...examples.matchAll(/```splatscript\n([\s\S]*?)```/g),
].map((match) => match[1]!);

/** The scripts the tests color: whole ones, and every word's own example. */
export const SCRIPTS: readonly string[] = [
  TOUR,
  ...EXAMPLES,
  ...(SPLAT_LABS.words ?? []).map((word) => word.example),
];
