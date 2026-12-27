import type { StrictScriptOperator, StrictScriptToken } from "./tokens";

export type StrictComparisonOperator = Exclude<
  StrictScriptOperator,
  "+" | "-" | "*" | "/" | "="
>;

export type StrictValueNode =
  | { kind: "number"; value: number; percent: boolean }
  | { kind: "text"; value: string }
  | { kind: "variable"; name: string }
  | { kind: "id"; value: string }
  | { kind: "word"; value: string }
  | {
      kind: "math";
      operator: "+" | "-" | "*" | "/";
      left: StrictValueNode;
      right: StrictValueNode;
    };

export type StrictConditionNode =
  | {
      kind: "comparison";
      left: StrictValueNode;
      operator: StrictComparisonOperator;
      right: StrictValueNode;
    }
  | { kind: "not"; condition: StrictConditionNode }
  | {
      kind: "and" | "or";
      left: StrictConditionNode;
      right: StrictConditionNode;
    };

export type StrictConditionProblem = {
  code:
    | "strict.condition.expected-value"
    | "strict.condition.expected-comparison"
    | "strict.condition.expected-close"
    | "strict.condition.trailing-token";
  line: number;
  start: number;
  end: number;
  message: string;
};

export type StrictConditionResult = {
  condition?: StrictConditionNode;
  problems: StrictConditionProblem[];
};

const COMPARISON_OPERATORS = new Set<StrictComparisonOperator>([
  "==",
  "!=",
  "<",
  "<=",
  ">",
  ">=",
]);
const MATH_OPERATORS = new Set<"+" | "-" | "*" | "/">(["+", "-", "*", "/"]);

class Reader {
  private at = 0;
  readonly problems: StrictConditionProblem[] = [];

  constructor(private readonly tokens: readonly StrictScriptToken[]) {}

  parse(): StrictConditionResult {
    const condition = this.readOr();
    if (this.current()) {
      const token = this.current()!;
      this.problem(
        "strict.condition.trailing-token",
        token,
        `I don't know what to do with ${this.shown(token)} after this condition.`,
      );
    }
    return this.problems.length > 0
      ? { problems: this.problems }
      : { condition: condition!, problems: [] };
  }

  private readOr(): StrictConditionNode | undefined {
    let left = this.readAnd();
    while (this.word("or")) {
      const right = this.readAnd();
      if (!left || !right) return undefined;
      left = { kind: "or", left, right };
    }
    return left;
  }

  private readAnd(): StrictConditionNode | undefined {
    let left = this.readNot();
    while (this.word("and")) {
      const right = this.readNot();
      if (!left || !right) return undefined;
      left = { kind: "and", left, right };
    }
    return left;
  }

  private readNot(): StrictConditionNode | undefined {
    if (this.word("not")) {
      const condition = this.readNot();
      if (!condition) return undefined;
      return { kind: "not", condition };
    }
    if (this.punctuation("(")) {
      const condition = this.readOr();
      if (!this.punctuation(")")) {
        const token = this.current() ?? this.tokens.at(-1);
        if (token)
          this.problem(
            "strict.condition.expected-close",
            token,
            "This condition needs a closing parenthesis.",
          );
      }
      return condition;
    }
    return this.readComparison();
  }

  private readComparison(): StrictConditionNode | undefined {
    const left = this.readValue();
    const token = this.current();
    if (
      !token ||
      token.type !== "operator" ||
      !COMPARISON_OPERATORS.has(token.value as StrictComparisonOperator)
    ) {
      if (token)
        this.problem(
          "strict.condition.expected-comparison",
          token,
          "A condition needs one of ==, !=, <, <=, >, or >= between its values.",
        );
      return undefined;
    }
    this.at += 1;
    const right = this.readValue();
    if (!left || !right) return undefined;
    return {
      kind: "comparison",
      left,
      operator: token.value as StrictComparisonOperator,
      right,
    };
  }

  private readValue(minPrecedence = 0): StrictValueNode | undefined {
    let left = this.readValueAtom();
    if (!left) return undefined;
    while (true) {
      const token = this.current();
      if (
        token?.type !== "operator" ||
        !MATH_OPERATORS.has(token.value as "+" | "-" | "*" | "/")
      )
        break;
      const precedence = token.value === "+" || token.value === "-" ? 1 : 2;
      if (precedence < minPrecedence) break;
      this.at += 1;
      const right = this.readValue(precedence + 1);
      if (!right) return undefined;
      left = {
        kind: "math",
        operator: token.value as "+" | "-" | "*" | "/",
        left,
        right,
      };
    }
    return left;
  }

  private readValueAtom(): StrictValueNode | undefined {
    const token = this.current();
    if (!token) return this.missingValue();
    if (token.type === "number") {
      this.at += 1;
      return { kind: "number", value: token.value, percent: token.percent };
    }
    if (token.type === "text") {
      this.at += 1;
      return { kind: "text", value: token.value };
    }
    if (token.type === "variable") {
      this.at += 1;
      return { kind: "variable", name: token.value };
    }
    if (token.type === "id") {
      this.at += 1;
      return { kind: "id", value: token.value };
    }
    if (token.type === "word") {
      this.at += 1;
      return { kind: "word", value: token.value };
    }
    return this.missingValue();
  }

  private missingValue(): undefined {
    const token = this.current() ?? this.tokens.at(-1);
    if (token)
      this.problem(
        "strict.condition.expected-value",
        token,
        "A condition needs a value here.",
      );
    return undefined;
  }

  private current(): StrictScriptToken | undefined {
    return this.tokens[this.at];
  }

  private word(value: string): boolean {
    const token = this.current();
    if (token?.type !== "word" || token.value !== value) return false;
    this.at += 1;
    return true;
  }

  private punctuation(value: "(" | ")" | ","): boolean {
    const token = this.current();
    if (token?.type !== "punctuation" || token.value !== value) return false;
    this.at += 1;
    return true;
  }

  private problem(
    code: StrictConditionProblem["code"],
    token: StrictScriptToken,
    message: string,
  ) {
    this.problems.push({
      code,
      line: token.line,
      start: token.start,
      end: token.end,
      message,
    });
  }

  private shown(token: StrictScriptToken): string {
    return "value" in token ? String(token.value) : token.type;
  }
}

/** Parse a strict condition after its `if`/guard keyword. */
export function parseStrictCondition(
  tokens: readonly StrictScriptToken[],
): StrictConditionResult {
  const meaningful = tokens.filter(
    (token) => token.type !== "newline" && token.type !== "end-of-script",
  );
  return new Reader(meaningful).parse();
}
