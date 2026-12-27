/**
 * H-Toolbelt — checked expression writes for Dynamics, Loops and Clear.
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-13
 * Modified: 2026-12-13
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const readExpression = (p: Property): string | null => {
  try {
    const value = p.expression;
    return typeof value === "string" ? value : null;
  } catch (e) {
    return null;
  }
};

// AE may normalize line endings. Do not discard other differences.
const matches = (p: Property, text: string, enabled: boolean): boolean => {
  const actual = readExpression(p);
  return actual !== null && actual.replace(/\r\n?/g, "\n") === text.replace(/\r\n?/g, "\n") &&
    p.expressionEnabled === enabled;
};

/** Check immediate assignment only. Playback still needs native verification. */
export const writeExpression = (p: Property, before: string, next: string): string | null => {
  let enabled: boolean;
  try {
    enabled = p.expressionEnabled;
    if (typeof enabled !== "boolean" || readExpression(p) !== before) {
      return "Expression changed or unreadable";
    }
  } catch (e) {
    return "Could not read expression state";
  }
  try {
    p.expression = next;
    if (matches(p, next, next !== "") && (next === "" || !p.expressionError)) return null;
  } catch (e) {
    // Some setters can throw after changing the property.
  }
  try {
    if (!matches(p, before, enabled)) {
      p.expression = before;
      if (p.expressionEnabled !== enabled) p.expressionEnabled = enabled;
    }
    if (matches(p, before, enabled)) return "Expression write failed, original preserved";
  } catch (e) {
    // Recovery could not be verified.
  }
  return "Possible partial expression edit. Use Undo";
};
