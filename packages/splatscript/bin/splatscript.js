#!/usr/bin/env node
// Until the real command is ready, this says so. It reads no files but its own
// package.json, and doesn't use the network.
import { readFileSync } from "node:fs";

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

const ABOUT = `Splat Script ${version}

The splatscript command is on its way. It will run games written in Splat Script
in your terminal. This version can't run scripts yet.

Learn the language: https://splatscript.com`;

const [command] = process.argv.slice(2);

if (command === "version" || command === "--version") {
  console.log(version);
} else if ([undefined, "help", "--help", "-h"].includes(command)) {
  console.log(ABOUT);
} else {
  // Whatever was asked for didn't happen, so it mustn't look like it did.
  console.error(ABOUT);
  process.exitCode = 1;
}
