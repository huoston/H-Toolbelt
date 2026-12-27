import type { CEP_Config } from "vite-cep-plugin";
import { version } from "./package.json";

const config: CEP_Config = {
  version,
  id: "com.huoston.htoolbelt", 
  displayName: "H-Toolbelt", 
  symlink: "local",
  port: 3000,
  servePort: 5000,
  startingDebugPort: 8860,
  extensionManifestVersion: 6.0,
  requiredRuntimeVersion: 11.0,
  hosts: [
    { name: "AEFT", version: "[18.4,99.9]" }, // floor: AE 18.4 (2021) — first release on CEP 11 / Chromium 88; the Svelte 5 runtime needs it
  ],

  type: "Panel",
  iconDarkNormal: "./assets/light-icon.png",
  iconNormal: "./assets/dark-icon.png",
  iconDarkNormalRollOver: "./assets/light-icon.png",
  iconNormalRollOver: "./assets/dark-icon.png",
  parameters: ["--v=0", "--enable-nodejs", "--mixed-context"],
  width: 500,
  height: 550,

  panels: [
    {
      mainPath: "./main/index.html",
      name: "H-Toolbelt",
      panelDisplayName: "H-Toolbelt",
      autoVisible: true,
      width: 600,
      height: 650,
    },
  ],
  build: {
    jsxBin: "off",
    sourceMap: true,
  },
  zxp: {
    country: "US",
    province: "CA",
    // The plugin pastes this into the signing command unquoted, so a value with a
    // space has to carry its own quotes. `shared/shared` strips them for display.
    org: '"Huoston Rodrigues"',
    password: "password",
    tsa: [
      "http://timestamp.digicert.com/", // Windows Only
      "http://timestamp.apple.com/ts01", // MacOS Only
    ],
    allowSkipTSA: false,
    sourceMap: false,
    jsxBin: "off",
  },
  installModules: [],
  copyAssets: ["assets/light-icon.png", "assets/dark-icon.png"],
  copyZipAssets: [],
};
export default config;
