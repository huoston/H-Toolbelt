# Author: Dr. Huoston Rodrigues
# Website: https://huoston.art/
# Email: hello@huoston.art
# License: GPL-3.0-or-later
# SPDX-License-Identifier: GPL-3.0-or-later

$ErrorActionPreference = "Stop"
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    foreach ($step in "test", "typecheck:host", "typecheck:ui", "build:debug", "smoke:bundle", "check:es3", "build", "check:es3") {
        if (Get-Process -Name AfterFX -ErrorAction SilentlyContinue) {
            throw "Save your work and close After Effects before validation."
        }
        yarn.cmd $step
        if ($LASTEXITCODE -ne 0) { throw "Failed yarn $step" }
        if ($step -eq "check:es3") {
            node scripts/check-easing.mjs
            if ($LASTEXITCODE -ne 0) { throw "Generated easing check failed" }
        }
    }
    Write-Host "Easing build checks passed. Native verification pending."
} finally {
    Pop-Location
}
