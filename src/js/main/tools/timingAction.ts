/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import type { TimingOperation } from "../../../shared/timing";
import { evalTS } from "../../lib/utils/bolt";
import { toolResult } from "../toolResult";

export interface TimingState {
  busy: boolean;
  feedback: string;
  isError: boolean;
}

export async function runTiming(state: TimingState, op: TimingOperation, amount: number) {
  if (state.busy) return;
  state.busy = true;
  state.isError = false;
  state.feedback = "Waiting for After Effects…";
  try {
    const result = await toolResult(evalTS("applyTiming", op, amount), text => state.feedback = text);
    state.feedback = result.message;
    state.isError = result.skipped > 0 || (!result.applied && !result.unchanged);
  } catch (error) {
    state.isError = true;
    state.feedback = error instanceof Error ? error.message : String(error);
  } finally {
    state.busy = false;
  }
}
