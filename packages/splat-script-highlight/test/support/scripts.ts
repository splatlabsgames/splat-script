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
import "lib/treasure"

when I start
  @count = 0
  @score = 0
  my size = 2 blocks slowly
  patrol
  log "ready"
  dump @count
end

when I see the {Hero} within 5 blocks
  if my health < 50 and @count >= 3
    say "Stop, @name! # not a note" # a note
  else if @seen == yes
    jump right 3 blocks, up 2 blocks
  end
  if @score >= 3 and @count != 0
    log "canonical"
  end
  chase the {Hero} for 2 seconds
  @count = @count + 1
  shared @alarm = yes
  repeat 3 times
    dance with @count
    stop repeating
  end
  add 3 to @list
  broadcast "alarm" with @loud = yes and go
end

when "alarm"
  parent
  if message @loud and sender name != "Bell"
    say message 1st value
    stop the message
  end
  do when I start
  parent when I am hurt with @by = 2
  parent cheer loudly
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
  @who = the names in @people
  @all = the values in @people
  say "Hi @who, or \\@who: (@people.@who.met) {Guard}'s @coins"
  write the json of @people to "people.json"
end

learn to visit with @who
  @people.@who.met = yes
  @doors."Mill door".open = @people.Baker.coins > 3
  @rows.(@n + 1).seen = @rows.2
  remove @people.Baker
  @bag = empty record
end

learn to read with @answer
  @parts = split @answer, ","
  @line = join @parts, ", "
  @shown = pad left @score, 6, "0"
  @price = format @number = @cost, @commas = yes
  if contains @answer, "lamp" and not starts with @answer, "go"
    @place = (find @answer, "x") + 1
  end
  repeat until ends with @line, "?"
    @line = "(@line)?"
  end
  find the key with @answer
end

learn to plan the party with @party
  @now = the timestamp
  @when = date parts (the timestamp)
  @later = add time @party, 2, "weeks"
  @days = time between @now, @later, "days"
  @shown = format date @later, "D MMM YYYY [at] HH:mm"
  @took = {Game} timestamp - @start
  @clock = format duration @took, 1
  if the minute == 0
    @party = read date "2027-06-12 15:30"
    @party = make date 2027, 6, 12
  end
  make date night with @party
end

before test
  @count = 0
end

when testing "counts up"
  @count = @count + 1
  test "has counted" if @count == 1
end

when testing "the alarm counts"
  local @rung = spy on when "alarm"
  do @rung
  test if @rung.happy
  local @sum = spy on sum up
  @sum.answers = ["yes"]
  do @sum with 1, 2
  test if @sum.gave == 3
end

after testing
  @count = nothing
end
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
