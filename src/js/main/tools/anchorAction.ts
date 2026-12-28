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

import type { AnchorPointSpec } from "../../../shared/anchor";
import { evalTS } from "../../lib/utils/bolt";
import { toolResult } from "../toolResult";

export interface AnchorState {
  point: AnchorPointSpec;
  busy: boolean;
  feedback: string;
  isError: boolean;
}

export async function runAnchor(state: AnchorState, point: AnchorPointSpec): Promise<void> {
  if (state.busy) return;
  state.busy = true;
  state.point = point;
  state.isError = false;
  state.feedback = "Waiting for After Effects…";
  try {
    const result = await toolResult(evalTS("setAnchorPoint", point.id), text => state.feedback = text);
    // A valid zero count can also mean the pivot was already in place.
    state.feedback = result.message;
  } catch (error) {
    state.isError = true;
    state.feedback = error instanceof Error ? error.message : String(error);
  } finally {
    state.busy = false;
  }
}
