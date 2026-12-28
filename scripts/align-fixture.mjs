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

// Shared by the source tests and the emitted ExtendScript verifier.
export function fixture() {
  const events = [];
  function prop(matchName, value) {
    return {
      matchName, value, numKeys: 0, expressionEnabled: false, canSetExpression: true,
      expression: "", dimensionsSeparated: false,
      valueAtTime() { events.push("read " + matchName); return this.value; },
      setValue(next) { events.push("write " + matchName); this.value = next; },
    };
  }
  function group(matchName, ...items) {
    return {
      name: matchName, matchName, items,
      get numProperties() { return items.length; },
      property(key) {
        if (typeof key === "number") return items[key - 1];
        return items.find(item => item.matchName === key);
      },
    };
  }
  const positions = [];
  const contents = [];
  const transforms = [];
  const root = group("ADBE Root Vectors Group");
  for (const x of [20, 50, 120, 160]) {
    const position = prop("ADBE Vector Position", [x, x]);
    const t = group("ADBE Vector Transform Group", position,
      prop("ADBE Vector Anchor", [0, 0]), prop("ADBE Vector Scale", [100, 100]),
      prop("ADBE Vector Rotation", 0), prop("ADBE Vector Skew", 0));
    const c = group("ADBE Vectors Group", group("ADBE Vector Shape - Rect",
      prop("ADBE Vector Rect Size", [20, 10]), prop("ADBE Vector Rect Position", [0, 0]),
      prop("ADBE Vector Rect Roundness", 0)), group("ADBE Vector Graphic - Fill",
        { ...prop("ADBE Vector Fill Color", [1, 0, 0]), numKeys: 3 }));
    root.items.push({ ...group("ADBE Vector Group", c, t), name: "Box " + x,
      propertyIndex: root.items.length + 1, parentProperty: root, propertyDepth: 2 });
    positions.push(position);
    contents.push(c);
    transforms.push(t);
  }
  const layerPosition = prop("ADBE Position", [0, 0]);
  const transform = group("ADBE Transform Group", layerPosition, prop("ADBE Scale", [100, 100]),
    prop("ADBE Anchor Point", [0, 0]), prop("ADBE Rotate Z", 0));
  const owner = { ...group("ADBE Vector Layer", root, transform), name: "Artwork", id: 5,
    parent: null, locked: false, threeDLayer: false, autoOrient: 4212,
    selectedProperties: root.items.slice(0, 3),
    sourceRectAtTime: () => ({ top: 0, left: 10, width: 160, height: 150 }) };
  class CompItem {
    id = 12;
    width = 200;
    height = 200;
    time = 1;
    layers = [owner];
    get selectedLayers() {
      return this.layers.map(layer => ({ ...layer,
        selectedProperties: layer.selectedProperties.map(p => ({ ...p })) }));
    }
  }
  const comp = new CompItem();
  const globals = { CompItem, AutoOrientType: { NO_AUTO_ORIENT: 4212 },
    app: { project: { activeItem: comp },
      beginUndoGroup() { events.push("begin"); }, endUndoGroup() { events.push("end"); } } };
  return { globals, owner, root, comp, positions, contents, transforms, transform,
    layerPosition, events, prop, group };
}
