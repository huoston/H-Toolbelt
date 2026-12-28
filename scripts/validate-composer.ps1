# Author: Dr. Huoston Rodrigues
# Website: https://huoston.art/
# Email: hello@huoston.art
# Version: 0.2.0
# Created: 2026-12-27
# Modified: 2026-12-28
# License: GPL-3.0-or-later
# SPDX-License-Identifier: GPL-3.0-or-later
param([switch]$Align, [switch]$Penner)

$ErrorActionPreference = "Stop"
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $prefix = "P22"
    $gate = "docs/expression-composer-gate.md"
    $title = "Expression Composer"
    $entrypoint = "pwsh.exe -NoProfile -File scripts/validate-composer.ps1"
    $checks = @("check:es3", "easing", "composer")
    if ($Penner) {
        $prefix = "P24_PENNER"
        $gate = "docs/penner-gate.md"
        $title = "Penner easings"
        $entrypoint += " -Penner"
        $checks += "penner-bridge", "align", "anchor"
    } elseif ($Align) {
        $prefix = "P23_ALIGN_V2"
        $gate = "docs/align-gate.md"
        $title = "Align v2 and Anchor Point"
        $entrypoint += " -Align"
        $checks += "align", "anchor"
    }
    $id = "${prefix}_$(Get-Date -Format yyyyMMdd_HHmmss_fff)"
    $dir = New-Item -ItemType Directory -Path "LOCAL_DIAGNOSTICS/$id"
    $log = Join-Path $dir.FullName "run.log"
    $manifest = [ordered]@{
        schema_version = "1.0"
        run_id = $id
        status = "failed"
        started_at = (Get-Date).ToString("o")
        entrypoint = $entrypoint
        git_commit = (git rev-parse HEAD)
        dirty_worktree = [bool](git status --porcelain)
        environment = @{ node = (node --version); yarn = (yarn.cmd --version) }
        warnings = @("Native After Effects acceptance pending.")
        errors = @()
        artifacts = @(
            @{ path = "summary.md"; kind = "summary" }
            @{ path = "run.log"; kind = "log" }
            @{ path = "native-gate.md"; kind = "manual" }
        )
    }
    Copy-Item $gate "$dir/native-gate.md"
    if ($Align) { Get-Content docs/anchor-gate.md | Add-Content "$dir/native-gate.md" }
    Write-Host "Receipt: $dir"
    try {
        $steps = @("test", "typecheck:host", "typecheck:ui", "worker", "build:debug", "smoke:bundle") +
            $checks + @("build") + $checks
        foreach ($step in $steps) {
            "## $step" | Tee-Object -FilePath $log -Append
            if (Get-Process -Name AfterFX -ErrorAction SilentlyContinue) {
                throw "Close After Effects before validation."
            }
            if ($step -eq "worker") {
                yarn.cmd --cwd telemetry typecheck 2>&1 | Tee-Object -FilePath $log -Append
            } elseif ($step -eq "penner-bridge") {
                yarn.cmd test src/bridge.test.ts --mode penner 2>&1 | Tee-Object -FilePath $log -Append
            } elseif ($step -in "easing", "composer", "align", "anchor") {
                node "scripts/check-$step.mjs" 2>&1 | Tee-Object -FilePath $log -Append
            } else {
                yarn.cmd $step 2>&1 | Tee-Object -FilePath $log -Append
            }
            if ($LASTEXITCODE -ne 0) { throw "Failed $step (exit $LASTEXITCODE)" }
        }
        $manifest.build_id = (Select-String -Path $log -Pattern 'Generated composer checks passed (HTB-[a-f0-9]{12})' |
            Select-Object -Last 1).Matches[0].Groups[1].Value
        if ($Penner) {
            foreach ($check in "Generated Penner checks passed", "Built Penner bridge passed") {
                if (@(Select-String -Path $log -SimpleMatch "$check $($manifest.build_id)").Count -ne 2) {
                    throw "Missing matching debug and release results for $check"
                }
            }
        }
        $manifest.status = "success"
    } catch {
        $manifest.errors = @($_.Exception.Message)
        throw
    } finally {
        $manifest.completed_at = (Get-Date).ToString("o")
        @(
            "# $title validation"
            ""
            "Automated checks — $($manifest.status). $($manifest.build_id)"
            "$($manifest.errors)"
            "See run.log for numerical, emitted source, substitute host, bridge and build checks."
            "Native behavior and Undo remain pending. Follow native-gate.md."
        ) | Set-Content -Encoding utf8 "$dir/summary.md"
        $manifest | ConvertTo-Json -Depth 5 | Set-Content -Encoding utf8 "$dir/manifest.json"
    }
} finally {
    Pop-Location
}
