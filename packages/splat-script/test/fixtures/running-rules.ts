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
          "when @x is 1",
          '  log "check"',
          "every 1 second",
          '  log "every"',
          "  @x is 1",
          "after 1 second",
          '  log "after"',
          "  @x is 0",
        ].join("\n"),
      ),
      person("Miller", 'after 0.95 seconds\n  trigger "bell" and go'),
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
          "after 1 second",
          '  log "second"',
          "after 1 second",
          '  log "third"',
        ].join("\n"),
      ),
    ],
    seconds: 1.5,
    logs: ["1s Village: first", "1s Village: second", "1s Village: third"],
  },
  {
    name: "a wait of 0 seconds doesn't stop the rule",
    scripts: [
      person("Baker", 'when I start\n  log "a"\n  wait 0 seconds\n  log "b"'),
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
          "  @n goes up by 1",
          '  log "start @n"',
          "  wait 1.5 seconds",
          '  log "never"',
          "after 1.2 seconds",
          "  wait 1.5 seconds",
          '  log "still here"',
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
    name: "side by side, two of one trigger make two runs",
    scripts: [
      village(
        [
          'when "ring"',
          "  @here is trigger 1st value",
          '  log "ring @here"',
          "  wait 0.5 seconds",
          '  log "rung"',
        ].join("\n"),
      ),
      person(
        "Baker",
        'when I start\n  trigger "ring" with 1 and go\n  wait 0.2 seconds\n  trigger "ring" with 2 and go',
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
    name: "one at a time, a second trigger pauses the first one's rule",
    scripts: [
      person(
        "Baker",
        [
          'when "ring"',
          "  if trigger 1st value is 1",
          '    log "one"',
          "    wait 0.5 seconds",
          '    log "one done"',
          "  else",
          '    log "two"',
          "    wait 0.5 seconds",
          '    log "two done"',
          "  end",
        ].join("\n"),
      ),
      person(
        "Miller",
        'when I start\n  trigger "ring" with 1 and go\n  wait 0.2 seconds\n  trigger "ring" with 2 and go',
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
          'when "ring"',
          "  wait 1 second",
          '  log "rung"',
        ].join("\n"),
      ),
      person("Miller", 'when I start\n  trigger "ring" and go'),
    ],
    seconds: 1.5,
    logs: ["1.05s Baker: rung", "1.05s Baker: waited"],
  },
  {
    name: "a new rule drops the one a trigger had paused",
    scripts: [
      person(
        "Baker",
        [
          "when I start",
          "  wait 0.3 seconds",
          '  log "never"',
          'when "ring"',
          "  wait 1 second",
          '  log "never"',
          "after 0.6 seconds",
          '  log "mine"',
        ].join("\n"),
      ),
      person("Miller", 'when I start\n  trigger "ring" and go'),
    ],
    seconds: 1.5,
    logs: ["0.6s Baker: mine"],
  },
  {
    name: "a trigger's name: capitals and extra spaces don't matter",
    scripts: [
      person("Baker", 'when "Bread  Ready"\n  log "heard"'),
      person("Miller", 'when I start\n  trigger " bread ready " and go'),
    ],
    seconds: 0.5,
    logs: ["0.05s Baker: heard"],
  },
  {
    name: "a function is given what a trigger brought as any other value",
    scripts: [
      person(
        "Baker",
        [
          "learn to bake with @many",
          '  log "baking @many"',
          "end",
          'when "bread"',
          "  bake with trigger @count",
        ].join("\n"),
      ),
      person("Miller", 'when I start\n  trigger "bread" with @count is 4'),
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
        ].join("\n"),
      ),
      person(
        "Miller",
        'when I start\n  trigger "bell" and go\nafter 1 second\n  trigger "bell" and go',
      ),
      person("Guard", "after 1 second\n  {Baker} bake"),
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
    name: "a rule goes on with its own values after a trigger paused it",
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
          'when "bell"',
          '  bake with "cake"',
        ].join("\n"),
      ),
      person("Miller", 'after 0.5 seconds\n  trigger "bell" and go'),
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
        'when I start\n  trigger "work"\n  log "all done"\n  trigger "nobody"\n  log "went on"',
      ),
      person("Baker", 'when "work"\n  wait 0.3 seconds\n  log "quick"'),
      person("Guard", 'when "work"\n  wait 0.8 seconds\n  log "slow"'),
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
        'when I start\n  {Baker} bake with "bread"\n  log "Miller goes on"',
      ),
      person("Guard", 'after 0.5 seconds\n  {Baker} bake with "cake"'),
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
      person("Miller", 'when I start\n  trigger "work"\n  log "gave up"'),
      person("Guard", 'when I start\n  {Baker} nap\n  log "gave up too"'),
      person(
        "Baker",
        "learn to nap\n  repeat forever\n    wait 10 seconds\n  end\nend",
      ),
      person(
        "Twin",
        'when "work"\n  repeat forever\n    wait 10 seconds\n  end',
      ),
    ],
    seconds: 61,
    logs: ["60.05s Miller: gave up", "60.05s Guard: gave up too"],
  },
  {
    name: "triggers go at least 8 deep",
    scripts: [
      village(
        [
          "when the game starts",
          '  trigger "deeper" with 1 and go',
          'when "deeper"',
          "  @here is trigger 1st value",
          '  log "@here deep"',
          '  trigger "deeper" with @here + 1 and go',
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
          "      @n goes up by 1",
          "    end",
          "  end",
          '  log "counted to @n"',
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
          "      @n goes up by 1",
          "    end",
          "  end",
          '  log "counted to @n"',
          "when the game starts",
          '  log "me too"',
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
        'when I start\n  @n is "bread"\n  @n goes up by 2\n  log "@n"',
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
          '  @a is "x", "y"',
          '  @b is "z"',
          "  add @a to @b",
          '  log "@b"',
          "  @c is yes",
          '  add "w" to @c',
          '  log "@c"',
          "  @place is 1.6",
          '  set item @place of @a to "Y"',
          '  log "@a"',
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
          "  @low is 2.6",
          "  @high is 3.4",
          "  @n is a random number from @high to @low",
          '  log "@n"',
        ].join("\n"),
      ),
    ],
    seconds: 0.5,
    logs: ["0s Baker: 3"],
  },
];
