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
import {
  setAnchorPoint,
  setLayerAnchor,
  setShapeGroupAnchor,
} from "./anchor";
export { setAnchorPoint, setLayerAnchor, setShapeGroupAnchor };
import { sequenceLayers } from "./sequence";
export { sequenceLayers };
import { applyExpression, clearExpressions } from "./expressions";
export { applyExpression, clearExpressions };
import { cleanAll, removeArtboardRect, removeEmptyGroups } from "./shape";
export { cleanAll, removeArtboardRect, removeEmptyGroups };
import { alignLayers, distributeLayers } from "./align";
export { alignLayers, distributeLayers };
import { applyLoop } from "./loop";
export { applyLoop };

export const helloWorld = () => {
  alert("Hello from After Effects!");
  app.project.activeItem;
};
