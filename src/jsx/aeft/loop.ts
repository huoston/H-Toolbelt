/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-07-28
 * Modified: 2026-12-27
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { loopStage } from "../../shared/expression-composer";
import { findLoopDir, findLoopType, loopTypeLabel } from "../../shared/loop";
import { changeStage } from "./expressions";
import type { ExpressionResult } from "./expressions";

export type LoopResult = ExpressionResult;

export function applyLoop(type: string, dir: string, numKeyframes = 0): LoopResult {
  const mode = findLoopType(type);
  if (!mode) return { applied: 0, message: "Unknown loop type: " + type };
  const side = findLoopDir(dir);
  if (!side) return { applied: 0, message: "Unknown loop direction: " + dir };
  return changeStage("Apply " + loopTypeLabel(mode) + " " + side,
    { stage: "loop", value: loopStage(mode, side, numKeyframes) });
}

export function removeLoop(): LoopResult {
  return changeStage("Remove Loop", { stage: "loop", value: null });
}
