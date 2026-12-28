/**
 * H-Toolbelt — UI feedback for pending host edits.
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-13
 * Modified: 2026-12-13
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export async function toolResult<T extends { applied: number; message: string }>(
  pending: Promise<T>,
  report: (message: string) => void
) {
  // Only the callback can settle this edit. Never race it against a timeout.
  const timer = setTimeout(() => {
    report("Still waiting for After Effects. Outcome unknown. Do not repeat the edit.");
  }, 5000);
  try {
    const result = await pending;
    if (!result || !Number.isInteger(result.applied) || result.applied < 0 ||
        typeof result.message !== "string" || !result.message.trim()) {
      throw new Error("Invalid host response. Outcome unknown. Check the project before repeating.");
    }
    return result;
  } catch (error) {
    if (typeof error === "string") {
      throw new Error("Unreadable host response. Outcome unknown. Check the project before repeating.");
    }
    if (error instanceof Error) throw error;
    const detail = (error as { message?: unknown } | null)?.message;
    throw new Error(typeof detail === "string" && detail.trim() ? detail :
      "Unknown outcome. Check the project before repeating.");
  } finally {
    clearTimeout(timer);
  }
}
