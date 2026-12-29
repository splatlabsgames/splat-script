/** Compare execution trees, excluding source locations and diagnostic wording. */
export function migrationExecutionTree(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(migrationExecutionTree);
  if (value === null || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  if (
    (record.type === "command" || record.op === "do") &&
    (record.word === "goes_up_by" || record.word === "goes_down_by")
  ) {
    const args = record.args as Record<string, unknown>;
    return migrationExecutionTree({
      ...record,
      word: "set_variable",
      args: {
        variable: args.variable,
        value: {
          math: record.word === "goes_up_by" ? "+" : "-",
          left: { variable: args.variable },
          right: args.value,
        },
      },
    });
  }
  // Before 0.5, "give back nothing" was read as empty words.
  if (
    (record.type === "return" || record.op === "return") &&
    record.value === ""
  )
    return migrationExecutionTree({ ...record, value: null });
  return Object.fromEntries(
    Object.entries(record)
      .filter(
        ([key, entry]) =>
          entry !== undefined &&
          !["line", "written", "log", "part", "problems", "said"].includes(key),
      )
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => [key, migrationExecutionTree(entry)]),
  );
}

/** A location-only change or an explicit numeric increment keeps its meaning. */
export function migrationExecutionMatches(
  before: unknown,
  after: unknown,
): boolean {
  return (
    JSON.stringify(migrationExecutionTree(before)) ===
    JSON.stringify(migrationExecutionTree(after))
  );
}
