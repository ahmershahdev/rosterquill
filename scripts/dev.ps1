[CmdletBinding()]
param([int]$Port = 5080, [switch]$SkipBuild, [switch]$SqlServer, [switch]$Mailpit)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$local = Join-Path $root '.local'
New-Item -ItemType Directory -Force $local | Out-Null
$dotnet = Get-Command dotnet -ErrorAction SilentlyContinue
if ($dotnet) { $dotnetPath = $dotnet.Source }
else { $dotnetPath = Join-Path $local 'dotnet\dotnet.exe' }
if (-not (Test-Path $dotnetPath)) { throw 'Install the .NET 10 SDK from https://dotnet.microsoft.com/download or use .local/dotnet.' }
$passwordFile = Join-Path $local 'demo-password.txt'
if (-not (Test-Path $passwordFile)) {
    $bytes = New-Object byte[] 24
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    [Convert]::ToBase64String($bytes) | Set-Content -Encoding ASCII -NoNewline $passwordFile
}
$env:Demo__Enabled = 'true'
$env:Demo__Password = (Get-Content -Raw $passwordFile).Trim()
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:ASPNETCORE_URLS = "http://127.0.0.1:$Port"
$env:Security__KeyDirectory = Join-Path $local $(if ($SqlServer) { 'sql-keys' } else { 'keys' })
$env:Database__Migrate = 'true'
if ($Mailpit) {
    $env:Email__Transport = 'Smtp'
    $env:Email__SmtpHost = '127.0.0.1'
    $env:Email__SmtpPort = '1025'
    $env:Email__InboxUrl = 'http://127.0.0.1:8025'
} else {
    $env:Email__Transport = 'Pickup'
    $env:Email__PickupDirectory = Join-Path $local 'mailbox'
    $env:Email__InboxUrl = ''
}
if (-not $env:Scanner__Host) { $env:Scanner__Host = '127.0.0.1' }
if (-not $env:Scanner__Port) { $env:Scanner__Port = '3310' }
if ($SqlServer) {
    $env:Database__Provider = 'SqlServer'
    $connectionFile = Join-Path $local 'sql-connection.txt'
    if (-not $env:ConnectionStrings__Rosterquill -and (Test-Path $connectionFile)) {
        $env:ConnectionStrings__Rosterquill = (Get-Content -Raw $connectionFile).Trim()
    }
    if (-not $env:ConnectionStrings__Rosterquill) { throw 'Set ConnectionStrings__Rosterquill for your development SQL Server.' }
} else {
    $env:Database__Provider = 'Sqlite'
    $env:ConnectionStrings__Rosterquill = "Data Source=$(Join-Path $local 'rosterquill.db');Default Timeout=15"
}
if (-not $SkipBuild) {
    Push-Location (Join-Path $root 'client')
    try {
        if (-not (Test-Path 'node_modules/@angular/cli')) { npm.cmd ci --ignore-scripts; if ($LASTEXITCODE) { throw 'Dependency installation failed.' } }
        npm.cmd run build
        if ($LASTEXITCODE) { throw 'Angular build failed.' }
    } finally { Pop-Location }
    & $dotnetPath build server/Rosterquill/Rosterquill.csproj --nologo
    if ($LASTEXITCODE) { throw '.NET build failed.' }
}
Write-Host "Rosterquill: http://127.0.0.1:$Port"
Write-Host "Demo account: admin@rosterquill.test"
Write-Host "First-time email verification demo: email-verification@rosterquill.test"
if ($Mailpit) { Write-Host 'Local email inbox: http://127.0.0.1:8025' }
else { Write-Host "Local email files: $env:Email__PickupDirectory" }
Write-Host "Generated local password: $passwordFile"
& $dotnetPath run --no-build --project server/Rosterquill/Rosterquill.csproj
exit $LASTEXITCODE
