param(
  [int[]]$Ports = @(4000, 5173, 5432, 6379)
)

$ErrorActionPreference = "SilentlyContinue"

foreach ($port in $Ports) {
  $connections = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
  $pids = $connections | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -and $_ -ne 0 }

  foreach ($processId in $pids) {
    try {
      $process = Get-Process -Id $processId -ErrorAction Stop
      Write-Host ("Liberando porta {0} (PID {1} - {2})" -f $port, $processId, $process.ProcessName)
      Stop-Process -Id $processId -Force -ErrorAction Stop
    } catch {
      Write-Host ("Nao foi possivel encerrar PID {0} na porta {1}" -f $processId, $port)
    }
  }
}
