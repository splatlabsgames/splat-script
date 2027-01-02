// Written by `pnpm grammar` from src/rules.ts and the vocabulary.
import type { HighlightRules } from "./rules";

export const SPLAT_LABS_RULES: HighlightRules = {
  lines: [
    {
      starts: [["when(?=[ \\t]+(?:shared[ \\t]+)?@)", "event"]],
      rest: "event",
      inside: ["values", "checks", "properties"],
    },
    {
      starts: [["(?:whenever|before|after|every|when)(?![\\w'-])", "event"]],
      inside: ["values"],
      rest: "event",
    },
    {
      starts: [["(?:repeat[ \\t]+for)(?![\\w'-])", "loop"]],
      inside: ["values", "counting"],
    },
    {
      starts: [
        ["(?:repeat[ \\t]+until|repeat[ \\t]+while|repeat)(?![\\w'-])", "loop"],
      ],
      inside: ["values", "checks", "properties"],
    },
    {
      starts: [["stop[ \\t]+[a-z]+ing\\b", "loop"]],
      inside: ["values"],
    },
    {
      starts: [["(?:give[ \\t]+back)(?![\\w'-])", "learn"]],
      inside: ["values", "checks", "properties"],
    },
    {
      starts: [
        [
          "(?:secret[ \\t]+learn[ \\t]+to|secret[ \\t]+learn|learn[ \\t]+to|learn)(?![\\w'-])",
          "learn",
        ],
      ],
      inside: ["values"],
      rest: "function",
    },
    {
      starts: [["(?:else[ \\t]+if|if)(?![\\w'-])", "block"]],
      inside: ["values", "checks", "properties"],
      rest: "block",
    },
    {
      starts: [["(?:else)(?![\\w'-])", "block"]],
      inside: ["values"],
    },
    {
      starts: [["end\\b", "block"]],
      inside: ["values"],
    },
    {
      starts: [["(?:debug|dump|log)(?![\\w'-])", "log"]],
      inside: ["values", "checks", "properties"],
    },
    {
      starts: [['import(?=[ \\t]+")', "learn"]],
      inside: ["values"],
    },
    {
      starts: [["local(?=[ \\t]+(?:shared[ \\t]+)?@)", "learn"]],
      inside: ["values", "setting", "options", "properties"],
    },
    {
      starts: [['exit(?=[ \\t]*(?:["@#]|-?\\d|$))', "step"]],
      inside: ["values"],
    },
    {
      starts: [["write[ \\t]+the[ \\t]+json[ \\t]+of(?![\\w'-])", "step"]],
      rest: "step",
      inside: ["values", "options"],
    },
    {
      starts: [["do(?=[ \\t]+@)", "step"]],
      inside: ["values", "options"],
    },
    {
      starts: [
        ["(?:do|parent)(?![\\w'-])", "step"],
        ["[ \\t]+"],
        ["(?:whenever|before|after|every|when)(?![\\w'-])", "event"],
      ],
      rest: "event",
      inside: ["values", "options"],
    },
    {
      starts: [["parent(?![\\w'-])", "step"]],
      rest: "function",
      inside: ["values", "options"],
    },
    {
      starts: [
        [
          "(?:broadcast|countdown|restore|accept|attack|finish|follow|parent|refuse|switch|unlock|bring|close|dodge|flash|float|offer|press|shout|stand|start|touch|back|face|fire|give|hide|jump|lock|look|move|open|play|rise|send|show|shut|sink|stop|take|test|turn|wait|walk|all|cut|fly|get|hop|lie|put|say|use|go)(?![\\w'-])",
          "step",
        ],
      ],
      rest: "step",
      inside: ["values", "options"],
    },
    {
      starts: [
        ["(?:\\b(?:the|my)[ \\t]+)?\\{[^{}\\n]+\\}", "id"],
        ["[ \\t]+"],
        [
          "(?:broadcast|countdown|restore|accept|attack|finish|follow|parent|refuse|switch|unlock|bring|close|dodge|flash|float|offer|press|shout|stand|start|touch|back|face|fire|give|hide|jump|lock|look|move|open|play|rise|send|show|shut|sink|stop|take|test|turn|wait|walk|all|cut|fly|get|hop|lie|put|say|use|go)(?![\\w'-])",
          "step",
        ],
      ],
      rest: "step",
      inside: ["values", "options"],
    },
    {
      starts: [["(?:remove|add|set)(?![\\w'-])", "remember"]],
      rest: "remember",
      inside: ["values", "options"],
    },
    {
      starts: [
        ["(?:\\b(?:the|my)[ \\t]+)?\\{[^{}\\n]+\\}", "id"],
        ["[ \\t]+"],
        ["(?:remove|add|set)(?![\\w'-])", "remember"],
      ],
      rest: "remember",
      inside: ["values", "options"],
    },
    {
      starts: [["(?:lower|raise)(?![\\w'-])", "look"]],
      rest: "look",
      inside: ["values", "options"],
    },
    {
      starts: [
        ["(?:\\b(?:the|my)[ \\t]+)?\\{[^{}\\n]+\\}", "id"],
        ["[ \\t]+"],
        ["(?:lower|raise)(?![\\w'-])", "look"],
      ],
      rest: "look",
      inside: ["values", "options"],
    },
    {
      starts: [
        [
          "(?:charge|patrol|wander|chase|fight|guard|watch|keep|stay|run)(?![\\w'-])",
          "mode",
        ],
      ],
      rest: "mode",
      inside: ["values", "options"],
    },
    {
      starts: [
        ["(?:\\b(?:the|my)[ \\t]+)?\\{[^{}\\n]+\\}", "id"],
        ["[ \\t]+"],
        [
          "(?:charge|patrol|wander|chase|fight|guard|watch|keep|stay|run)(?![\\w'-])",
          "mode",
        ],
      ],
      rest: "mode",
      inside: ["values", "options"],
    },
    {
      starts: [
        ["i", "who"],
        ["[ \\t]+"],
        ["(?:start|stop|am)(?![\\w'-])", "look"],
      ],
      rest: "look",
      inside: ["values", "options"],
    },
    {
      starts: [
        ["i", "who"],
        ["[ \\t]+"],
        [
          "(?:unfreeze|burrow|emerge|freeze|stand|gain|lose|move|wait|get)(?![\\w'-])",
          "step",
        ],
      ],
      rest: "step",
      inside: ["values", "options"],
    },
    {
      starts: [
        ["(?!(?:my|i|the|level|shared|secret)\\b)[a-z][\\w'-]*", "function"],
      ],
      rest: "function",
      inside: ["values", "options"],
    },
  ],
  otherLines: ["values", "setting", "options", "properties"],
  groups: {
    values: [
      [["#.*", "comment"]],
      {
        begin: '"""',
        end: '"""(?!")',
        role: "text",
        inside: ["quotes"],
      },
      {
        begin: '"',
        end: '"|$',
        role: "text",
        inside: ["quotes"],
      },
      {
        begin: "\\{\\{",
        end: "\\}\\}",
        inside: ["names", "values"],
      },
      {
        begin: "\\[",
        end: "\\]",
        inside: ["values"],
      },
      [["(?:\\b(?:the|my)[ \\t]+)?\\{[^{}\\n]+\\}(?:'s)?", "id"]],
      [
        ["(?<![!<>=])=(?![!<>=])", "set"],
        ["[ \\t]*"],
        ["spy[ \\t]+on(?![\\w'-])", "function"],
        ["[ \\t]+"],
        ["(?:whenever|before|after|every|when)(?![\\w'-])", "event"],
      ],
      [
        ["(?<![!<>=])=(?![!<>=])", "set"],
        ["[ \\t]*"],
        ["spy[ \\t]+on(?![\\w'-])", "function"],
        ["[ \\t]+"],
        ["[a-z][\\w'-]*(?:[ \\t]+[a-z][\\w'-]*)*", "function"],
      ],
      [["(?<![!<>=])(?:==|!=|<=|>=|<|>)(?![!<>=])", "comparison"]],
      [["(?<![!<>=])=(?![!<>=])", "set"]],
      [
        ["\\bshared", "remember"],
        ["[ \\t]+"],
        ["@[a-z0-9_]+(?:\\.@?[a-z0-9_]+(?:\\.@?[a-z0-9_]+)*)?", "variable"],
      ],
      [["@[a-z0-9_]+(?:\\.@?[a-z0-9_]+(?:\\.@?[a-z0-9_]+)*)?", "variable"]],
      [['(?<=[")])\\.@?[a-z0-9_]+(?:\\.@?[a-z0-9_]+)*', "variable"]],
      [
        [
          "(?<![\\w@])-?\\d+(?:\\.\\d+)?(?:[ \\t]+to[ \\t]+\\d+(?:\\.\\d+)?)?(?:%|(?:st|nd|rd|th)\\b|[ \\t]+(?:degrees|minutes|percent|seconds|blocks|degree|minute|second|block|coins|tiles|times|turns|coin|high|secs|tile|time|turn|sec|s)(?![\\w'-])(?:[ \\t]+a[ \\t]+second\\b)?)?",
          "number",
        ],
      ],
      [
        [
          "\\b(?:(?:half|a[ \\t]+quarter[ \\t]+of|three[ \\t]+quarters[ \\t]+of)[ \\t]+)?a[ \\t]+(?:second|minute)\\b",
          "number",
        ],
      ],
      [
        [
          "(?<![\\w'-])(?:the[ \\t]+number[ \\t]+of[ \\t]+letters[ \\t]+in|a[ \\t]+random[ \\t]+number[ \\t]+from|the[ \\t]+day[ \\t]+of[ \\t]+the[ \\t]+week|the[ \\t]+remainder[ \\t]+of|a[ \\t]+random[ \\t]+one[ \\t]+of|format[ \\t]+duration|the[ \\t]+smaller[ \\t]+of|the[ \\t]+bigger[ \\t]+of|the[ \\t]+number[ \\t]+of|the[ \\t]+remaining|the[ \\t]+timestamp|the[ \\t]+values[ \\t]+in|the[ \\t]+lines[ \\t]+of|the[ \\t]+names[ \\t]+in|the[ \\t]+words[ \\t]+in|time[ \\t]+between|format[ \\t]+date|starts[ \\t]+with|the[ \\t]+json[ \\t]+of|the[ \\t]+text[ \\t]+of|date[ \\t]+parts|the[ \\t]+minute|ends[ \\t]+with|make[ \\t]+date|pad[ \\t]+right|read[ \\t]+date|the[ \\t]+month|add[ \\t]+time|contains|pad[ \\t]+left|the[ \\t]+date|the[ \\t]+hour|the[ \\t]+year|replace|the[ \\t]+day|whether|copies|format|letter|slice|split|find|item|join|trim)(?![\\w'-])",
          "function",
        ],
      ],
      [
        [
          "\\bthen[ \\t]+(?:rounded[ \\t]+down|capitalize|lower[ \\t]+case|rounded[ \\t]+up|upper[ \\t]+case|reverse|rounded)(?![\\w'-])",
          "option",
        ],
      ],
      [
        ["\\bmessage", "who"],
        ["[ \\t]+"],
        ["\\d+(?:st|nd|rd|th)[ \\t]+value\\b", "number"],
      ],
      [["\\bmessage(?=[ \\t]+@)", "who"]],
      [
        ["\\bsender", "who"],
        ["[ \\t]+"],
        ["(?:name|id)(?![\\w'-])", "property"],
      ],
      [["(?<![\\w'-])(?:nothing|yes|no)(?![\\w'-])", "number"]],
      [["(?<![\\w'-])(?:me|my|i)(?![\\w'-])", "who"]],
    ],
    options: [
      [
        [
          "(?<![\\w'-])(?:quickly|and[ \\t]+go|slowly|very)(?![\\w'-])",
          "adverb",
        ],
      ],
      [["(?<![\\w'-])(?:from|over|with|for|to)(?![\\w'-])", "option"]],
      [["(?<=,[ \\t])(?:up|down)\\b", "option"]],
    ],
    checks: [
      [["(?<![\\w'-])(?:are|not|is)(?![\\w'-])", "compare"]],
      [["(?<![\\w'-])(?:and|or)(?![\\w'-])", "join"]],
    ],
    counting: [[["(?<![\\w'-])(?:from|for|by|in|to)(?![\\w'-])", "loop"]]],
    setting: [
      [
        [
          "(?:(?<=\\bmy[ \\t])|(?<=\\blevel[ \\t])|(?<=\\}[ \\t]))(?:sinks[ \\t]+when[ \\t]+stood[ \\t]+on|boss[ \\t]+music|win[ \\t]+music|leads[ \\t]+to|message|attack|health|lives|key)(?![\\w'-])(?=[ \\t]*=(?!=))",
          "step",
        ],
      ],
      [
        [
          "(?:(?<=\\bmy[ \\t])|(?<=\\blevel[ \\t])|(?<=\\}[ \\t]))(?:rest[ \\t]+between[ \\t]+presses|autoscroll[ \\t]+speed|walk[ \\t]+down[ \\t]+stairs|notice[ \\t]+distance|defeat[ \\t]+effect|walk[ \\t]+distance|launch[ \\t]+speed|notice[ \\t]+right|pass[ \\t]+through|swivel[ \\t]+angle|attack[ \\t]+time|body[ \\t]+motion|notice[ \\t]+left|passthrough|autoscroll|shot[ \\t]+speed|walk[ \\t]+right|direction|pass[ \\t]+thru|shot[ \\t]+size|shot[ \\t]+spin|thickness|walk[ \\t]+left|darkness|passthru|traction|gravity|opacity|weather|column|effect|length|memory|weapon|weight|angle|color|music|speed|grip|look|name|pose|rest|size|hue|row)(?![\\w'-])(?=[ \\t]*=(?!=))",
          "property",
        ],
      ],
      [
        [
          "(?:(?<=\\bmy[ \\t])|(?<=\\blevel[ \\t])|(?<=\\}[ \\t]))(?:starting[ \\t]+lives)(?![\\w'-])(?=[ \\t]*=(?!=))",
          "look",
        ],
      ],
      [
        ["(?<![!<>=])=(?![!<>=])", "set"],
        ["[ \\t]+"],
        [
          "(?:ball-and-chain|run[ \\t]+and[ \\t]+leap|lobbed[ \\t]+shot|spluttering|extra[ \\t]+fast|fireballs|lightning|slimeball|crossbow|electric|fireball|slippery|sparkles|bobbing|bubbles|pecking|ray[ \\t]+gun|charge|hearts|leaves|normal|petals|shadow|spooky|sticky|dizzy|frost|heavy|light|music|right|small|splat|sword|beam|bomb|dark|down|fast|fire|left|none|poof|slow|big|off|pop|zap|on|up)(?![\\w'-])",
          "number",
        ],
      ],
    ],
    properties: [
      [
        [
          "(?<![\\w'-])(?:rest[ \\t]+between[ \\t]+presses|sinks[ \\t]+when[ \\t]+stood[ \\t]+on|starting[ \\t]+direction|press[ \\t]+direction|feed[ \\t]+direction|press[ \\t]+distance|rest[ \\t]+at[ \\t]+bottom|warning[ \\t]+labels|initial[ \\t]+delay|launch[ \\t]+speed|notice[ \\t]+right|stand[ \\t]+height|belt[ \\t]+length|internal[ \\t]+id|notice[ \\t]+left|rest[ \\t]+at[ \\t]+top|belt[ \\t]+speed|down[ \\t]+speed|goes[ \\t]+right|head[ \\t]+width|walk[ \\t]+right|direction|goes[ \\t]+down|goes[ \\t]+left|timestamp|walk[ \\t]+left|distance|leads[ \\t]+to|max[ \\t]+tilt|up[ \\t]+speed|goes[ \\t]+up|message|opacity|warning|column|effect|facing|health|hearts|hero's|labels|travel|weapon|angle|level|lives|speed|from|look|size|tilt|hue|row|id|to)(?![\\w'-])",
          "property",
        ],
      ],
    ],
    names: [
      [['"[^"\\n]*"(?=[ \\t]*:)', "property"]],
      [["[a-z0-9_]+(?=[ \\t]*:)", "property"]],
    ],
    quotes: [
      [["\\\\.", "text"]],
      {
        begin: "\\((?=[@{])",
        end: '\\)|(?=")|$',
        role: "text",
        inside: ["code"],
      },
      [
        ["\\{[^{}\\n]+\\}(?:'s)?", "id"],
        ["[ \\t]*"],
        ["@[a-z0-9_]+", "variable"],
      ],
      [["(?:\\bshared[ \\t]+)?@[a-z0-9_]+", "variable"]],
    ],
    code: [
      [["\\\\.", "text"]],
      {
        begin: "\\(",
        end: '\\)|(?=")|$',
        role: "text",
        inside: ["code"],
      },
      [
        ["\\{[^{}\\n]+\\}(?:'s)?", "id"],
        ["[ \\t]*"],
        ["@[a-z0-9_]+(?:\\.@?[a-z0-9_]+(?:\\.@?[a-z0-9_]+)*)?", "variable"],
      ],
      [
        [
          "(?:\\bshared[ \\t]+)?@[a-z0-9_]+(?:\\.@?[a-z0-9_]+(?:\\.@?[a-z0-9_]+)*)?",
          "variable",
        ],
      ],
      [['(?<=[")])\\.@?[a-z0-9_]+(?:\\.@?[a-z0-9_]+)*', "variable"]],
    ],
  },
};
