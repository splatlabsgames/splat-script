/**
 * Every message Splat Script itself can give, by code, in its own voice:
 * short, friendly, and saying what to do next. "${name}" is filled in from
 * the problem's data (see problems.ts). A vocabulary can replace any of
 * them (Vocabulary.messages).
 *
 * A code never changes once it is published, and never gets a new meaning.
 */
import {
  fillScriptMessage,
  type ScriptMessages,
  type ScriptProblemData,
} from "./problems";

export const SCRIPT_MESSAGES = {
  "strict.open-quote": "Close these quoted words with a double quote.",
  "strict.open-long-quote":
    'I can\'t find the end of these words. Put """ after them.',
  "strict.open-written": "I can't find the end of this. Put ${close} after it.",
  "strict.written-one-line":
    "This goes over more than one line. In a line with steps under it, put ${close} on the same line, or keep it in a variable first.",
  "strict.bare-at": "A variable needs a name after @.",
  "strict.path-needs-name":
    "A dot after a variable needs a name after it, like @baker.hello or @people.@who.",
  "strict.malformed-operator":
    "Use one contiguous operator: =, ==, !=, <, <=, >, or >=.",
  "strict.unexpected-character":
    "This character is not part of the language outside quoted text.",
  "strict.block.end": "Close each block with its own end.",
  "strict.end.label": "Use one bare end for each block.",
  "strict.end.stray": "This end has no open block.",
  "strict.else.stray": "Else belongs inside an if block.",
  "strict.header.then": "An if header ends at its condition; remove then.",
  "strict.assignment.increment":
    "Write the new value explicitly, for example @count = @count + 1.",
  "strict.assignment.start": "Initial values use =, for example @count = 0.",
  "strict.assignment.is": "Assignments use = instead of is.",
  "strict.setting.compact": "Put each setting on its own line, using =.",
  "strict.condition.operator": "Compare values with ==, !=, <, <=, >, or >=.",
  "strict.condition.assignment": "Use == to compare values; = assigns a value.",
  // Splitting a script into tokens (lexer.ts).
  "lex.too-many-lines":
    "A script can be up to ${max} lines long. I stop reading here.",
  "lex.too-many-letters":
    "A script can be up to ${max} letters long. I stop reading here.",
  "lex.open-quote": "I can't find the end of these words. Put a \" after them.",
  "lex.open-long-quote":
    'I can\'t find the end of these words. Put """ after them.',
  "lex.open-written": "I can't find the end of this. Put ${close} after it.",
  "written.needs-value":
    "A value is missing here. Take out the comma, or put a value in.",
  "written.one-value":
    'Each place here holds one value. A list in it goes in square brackets, like ["a", "b"], and a function in round ones.',
  "written.yes-no":
    '"${word}" is written "${now}" here: yes, no and nothing are the words.',
  "written.too-deep":
    "That's too many lists and records inside each other. Use ${max} at most.",
  "written.not-here":
    "A list or a record can't be written out here. Keep it in a variable first.",
  "list.place-dot":
    "A place in a list is written with a dot, like @list.2, and not in square brackets.",
  "record.two-braces":
    "A record is written in two braces: {{ and }}. One brace is a thing's ID.",
  "record.needs-name":
    'Each value in a record has a name and a colon in front of it, like name: "Alice".',
  "record.name-twice": 'This record has the name "${name}" twice.',
  "lex.reserved-variable":
    "${name} can't be a variable's name. Try another, like \"@answer\".",
  "lex.long-variable":
    'A variable\'s name can be up to ${max} letters long. Pick a shorter one, like "@answer".',
  "lex.bare-at":
    'A "@" needs a name right after it, like "@answer": letters, numbers and _.',
  "lex.open-bracket":
    'I can\'t find the ")" that closes "${name}(". Put one after its numbers.',
  "lex.brackets": "Leave the brackets off: ${plain}",
  "lex.part-comma":
    "A part is named with words, not a comma. Did you mean ${better}?",

  // Paths, "@people.@who.met" (lexer.ts, check/paths.ts).
  "path.one-value":
    '"${piece}" isn\'t one name or number to look for. After a dot goes a name, like "@people.Baker", or a @variable that holds one, like "@people.@who".',
  "path.no-functions":
    'Only a @variable or a sum can go in "${piece}", not a function or a check. Keep the answer in a @variable first, like "@people.@who".',
  "path.not-here":
    '"${path}" can\'t go at the top of a script, only a whole variable like "${variable}". Set "${path}" in a rule instead.',
  "remove.needs-path":
    'Say what to take out of ${variable}, like "remove ${variable}.2". To empty it, write "${variable} = nothing".',

  // Records.
  "record.no-things":
    'A record can\'t hold {${id}}. Keep its name in quotes, like "${id}".',
  "record.says-names":
    'A record has names, not keys. Write "the names in @${name}".',
  "record.no-kind":
    'A record can hold any kind of value, so write just "empty record".',

  // Math in a value (math.ts).
  "math.words":
    'Math is for numbers. To show words together, put them in one pair of quotes, like "@first @second".',
  "math.too-deep":
    "That's too many brackets inside each other. Use ${max} at most.",
  "math.open-function":
    'I can\'t find the ")" that closes this "(". Put one after the function.',
  "math.open-bracket":
    'I can\'t find the ")" that closes this "(". Put one after the math.',
  "math.percent": "A % can't go in math. Write the number without it.",
  "math.function-in-math":
    'To use a function in math, put it in brackets, like "1 ${sign} (double with 2)".',
  "math.sign-needs-value":
    'A "${sign}" needs a number or a @variable after it, like "@count ${example}".',
  "math.stray-close": 'This ")" has no "(" before it.',
  "math.sign-needs-sides":
    'A "${sign}" needs a number or a @variable on each side, like "@count ${sign} 2".',

  // A timing after "with" (timing.ts).
  "timing.bezier-numbers":
    "cubic-bezier needs 4 numbers, like cubic-bezier(0.25, 0.1, 0.25, 1).",
  "timing.bezier-range":
    "In cubic-bezier, the 1st and 3rd numbers must be from 0 to 1.",
  "timing.steps-count": "steps needs a whole number of steps, like steps(4).",
  "timing.steps-position":
    "After the number, steps can say jump-start, jump-end, jump-none or jump-both, like steps(4, jump-start).",
  "timing.steps-never": "steps(1, jump-none) would never move. Use 2 or more.",
  "timing.linear-part":
    "In linear, each part is a number, with a percent after it if you like: linear(0, 0.5 20%, 1).",
  "timing.linear-percent":
    "In linear, only percents can follow a number, like linear(0, 0.5 20%, 1).",
  "timing.linear-numbers":
    "linear needs at least 2 numbers, like linear(0, 0.5 20%, 1).",
  "timing.unknown":
    'I don\'t know a timing called "${name}". Try ease-in, cubic-bezier(…), linear(…) or steps(…).',

  // Reading a line as one of the vocabulary's words (phrases.ts).
  "phrase.read-as": 'I read "${written}" as "${read}".',
  "word.wrong-owner": '"${line}" is for ${allowedAnd}, not ${own}.',
  "word.choice-wrong-owner":
    '"${choice}" isn\'t for ${own}. Here "${name}" can be ${allowed}.',
  "arg.unknown-name": 'There\'s no "${name}" here. It can be ${allowed}.',
  "arg.no-names": "There's nothing to pick from here.",
  "ending.for-once":
    '"for" only goes with things to keep doing. "${phrase}" happens once.',
  "ending.for-needs-seconds":
    '"for" needs how many seconds, like "${phrase} for 2 seconds".',
  "ending.over-not-timed":
    '"${phrase}" happens at once, so it can\'t take time.',
  "ending.over-needs-seconds":
    '"over" needs how many seconds, like "${phrase} over 2 seconds".',
  "ending.with-not-timed": '"with" only goes on a line that takes time.',
  "ending.with-unreadable": "I can't read that timing.",
  "ending.with-needs-timing":
    '"with" needs a timing, like "with ease-in" or "with cubic-bezier(0.55, 0, 1, 0.45)".',
  "remember.check-needs-if":
    '"${line}" checks ${shown}, so it needs "if" in front: "if ${line}". To set ${shown}, write "${shown} = 3".',
  "remember.how":
    'To remember something, write "${shown} = 3", for words, ${shown} = "hello", or ${shown} = yes. To change a number, write "${shown} = ${shown} + 1".',
  "remember.like": "Write it like this: ${example}",
  "look.choices": '"${name}" can be ${allowed}, like "${example}".',
  "look.needs": '"${name}" needs ${needs}, like "${example}".',
  "look.number":
    '"${name}" needs a number from ${min} to ${max}, like "${example}".',
  "text.needs-quotes":
    'Words to ${verb} go in quotes, like ${lead} "${written}".',
  "phrase.unknown-word": 'I don\'t know "${word}".',
  "phrase.unknown-word-meant":
    'I don\'t know "${word}". Did you mean "${suggestion}"?',
  "phrase.no-number": '"${name}" doesn\'t need a number.',
  "phrase.needs": '"${name}" needs ${needs}, like ${example}.',
  "phrase.step-not-when":
    '"${step}" is something to do, not a "when". Put it under a "when" line.',
  "phrase.needs-when": 'Start it with "when", like "when ${line}".',
  "phrase.not-understood": 'I don\'t understand "${line}".',
  "phrase.not-understood-meant":
    'I don\'t understand "${line}". Did you mean "${suggestion}"?',

  // What a line that leaves a slot out needs.
  "builtin.takes-nothing": '"${name}" takes nothing after it.',
  "builtin.needs-one":
    '"${name}" needs one value after it. Write it like "${example}".',
  "builtin.list-and-or":
    'The values after "${name}" are parted by commas, never "and" or "or". Write it like "${example}".',
  "builtin.needs-values":
    '"${name}" needs values after it, with commas between. Write it like "${example}".',
  "builtin.needs-two":
    '"${name}" needs two or more values after it, with commas between. Write it like "${example}".',
  "builtin.of-list":
    '"${name}" needs a place in the list, "of" and the list, like "item 2 of @months".',
  "builtin.one-variable":
    '"${name}" needs one @variable after it. Write it like "${example}".',
  "builtin.replace":
    '"${name}" needs what to find, "with" what to put there, and "in" which words. Write it like "${example}".',
  "builtin.given":
    '"${name}" gets its values right after it, parted by commas, with no "with": ${values}. Write it like "${example}".',
  "builtin.divide":
    '"${name}" needs one number divided by another. Write it like "${example}".',
  "needs.seconds": "how many seconds",
  "needs.percent": "a percent",
  "needs.text": "words in quotes",
  "needs.choice": "a word",
  "needs.variable": "a @variable",
  "needs.value": "a number, words in quotes or a @variable",
  "needs.answers": "answers in quotes",
  "needs.count": "a number",
  "needs.id": "an ID in braces",
  "needs.range": "two numbers, like 1 to 100",

  // Keeping numbers and words within their limits (phrases.ts).
  "amount.not-whole": "${value} isn't a whole number. I'll use ${whole}.",
  "amount.a-lot": "${value} is a lot. I'll use ${max}.",
  "amount.too-big": "That number is too big. I'll use ${max}.",
  "amount.too-short": "${value} is too short. I'll use ${min}.",
  "amount.too-few": "${value} is too few. I'll use ${min}.",
  "value.needs-number":
    '"${words}" needs a number, not ${value}, like "${example}".',
  "value.too-long":
    "A variable holds up to ${max} letters. I'll use the first ${max}.",
  "list.unknown-kind":
    'There\'s no list of ${kind}. A list can be of ${kinds}, like "a list of words".',
  "answers.list-alone":
    'A list goes after "with" on its own. Write the answers in quotes, or give one list, like "with @${variable}".',
  "answers.too-few":
    "It needs at least ${min} answers to pick from, like yes or no.",
  "answers.empty": "Put some words in each answer's quotes.",
  "answers.too-many": "That's a lot of answers. I'll use the first ${max}.",
  "answers.too-long":
    "An answer can be up to ${max} letters. I'll cut the longer ones.",
  "text.empty": "Put some words in the quotes, like ${example}.",
  "text.too-long": "That's a lot to say. I'll use the first ${max} letters.",

  // Checks: what an "if" asks.
  "check.empty": '"if" needs something to check, like "if @count == 3".',
  "check.and-or":
    "Use parentheses to group checks. The order is not, then and, then or.",
  "check.missing-part": 'Something to check is missing next to "${join}".',
  "check.comparison-operator": "Compare values with ==, !=, <, <=, >, or >=.",
  "check.is-after":
    'Write a comparison operator after "${shown}", like "${example} == yes" or "${example} >= 3".',
  "check.within-not-distance":
    "Compare numeric distances with <=, for example my distance to {Door} <= 5.",
  "check.is-before-within": 'Compare a distance with <=, like "${shown} <= 5".',
  "check.equals-with-compare": "Compare values with ==, !=, <, <=, >, or >=.",
  "check.words-need-is":
    '"${shown}" holds words, so compare with == or !=, like "${shown} == ${choice}".',
  "check.choices": '"${shown}" can be compared with ${choices}.',
  "check.against-number":
    'Check "${shown}" against a number, like "${shown} ${example}".',
  "check.against-value":
    'Check "${shown}" against a number, words in quotes, yes, no, nothing or another @variable, like "${example} == yes".',
  "check.nothing-needs-is":
    'Compare nothing with == or !=, like "${example} == nothing".',
  "check.things-need-is":
    'Compare things with == or !=, like "${example} == {${id}}". Ordering operators are for numbers.',
  "check.yes-no-needs-is":
    'Compare yes and no with == or !=, like "${example} == yes". Ordering operators are for numbers.',
  "check.words-only-is":
    'Compare words with == or !=, like "${example} == "ready"". Ordering operators are for numbers.',
  "check.which-list":
    'Say which list or family, like ""Feb" is in @months" or "@guard is in {Ghosts}".',
  "check.which-family":
    'Say which family or @variable, like "{${id}} is in {Ghosts}".',
  "check.wrong-owner": '"${example}" is for ${allowed}.',
  "check.chance": 'Write a chance like "a 1 in 3 chance" or "a 30% chance".',
  "check.equals-elsewhere":
    'Use == for value equality, like "@count == 3". Registered game predicates keep their own words.',
  "check.not-understood":
    'I don\'t understand that check. Try one like "@count >= 3" or "a 1 in 3 chance".',

  // Reading a script's statements: ends, functions' names, calls' values.
  "end.names-one":
    'Use a bare "end". This one closes the "${word}" on line ${line}.',
  "end.closes-other":
    'This "end" closes the "${word}" on line ${line}, not a "${label}".',
  "log.does-nothing":
    '"log" in front of "${what}" does nothing. Put it in front of a step, a "when", an "if" or a "repeat".',
  "learn.name-plain":
    'A function\'s name is plain words, like "learn to greet". Its @values come after "with".',
  "learn.needs-name":
    '"learn to" needs a name for the new function, like "learn to greet".',
  "learn.name-builtin":
    "\"${name}\" is one of Splat Script's own words, so a function's name can't start with it. Pick another name.",
  "learn.name-is-builtin":
    '"${name}" is one of Splat Script\'s own functions. Pick another name.',
  "learn.filter-needs-name":
    'A filter needs a name after "filter", like "learn the filter shout with @words".',
  "learn.filter-builtin":
    '"${name}" is one of Splat Script\'s own filters. Pick another name.',
  "learn.values-commas":
    'Part a function\'s @values with commas, not "and", like "learn to ${name} with @count, @message".',
  "learn.values-variables":
    'After "with", name the function\'s values as @variables, like "learn to ${name} with @count, @message".',
  "learn.value-twice": '@${name} is named twice after "with".',
  "learn.values-after-with":
    'Name the function\'s values after "with", like "with @count, @message", or leave "with" out.',
  "learn.filter-one-value":
    'A filter takes one value, the one before "then": name it after "with", like "learn the filter ${name} with @words".',
  "learn.name-shape-word":
    "A function's name can't start with \"${word}\": Splat Script uses it. Try another name.",
  "learn.name-like-word":
    '"${name}" is too like Splat Script\'s own "${example}". Give your function another name.',
  "call.takes-nothing": '"${name}" takes nothing: write just "${name}".',
  "call.no-such-value": '"${name}" has no @${given}. Its values are ${values}.',
  "call.value-twice": "@${name} is given twice.",
  "call.needs-too": '"${name}" needs ${values} too.',
  "my-line.and": "Put each setting on its own line, using =.",
  "my-line.part-unread":
    '"${part}" doesn\'t read as a "${lead}" line. Put each setting on its own line, using =.',
  "message.brought-only-like":
    '"message ${thing}" only works in a rule that brings it, like ${rules}.',
  "message.brought-only":
    '"message ${thing}" only works in a rule that brings it.',

  // Steps: checks kept as values, functions and filters, a family's rules.
  "whether.needs-check":
    '"whether" needs a check after it, like "${variable} = whether ${check}".',
  "test.name-one-line":
    'A test\'s name goes on one line, like "The door is open".',
  "test.needs-check":
    '"test if" needs a check after it, like "test if @count > 3".',
  "spy.outside-test":
    'A spy is only for a script\'s tests. It goes in "when testing", or in one of the rules around the tests, like "before test".',
  "spy.needs-rule":
    'After "spy on" comes the first line of the rule to spy on, like "${variable} = spy on ${rule}", or the name of one of your functions.',
  "spy.test-rule":
    '"${rule}" is one of the rules for testing. A spy is on one of the script\'s other rules.',
  "spy.no-rule":
    'This script has no rule that starts with "${rule}", so there is nothing to spy on.',
  "spy.no-function":
    'This script has no function called "${name}". After "spy on" comes a function\'s name, or the first line of a rule, like "${rule}".',
  "spy.function-values":
    'A spy is on the function, not on one use of it. Leave the values out here, and give them when you start it: "do ${variable} with ${values}".',
  "spy.do-alone":
    'To start a spy, write "do ${variable}", and what it is given after "with". A spy is always waited for.',
  "call.needs-with":
    'After a function\'s name comes "with" and its values, like "(double with 2)".',
  "call.unknown-function":
    'I don\'t know a function called "${name}". Brackets hold math, like (2 + 2), or a function, like (double with 2).',
  "then.needs-value":
    '"then" comes after a value, like "@name then upper case".',
  "then.one-value":
    'Before "then" goes one value: a number, words in quotes, a @variable, math or a function.',
  "then.unknown-filter":
    'I don\'t know a filter called "${name}". After "then" goes one of ${filters}.',
  "then.needs-filter": 'After "then" comes a filter, like "then upper case".',
  "words.open-bracket":
    'I can\'t find the ")" that closes the "(" in these words. For a plain "(", write \\(.',
  "words.code-unread":
    'The code in brackets in these words can\'t be read: "(${code})". It can be a value, math or a function, like "(@name then upper case)".',
  "words.function-plain":
    '"(${code})" shows just as it\'s written. To show its answer, keep it in a @variable first, like "@answer = ${code}", and write "(@answer)" here. For a plain "(", write \\(.',
  "words.path-plain":
    '"${path}" shows all of ${variable}, and then "${rest}". To show what is inside it, put round brackets around it: "(${path})".',
  "call.values-commas":
    'The values for ${usage} are parted by commas, not "and".',
  "call.values-named":
    'Give every value its name, like "@${name} = 2", or give them all in order with no names.',
  "call.values-kinds":
    "The values for ${usage} are numbers, words in quotes or @variables, with commas between.",
  "call.needs-values":
    '"${name}" needs ${things}: ${values}. Write ${usage} with values in their place.',
  "family.and-go":
    '"parent" always waits for the family\'s steps. Take off "and go".',
  "family.whole-line":
    "After \"parent\" comes nothing, a rule's first line, or one of the family's functions.",
  "family.not-for-owner":
    '"parent", {Family} and {Siblings} are for things in a family.',
  "family.is-family": "This is the family's own script, so it has no parent.",
  "family.only-in-when":
    '"parent" on its own only goes in a "when" rule. Here, say which rule, like "parent ${rule}".',
  "family.none-yet":
    "This isn't in a family yet, so ${written} does nothing here.",
  "family.no-rule-named":
    'The {${family}} family has no "${rule}", so this does nothing here.',
  "family.use-parent":
    'To run the family\'s steps, write "parent", like "${now}".',
  "family.not-a-list":
    "{Family} is not a list. For the others in the family, write {Siblings}.",
  "family.not-a-value":
    '{Family} can\'t be kept, compared or changed. It only goes after "is in".',
  "parent.not-a-function":
    '"parent" runs one of the family\'s functions, and "${said}" isn\'t one.',
  "do.needs-rule": 'After "do" comes a rule\'s first line, like "do ${rule}".',
  "do.no-rule":
    'This script has no rule that begins "${rule}". "do" runs a rule you wrote, found by its first line.',
  "do.rule-test":
    "The rules for testing start on their own. Nothing else can start one.",
  "do.and-go":
    'A rule started this way is always waited for. Take off "and go".',
  "family.no-rule": 'The family has no "${rule}", so this does nothing here.',

  // Rules, repeats, ifs, messages and tellings.
  "message.read-only":
    '"${shown}" can be read, not changed. Keep it in a @variable of your own: @value = ${shown}.',
  "broadcast.needs-name": 'Name the message in quotes, like broadcast "alarm".',
  "broadcast.name-one-line":
    'A message\'s name goes on one line, like "alarm".',
  "broadcast.values-named":
    'Give every value its name, like "@count = 5", or give them all in order with no names.',
  "broadcast.values-after-with":
    'After the name comes "with" and the values, like broadcast "${name}" with @count = 5.',
  "each.outside-repeat":
    '{${id}} only works inside a "repeat all", like "repeat all ${group}".',
  "sender.in-function":
    "{sender} only works in a rule, not in a function. Give it to the function as a value.",
  "message.in-function":
    '"${written}" only works in a rule, not in a function. Give it to the function as a value.',
  "message.target-outside-like":
    '{message target} only works in a rule like "${example}", where the game says which one it happened to.',
  "message.target-outside":
    "{message target} only works in a rule the game starts at one thing.",
  "message.target-needs-braces": "Put it in braces: {message target}.",
  "tell.needs-step-like":
    '${who} needs something to do, like "${who} ${step}".',
  "tell.one-at-a-time":
    "One character at a time: tell ${who} what to do, then ${next} on the next line.",
  "tell.family-needs-all":
    '${told} is a family. Write "all ${told} ${said}" to tell every one of them.',
  "tell.all-not-family":
    '"all" goes in front of a family\'s name, and ${told} isn\'t a family. Write "${told} ${said}".',
  "tell.not-character":
    "${told} isn't a character. Only characters can be told what to do.",
  "tell.self": '${told} is this character. Just write "${said}".',
  "tell.secret": '"${name}" is ${told}\'s secret. Only ${told} can use it.',
  "tell.their-property":
    "Only ${told}'s own script can set its ${property}. Write a function there that does it, and tell ${told} to do that.",
  "tell.unknown-meant":
    '${told} doesn\'t know how to "${said}". Did you mean "${name}"?',
  "tell.unknown-like":
    '${told} doesn\'t know how to "${said}". Tell it one of its functions, or a step like "${step}".',
  "repeat.zero-times":
    "This repeats ${times} times, so the lines under it never run.",
  "repeat.all-needs-family":
    '"repeat all" goes through a family, one at a time, like "repeat all ${group}".',
  "repeat.until-needs-check":
    'Say what to repeat until, like "repeat until ${check}".',
  "repeat.while":
    'A repeat goes on "until" a check is true. Turn the check round, like "repeat until not ${check}".',
  "repeat.needs-times":
    '"repeat" needs how many times, like "repeat 3 times" or "repeat @count times". Or write "repeat forever", or "repeat until" and a check.',
  "repeat.needs-end":
    'This "repeat" needs an "end" line after the steps it repeats.',
  "repeat.empty":
    'Nothing to repeat yet. Add steps between "repeat" and "end".',
  "repeat.all-one-thing":
    '"repeat all" goes through a family, like "repeat all ${group}". {${id}} is one thing.',
  "repeat.all-not-family":
    '"repeat all" goes through a family, like "repeat all ${group}". {${id}} isn\'t one.',
  "repeat.for-in-names":
    'After "repeat for" comes a @variable for each value, like "${example}", or one for its place and one for the value, like "repeat for @number, @month in @months".',
  "repeat.for-in-plain":
    'A "repeat for" has @variables of its own, so they need plain names, like "@month".',
  "repeat.for-in-different":
    'The place and the value need different names, like "repeat for @number, @month in @months".',
  "repeat.for-in-list":
    'After "in" comes a list\'s @variable or a family, like "${example}" or "repeat for @ghost in {Ghosts}".',
  "repeat.for-in-list-name":
    '@${name} is the list, so the repeat\'s own @variables need other names, like "repeat for @month in @months".',
  "list.setup-written":
    "A list or a record at the top of a script is written out: words, numbers, yes, no and nothing. To put @variables or things in it, set it in a rule.",
  "list.one-kind": "A list keeps one kind of value: all words, or all numbers.",
  "repeat.counter-variable":
    'After "repeat for" comes the @variable that counts, like "${example}".',
  "repeat.counter-plain":
    'A "repeat for" counts with a @variable of its own, so it needs a plain name, like "@count".',
  "repeat.counter-ends":
    'Say what @${name} counts from and to, with numbers or @variables, like "${shown}".',
  "repeat.counter-by":
    'After the "to" number, only "by" can come, with how much to count by each time, like "${shown} by 2".',
  "repeat.counter-by-zero":
    'Count by more than 0, like "by 2". It counts down by itself when the "from" number is bigger.',
  "if.empty": 'Nothing happens for "${check}" yet. Add steps under it.',
  "if.else-alone":
    '"else" goes on a line of its own, or as "else if", like "else if ${check}".',
  "if.one-else": 'An "if" has only one "else", and it comes last.',
  "rule.twice":
    'There\'s already a "${rule}" on line ${line}. Only that one is used.',
  "top.no-functions":
    "Functions and filters can't go in a line at the top of a script. Put this line in a rule.",
  "rule.empty": 'Nothing happens "${rule}" yet. Add steps under it.',
  "when.check-not-for-owner":
    "My rules start when something happens, like \"${rule}\", so I can't wait for a check to come true. The script that changes it can broadcast a message, and a rule here can start with that message's name.",
  "when.chance":
    'A chance can\'t start a rule. Try "every 3 seconds", then "if a 1 in 3 chance" under it.',
  "every.only-and":
    'An "every" line can only join its checks with "and". To check one thing or another, put an "if" under it.',
  "every.and-needs-check":
    'Something to check is missing after "and", like "every 3 seconds and @count == 3".',
  "else.no-if": 'This "else" has no "if" above it.',
  "block.still-inside":
    'This line is still inside the "${word}" on line ${line}. If it shouldn\'t be, add an "end" line above it.',
  "break.outside-repeat": '"stop repeating" only goes inside a "repeat".',
  "stop-message.outside-heard":
    '"stop the message" only goes in a "when" with a name, like when "alarm".',
  "tell.rushed":
    'Take off "and go", or ${who} won\'t finish this before the next line.',
  "call.family-secret":
    "\"${name}\" is the family's secret. Only the family's script can use it.",
  "give-back.needs-value":
    '"give back" needs a value after it, like "give back @count" or "give back @a + @b".',
  "give-back.outside-function":
    '"give back" only goes inside a function, between "learn to …" and "end".',
  "local.outside-function":
    '"local" only goes inside a function or a rule, before its "end". Everywhere else, leave it out.',
  "local.needs-set":
    '"local" goes in front of a line that gives a variable a value, like "local @${name} = 0".',
  "local.not-plain":
    '"local" goes right in front of a plain @variable, like "local @count = 0".',
  "local.taken":
    '@${name} already belongs to this ${where}. Leave out "local" to change it, or pick another name.',
  "learn.name-and-go":
    "A function's name can't end in \"and go\": that's how a line says not to wait. Try another name.",
  "learn.twice":
    'There\'s already a function called "${name}", on line ${line}. Give this one another name.',
  "learn.needs-end":
    '"learn to ${name}" needs an "end" line after its steps. A function can\'t have "when" lines.',
  "learn.empty": '"${name}" has no steps yet. Add them before "end".',
  "end.nothing-to-close": 'This "end" has nothing to close.',
  "if.outside-rule": 'An "if" goes under a "when" line, like "${rule}".',
  "when.missing": 'Start it with "when", like "when ${line}".',
  "step.property-outside-rule":
    '"${shown}" is a step, so it goes under a "when" line, like "${rule}".',
  "step.outside-rule": 'Steps need a "when" line above them, like "${rule}".',
  "step.after-end":
    'This is after the "end" on line ${line}, so it isn\'t part of any "when". Take out that "end", or add a "when" above this.',

  // Entities, parts, tellings and shared scripts.
  "entity.wrong-owner": "{${id}} can't be named in this script.",
  "parts.whole-not-told":
    "{${own}} names the whole thing. Name one of its parts.",
  "tell.needs-step": "${who} needs something to do.",
  "tell.unknown":
    '${told} doesn\'t know how to "${said}". Tell it one of its functions.',
  "call.shared-secret":
    '"${name}" is another script\'s secret. Only that script can use it.',
  "learn.taken":
    'A script this one runs with already makes a function called "${name}". Use that one, or give this one another name.',

  // The checks on a script once its lines are read.
  "function.in-when":
    'A function can\'t go in a "when" line: a "when" is checked many times a second. Use it in an "if" under the "when".',
  "function.at-top":
    'A function can\'t go in a line at the top of a script. Use it under a "when" line.',
  "function.not-here":
    'A function can\'t go in this line. Get what it gives back first, like "@number = double with 2", then use @number here.',
  "math.not-here":
    'Math can\'t go in this line. Work it out first, like "@number = ${math}", then use @number here.',
  "math.divides-by-zero":
    "Dividing by 0 can't be done, so this gives 0. Divide by another number.",
  "variable.never-set": "Nothing sets @${name}. Did you mean @${near}?",
  "file.says-of":
    'The words of a file take "of": the ${what} of "…". ("in" is for a value: the words in "…", the names in @record.)',
  "file.only-json":
    'A script can only write JSON: write the json of @scores to "scores.json".',
  "file.needs-quotes":
    'The name of the file to write goes in quotes, and can have a @variable in it: write the json of @game to "@name.json".',
  "file.needs-ending":
    '"${name}" needs ${ending} at its end: that is the kind of file this reads and writes.',
  "file.bad-name":
    '"${name}" can\'t be a file here. A name is for a file in the game\'s own folder, like "dialog.json" or "town/dialog.json".',
  "file.needs-written-name":
    'At the top of a script a file\'s name is written out: the ${what} of "example${ending}". Use a variable for it in a rule.',
  "list.mixed":
    "A list keeps one kind of value: this one has ${first} and ${other}.",
  "call.idle-step":
    '"${name}" has a step ${owner} can\'t do, so it does nothing here: ${steps}.',
  "call.idle-steps":
    '"${name}" has steps ${owner} can\'t do, so they do nothing here: ${steps}.',
  "feature.off": "This game has ${feature} turned off.",
  "window.no-color":
    '"${written}" isn\'t a color. Use a color\'s name, like "green", or its code, like "#FF0000".',
  "window.no-state":
    '"${written}" isn\'t something a window can be. Use ${states}.',
  "window.icon-png":
    'An icon is a PNG picture of the game\'s, with a name that ends in .png, like "icons/game.png".',
  "window.no-perspective":
    '"${written}" isn\'t a perspective. Use ${perspectives}.',
  "window.written-out":
    'Write out what "${said}" is, like this: ${said} = ${example}. It is read before the game starts.',
  "window.no-direction":
    '"${written}" isn\'t a way to face. Use ${directions}.',
  "window.no-picture":
    "\"${written}\" can't be a picture's name. A name is one line, of 64 letters at most.",
  "window.at-top":
    '"${said}" goes at the top of the window\'s script, above its rules and functions. It is set once, for the whole game.',
  "import.needs-name":
    'Write one name in quotes after "import", like "import "treasure"".',
  "import.has-ending":
    'Leave ".splatscript" out of the name: "import "${name}"".',
  "import.not-first":
    'An "import" goes at the top of the script, above everything else.',
  "import.not-found": 'I can\'t find "${name}" to import.',
  "import.circle":
    "These imports go round in a circle, so they would never finish: ${circle}.",
  "import.library-stops":
    '"${name}" can\'t be imported because of line ${line} of "${library}": ${why}',
  "import.twice": '"${name}" is imported already, so this line does nothing.',
  "import.only-functions":
    'Only functions come in from "${name}". Its rules and settings do nothing here.',
  "import.has-errors":
    '"${name}" has an error on line ${line}, so some of it may not work: ${why}',
  "import.same-function":
    '"${first}" and "${second}" both have a function called "${name}", so I can\'t tell which one to use.',
  "learn.calls-itself":
    '"${name}" ends up calling itself, so it would never finish. A function can\'t use itself, even through another function.',
  "call.gives-nothing":
    '"${name}" doesn\'t give anything back, so this gets nothing. Add a "give back" line to it.',
  "broadcast.no-when-meant":
    'No script has a when "${name}". Did you mean "${better}"?',
  "broadcast.no-when":
    'No script has a when "${name}" yet, so nothing hears this.',
  "when.no-broadcast-meant":
    'No script sends broadcast "${name}". Did you mean "${better}"?',
  "when.no-broadcast":
    'No script sends broadcast "${name}" yet, so this never happens.',
  "message.not-sent-meant":
    "No message brings @${name} here. Did you mean message @${better}?",
  "message.not-sent":
    'No message brings @${name} here, so message @${name} is nothing. To say the word "message" in front of @${name}, write \\message.',
  "id.me-taken":
    '{me} now means this exact script owner. Rename the thing whose Script ID is "me" before using this script.',
  "id.family-taken":
    '{${id}} now means something in every script. Rename the thing whose ID is "${id}" before using this script.',
  "id.no-part": '{${id}} has no part called "${part}". It has ${parts}.',
  "id.no-parts": "{${id}} has no parts.",
  "id.shared":
    "More than one thing is called {${id}}: ${where}. Give each its own ID.",
  "id.unknown-part-meant": "There's no {${id}}. Did you mean ${better}?",
  "id.unknown-meant":
    "Nothing in this game is called {${id}}. Did you mean ${better}?",
  "id.unknown": "Nothing in this game is called {${id}}.",
  "property.always-zero": "${shown} is always 0. Measure to something else.",
  "property.not-set":
    "This doesn't change ${shown}. Only a @variable can be set like this.",
  "property.set-with":
    'This doesn\'t change ${shown}. Say what it becomes, like "${shown} = ${shown} + 1".',
  "property.own-script": 'This is {${id}}\'s own script, so write "${mine}".',
  "property.family":
    "{${id}} is a family, so it isn't in one place. Give one of its members an ID of its own, and use that.",
  "property.everywhere":
    "{${id}} is ${kind}, so it isn't in one place. Use the ID of a thing in it.",
  "property.wrong-owner": '"${shown}" can\'t be read in this script.',
  "property.many": "{${id}} is more than one thing, so it isn't in one place.",
  "their.own-script": "This is {${id}}'s own script, so write @${name}.",
  "their.no-variables": "{${id}} has no @variables of its own.",
  "their.secret":
    "@${name} is a secret of {${id}}'s. Only its own script can use it.",
  "their.unknown-meant": "{${id}} has no @${name}. Did you mean @${near}?",
  "their.unknown-has": "{${id}} has no @${name}. It has ${variables}.",
  "their.unknown":
    '{${id}} has no @${name}. Give it one at the top of its script, like "my @${name} = 5".',
  "type.place-here": "on line ${line}",
  "type.place-there": "in ${where}",
  "type.starts-at":
    "@${name} starts at ${declared} ${place}, so it can't hold ${type}. A @variable keeps one kind of value.",
  "type.changes":
    "@${name} gets ${type} here, and ${other} ${place}. A @variable keeps one kind of value.",
  "type.not-things": "@${name} holds ${type}, not things.",
  "type.list-of-things": "@${name} holds a list of things. ${fix}",
  "type.fix-all-check":
    'Write "all @${name} are …" to check every one, or "any @${name} is …" for at least one.',
  "type.fix-all-tell":
    'Write "all @${name} ${said}" to tell every one of them.',
  "type.fix-all-step": 'Write "all @${name}" to do it to every one of them.',
  "type.lists-not-compared":
    'Lists can\'t be under or over each other: only numbers can. To count a list, use "the number of @${name}".',
  "type.things-not-compared":
    "Things can't be under or over each other: only numbers can. Check them with == or !=.",
  "type.never-equal":
    "This checks whether ${left} is ${right}, which is never true.",
  "type.in-not-list":
    '@${name} holds ${type}, not a list. "is in" checks whether a list has a value.',
  "type.in-words":
    '@${name} holds words, not a list, and "is in" never looks inside words. To look inside them, write "contains @${name}, …".',
  "type.check-not-yes-no":
    '"${name}" gives back ${type}, not yes or no, so this check is never true. Compare what it gives back, with == or >.',
  "type.math-on-thing": "@${name} holds ${type}, and math is for numbers.",
  "type.wants-numbers": "numbers",
  "type.wants-words-numbers": "words and numbers",
  "type.builtin-holds":
    '@${name} holds ${type}, and "${builtin}" is for ${wants}.',
  "type.builtin-is": 'This is ${type}, and "${builtin}" is for ${wants}.',
  "type.no-names": "@${name} holds ${type}, and only a record has names.",
  "type.no-values": "@${name} holds ${type}, not a record or a list.",
  "type.holds-not-list": "@${name} holds ${type}, not a list.",
  "type.is-not-list": "This is ${type}, not a list.",
  "type.holds-not-list-letters":
    '@${name} holds ${type}, not a list. To count its letters, write "the number of letters in @${name}".',
  "type.is-not-list-letters":
    'This is ${type}, not a list. To count its letters, write "the number of letters in @words".',
  "type.item-place":
    'An item\'s place in the list is a number, like "item 2 of @${name}".',
  "type.repeat-not-list":
    "@${name} holds ${type}, not a list, so this goes round once.",
  "type.answers-one":
    '@${name} holds ${type}, which is one answer, and asking needs at least 2. Give a list, like "@${name} = ["yes", "no", "maybe"]".',
  "type.answers-things":
    '@${name} holds ${type}. Answers are words or numbers, like "@${name} = ["yes", "no", "maybe"]".',
  "type.list-place-one": "One place in a list holds one value, not a list.",
  "type.add-not-list":
    '@${name} holds ${type}, not a list. Make it a list first, like "@${name} = ["a", "b"]".',
  "type.never-in-list": "@${name} holds ${type}, so ${given} is never in it.",
  "type.not-a-thing": "@${name} holds ${type}, not a thing.",
  "type.wrong-kind": "@${name} holds ${kind}, and only ${what}.",
  "type.family-differs-named":
    "@${name} is ${type} in the ${family} family, so this one should be too: the family's lines use it.",
  "type.family-differs":
    "@${name} is ${type} in the family, so this one should be too: the family's lines use it.",
  "retired.now-says": 'Splat Script now says "${now}" instead of "${old}".',
  "retired.not-in-front":
    'Splat Script now puts "not" in front of the check instead of "${old}", like "if not @done == yes".',
  "script.unreadable":
    "I couldn't read this script. Try taking out the last thing you changed.",
} as const satisfies ScriptMessages;

/** One of the language's own message codes. */
export type ScriptMessageCode = keyof typeof SCRIPT_MESSAGES;

/** How a message's words are found: by its code, with its facts filled in. */
export type ScriptSay = (code: string, data?: ScriptProblemData) => string;

/**
 * The language's own words for a message, for reading without a game's
 * vocabulary. A code it doesn't know is given back as it came.
 */
export const scriptOwnWords: ScriptSay = (code, data) =>
  fillScriptMessage(
    (SCRIPT_MESSAGES as Readonly<Record<string, string>>)[code] ?? code,
    data,
  );
