import type { ScriptPartRole, SplatScript } from "@splatlabsgames/splat-script";
import type { ColoredRole } from "@splatlabsgames/splat-script-highlight";

/** Letters beside each other that are the same part of a script. */
export type RoleToken = {
  /** Both counted from 0, as the editor counts them. */
  line: number;
  start: number;
  length: number;
  role: ColoredRole;
};

/** A script's parts as tokens. Plain text and spaces have none. */
export function roleTokens(
  splat: Pick<SplatScript, "roles">,
  source: string,
): RoleToken[] {
  // The editor doesn't count a line's ending, however it is written.
  const lines = splat.roles(source.replace(/\r\n?/g, "\n"));
  return lines.flatMap((roles, line) => lineTokens(roles, line));
}

function lineTokens(
  roles: readonly ScriptPartRole[],
  line: number,
): RoleToken[] {
  const tokens: RoleToken[] = [];
  let start = 0;
  for (let at = 1; at <= roles.length; at++) {
    const role = roles[start]!;
    if (roles[at] === role) continue;
    if (role !== "plain")
      tokens.push({ line, start, length: at - start, role });
    start = at;
  }
  return tokens;
}
