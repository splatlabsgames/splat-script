/**
 * What the specification's chapters 6 to 9 say of running a script, as
 * scripts and what they log: the rules its own examples don't show. They are
 * written for the made-up village (spec-game.ts), and whoever plays them
 * must get just these lines, at these times.
 */
export type RunningRule = {
  /** The rule, in words. */
  name: string;
  /** Whose each script is: "person" (one rule at a time) or "village". */
  scripts: readonly {
    who: string;
    owner?: "person" | "village";
    source: string;
  }[];
  /** How long it is played. */
  seconds: number;
  /** What is logged: "0.05s Baker: Hello". */
  logs: readonly string[];
};

const person = (who: string, source: string) => ({ who, source });
const village = (source: string) => ({
  who: "Village",
  owner: "village" as const,
  source,
});

/** The lines, each repeated through the times given. */
const at = (times: readonly number[], text: string) =>
  times.map((time) => `${time}s ${text}`);

export const RUNNING_RULES: readonly RunningRule[] = [
  {
    name: "a turn: settings, the start, after, every, a check, then what was heard",
    scripts: [
      person(
        "Baker",
        [
          'when "bell"',
          '  log "heard"',
          "end",
          "when @x == 1",
          '  log "check"',
          "end",
          "every 1 second",
          '  log "every"',
          "  @x = 1",
          "end",
          "after 1 second",
          '  log "after"',
          "  @x = 0",
          "end",
        ].join("\n"),
      ),
      person("Miller", 'after 0.95 seconds\n  broadcast "bell" and go\nend'),
    ],
    seconds: 1.5,
    logs: at([1], "Baker: after")
      .concat(at([1], "Baker: every"))
      .concat(at([1], "Baker: check"))
      .concat(at([1], "Baker: heard")),
  },
  {
    name: "rules with the same event start in the order they are written",
    scripts: [
      village(
        [
          "after 1 second",
          '  log "first"',
          "end",
          "after 1 second",
          '  log "second"',
          "end",
          "after 1 second",
          '  log "third"',
          "end",
        ].join("\n"),
      ),
    ],
    seconds: 1.5,
    logs: ["1s Village: first", "1s Village: second", "1s Village: third"],
  },
  {
    name: "a wait of 0 seconds doesn't stop the rule",
    scripts: [
      person(
        "Baker",
        'when I start\n  log "a"\n  wait 0 seconds\n  log "b"\nend',
      ),
    ],
    seconds: 1,
    logs: ["0s Baker: a", "0s Baker: b"],
  },
  {
    name: "side by side, a rule that starts again stops only its earlier self",
    scripts: [
      village(
        [
          "every 1 second",
          "  @n = @n + (1)",
          '  log "start @n"',
          "  wait 1.5 seconds",
          '  log "never"',
          "end",
          "after 1.2 seconds",
          "  wait 1.5 seconds",
          '  log "still here"',
          "end",
        ].join("\n"),
      ),
    ],
    seconds: 3.5,
    logs: [
      "1s Village: start 1",
      "2s Village: start 2",
      "2.7s Village: still here",
      "3s Village: start 3",
    ],
  },
  {
    name: "side by side, two of one message make two runs",
    scripts: [
      village(
        [
          'when "ring"',
          "  @here = message 1st value",
          '  log "ring @here"',
          "  wait 0.5 seconds",
          '  log "rung"',
          "end",
        ].join("\n"),
      ),
      person(
        "Baker",
        'when I start\n  broadcast "ring" with 1 and go\n  wait 0.2 seconds\n  broadcast "ring" with 2 and go\nend',
      ),
    ],
    seconds: 1.5,
    logs: [
      "0.05s Village: ring 1",
      "0.3s Village: ring 2",
      "0.55s Village: rung",
      "0.8s Village: rung",
    ],
  },
  {
    name: "one at a time, a second message pauses the first one's rule",
    scripts: [
      person(
        "Baker",
        [
          'when "ring"',
          "  if message 1st value == 1",
          '    log "one"',
          "    wait 0.5 seconds",
          '    log "one done"',
          "  else",
          '    log "two"',
          "    wait 0.5 seconds",
          '    log "two done"',
          "  end",
          "end",
        ].join("\n"),
      ),
      person(
        "Miller",
        'when I start\n  broadcast "ring" with 1 and go\n  wait 0.2 seconds\n  broadcast "ring" with 2 and go\nend',
      ),
    ],
    seconds: 1.5,
    logs: [
      "0.05s Baker: one",
      "0.3s Baker: two",
      "0.8s Baker: two done",
      "0.8s Baker: one done",
    ],
  },
  {
    name: "a wait that ended while its rule was paused is over",
    scripts: [
      person(
        "Baker",
        [
          "when I start",
          "  wait 0.3 seconds",
          '  log "waited"',
          "end",
          'when "ring"',
          "  wait 1 second",
          '  log "rung"',
          "end",
        ].join("\n"),
      ),
      person("Miller", 'when I start\n  broadcast "ring" and go\nend'),
    ],
    seconds: 1.5,
    logs: ["1.05s Baker: rung", "1.05s Baker: waited"],
  },
  {
    name: "a new rule drops the one a message had paused",
    scripts: [
      person(
        "Baker",
        [
          "when I start",
          "  wait 0.3 seconds",
          '  log "never"',
          "end",
          'when "ring"',
          "  wait 1 second",
          '  log "never"',
          "end",
          "after 0.6 seconds",
          '  log "mine"',
          "end",
        ].join("\n"),
      ),
      person("Miller", 'when I start\n  broadcast "ring" and go\nend'),
    ],
    seconds: 1.5,
    logs: ["0.6s Baker: mine"],
  },
  {
    name: "a message's name: capitals and extra spaces don't matter",
    scripts: [
      person("Baker", 'when "Bread  Ready"\n  log "heard"\nend'),
      person("Miller", 'when I start\n  broadcast " bread ready " and go\nend'),
    ],
    seconds: 0.5,
    logs: ["0.05s Baker: heard"],
  },
  {
    name: "a function is given what a message brought as any other value",
    scripts: [
      person(
        "Baker",
        [
          "learn to bake with @many",
          '  log "baking @many"',
          "end",
          'when "bread"',
          "  bake with message @count",
          "end",
        ].join("\n"),
      ),
      person(
        "Miller",
        'when I start\n  broadcast "bread" with @count = 4\nend',
      ),
    ],
    seconds: 0.5,
    logs: ["0.05s Baker: baking 4"],
  },
  {
    name: "what a script is told starts before what it heard",
    scripts: [
      person(
        "Baker",
        [
          "learn to bake",
          '  log "baking"',
          "  wait 0.5 seconds",
          '  log "baked"',
          "end",
          'when "bell"',
          '  log "ding"',
          "end",
        ].join("\n"),
      ),
      person(
        "Miller",
        'when I start\n  broadcast "bell" and go\nend\nafter 1 second\n  broadcast "bell" and go\nend',
      ),
      person("Guard", "after 1 second\n  {Baker} bake\nend"),
    ],
    seconds: 2,
    logs: [
      "0.05s Baker: ding",
      "1.05s Baker: baking",
      "1.05s Baker: ding",
      "1.55s Baker: baked",
    ],
  },
  {
    name: "a rule goes on with its own values after a message paused it",
    scripts: [
      person(
        "Baker",
        [
          "learn to bake with @what",
          "  repeat for @n from 1 to 2",
          "    wait 0.4 seconds",
          '    log "@what @n"',
          "  end",
          "end",
          "when I start",
          '  bake with "bread"',
          "end",
          'when "bell"',
          '  bake with "cake"',
          "end",
        ].join("\n"),
      ),
      person("Miller", 'after 0.5 seconds\n  broadcast "bell" and go\nend'),
    ],
    seconds: 3,
    logs: [
      "0.4s Baker: bread 1",
      "0.95s Baker: cake 1",
      "1.35s Baker: cake 2",
      "1.35s Baker: bread 2",
    ],
  },
  {
    name: "a sender waits for the slowest of those who heard",
    scripts: [
      person(
        "Miller",
        'when I start\n  broadcast "work"\n  log "all done"\n  broadcast "nobody"\n  log "went on"\nend',
      ),
      person("Baker", 'when "work"\n  wait 0.3 seconds\n  log "quick"\nend'),
      person("Guard", 'when "work"\n  wait 0.8 seconds\n  log "slow"\nend'),
    ],
    seconds: 1.5,
    logs: [
      "0.35s Baker: quick",
      "0.85s Guard: slow",
      "0.9s Miller: all done",
      "0.95s Miller: went on",
    ],
  },
  {
    name: "a second telling takes the place of the first",
    scripts: [
      person(
        "Baker",
        [
          "learn to bake with @what",
          '  log "baking @what"',
          "  wait 1 second",
          '  log "baked @what"',
          "end",
        ].join("\n"),
      ),
      person(
        "Miller",
        'when I start\n  {Baker} bake with "bread"\n  log "Miller goes on"\nend',
      ),
      person("Guard", 'after 0.5 seconds\n  {Baker} bake with "cake"\nend'),
    ],
    seconds: 2,
    logs: [
      "0.05s Baker: baking bread",
      "0.55s Baker: baking cake",
      "0.55s Miller: Miller goes on",
      "1.55s Baker: baked cake",
    ],
  },
  {
    name: "a sender and a teller give up after 60 seconds",
    scripts: [
      person(
        "Miller",
        'when I start\n  broadcast "work"\n  log "gave up"\nend',
      ),
      person("Guard", 'when I start\n  {Baker} nap\n  log "gave up too"\nend'),
      person(
        "Baker",
        "learn to nap\n  repeat forever\n    wait 10 seconds\n  end\nend",
      ),
      person(
        "Twin",
        'when "work"\n  repeat forever\n    wait 10 seconds\n  end\nend',
      ),
    ],
    seconds: 61,
    logs: ["60.05s Miller: gave up", "60.05s Guard: gave up too"],
  },
  {
    name: "messages go at least 8 deep",
    scripts: [
      village(
        [
          "when the game starts",
          '  broadcast "deeper" with 1 and go',
          "end",
          'when "deeper"',
          "  @here = message 1st value",
          '  log "@here deep"',
          '  broadcast "deeper" with @here + 1 and go',
          "end",
        ].join("\n"),
      ),
    ],
    seconds: 1,
    logs: [1, 2, 3, 4, 5, 6, 7, 8].map(
      (deep) => `${(deep * 5) / 100}s Village: ${deep} deep`,
    ),
  },
  {
    name: "past the most steps for one tick, the rest are done in the next",
    scripts: [
      person(
        "Baker",
        [
          "when I start",
          "  repeat 20 times",
          "    repeat 20 times",
          "      @n = @n + (1)",
          "    end",
          "  end",
          '  log "counted to @n"',
          "end",
        ].join("\n"),
      ),
    ],
    seconds: 1,
    logs: ["0.05s Baker: counted to 400"],
  },
  {
    name: "side by side, a busy rule leaves the others their turn, and still ends",
    scripts: [
      village(
        [
          "when the game starts",
          "  repeat 20 times",
          "    repeat 20 times",
          "      @n = @n + (1)",
          "    end",
          "  end",
          '  log "counted to @n"',
          "end",
          "when the game starts",
          '  log "me too"',
          "end",
        ].join("\n"),
      ),
    ],
    seconds: 1,
    logs: ["0s Village: me too", "0.05s Village: counted to 400"],
  },
  {
    name: "goes up by: words count as 0",
    scripts: [
      person(
        "Baker",
        'when I start\n  @n = "bread"\n  @n = @n + (2)\n  log "@n"\nend',
      ),
    ],
    seconds: 0.5,
    logs: ["0s Baker: 2"],
  },
  {
    name: "a list: one added to another adds its values, and yes makes a new one",
    scripts: [
      person(
        "Baker",
        [
          "when I start",
          '  @a = "x", "y"',
          '  @b = "z"',
          "  add @a to @b",
          '  log "@b"',
          "  @c = yes",
          '  add "w" to @c',
          '  log "@c"',
          "  @place = 1.6",
          '  set item @place of @a to "Y"',
          '  log "@a"',
          "end",
        ].join("\n"),
      ),
    ],
    seconds: 0.5,
    logs: ["0s Baker: z, x and y", "0s Baker: w", "0s Baker: x and Y"],
  },
  {
    name: "a random number's ends are rounded, and go either way round",
    scripts: [
      person(
        "Baker",
        [
          "when I start",
          "  @low = 2.6",
          "  @high = 3.4",
          "  @n = a random number from @high to @low",
          '  log "@n"',
          "end",
        ].join("\n"),
      ),
    ],
    seconds: 0.5,
    logs: ["0s Baker: 3"],
  },
];
