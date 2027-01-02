/**
 * The words of a `test if …` line: what a host shows for the test before
 * it runs, and beside its result.
 */

import { scriptLongQuotes } from "./lexer";

/**
 * How a `test` line starts, apart from its check. Its name is in quotes, or
 * between `"""` marks on the one line.
 */
const TEST_LEAD = /^\s*test\b\s*(?:(?:"""(.*?)"""(?!")|"([^"]*)")\s*)?if\b\s*/i;

/**
 * The test on a line of script, in words: `test "The door is open" if …`
 * is "The door is open", and `test if @count is over 3` is "@count is
 * over 3". Null when the line isn't a test.
 */
export function scriptTestText(line: string): string | null {
  const code = line.replace(/\s+#.*$/, "");
  const lead = TEST_LEAD.exec(code);
  if (!lead) return null;
  const check = code.slice(lead[0].length).trim();
  return (lead[1] ?? lead[2])?.trim() || check || null;
}

/** Every test written in a script, in order, for showing before it runs. */
export function scriptTestLines(
  source: string,
): { line: number; text: string }[] {
  const lines = source.split("\n");
  // A line that words between """ marks go on over is words, not a test.
  const long = scriptLongQuotes(lines);
  return lines.flatMap((line, index) => {
    if (long[index]?.[0]?.opens === false) return [];
    const text = scriptTestText(line);
    return text ? [{ line: index + 1, text }] : [];
  });
}
