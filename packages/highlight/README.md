# Splat Script highlighter

Colors for [Splat Script](https://splatscript.com) on web pages, with
[highlight.js](https://highlightjs.org) or [Shiki](https://shiki.style). They
come from the theme you already use.

![A guard's script, colored in a light and a dark theme](https://raw.githubusercontent.com/splatlabsgames/splatscript-language/main/packages/highlight/images/example.png)

Splat Script is a scripting language for games that reads like plain English.
It comes from [Splat Labs](https://splatlabs.games), where kids use it to tell
the characters in their games what to do.

## Install

```bash
npm install @splatscript/highlight
```

Add `highlight.js` 11 or `shiki`, whichever you use.

## highlight.js

```ts
import hljs from "highlight.js/lib/core";
import splatscript from "@splatscript/highlight/highlightjs";

hljs.registerLanguage("splatscript", splatscript);

const { value } = hljs.highlight("when I start\n  patrol\nend", {
  language: "splatscript",
});
// <span class="hljs-keyword event_">when …
```

Without a build step, in a page:

```html
<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/npm/highlight.js@11/styles/github.min.css"
/>
<script type="module">
  import hljs from "https://cdn.jsdelivr.net/npm/highlight.js@11/+esm";
  import splatscript from "https://cdn.jsdelivr.net/npm/@splatscript/highlight/dist/highlightjs.js";

  hljs.registerLanguage("splatscript", splatscript);
  hljs.highlightAll();
</script>

<pre><code class="language-splatscript">when I start
  patrol
end</code></pre>
```

Always name the language, as `class="language-splatscript"` does. A script reads
like English, so highlight.js is told never to guess it.

## Shiki

```ts
import { createHighlighter } from "shiki";
import splatscriptGrammar from "@splatscript/highlight/shiki";

const shiki = await createHighlighter({
  langs: [splatscriptGrammar],
  themes: ["github-dark"],
});
const html = shiki.codeToHtml("when I start\n  patrol\nend", {
  lang: "splatscript",
  theme: "github-dark",
});
```

It is a TextMate grammar, so it also works in other tools that take one.

## Your own game's words

Those two know the words of the Splat Labs games, like `chase`. If your game has
a [vocabulary](https://www.npmjs.com/package/@splatscript/language) of
its own, make a language from it:

```ts
import { defineVocabulary } from "@splatscript/language";
import { highlightjsLanguage, shikiLanguage } from "@splatscript/highlight";

const ROBOTS = defineVocabulary({
  name: "robots",
  words: [
    {
      id: "recharge",
      kind: "step",
      patterns: ["recharge"],
      example: "recharge",
      help: "Go and charge.",
    },
  ],
});

hljs.registerLanguage("robots", highlightjsLanguage(ROBOTS));
const robotsGrammar = { ...shikiLanguage(ROBOTS), name: "robots" };
```

This loads Splat Script's parser. The two ready-made languages don't.

## Good to know

- **It goes by patterns.** Quotes, notes, `@variables` and `{IDs}` come out as
  Splat Script reads them, and so do nearly all other words, but a few can
  differ. For an editor, use `roles` from
  [`@splatscript/language`](https://www.npmjs.com/package/@splatscript/language):
  that is the parser's own reading.
- **A theme can go further.** Each part has a class of its own after the ones
  themes know, like `mode__` in `hljs-title function_ mode__` for `patrol`.
  `ROLE_LOOKS` lists them all, with the TextMate names.
- **In VS Code**, use the
  [Splat Script extension](https://marketplace.visualstudio.com/items?itemName=splatlabsgames.splatscript).

Something has the wrong color? Tell us in the
[issues](https://github.com/splatlabsgames/splatscript-language/issues), with the line
it is on.

## License

MIT
