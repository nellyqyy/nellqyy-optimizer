param([Parameter(Mandatory=$true)][string]$InstallPath)
$ErrorActionPreference = 'Stop'
# Only remove this application's tasks pointing at this exact installation.
$exe = [IO.Path]::GetFullPath((Join-Path $InstallPath 'NellqyyOptimizer.exe'))
foreach ($task in @(Get-ScheduledTask -TaskName 'NellqyyOptimizer-*' -ErrorAction SilentlyContinue)) {
    if (@($task.Actions).Count -eq 1 -and $task.Actions[0].Execute -eq $exe) {
        Unregister-ScheduledTask -TaskName $task.TaskName -TaskPath $task.TaskPath -Confirm:$false
    }
}
