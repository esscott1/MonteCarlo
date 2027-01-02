# Is another session on this machine building or testing? CLAUDE.md, "One build or test run at a time".
#   pwsh -NoProfile -File tools/machine-busy/machine-busy.ps1                    checks once
#   pwsh -NoProfile -File tools/machine-busy/machine-busy.ps1 -WaitMinutes 10    checks every minute, 10 minutes at most
# Exit 0: free. Exit 1: busy (the processes are listed). It only reads the process list; it never stops anything.
param([int]$WaitMinutes = 0)

function Get-OtherRun {
    $all = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, CommandLine
    $byId = @{}
    foreach ($process in $all) { $byId[[int]$process.ProcessId] = $process }

    # A process's id and its parents' ids, nearest first. A reused id could loop, so each is visited once.
    function Get-Lineage([int]$id) {
        $seen = [System.Collections.Generic.List[int]]::new()
        while ($byId.ContainsKey($id) -and -not $seen.Contains($id)) {
            $seen.Add($id)
            $id = [int]$byId[$id].ParentProcessId
        }
        $seen
    }

    # This session is the nearest claude.exe above this script; whatever it started is its own. Run by hand,
    # with no claude.exe above, only this script's own process is.
    $session = Get-Lineage $PID | Where-Object { $byId[$_].Name -eq 'claude.exe' } | Select-Object -First 1
    if (-not $session) { $session = $PID }

    foreach ($process in $all) {
        $line = [string]$process.CommandLine
        $what = switch -Regex ($process.Name) {
            '^(testhost|vstest\.console)' { 'a .NET test run'; break }
            '^MonteCarloSimulation\.StrategyLab\.exe$' { 'the Strategy Lab'; break }
            # The verb right after dotnet. Build workers, the compiler server, the editor's language servers
            # and "dotnet run" of the web app are left out: they sit idle for a long time.
            '^dotnet(\.exe)?$' {
                if ($line -match '^("[^"]*"|\S+)\s+(build|test|publish|pack|msbuild|vstest)\b') { "dotnet $($Matches[2])" }
                elseif ($line -match '^("[^"]*"|\S+)\s+run\b.*StrategyLab') { 'the Strategy Lab' }
                break
            }
            # Not --ui: that window stays open with nothing running.
            '^node(\.exe)?$' {
                if ($line -match 'playwright[\\/](test[\\/])?cli\.js"?\s+test\b' -and $line -notmatch '\s--ui\b') { 'the browser tests' }
                break
            }
        }
        if ($what -and (Get-Lineage ([int]$process.ProcessId)) -notcontains $session) {
            [pscustomobject]@{ Id = $process.ProcessId; What = $what; CommandLine = $line }
        }
    }
}

for ($minute = 0; ; $minute++) {
    $others = @(Get-OtherRun)
    if ($others.Count -eq 0) { 'Free: no other build or test run on this machine.'; exit 0 }
    "Busy after $minute min:"
    $others | ForEach-Object { "  $($_.Id)  $($_.What)  $($_.CommandLine)" }
    if ($minute -ge $WaitMinutes) { exit 1 }
    Start-Sleep -Seconds 60
}
