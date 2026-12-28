# Author: Dr. Huoston Rodrigues
# Website: https://huoston.art/
# Email: hello@huoston.art
# Version: 0.2.0
# Created: 2026-12-27
# Modified: 2026-12-27
# License: GPL-3.0-or-later
# SPDX-License-Identifier: GPL-3.0-or-later
$ErrorActionPreference = "Stop"
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $id = "P22_$(Get-Date -Format yyyyMMdd_HHmmss_fff)"
    $dir = New-Item -ItemType Directory -Path "LOCAL_DIAGNOSTICS/$id"
    $log = Join-Path $dir.FullName "run.log"
    $manifest = [ordered]@{
        schema_version = "1.0"
        run_id = $id
        status = "failed"
        started_at = (Get-Date).ToString("o")
        entrypoint = "pwsh.exe -NoProfile -File scripts/validate-composer.ps1"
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
    Copy-Item docs/expression-composer-gate.md "$dir/native-gate.md"
    Write-Host "Receipt: $dir"
    try {
        foreach ($step in "test", "typecheck:host", "typecheck:ui", "worker", "build:debug",
            "smoke:bundle", "check:es3", "easing", "composer", "build", "check:es3", "easing", "composer") {
            "## $step" | Tee-Object -FilePath $log -Append
            if (Get-Process -Name AfterFX -ErrorAction SilentlyContinue) {
                throw "Close After Effects before validation."
            }
            if ($step -eq "worker") {
                yarn.cmd --cwd telemetry typecheck 2>&1 | Tee-Object -FilePath $log -Append
            } elseif ($step -in "easing", "composer") {
                node "scripts/check-$step.mjs" 2>&1 | Tee-Object -FilePath $log -Append
            } else {
                yarn.cmd $step 2>&1 | Tee-Object -FilePath $log -Append
            }
            if ($LASTEXITCODE -ne 0) { throw "Failed $step (exit $LASTEXITCODE)" }
        }
        $manifest.build_id = (Select-String -Path $log -Pattern 'Generated composer checks passed (HTB-[a-f0-9]{12})' |
            Select-Object -Last 1).Matches[0].Groups[1].Value
        $manifest.status = "success"
    } catch {
        $manifest.errors = @($_.Exception.Message)
        throw
    } finally {
        $manifest.completed_at = (Get-Date).ToString("o")
        @(
            "# Expression Composer validation"
            ""
            "Automated checks — $($manifest.status). $($manifest.build_id)"
            "$($manifest.errors)"
            "See run.log for numerical, emitted source, substitute host, bridge and build checks."
            "Native playback and Undo remain pending. Follow native-gate.md."
        ) | Set-Content -Encoding utf8 "$dir/summary.md"
        $manifest | ConvertTo-Json -Depth 5 | Set-Content -Encoding utf8 "$dir/manifest.json"
    }
} finally {
    Pop-Location
}
