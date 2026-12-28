import { defineConfig } from "vite";

import { svelte } from "@sveltejs/vite-plugin-svelte"; 
import {sveltePreprocess} from "svelte-preprocess"; 

import { cep, type CepOptions, runAction } from "vite-cep-plugin";
import { manifestTemplate } from "vite-cep-plugin/lib/templates/manifest-template.js";
import { debugTemplate } from "vite-cep-plugin/lib/templates/debug-template.js";
import cepConfig from "./cep.config";
import path from "path";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { extendscriptConfig } from "./vite.es.config";

const extensions = [".js", ".ts", ".tsx"];

const devDist = "dist";
const cepDist = "cep";

const src = path.resolve(__dirname, "src");
const root = path.resolve(src, "js");
const outDir = path.resolve(__dirname, "dist", cepDist);

const debugReact = process.env.DEBUG_REACT === "true";
const isProduction = process.env.NODE_ENV === "production";
const isMetaPackage = process.env.ZIP_PACKAGE === "true";
const isPackage = process.env.ZXP_PACKAGE === "true" || isMetaPackage;
const isServe = process.env.SERVE_PANEL === "true";
const action = process.env.BOLT_ACTION;

// Debug builds keep readable identifiers and sourcemaps. They exist for two
// consumers: developers reading a stack trace in the CEP DevTools, and
// `scripts/smoke-bundle.mjs`, which proves that every symbol the UI imports
// survived into the bundle by looking for its *binding* — a check minification
// would defeat by renaming `CurveEditor` to `t`. Release builds minify; the
// smoke test runs against the debug build instead of being weakened.
const isDebugBuild = process.env.BOLT_DEBUG_BUILD === "true";

// Stamp both compilers from the same inputs, including uncommitted changes.
const hash = createHash("sha256");
for (const file of [
  "vite.config.ts", "vite.es.config.ts", "src/shared/shared.ts", "src/shared/easing.ts",
  "src/shared/easing-plan.ts", "src/jsx/index.ts", "src/jsx/lib/json2.js", "src/jsx/aeft/aeft.ts", "src/jsx/aeft/easing.ts",
  "src/shared/align.ts", "src/shared/anchor.ts", "src/shared/path-bounds.ts",
  "src/jsx/aeft/align.ts", "src/jsx/aeft/align-groups.ts", "src/js/main/tools/AlignPanel.svelte",
  "src/js/main/tools/alignAction.ts", "src/js/main/toolResult.ts",
  "src/js/main/tools/AnchorPanel.svelte", "src/js/main/tools/anchorAction.ts", "src/jsx/aeft/anchor.ts",
  "src/shared/expression-composer.ts", "src/shared/penner.ts", "src/shared/arrival.ts", "src/shared/dynamics.ts",
  "src/shared/expressions.ts", "src/shared/loop.ts", "src/jsx/aeft/expression-write.ts",
  "src/jsx/aeft/expressions.ts", "src/jsx/aeft/loop.ts", "src/js/main/ActionBar.svelte",
  "src/js/main/tools/ComposerActions.svelte", "src/js/main/tools/ExpressionsPanel.svelte",
  "src/js/main/tools/LoopPanel.svelte", "src/js/main/help.ts", "src/js/main/main.scss",
  "src/js/lib/utils/bolt.ts", "src/js/main/tools/EasingsPanel.svelte",
  "src/shared/timing.ts", "src/jsx/aeft/timing.ts", "src/jsx/aeft/timing-keys.ts", "src/jsx/aeft/timing-rate.ts",
  "src/js/main/registry.ts", "src/js/main/icons/icons.ts",
  "src/js/main/tools/TimingPanel.svelte", "src/js/main/tools/timingAction.ts",
]) hash.update(readFileSync(file, "utf8").replace(/\r\n/g, "\n")).update("\0");
const buildId = "HTB-" + hash.digest("hex").slice(0, 12);

let input: { [key: string]: string } = {};
cepConfig.panels.map((panel) => {
  input[panel.name] = path.resolve(root, panel.mainPath);
});

const config: CepOptions = {
  cepConfig,
  isProduction,
  isPackage,
  isMetaPackage,
  isServe,
  debugReact,
  dir: `${__dirname}/${devDist}`,
  cepDist: cepDist,
  zxpOutput: `${__dirname}/${devDist}/zxp/${cepConfig.id}`,
  zipOutput: `${__dirname}/${devDist}/zip/${cepConfig.displayName}_${cepConfig.version}`,
  packages: cepConfig.installModules || [],
};

// https://vitejs.dev/config/
export default defineConfig({
  define: { __HTB_BUILD__: JSON.stringify(buildId) },
  plugins: [
    svelte({ preprocess: sveltePreprocess({ typescript: true }) }), 
    {
      ...cep(config),
      config(_, { command }) {
        if (command === "serve" && action) runAction(config, action);
      },
      // In 2.2.3 the original hook always replaces a mismatched CEP link.
      generateBundle() {
        const panels = cepConfig.panels.map((panel) => ({
          ...cepConfig,
          ...panel,
          id: panel.id || `${cepConfig.id}.${panel.name}`,
        }));
        const extension = { ...cepConfig, panels };
        this.emitFile({
          type: "asset",
          fileName: "CSXS/manifest.xml",
          source: manifestTemplate(extension),
        });
        this.emitFile({
          type: "asset",
          fileName: ".debug",
          source: debugTemplate(extension).trim(),
        });
      },
    },
  ],
  resolve: {
    alias: [{ find: "@esTypes", replacement: path.resolve(__dirname, "src") }],
  },
  root,
  clearScreen: false,
  server: {
    port: cepConfig.port,
  },
  preview: {
    port: cepConfig.servePort,
  },

  build: {
    // Release ships minified and, per cep.config, without sourcemaps in the
    // packaged ZXP — the source is public under GPL-3.0, so the maps buy no
    // secrecy, but they do add ~570 kB to every install. Plain (non-package)
    // builds keep them, which is where day-to-day debugging happens.
    sourcemap: isDebugBuild
      ? true
      : isPackage
        ? cepConfig.zxp.sourceMap
        : cepConfig.build?.sourceMap,
    minify: !isDebugBuild,
    watch: {
      include: "src/jsx/**",
    },
    // commonjsOptions: {
    //   transformMixedEsModules: true,
    // },
    rollupOptions: {
      input,
      output: {
        manualChunks: {},
        // esModule: false,
        preserveModules: false,
        format: "cjs",
        entryFileNames: "assets/[name]-[hash].cjs",
        chunkFileNames: "assets/[name]-[hash].cjs",
      },
    },
    target: "chrome74",
    outDir,
  },
});

// rollup es3 build
const outPathExtendscript = path.join("dist", cepDist, "jsx", "index.js");
extendscriptConfig(
  `src/jsx/index.ts`,
  outPathExtendscript,
  cepConfig,
  extensions,
  isProduction,
  isPackage,
  buildId,
);
