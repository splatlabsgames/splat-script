/**
 * The words that give a script its shape. Splat Script has help for every
 * other word, but reads these itself, so theirs is here.
 */
export type Shape = {
  /** The line's first words, which it is found by. */
  words: string;
  /** What it adds, as a snippet. */
  insert: string;
  example: string;
  help: string;
  /** Where it can go: outside every rule, in one, in an "if", in a "repeat". */
  where: "top" | "steps" | "if" | "repeat";
};

export const SHAPES: readonly Shape[] = [
  {
    words: "learn",
    insert: "learn to ${1:dance}\n  $0\nend",
    example: "learn to dance with @times",
    help: "Make a function: steps with a name, to use in any rule. The names after “with” are the values it takes.",
    where: "top",
  },
  {
    words: "import",
    insert: 'import "${1:treasure}"',
    example: 'import "treasure"',
    help: "Use the functions of another script, a library. It goes at the top, and has no “.splatscript” at the end of its name.",
    where: "top",
  },
  {
    words: "if",
    insert: "if ${1:@count > 3}\n  $0\nend",
    example: "if @count > 3",
    help: "Do the steps under it only when the check is true.",
    where: "steps",
  },
  {
    words: "repeat until",
    insert: "repeat until ${1:@count > 3}\n  $0\nend",
    example: "repeat until @count > 3",
    help: "Do the steps under it again and again, until the check is true.",
    where: "steps",
  },
  {
    words: "repeat for",
    insert: "repeat for @${1:n} from ${2:1} to ${3:10}\n  $0\nend",
    example: "repeat for @n from 1 to 10",
    help: "Do the steps under it once for each number. The @variable holds the number. With “in @list” in place of the numbers, it is once for each value of a list.",
    where: "steps",
  },
  {
    words: "repeat all",
    insert: "repeat all {${1:Ghosts}}\n  $0\nend",
    example: "repeat all {Ghosts}",
    help: "Do the steps under it once for each of a family.",
    where: "steps",
  },
  {
    words: "repeat forever",
    insert: "repeat forever\n  $0\nend",
    example: "repeat forever",
    help: "Do the steps under it again and again, and never go on to what is after them.",
    where: "steps",
  },
  {
    words: "repeat",
    insert: "repeat ${1:3} times\n  $0\nend",
    example: "repeat 3 times",
    help: "Do the steps under it this many times.",
    where: "steps",
  },
  {
    words: "stop repeating",
    insert: "stop repeating",
    example: "stop repeating",
    help: "Leave the “repeat” it is in, and go on with what is after it.",
    where: "repeat",
  },
  {
    words: "else if",
    insert: "else if ${1:@count > 3}",
    example: "else if @count > 3",
    help: "When the checks above it aren't true, try this one.",
    where: "if",
  },
  {
    words: "else",
    insert: "else",
    example: "else",
    help: "Do the steps under it when no check above it was true.",
    where: "if",
  },
  {
    words: "end",
    insert: "end",
    example: "end",
    help: "Ends a rule, a function, an “if” or a “repeat”. Each one has its own.",
    where: "steps",
  },
];
