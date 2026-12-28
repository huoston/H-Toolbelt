import {
  helloVoid,
  helloError,
  helloStr,
  helloNum,
  helloArrayStr,
  helloObj,
} from "../utils/samples";
export { helloError, helloStr, helloNum, helloArrayStr, helloObj, helloVoid };
import { dispatchTS } from "../utils/utils";
import { buildId } from "../../shared/shared";
export function hostBuild() { return buildId; }
import { applyEasing, inspectEasing } from "./easing";
export { applyEasing, inspectEasing };
export { applyTiming } from "./timing";
import {
  setAnchorPoint,
  setLayerAnchor,
  setShapeGroupAnchor,
} from "./anchor";
export { setAnchorPoint, setLayerAnchor, setShapeGroupAnchor };
import { sequenceLayers } from "./sequence";
export { sequenceLayers };
import { applyExpression, applyPenner, clearExpressions, inspectComposer, removeDynamics, removePenner } from "./expressions";
export { applyExpression, applyPenner, clearExpressions, inspectComposer, removeDynamics, removePenner };
import { cleanAll, removeArtboardRect, removeEmptyGroups } from "./shape";
export { cleanAll, removeArtboardRect, removeEmptyGroups };
import { alignLayers, distributeLayers } from "./align";
export { alignLayers, distributeLayers };
import { applyLoop, removeLoop } from "./loop";
export { applyLoop, removeLoop };

export const helloWorld = () => {
  alert("Hello from After Effects!");
  app.project.activeItem;
};
