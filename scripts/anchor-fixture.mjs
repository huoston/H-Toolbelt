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

import { fixture } from "./align-fixture.mjs";

// Whole layer rows with independent transforms. The fourth row stays unselected.
export function anchorFixture() {
  const { globals, comp, prop, group, events } = fixture();
  function row(name, rect, scale = [100, 100], rotation = 0) {
    const anchor = prop("ADBE Anchor Point", [0, 0]);
    const position = prop("ADBE Position", [100, 200]);
    const transform = group("ADBE Transform Group", anchor, position,
      prop("ADBE Scale", scale), prop("ADBE Rotate Z", rotation));
    return { ...group("ADBE AV Layer", transform), name, anchor, position,
      selectedProperties: [], sourceRectAtTime: () => rect };
  }
  const rows = [
    row("Rotated", { left: 0, top: 0, width: 80, height: 30 }, [200, 50], 90),
    row("Wide", { left: 10, top: -5, width: 160, height: 60 }),
    row("Small", { left: -10, top: 5, width: 60, height: 20 }),
    row("Unselected", { left: 0, top: 0, width: 40, height: 40 }),
  ];
  comp.layers = rows;
  Object.defineProperty(comp, "selectedLayers", { value: rows.slice(0, 3) });
  return { globals, comp, rows, events };
}
