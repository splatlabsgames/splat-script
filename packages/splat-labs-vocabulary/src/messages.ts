/**
 * What the Splat Labs games say in their own words: Splat Script's
 * messages that name the games' things reworded to do so (the codes with
 * no "/"), and the games' own messages ("splat-labs/…"). "${name}" is
 * filled in from the problem's data.
 */
import type { ScriptMessages } from "@splatlabsgames/splat-script";

export const SPLAT_LABS_MESSAGES = {
  // Splat Script's own messages, naming the games' words.
  "lex.part-comma":
    "A boss's part is named with words, not a comma. Did you mean ${better}?",
  "math.words":
    'Math is for numbers. To show words together, put them in one pair of quotes in a "say", like say "@first @second".',
  "word.choice-wrong-owner":
    '${own} games don\'t have "${choice}". Here "${name}" can be ${allowed}.',
  "ending.for-once":
    '"for" only goes with things to keep doing, like "chase the {Hero} for 2 seconds". "${phrase}" happens once.',
  "ending.over-not-timed":
    'Only a move that goes somewhere ("run away 3 blocks", "move left 2 blocks", "go home"), "my opacity", "my hue", "my angle" and "my size" can take time, like "my opacity = 0 slowly". "${phrase}" happens at once.',
  "ending.with-not-timed":
    '"with" goes on a move that goes somewhere ("run away 3 blocks", "move left 2 blocks", "go home"), or a "my opacity", "my hue", "my angle" or "my size" line, like "move left 2 blocks with ease-in".',
  "phrase.step-not-when":
    '"${step}" is something to do, not a "when". Put it under a "when" line, like "when I start".',
  "answers.too-few":
    '"ask" needs at least ${min} answers to pick from, like yes or no.',
  "my-line.and":
    'Put each setting on its own line, using =, like "my shot speed = fast" and "my shot size = small".',
  "test.needs-check":
    '"test if" needs a check after it, like "test if the {Hero} health > 50".',
  "family.none-yet":
    'This isn\'t in a family yet, so "trigger my family" does nothing. Pick a family in the Family menu.',
  "list.setup-written":
    'A list or a record at the top of a script is written out: words, numbers, yes, no and nothing. To put @variables or things in it, set it in a rule, like "when the game starts".',
  "top.no-functions":
    'Functions and filters can\'t go in a line at the top of a script. Put this line in a rule, like "when the game starts".',
  "step.outside-rule":
    'Steps need a "when" line above them, like "${rule}". Only "my" lines, like "my opacity = 50", can go on their own.',
  "parts.whole-not-told": "{boss} names the whole boss. Name one of its parts.",
  "call.shared-secret":
    '"${name}" is the game script\'s secret. Only the game script can use it.',
  "learn.taken":
    'Your Global script already makes a function called "${name}". Use that one, or give this one another name.',
  "id.shared":
    "More than one thing is called {${id}}: ${where}. Give each its own ID in Object settings.",
  "id.unknown":
    "Nothing in this game is called {${id}}. Give it that ID in its Object settings.",
  "property.family":
    "{${id}} is a family, so it isn't in one place. Give one of its characters an ID of its own, and use that.",
  "their.no-variables":
    "{${id}} has no @variables. Only characters and levels have their own.",
  "retired.not-in-front":
    'Splat Script now puts "not" in front of the check instead of "${old}", like "if not the {Chest} is open".',

  // Whose a word is.
  "splat-labs/word-wrong-object-kind":
    '"${line}" is for ${allowed}, not ${own}.',
  "splat-labs/word-wrong-game": '"${line}" only works in ${allowedAnd} games.',
  "splat-labs/pose-unknown":
    'My art has no "${name}" pose. It can be ${allowed}.',
  "splat-labs/pose-none":
    "My art has no poses. A character you drew in the Addon Lab can have them.",
  "splat-labs/thing-beaten-adventure":
    "In an Adventure, only the game's and levels' scripts, and bosses', can use \"when {…} is beaten\" so far.",
  "splat-labs/hero-script-moved":
    '"${line}" now goes in the hero script, as "${hero}".',
  "splat-labs/hero-script-moved-here":
    '"${line}" now goes in the hero script, as "${hero}". Here, write "${here}".',

  // Moving and turning.
  "splat-labs/walkway-blocks":
    "Walkway blocks can't move. They can hide, fade, flash and turn solid.",
  "splat-labs/platformer-face":
    'In a Platformer, I can only face left or right, like "my direction = left".',
  "splat-labs/platformer-walk":
    'In a Platformer, I can only walk left or right, like "move left 3 blocks". To go up, "jump".',
  "splat-labs/burrow-attached-part":
    "An attached part cannot burrow on its own. Ask {boss} to run a burrowing function.",
  "splat-labs/burial-ending":
    "Use a single time from 0 to 30 seconds for emerging or burrowing, without easing.",
  "splat-labs/spin-with-start":
    'A spin keeps to one speed, so "with" doesn\'t go on it. Say how fast, like "I am spinning 2 turns a second".',
  "splat-labs/spin-with-stop":
    '"with" doesn\'t go on a stop. "I stop spinning slowly" slows me down until I\'m upright.',
  "splat-labs/spin-stop-ending":
    'To slow down until I\'m upright, write "I stop spinning ${ending}".',
  "splat-labs/spin-speed-once":
    'Say how fast just once: "${turns} a second" or "${ending}".',
  "splat-labs/spin-over":
    "A spin goes on until it's stopped, so it doesn't take a time. Say how fast, like \"${suggestion}\".",
  "splat-labs/transform-angle":
    'To tilt me, write "${suggestion}". 0 is upright, and it turns clockwise.',
  "splat-labs/transform-tilt":
    '"my tilt" is how far the platform under me has tipped, so it can\'t be set. To tilt me, write "${suggestion}". 0 is upright, and it turns clockwise.',
  "splat-labs/transform-size-change":
    'To change my size by some, write "${suggestion}". It\'s a percent of my own size.',
  "splat-labs/transform-size":
    'My size is a percent of my own size, like "${suggestion}". 100% is my own size.',
  "splat-labs/transform-grow":
    'To change my size, write "${suggestion}". It\'s a percent of my own size.',
  "splat-labs/transform-rotate-how":
    'To spin me round, write "I am spinning". To tilt me, write "my angle = 45".',
  "splat-labs/transform-spin": 'Write "${suggestion}".',

  // Where things are.
  "splat-labs/place-measured":
    '${shown} is measured, so it can\'t be set. To move me, write "my row = 2" or "my column = 4".',
  "splat-labs/place-labels":
    "${shown} is set by a grown-up, so a script can only read it, like 'if \"fighting\" is in {Game} warning labels'.",
  "splat-labs/place-timestamp":
    "${shown} is counted by the game, so a script can only read it, like '@start = {Game} timestamp'.",
  "splat-labs/place-others":
    'A script can only move its own character, like "my ${kind} = 2". It can read ${shown}.',
  "splat-labs/place-hero":
    'The hero can\'t jump to a block. A game or level script can move the hero with "move the {Hero} to {…}".',
  "splat-labs/place-answer":
    '${shown} is a number of blocks, so it can\'t hold an answer. Put the answer in a @variable, like "@answer".',

  // Items, weather, answers and settings.
  "splat-labs/item-unknown":
    'There\'s no item called "${name}". Use an item\'s name as the bag shows it, like "Sack of apples".',
  "splat-labs/item-unknown-meant":
    'There\'s no item called "${name}". Did you mean "${near}"?',
  "splat-labs/weather-unknown-quoted":
    'There\'s no weather called "${name}". Try ${weathers}.',
  "splat-labs/weather-unknown":
    'There\'s no weather called "${name}". Try ${weathers}, or a word like raining, stormy or sunny.',
  "splat-labs/weather-at-once":
    'The weather changes at once, so it can\'t take time. Try "${line}".',
  "splat-labs/typed-answer-order":
    'After "with", a typed answer takes how many letters first, then the answer it starts with: "with 20, "Hero"". To give only the answer it starts with, name it: "with @default = "Hero"".',
  "splat-labs/typed-answer-long":
    'The answer can be up to ${letters} letters, so I\'ll start it with "${value}".',
  "splat-labs/restore-place":
    '"restore" puts a setting back to the builder\'s: "restore level" and ${choices}, or "restore {Game} boss music" and "win music".',
  "splat-labs/restore-mine":
    '"restore" puts one of my settings back to the builder\'s: "restore my" and ${choices}. Health, lives, coins and @variables aren\'t settings.',

  // Checks: Splat Script's own messages, with the games' examples.
  "check.empty": '"if" needs something to check, like "if the {Hero} is near".',
  "check.within-not-distance":
    'Compare a numeric distance with <=, like "my distance to the {Door} <= 5 blocks".',
  "check.is-before-within":
    'Compare a numeric distance with <=, like "${shown} <= 5 blocks".',
  "check.not-understood":
    'I don\'t understand that check. Try one like "my health < 50", "the {Hero} is near" or "a 1 in 3 chance".',

  // Checks of the games' own.
  "splat-labs/check-weapon-choices":
    '"${shown} is" can be ${choices}, or a weapon of your own by its name in quotes.',
  "splat-labs/check-my-place":
    'In ${scripts}, "my" is the ${character} itself, and it has no "${what}" to check.',
  "splat-labs/check-my-meant":
    'I can\'t check "my ${what}". Did you mean "my ${place}"?',
  "splat-labs/check-my-unknown":
    'I can\'t check "my ${what}". Try my row, column, health, opacity, hue, angle, size, tilt, look, effect, direction, weapon or speed.',
  "splat-labs/check-id-is-locked":
    'Write "is" after {${id}}, like "{${id}} is locked".',
  "splat-labs/check-id-is-near":
    'Write "is" after {${id}}, like "{${id}} is near".',
  "splat-labs/check-heroes-near":
    '{${id}} is every hero. To check them all, write "all {${id}} are near the {Gate}"; for one, "the {Hero} is near the {Gate}".',
  "splat-labs/check-how-near":
    'Write how near, like "{${id}} is near ${near}" or "{${id}} is within 5 blocks of ${of}".',
  "splat-labs/check-near-what":
    'Say what {${id}} is near, like "{${id}} is near the {Hero}" or "{${id}} is within 5 blocks of the {Old well}".',
  "splat-labs/check-no-place-thing":
    '${script} has no place of its own. Say what {${id}} is near, like "{${id}} is near the {Hero}".',
  "splat-labs/check-near-itself":
    "{${id}} is always near itself. Check something else.",
  "splat-labs/check-locked-place-only":
    'Checking whether {${id}} is locked or open is for the game script and level scripts. A character can check how near it is, like "{${id}} is near me", or whether a switch is on, like "{${id}} is on".',
  "splat-labs/check-thing-states":
    '{${id}} can be checked for locked, unlocked, open or closed, like "{${id}} is locked". A switch can be checked for on or off, like "{${id}} is on".',
  "splat-labs/check-trigger-not":
    'Put "not" in front of the check, like "if not trigger is from me".',
  "splat-labs/check-trigger-from":
    'Say who sent it, like "trigger is from a boss", "trigger is from me" or "trigger is making deals".',
  "splat-labs/check-online-owner":
    '"the game is online" is for the game, level and hero scripts.',
  "splat-labs/check-number-of-heroes-only":
    'Only {Heroes} can be counted beaten or not. For the ones still standing, write "the remaining {${id}} == 0".',
  "splat-labs/check-count-place-only":
    '"${counting}" is for the game script and level scripts.',
  "splat-labs/check-count-is": 'Write "is" after {${id}}, like "${example}".',
  "splat-labs/check-count-number":
    '"${counted} is" needs a number, like "${example}".',
  "splat-labs/check-hero-has-owner":
    '"the {Hero} has" is for the game script, level scripts and an Adventure\'s villagers.',
  "splat-labs/check-hero-has-at-least":
    'Write "at least" before the number, like "the {Hero} has at least ${count} ${coins}".',
  "splat-labs/check-hero-has-number":
    '"at least" needs a number, like "the {Hero} has at least 10 coins".',
  "splat-labs/check-hero-has-item":
    'There\'s no item called "${name}". Use its name as the bag shows it, like "Sack of apples".',
  "splat-labs/check-hero-has-what":
    'Write what the hero has, like "the {Hero} has at least 10 coins", "the {Hero} has "Sack of apples"" or "the {Hero} has the {Gold key}".',
  "splat-labs/check-all-heroes-are":
    'Write "are" after {${id}}, like "${example}".',
  "splat-labs/check-all-heroes-far":
    '"far" checks one at a time, like "the {Hero} is far from the {Gate}". For every hero, write "${example}".',
  "splat-labs/check-all-heroes-near-what":
    'Say what every hero is near with its ID, like "${example}".',
  "splat-labs/check-all-heroes-how":
    'Write "${example}", or "all {${id}} are within 5 blocks of the {Gate}".',
  "splat-labs/check-out-of-sight-owner":
    '"the {Hero} is out of sight" is for enemies, not villagers. Try "not the {Hero} is near".',
  "splat-labs/check-hero-near-id":
    'Write "the {Hero} is near {…}", with the thing\'s ID, like "the {Hero} is near the {Old well}".',
  "splat-labs/check-no-place-hero":
    '${script} has no place of its own. Say what the hero is near with its ID, like "the {Hero} is near the {Old well}".',
  "splat-labs/check-hero-near-what":
    'In ${scripts}, say what the {Hero} is near with its ID, like "the {Hero} is near the {Old well}".',
  "splat-labs/check-hero-near-thing":
    'Write "the {Hero} is near the {Old well}", or "the {Hero} is within 5 blocks of the {Old well}".',
  "splat-labs/check-hero-is":
    'Write "the {Hero} is near", or "the {Hero} is within 5 blocks".',
  "splat-labs/check-hero-near-hero":
    "The hero is always near themself. Check something else.",
  "splat-labs/check-hero-within-blocks":
    '"within" needs how many blocks, like "the {Hero} is within 5 blocks".',
  "splat-labs/check-hero-near-far":
    'Write "the {Hero} is near", "the {Hero} is far", or "the {Hero} is within 5 blocks".',
  "splat-labs/check-burrow-owner":
    "Burrowing checks are for enemies and boss roots, not attached parts.",
  "splat-labs/check-no-place-me":
    '${script} has no place of its own. Check the hero instead, like "the {Hero} is near the {Old well}".',
  "splat-labs/check-far-from-write":
    'Write what I\'m far from, like "I am far from the {Old well}".',
  "splat-labs/check-me-how-near":
    'Write how near, like "I am near the {Old well}" or "I am within 5 blocks of the {Old well}".',
  "splat-labs/check-far-from-what":
    'Say what I\'m far from, like "I am far from the {Old well}" or "I am far from the {Hero}".',
  "splat-labs/check-me-near-what":
    'Say what I\'m near, like "I am near the {Old well}" or "I am near the {Hero}".',
  "splat-labs/check-below-map-owner":
    '"I am below the map" is for blocks, which can fall out of the level.',
  "splat-labs/check-below-map-write": 'Write it as "I am below the map".',
  "splat-labs/check-tilting-owner":
    '"I am tilting" is for Platformer enemies, on a seesaw platform.',
  "splat-labs/check-spinning-owner":
    '${script} has nothing to spin. Check a character instead, like "if I am spinning" in its own script.',
  "splat-labs/check-see-owner":
    '"I see the {Hero}" is for enemies, not villagers. Try "the {Hero} is near".',
  "splat-labs/check-see-within-owner":
    '"I see the {Hero}" is for enemies, not villagers. Try "the {Hero} is within 5 blocks".',
  "splat-labs/check-see-within-plain":
    'In a check, "within" needs a plain number, like "I see the {Hero} within 5 blocks". For a @variable or math, write "my distance to the {Hero} <= @blocks".',
  "splat-labs/check-see-within-blocks":
    '"within" needs how many blocks, like "I see the {Hero} within 5 blocks".',

  // Reading a script's statements: ends, functions' names, calls' values.
  "splat-labs/deal-coins":
    "A deal's coins are a whole number from ${min} to ${max}.",
  "splat-labs/deal-items":
    "A deal can move 1 to ${most} of an item: a bag's worth.",
  "splat-labs/restore-cant-set":
    '"restore ${lead} ${choice}" puts back what "${lead} ${choice} =" sets, and this script can\'t set that.',

  // Deals.
  "splat-labs/deal-item-unknown":
    'There\'s no item called "${name}". Use its name as the bag shows it, like "Sack of apples".',

  // Steps: checks kept as values, functions and filters, a family's rules.
  "splat-labs/restore-at-once":
    "${whose} ${choice} goes back at once, so the time does nothing.",
  "splat-labs/starting-lives-top":
    '"${line}" goes at the top of the game script, before any "when" line: the hero starts the game with these lives.',
  "splat-labs/starts-at-top":
    '"${line}" goes at the top of the game script, before any "when" line. To change it here, write "@${variable} = …".',
  "splat-labs/my-variable-top":
    '"${line}" goes at the top of the script, before any "when" line. To change it here, leave out the "my", like "@${variable} = 6".',
  "splat-labs/count-heroes-only":
    'Only {Heroes} can be counted beaten or not. For the ones still standing, write "@${variable} = the remaining {${id}}".',
  "splat-labs/offer-owner":
    '"offer" is for an Adventure\'s villagers, its game script and its level scripts.',
  "splat-labs/offer-who":
    'Say who the deal is for, after "to": {Hero}, like "${example}".',
  "splat-labs/offer-for":
    'Write what the hero gets, then "for" and what they give, like "${example}".',
  "splat-labs/offer-side":
    'Write what the hero ${whose}: an item in quotes, with how many in front, or coins, like "${example}".',
  "splat-labs/offer-coins-for-coins":
    'Coins for coins isn\'t a deal. Put an item on one side, like "${example}".',
  "splat-labs/bag-count-owner":
    "Counting what's in a bag is for villagers, the game script and level scripts.",
  "splat-labs/bag-offer-villager":
    'Only a villager hears an offer. Count it in "when the {Hero} makes an offer".',
  "splat-labs/bag-whose":
    'Say whose bag to count in, like "${example}" or "${variable} is the number of "${item}" in my bag".',
  "splat-labs/bag-adventure-only": "Only an Adventure's heroes have a bag.",
  "splat-labs/bag-other-villager":
    "Count what's in the {Hero}'s bag, or in my bag. The game script and level scripts count other villagers' bags.",
  "splat-labs/bag-own-villager":
    "Only villagers have a bag of their own. Count what's in the {Hero}'s bag instead.",
  "splat-labs/bag-what": 'Say what to count in the bag, like "${example}".',
  "splat-labs/bag-villager-coins":
    "A villager's coins never run out, so there's nothing to count. Count the {Hero}'s coins instead.",
  "splat-labs/bag-hero-unit":
    "Count the {Hero}'s ${unit}, like \"${variable} is the number of the {Hero}'s ${unit}\".",
  "splat-labs/bag-platformer-unit": "A Platformer's hero has no ${unit}.",

  // Rules, repeats, ifs, triggers and tellings.
  "splat-labs/block-own-id":
    "{${id}} is a block's own, so only a block's script has it.",
  "splat-labs/trigger-from-outside-heard":
    '"trigger is from …" only works in a "when" with a name, like when "alarm".',
  "splat-labs/block-memory-whole":
    'Memory is for all the blocks that share a script. Write "my ${said}" in their own script.',
  "splat-labs/block-tell-shape":
    'A block takes a "my" setting without the "my", like "${who} hue = 25", or a block\'s step, like "${who} flash".',
  "splat-labs/starts-at-theirs":
    '"starts at" is for the game\'s @variables. {${id}} sets its own @${name} in its script.',
  "splat-labs/my-variable-theirs":
    'A "my" line gives this script a @variable of its own. {${id}} sets its own @${name} in its script.',
  "splat-labs/my-variable-top-short":
    '"my @${variable} = …" goes at the top of the script, before any "when" line.',
  "splat-labs/villager-offer-talk":
    'A villager can only offer a deal to the hero who is talking to them. Put this in "when the {Hero} talks to me".',
  "splat-labs/villager-scroll-talk":
    'A villager can only show a scroll to the hero who is talking to them. Put this in "when the {Hero} talks to me".',
  "splat-labs/villager-ask-talk":
    'A villager can only ask the hero who is talking to them. Put this in "when the {Hero} talks to me".',
  "splat-labs/say-needs-scroll":
    'The game and level scripts say things on a scroll. Open one first with "show a scroll", or use "show" for a banner.',
  "splat-labs/picture-needs-scroll":
    'A picture goes on a scroll. Open one first with "show a scroll".',
  "splat-labs/scroll-left-open":
    'The heroes can\'t move while the scroll is open. Put it away with "hide the scroll" when the story is done.',

  // The games' own checks on a script once its lines are read.
  "splat-labs/talking-call":
    '"${name}" asks the hero something, offers a deal or shows a scroll. A villager can only do that with the hero who is talking to them. Use it in "when the {Hero} talks to me".',
  "splat-labs/hatch-loop":
    'This gives a power-up every time one hatches. The new egg hatches too, so it never stops. Put it under an "if", like "if trigger power-up is shield".',
  "splat-labs/scroll-opens-below":
    "The scroll opens on line ${line}, below this, so it isn't open here yet. Move this under that line.",
  "splat-labs/scroll-put-away":
    "The scroll was put away on line ${line}, so it isn't open here. Show it again first, or move this above that line.",
  "splat-labs/hero-without-hero":
    'No hero set this rule off, so the {Hero} is the only hero, and nobody when playing online. Write "all {Heroes}" to reach every hero.',
  "splat-labs/boss-only": "Only a boss's scripts can use {boss}.",
  "splat-labs/boss-part-only":
    "Only a boss's scripts can use my {${part}}: it names one of the boss's parts.",
  "splat-labs/boss-no-part":
    'This boss has no part called "${part}". It has ${parts}.',
  "splat-labs/boss-no-parts": "This boss has no parts.",
  "splat-labs/property-builder-owner":
    '"${shown}" is for objects\' and Platformer enemies\' scripts: the settings their panel set, like "settings speed" for a press.',
  "splat-labs/property-no-place":
    "${owner} has no place of its own, so it can't use \"${shown}\". It can use the {Hero}'s, or a character's by its ID, like \"the {Guard}'s row\".",
  "splat-labs/property-hero-only":
    'Only the hero\'s health${also} can be read here, like "the {Hero} health". The hero script reads the rest, as "my ${setting}".',
  "splat-labs/property-speed-owner":
    '"my speed" is for enemies, villagers, blocks and objects that move.',
  "splat-labs/property-setting-owner": '"my ${setting}" is for ${owners}.',
  "splat-labs/property-heroes":
    '{${id}} is every hero, so it isn\'t in one place. For one hero, write "{Hero}" instead.',
  "splat-labs/property-enemies":
    "{${id}} is every enemy, so it isn't in one place. Name one enemy by its ID instead.",
  "splat-labs/hero-one-place":
    "The hero can only go to one place: pick one of them.",
} as const satisfies ScriptMessages;
