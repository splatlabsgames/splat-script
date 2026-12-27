/**
 * Plays a night in the castle in the terminal: `pnpm castle`, or `pnpm
 * castle --fast` to see it all at once. Change a script and play it again.
 */
import { castleProblems, startNight, WIDTH } from "./castle";

const fast = process.argv.includes("--fast") || !process.stdout.isTTY;

for (const problem of castleProblems()) console.log(problem);

const night = startNight();

/** The castle from the woods to the treasure, on one line. */
function drawn(): string {
  const { at, gateOpen, gold } = night.castle;
  const line = Array.from({ length: WIDTH + 1 }, () => ".");
  const put = (name: string, letter: string) => {
    line[Math.round(at[name] ?? 0)] = letter;
  };
  put("Gate", gateOpen ? "/" : "|");
  put("Tower", "^");
  if (gold.Treasure) put("Treasure", "$");
  for (const name of ["Dog", "Guard", "Thief"]) put(name, name[0]!);
  return line.join("");
}

/** Nobody waits up all night. */
const LONGEST = 120;

while (!night.ending() && night.seconds < LONGEST) {
  const time = `${night.seconds.toFixed(1).padStart(5)}s`;
  const happened = night.tick();
  if (!fast) process.stdout.write(`\r${time}  ${drawn()}`);
  for (const line of happened)
    console.log(`${fast ? "" : "\r"}${time}  ${drawn()}  ${line}`);
  if (!fast) await new Promise((next) => setTimeout(next, 50));
}
console.log(
  `\n${night.ending() ?? "Morning comes, and the gold is still there."}`,
);
