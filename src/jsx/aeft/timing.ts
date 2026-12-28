/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { checkTiming, finiteNumber } from "../../shared/timing";
import type { TimingOperation } from "../../shared/timing";
import { keyPlan } from "./timing-keys";
import { ratePlan } from "./timing-rate";

interface Edit {
  label: string;
  layerId: number;
  resolve: (comp: CompItem, layer: Layer) => { write(): void; recover(): void };
}

function selectedLayer(compId: number, layerId: number) {
  const current = app.project.activeItem;
  if (!(current instanceof CompItem) || current.id !== compId) throw new Error("Composition changed");
  const layers = current.selectedLayers;
  for (let i = 0; i < layers.length; i++) {
    if (layers[i].id === layerId && layers[i].locked === false) return { current, layer: layers[i] };
  }
  throw new Error("Layer selection or lock changed");
}

function reason(error: unknown) {
  try { return String(error); } catch (_) { return "Unreadable host state"; }
}

export function applyTiming(op: TimingOperation, amount: number) {
  let applied = 0, unchanged = 0, skipped = 0;
  const edits: Edit[] = [], details: string[] = [];
  function skip(label: string, why: string) {
    skipped++;
    details.push(label + " — " + why);
  }
  function noChange(label: string) {
    unchanged++;
    let why = "Reversal leaves the keys identical";
    if (op === "fps") why = "Already " + amount + " fps";
    else if (op === "hold") why = "Already Hold";
    else if (op === "snap") why = "Already on the frame grid";
    else if (op === "retime") why = "Same duration";
    details.push(label + " — " + why);
  }
  function result(note: string) {
    const summary = "Applied " + applied + " · Unchanged " + unchanged + " · Skipped " + skipped;
    return { applied, unchanged, skipped, message: note + summary + (details.length ? ". " + details.join(" / ") : "") };
  }
  if (op !== "fps" && op !== "snap" && op !== "reverse" && op !== "retime" && op !== "hold")
    return result("Unknown timing operation. ");
  if ((op === "fps" || op === "retime") && (!finiteNumber(amount) || amount <= 0))
    return result("Enter a finite positive number. ");
  const comp = app.project.activeItem;
  if (!(comp instanceof CompItem)) return result("Open a composition. ");
  const compId = comp.id, layers = comp.selectedLayers;
  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    let label = "Layer " + (l + 1);
    try {
      label = layer.name;
      const layerId = layer.id;
      checkTiming(finiteNumber(compId) && finiteNumber(layerId) && Math.floor(layerId) === layerId,
        "Stable IDs unavailable. Requires AE 22 or later");
      checkTiming(layer.locked === false, "Locked or unreadable layer");
      if (op === "fps") {
        const resolve = ratePlan(layer, amount);
        if (resolve) edits.push({ label, layerId, resolve });
        else noChange(label);
      } else {
        const props = layer.selectedProperties;
        for (let i = 0; i < props.length; i++) {
          let target = label;
          try {
            const p = props[i] as Property;
            if (p.propertyType !== PropertyType.PROPERTY) continue;
            target += " / " + p.name;
            checkTiming(p.selectedKeys.length > 0, "Select individual keyframes");
            const resolve = keyPlan(comp, layer, p, op, amount);
            if (resolve) edits.push({ label: target, layerId, resolve });
            else noChange(target);
          } catch (e) { skip(target, reason(e)); }
        }
      }
    } catch (e) { skip(label, reason(e)); }
  }
  if (!edits.length && !skipped && !unchanged)
    return result(op === "fps" ? "Select whole layers. " : "Select individual keyframes. ");

  let open = false;
  try {
    for (let i = 0; i < edits.length; i++) {
      const edit = edits[i];
      try {
        const owner = selectedLayer(compId, edit.layerId);
        const transaction = edit.resolve(owner.current, owner.layer);
        if (!open) {
          app.beginUndoGroup("H-Toolbelt Timing · " + op);
          open = true;
        }
        try {
          transaction.write();
          applied++;
        } catch (error) {
          try { transaction.recover(); }
          catch (failure) {
            skip(edit.label, reason(error) + " · Recovery failed — " + reason(failure));
            skipped += edits.length - i - 1;
            return result("Possible partial changes. Use one Undo. Remaining writes stopped. ");
          }
          skip(edit.label, "Restored after " + reason(error));
        }
      } catch (e) { skip(edit.label, reason(e)); }
    }
    return result(applied && skipped ? "Partial result. " : "");
  } finally {
    if (open) app.endUndoGroup();
  }
}
