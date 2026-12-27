import {
  ROLE_LOOKS,
  type ColoredRole,
} from "@splatlabsgames/splat-script-highlight";

export const COLORED_ROLES = Object.keys(ROLE_LOOKS) as ColoredRole[];

/** The editor's name for a role: its own, so no theme mistakes it. */
export function tokenTypeOf(role: ColoredRole): string {
  return `splat${role[0]!.toUpperCase()}${role.slice(1)}`;
}
