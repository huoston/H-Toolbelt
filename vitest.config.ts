/**
 * Vitest configuration for H-Toolbelt.
 *
 * Keep the ExtendScript build and CEP packaging out of unit tests.
 *
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.1.0
 * Created: 2026-07-09
 * Modified: 2026-07-09
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.{test,spec}.ts"],
    // Vitest 2 forks write transformed modules to TEMP. On Windows Drive
    // mounts that transport can fail with EINVAL. Threads use message passing.
    pool: process.platform === "win32" ? "threads" : "forks",
    environment: "node",
  },
});
