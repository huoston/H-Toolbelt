/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-28
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { AlignAction, AlignTo } from "../../../shared/align";
import { evalTS } from "../../lib/utils/bolt";
import { toolResult } from "../toolResult";

export interface AlignState {
  reference: AlignTo;
  busy: boolean;
  feedback: string;
  isError: boolean;
}

export async function runAlign(state: AlignState, action: AlignAction): Promise<void> {
  if (state.busy) return;
  const reference = state.reference;
  state.busy = true;
  state.isError = false;
  state.feedback = "Waiting for After Effects…";
  try {
    const pending = action === "x" || action === "y"
      ? evalTS("distributeLayers", action, reference)
      : evalTS("alignLayers", action, reference);
    const result = await toolResult(pending, text => state.feedback = text);
    state.isError = result.applied === 0 && !("unchanged" in result && result.unchanged === true);
    state.feedback = result.message;
  } catch (error) {
    state.isError = true;
    state.feedback = error instanceof Error ? error.message : String(error);
  } finally {
    state.busy = false;
  }
}
