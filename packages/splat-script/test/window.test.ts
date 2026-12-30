import assert from "node:assert/strict";
import test from "node:test";

import {
  createSplatScript,
  SCRIPT_FEATURES,
  SCRIPT_WINDOW_EVENTS,
  scriptWindowColor,
  scriptWindowOpening,
  scriptWindowTitle,
  vocabularyProblems,
  type ScriptWindowSettings,
} from "../src/index";
import { createScriptPlayer } from "../src/player/index";
import { ROBOT_VOCABULARY } from "./fixtures/robot-vocabulary";
import { SPEC_GAME, SPEC_OWNERS, type SpecOwner } from "./fixtures/spec-game";

// The window's words (spec/13-windows.md): a feature, in a game that says
// whose script the window's is.

const windowed = createSplatScript(SPEC_GAME, { features: ["window"] });
const plain = createSplatScript(SPEC_GAME);

const notes = (source: string, owner: SpecOwner, splat = windowed) =>
  splat
    .parse(source, { owner: SPEC_OWNERS[owner] })
    .problems.map(
      ({ code, severity, line, stops }) =>
        `${severity} ${code} on ${line}${stops ? "!" : ""}`,
    );
const rule = (...steps: string[]) =>
  `when I start\n${steps.map((step) => `  ${step}`).join("\n")}\nend`;

test("only the window's script has the window's own words", () => {
  const said = (owner: SpecOwner) =>
    windowed.wordsFor(SPEC_OWNERS[owner]).map((word) => word.example);
  for (const line of [
    "when I open",
    "when I resize",
    "my columns = 16",
    "show",
  ])
    assert.ok(said("window").includes(line), line);
  assert.ok(!said("window").includes('{Window} title = "Adventure Game"'));
  assert.ok(said("person").includes('{Window} title = "Adventure Game"'));
  assert.ok(!said("person").includes("when I open"));
  assert.deepEqual(notes('when I open\n  log "hi"\nend', "person"), [
    "error word.wrong-owner on 1",
  ]);
  assert.deepEqual(notes('when I start\n  my title = "x"\nend', "person"), [
    "error word.wrong-owner on 2",
  ]);
});

test("with the feature off the words aren't there, and naming the window stops the game", () => {
  assert.ok(!plain.words.some((word) => word.id === SCRIPT_WINDOW_EVENTS.open));
  assert.equal(plain.vocabulary, SPEC_GAME);
  const source = rule('{Window} title = "Hi"', "wave");
  assert.deepEqual(notes(source, "person", plain), ["error feature.off on 2!"]);
  assert.deepEqual(
    plain.stops(source).map(({ code, line }) => `${code} on ${line}`),
    ["feature.off on 2"],
  );
  assert.deepEqual(windowed.stops(source), []);
  // A game's own {Window} is no feature.
  const own = createSplatScript({
    name: "own",
    entities: [{ id: "Window" }],
  });
  assert.deepEqual(own.stops(source), []);
});

test("the feature adds nothing to a game that has no window", () => {
  const off = createSplatScript(ROBOT_VOCABULARY);
  const on = createSplatScript(ROBOT_VOCABULARY, { features: SCRIPT_FEATURES });
  assert.equal(on.vocabulary, ROBOT_VOCABULARY);
  const ids = (words: readonly { id: string }[]) =>
    words.map(({ id }) => id).filter((id) => id.startsWith("window_"));
  assert.deepEqual(ids(on.words), ids(off.words));
  // Nor does its player need a window.
  createScriptPlayer(
    createSplatScript(ROBOT_VOCABULARY, { features: ["window"] }),
  );
});

test("a game says whose the window is with owners it has", () => {
  assert.deepEqual(
    vocabularyProblems({ ...SPEC_GAME, window: { owner: { who: ["roof"] } } }),
    ['The window names the who "roof", which isn\'t one.'],
  );
  assert.deepEqual(
    vocabularyProblems({ ...SPEC_GAME, window: { owner: {} } }),
    ["The window needs an owner: the one script that is the window's."],
  );
  // What a game has already can't be the window's too.
  assert.throws(
    () =>
      createSplatScript(
        {
          ...SPEC_GAME,
          entities: [...SPEC_GAME.entities, { id: "Window" }],
        },
        { features: ["window"] },
      ),
    /The entity "window" is there twice/,
  );
});

test("what a setting is given is checked as it is read", () => {
  const set = (line: string) => notes(rule(line), "person");
  assert.deepEqual(set('{Window} background = "Light Blue"'), []);
  assert.deepEqual(set('{Window} background = "#f80"'), []);
  assert.deepEqual(set('{Window} background = "#FF8800CC"'), []);
  assert.deepEqual(set('{Window} background = "#ff88"'), []);
  assert.deepEqual(set('{Window} background = "#ff880"'), [
    "error window.no-color on 2",
  ]);
  assert.deepEqual(set('{Window} background = "blurple"'), [
    "error window.no-color on 2",
  ]);
  assert.deepEqual(set('{Window} state = "Maximized"'), []);
  assert.deepEqual(set('{Window} state = "big"'), [
    "error window.no-state on 2",
  ]);
  assert.deepEqual(set('{Window} icon = "icons/Game.PNG"'), []);
  assert.deepEqual(set('{Window} icon = "game.jpg"'), [
    "error window.icon-png on 2",
  ]);
  assert.deepEqual(set("{Window} width = 99999"), [
    "warning amount.a-lot on 2",
  ]);
  assert.deepEqual(set("{Window} x = -200"), []);
  assert.deepEqual(set("{Window} width = 640.5"), [
    "warning amount.not-whole on 2",
  ]);
  // With something to fill in, it is known when it runs.
  assert.deepEqual(
    notes(rule('@color = "red"', '{Window} background = "(@color)"'), "person"),
    [],
  );
});

test("the layout is written out at the top of the window's script", () => {
  assert.deepEqual(
    notes(
      'my columns = 20\nmy rows = 10\nmy tile size = 16\nmy perspective = "Side"',
      "window",
    ),
    [],
  );
  assert.deepEqual(notes("my columns = 500", "window"), [
    "warning amount.a-lot on 1",
  ]);
  assert.deepEqual(notes('my perspective = "above"', "window"), [
    "error window.no-perspective on 1",
  ]);
  assert.deepEqual(notes("when I open\n  my tile size = 8\nend", "window"), [
    "error window.at-top on 2",
  ]);
  assert.deepEqual(notes("learn to grow\n  my columns = 8\nend", "window"), [
    "error window.at-top on 2",
  ]);
});

test("the top of the window's script says how it opens", () => {
  const opening = (source: string) =>
    scriptWindowOpening(windowed.parse(source, { owner: SPEC_OWNERS.window }));
  assert.deepEqual(
    opening(
      [
        "my columns = 20",
        "my tile size = 16",
        'my perspective = "side"',
        'my title = "  The   Village "',
        'my icon = "icons/game.png"',
        'my background = "Light Blue"',
        "my width = 800",
        "my y = -20",
        'my state = "maximized"',
        "when I open",
        "  my height = 300",
        "end",
      ].join("\n"),
    ),
    {
      columns: 20,
      tileSize: 16,
      perspective: "side",
      title: "The Village",
      icon: "icons/game.png",
      background: "lightblue",
      width: 800,
      y: -20,
      state: "maximized",
    },
  );
  // What can't be read before the game starts is left out.
  assert.deepEqual(
    opening('my title = "Level (@level)"\nmy background = "blurple"'),
    {},
  );
});

test("colors and titles are kept as a window takes them", () => {
  assert.equal(scriptWindowColor(" Dark-Olive Green "), "darkolivegreen");
  assert.equal(scriptWindowColor("#ABC"), "#abc");
  assert.equal(scriptWindowColor("greenish"), undefined);
  assert.equal(scriptWindowTitle(" a\n b\t c "), "a b c");
  assert.equal(Array.from(scriptWindowTitle("é".repeat(80))).length, 60);
});

/** Plays a window's script and a person's, with a window that is only data. */
function play(
  window: string,
  person: string,
  happens: Readonly<Record<number, keyof typeof SCRIPT_WINDOW_EVENTS>> = {},
) {
  const now: Partial<ScriptWindowSettings> & { columns: number } = {
    columns: 16,
    width: 512,
  };
  const sets: string[] = [];
  const lines: string[] = [];
  const player = createScriptPlayer(windowed, {
    starts(turn) {
      if (turn.fresh) turn.fire("when_start");
    },
    events(turn) {
      const happened = happens[turn.tick];
      if (turn.world.id === "Window" && happened)
        turn.fire(SCRIPT_WINDOW_EVENTS[happened]);
    },
    window: {
      is: (id) => id === "Window",
      read: (_turn, what) => (what === "rows" ? undefined : now[what]),
      set(_turn, setting, value) {
        sets.push(`${setting}=${JSON.stringify(value)}`);
        Object.assign(now, { [setting]: value });
      },
    },
  });
  player.log.listen(({ who, text }) =>
    lines.push(`${who.replace(/[{}]/g, "")}: ${text}`),
  );
  const stage = player.stage(
    [
      { id: "Window", owner: SPEC_OWNERS.window, source: window },
      { id: "Baker", owner: SPEC_OWNERS.person, source: person },
    ],
    { random: () => 0.5 },
  );
  for (let tick = 0; tick < 60; tick += 1) stage.step();
  return { sets, lines };
}

test("a player without the game's window is refused, and one given the window's steps too", () => {
  assert.throws(
    () => createScriptPlayer(windowed),
    /window: the "window" feature is on and the game has a window/,
  );
  const window = { is: () => false, read: () => undefined, set() {} };
  assert.throws(
    () =>
      createScriptPlayer(windowed, { window, steps: { window_title() {} } }),
    /steps: the language does "window_title" itself/,
  );
  assert.deepEqual(
    createScriptPlayer(windowed, { window })
      .missing()
      .steps.filter((id) => id.startsWith("window_")),
    [],
  );
});

test("a setting reaches the game checked, and one that can't be is left", () => {
  const { sets, lines } = play(
    'my title = "Village"\nmy width = 800',
    rule(
      '@color = "Light Blue"',
      '@bad = "blurple"',
      '{Window} background = "(@color)"',
      '{Window} background = "(@bad)"',
      '{Window} state = "(@bad)"',
      '{Window} icon = "(@bad)"',
      "@wide = 20",
      "{Window} width = @wide",
      "{Window} x = -50",
      '{Window} title = "  Bakery   (@wide)  "',
    ),
  );
  assert.deepEqual(sets, [
    'title="Village"',
    "width=800",
    'background="lightblue"',
    "width=100",
    "x=-50",
    'title="Bakery 20"',
  ]);
  assert.deepEqual(
    lines.filter((line) => /stays as it is/.test(line)),
    [
      `Baker: "blurple" isn't a color, so the background stays as it is`,
      `Baker: "blurple" isn't something a window can be, so it stays as it is`,
      `Baker: "blurple" isn't a PNG picture, so the icon stays as it is`,
    ],
  );
});

test("what the window is can be read by its script and by others, and only of the window", () => {
  const { lines } = play(
    "when I open\n  log my width\n  log my rows\nend",
    rule(
      "log {Window}'s width",
      "log {Window}'s columns",
      "log my width",
      "{Window} width = 640",
      "log {Window}'s width",
    ),
    { 1: "open" },
  );
  assert.deepEqual(lines, [
    "Baker: {Window}'s width is 512",
    "Baker: {Window}'s columns is 16",
    "Baker: my width is nothing",
    "Baker: {Window}'s width is 640",
    "Window: my width is 640",
    "Window: my rows is nothing",
  ]);
});

test("the window's rules start when the game says so, and run side by side", () => {
  const { lines } = play(
    [
      'when I open\n  log "open"\n  wait 2 seconds\n  log "still open"\nend',
      'when I resize\n  log "resize"\nend',
      'when I resize\n  log "resize again"\nend',
      'when I minimize\n  log "minimize"\nend',
      'when I am maximized\n  log "maximize"\nend',
      'when I close\n  log "close"\nend',
    ].join("\n\n"),
    rule("wave"),
    { 1: "open", 5: "resize", 6: "minimize", 7: "maximize", 8: "close" },
  );
  assert.deepEqual(lines, [
    "Window: open",
    "Window: resize",
    "Window: resize again",
    "Window: minimize",
    "Window: maximize",
    "Window: close",
    "Window: still open",
  ]);
  // Two rules for one event are no slip in the window's script.
  assert.deepEqual(
    notes(
      'when I resize\n  log "a"\nend\n\nwhen I resize\n  log "b"\nend',
      "window",
    ),
    [],
  );
});
