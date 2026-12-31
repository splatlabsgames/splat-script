/**
 * The one file that uses Node, to read what the splat command writes. The
 * browser's VS Code has no Node, so nothing is loaded until it is needed.
 */

/** Whether programs can be started here. */
export const canStart = typeof process === "object" && !!process.versions?.node;

export type Ended = {
  /** Undefined when it was stopped, or never started. */
  code?: number;
  /** There is no such command. */
  missing: boolean;
  /** What it wrote to stderr. */
  said: string;
};

/** Starts a command, hands on what it writes, and waits for it to end. */
export async function start(
  command: string,
  args: readonly string[],
  folder: string,
  wrote: (text: string) => void,
  onStop: (stop: () => void) => void,
): Promise<Ended> {
  const { spawn } = await import("node:child_process");
  const { homedir } = await import("node:os");
  const program = command.replace(/^~(?=[\\/])/, homedir());
  const options = { cwd: folder, windowsHide: true };
  // npm makes a splat.cmd on Windows, which only a shell can start.
  const child =
    process.platform === "win32"
      ? spawn([program, ...args].map(quoted).join(" "), {
          ...options,
          shell: true,
        })
      : spawn(program, args, options);
  onStop(() => child.kill());
  child.stdin?.end();
  let said = "";
  child.stdout?.setEncoding("utf8").on("data", wrote);
  child.stderr?.setEncoding("utf8").on("data", (text: string) => {
    said += text;
  });
  return new Promise((done) => {
    child.on("error", (error: NodeJS.ErrnoException) =>
      done({ missing: error.code === "ENOENT", said: said || error.message }),
    );
    child.on("close", (code) =>
      done({
        ...(code === null ? {} : { code }),
        missing: process.platform === "win32" && code === 9009,
        said,
      }),
    );
  });
}

/** A word for Windows' own shell. No file's name has a `"` there. */
const quoted = (word: string) =>
  /^[\w.:/\\-]+$/.test(word) ? word : `"${word}"`;
