/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { checkTiming, finiteNumber } from "../../shared/timing";

const effectName = "ADBE Posterize Time";
const parameterName = "ADBE Posterize Time-0001";

function available(layer: Layer) {
  const installed = app.effects;
  for (let i = 0; i < installed.length; i++) {
    if (installed[i].matchName === effectName) return effects(layer).canAddProperty(effectName) === true;
  }
  return false;
}

function effects(layer: Layer) {
  const group = layer.property("ADBE Effect Parade") as PropertyGroup;
  checkTiming(!!group && group.matchName === "ADBE Effect Parade" &&
    group.propertyType === PropertyType.INDEXED_GROUP, "No supported Effects group");
  return group;
}

function stack(layer: Layer) {
  const group = effects(layer), count = group.numProperties;
  checkTiming(finiteNumber(count) && count >= 0 && Math.floor(count) === count, "Unreadable effect count");
  const order: string[][] = [];
  let index = 0;
  for (let i = 1; i <= count; i++) {
    const item = group.property(i);
    checkTiming(item.propertyIndex === i && typeof item.matchName === "string" && !!item.matchName &&
      typeof item.name === "string", "Unreadable effect identity");
    order.push([item.matchName, item.name]);
    if (item.matchName === effectName) {
      checkTiming(index === 0, "Multiple Posterize Time effects");
      index = i;
    }
  }
  return { index, order };
}

function rate(layer: Layer, index: number) {
  checkTiming((layer as AVLayer).effectsActive === true, "Layer effects disabled or unreadable");
  const effect = effects(layer).property(index) as PropertyGroup;
  checkTiming(effect.propertyIndex === index && effect.matchName === effectName, "Posterize Time path changed");
  checkTiming(effect.enabled === true, "Posterize Time disabled or unreadable");
  const p = effect.property(1) as Property;
  checkTiming(!!p && p.propertyIndex === 1 && p.matchName === parameterName &&
    p.propertyType === PropertyType.PROPERTY && p.propertyValueType === PropertyValueType.OneD &&
    typeof p.setValue === "function", "Unsupported Frame Rate parameter");
  checkTiming(p.numKeys === 0, "Animated or unreadable Frame Rate");
  checkTiming(p.expression === "" && p.expressionEnabled === false, "Frame Rate expression present or unreadable");
  checkTiming(p.hasMin === true && p.hasMax === true, "Frame Rate limits unavailable");
  const min = p.minValue, max = p.maxValue, value = p.value;
  checkTiming(finiteNumber(min) && finiteNumber(max) && min < max && finiteNumber(value) &&
    value >= min && value <= max, "Invalid Frame Rate state");
  return { p, value, min, max };
}

function matches(value: number, fps: number) {
  return Math.abs(value - fps) <= 1e-7 * fps;
}

function validateRange(fps: number, min: number, max: number) {
  checkTiming(fps >= min && fps <= max, "Frame Rate must be within " + min + "–" + max + " fps");
}

export function ratePlan(layer: Layer, fps: number) {
  const before = stack(layer);
  const index = before.index || before.order.length + 1;
  const old = before.index ? rate(layer, index) : null;
  if (old) {
    validateRange(fps, old.min, old.max);
    if (matches(old.value, fps)) return null;
  } else {
    checkTiming((layer as AVLayer).effectsActive === true, "Layer effects disabled or unreadable");
    checkTiming(available(layer), "Posterize Time unavailable");
  }
  function checkStack(owner: Layer, added: boolean) {
    const current = stack(owner);
    if (added) {
      checkTiming(current.index === index && current.order.length === index, "Unexpected effect insertion");
      current.order.pop();
    }
    checkTiming(JSON.stringify(current.order) === JSON.stringify(before.order), "Effect stack changed");
  }
  return (_comp: CompItem, owner: Layer) => {
    checkStack(owner, false);
    if (old) {
      const current = rate(owner, index);
      checkTiming(current.value === old.value && current.min === old.min && current.max === old.max,
        "Frame Rate changed");
    } else checkTiming((owner as AVLayer).effectsActive === true &&
      available(owner), "Posterize Time unavailable");
    return {
      write() {
        if (!old) effects(owner).addProperty(effectName);
        checkStack(owner, !old);
        const current = rate(owner, index);
        validateRange(fps, current.min, current.max);
        current.p.setValue(fps);
        checkStack(owner, !old);
        checkTiming(matches(rate(owner, index).value, fps), "Frame Rate readback failed");
      },
      recover() {
        if (old) {
          checkStack(owner, false);
          rate(owner, index).p.setValue(old.value);
          checkTiming(rate(owner, index).value === old.value, "Frame Rate restoration failed");
        } else if (effects(owner).numProperties !== before.order.length) {
          // A synchronous add can throw after insertion. Only remove the unique
          // appended match with the entire original stack still in place.
          checkStack(owner, true);
          effects(owner).property(index).remove();
        }
        checkStack(owner, false);
      },
    };
  };
}
