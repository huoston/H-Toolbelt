/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-13
 * Modified: 2026-12-27
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface ExpressionState {
  text: string;
  enabled: boolean;
}

export function readExpression(p: Property): ExpressionState | null {
  try {
    const text = p.expression;
    const enabled = p.expressionEnabled;
    if (typeof text === "string" && typeof enabled === "boolean") return { text, enabled };
  } catch (e) {
    // Neither field can be inferred from the other.
  }
  return null;
}

export function matches(p: Property, expected: ExpressionState): boolean {
  const actual = readExpression(p);
  return !!actual && actual.enabled === expected.enabled &&
    actual.text.replace(/\r\n?/g, "\n") === expected.text.replace(/\r\n?/g, "\n");
}

export function restore(p: Property, before: ExpressionState): boolean {
  try {
    if (matches(p, before)) return true;
    try {
      p.expression = before.text;
    } catch (e) {
      // A native setter may throw after restoring the text.
    }
    if (p.expression === before.text && p.expressionEnabled !== before.enabled) p.expressionEnabled = before.enabled;
    return matches(p, before);
  } catch (e) {
    return false;
  }
}

export function verify(p: Property, next: string): void {
  if (!matches(p, { text: next, enabled: next !== "" }) || (next && p.expressionError !== "")) {
    throw new Error("Expression failed verification");
  }
}

// Clear all is an independent, best-effort operation, including external text.
export function clearExpression(p: Property, before: ExpressionState): string | null {
  if (!matches(p, before)) return "Expression changed or unreadable";
  try {
    p.expression = "";
    verify(p, "");
    return null;
  } catch (e) {
    return restore(p, before) ? "Expression write failed, original preserved" :
      "Possible partial expression edit. Use Undo";
  }
}
