import config from "../../cep.config";
declare const __HTB_BUILD__: string;
export const buildId = __HTB_BUILD__;
export const ns = config.id;
export const company = config.zxp.org.replace(/"/g, "");
export const displayName = config.displayName;
export const version = config.version;
