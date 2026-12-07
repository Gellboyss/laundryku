$ErrorActionPreference = "Stop"

param(
    [Parameter(Mandatory = $true)]
    [string]$MysqlPassword,

    [Parameter(Mandatory = $false)]
    [string]$OutputDirectory = ".\backups"
)

if (-not (Test-Path -LiteralPath $OutputDirectory)) {
    New-Item -ItemType Directory -Path $OutputDirectory | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$fileName = "laundryku-$timestamp.sql"
$outputPath = Join-Path $OutputDirectory $fileName

docker compose exec -T mysql mysqldump `
    --user=laundryku `
    "--password=$MysqlPassword" `
    --single-transaction `
    --routines `
    --events `
    laundryku | Set-Content -LiteralPath $outputPath -Encoding ASCII

Write-Output "Database backup created: $outputPath"
