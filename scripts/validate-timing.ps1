# Author: Dr. Huoston Rodrigues
# Website: https://huoston.art/
# SPDX-License-Identifier: GPL-3.0-or-later
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $id = "P25_TIMING_$(Get-Date -Format yyyyMMdd_HHmmss_fff)"
    $dir = New-Item -ItemType Directory -Path "LOCAL_DIAGNOSTICS/$id"
    $log = Join-Path $dir.FullName 'run.log'
    Write-Host "Receipt: $dir"
    $run = [ordered]@{
        schema_version = '1.0'
        run_id = $id
        entrypoint = 'pwsh.exe -NoProfile -File scripts/validate-timing.ps1'
        started_at = (Get-Date).ToString('o')
        status = 'failed'
        git_commit = (git rev-parse HEAD)
        dirty_worktree = [bool](git status --porcelain)
        environment = @{ node = (node --version); yarn = (yarn.cmd --version); pwsh = "$($PSVersionTable.PSVersion)" }
        commands = @()
        bundles = @()
        warnings = @('Controlled hosts only. Native After Effects acceptance and Undo pending.')
        errors = @()
        artifacts = @(
            @{ path = 'summary.md'; kind = 'summary' }
            @{ path = 'run.log'; kind = 'log' }
            @{ path = 'native-gate.md'; kind = 'manual' }
            @{ path = 'publication.json'; kind = 'publication' }
        )
    }
    function Invoke-TimingCheck([string]$program, [string[]]$arguments) {
        $command = "$program $($arguments -join ' ')"
        "## $command" | Tee-Object -FilePath $log -Append
        & $program @arguments 2>&1 | Tee-Object -FilePath $log -Append
        $code = $LASTEXITCODE
        $run.commands += @{ command = $command; exit_code = $code }
        "exit $code" | Tee-Object -FilePath $log -Append
        if ($code -ne 0) { throw "$command failed (exit $code)" }
    }
    try {
        Copy-Item docs/timing-gate.md "$dir/native-gate.md"
        @{ status = 'not published by validation'; local_head = $run.git_commit } |
            ConvertTo-Json | Set-Content "$dir/publication.json"
        Invoke-TimingCheck yarn.cmd test
        $tests = (Get-Content $log -Raw) -replace "`e\[[\d;]*m", ''
        if ($tests -notmatch 'Tests\s+(\d+) passed') { throw 'Missing full test count' }
        $run.tests_passed = [int]$Matches[1]
        Invoke-TimingCheck yarn.cmd typecheck:host
        Invoke-TimingCheck yarn.cmd typecheck:ui
        Invoke-TimingCheck yarn.cmd @('--cwd','telemetry','typecheck')
        foreach ($build in 'build:debug','build') {
            if (Get-Process -Name AfterFX -ErrorAction SilentlyContinue) { throw 'Close After Effects before building.' }
            if ($env:BOLT_DEBUG_BUILD -eq 'true' -or $env:ZIP_PACKAGE -eq 'true' -or $env:ZXP_PACKAGE -eq 'true') {
                throw 'Clear build overrides before validation.'
            }
            # Both official build scripts end with node scripts/check-dist.mjs.
            Invoke-TimingCheck yarn.cmd $build
            if ($build -eq 'build:debug') { Invoke-TimingCheck yarn.cmd smoke:bundle }
            Invoke-TimingCheck yarn.cmd check:es3
            foreach ($tool in 'easing','composer','align','anchor','timing') {
                Invoke-TimingCheck node "scripts/check-$tool.mjs"
            }
            Invoke-TimingCheck yarn.cmd @('test','src/bridge.test.ts','--mode','penner')
            $html = Get-Content dist/cep/main/index.html -Raw
            if ($html -notmatch 'src="\.\./(assets/[^"]+\.cjs)"') { throw 'Missing panel bundle' }
            $ui = "dist/cep/$($Matches[1])"
            $jsx = 'dist/cep/jsx/index.js'
            if ((Get-Content $ui -Raw) -notmatch 'HTB-[a-f0-9]{12}') { throw 'Missing UI identity' }
            $stamp = $Matches[0]
            if ($run.build_id -and $run.build_id -ne $stamp) { throw 'Build identity changed' }
            $run.build_id = $stamp
            $run.bundles += @{ build = $build; ui = $ui; host = $jsx; build_id = $stamp
                ui_sha256 = (Get-FileHash $ui).Hash; host_sha256 = (Get-FileHash $jsx).Hash }
            foreach ($token in 'Generated composer checks passed','Generated Penner checks passed',
                'Built Penner bridge passed','Generated Timing checks passed','Built Timing bridge passed') {
                if (@(Select-String -Path $log -SimpleMatch "$token $stamp").Count -ne $run.bundles.Count) {
                    throw "Missing $build result for $token $stamp"
                }
            }
        }
        $run.status = 'success'
    } catch {
        $run.errors = @($_.Exception.Message)
        throw
    } finally {
        $run.completed_at = (Get-Date).ToString('o')
        @(
            '# Timing validation'
            ""
            "Automated checks — $($run.status). Full tests passed — $($run.tests_passed). $($run.build_id)"
            "Commit $($run.git_commit). Dirty worktree — $($run.dirty_worktree)."
            "$($run.errors)"
            'See manifest.json for bundle paths, hashes and exit codes, run.log for command output and publication.json for Git evidence.'
            'The fixtures simulate all five actions. Straight 2D Position and independent temporal handles only for spatial edits.'
            'Native playback, panel layout and Undo remain pending. Follow native-gate.md.'
        ) | Set-Content "$dir/summary.md"
        $run | ConvertTo-Json -Depth 6 | Set-Content "$dir/manifest.json"
    }
} finally {
    Pop-Location
}
