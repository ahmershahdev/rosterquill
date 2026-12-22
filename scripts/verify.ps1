[CmdletBinding()]
param([int]$Port = 5081, [switch]$SkipBuild, [switch]$Browser, [switch]$SqlServer, [switch]$Captcha, [switch]$Email, [switch]$Mailpit, [switch]$Stress)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$dotnet = Get-Command dotnet -ErrorAction SilentlyContinue
$dotnetPath = if ($dotnet) { $dotnet.Source } else { Join-Path $root '.local/dotnet/dotnet.exe' }
if (-not (Test-Path $dotnetPath)) { throw 'Install the .NET 10 SDK.' }
$npm = if ($IsLinux -or $IsMacOS) { 'npm' } else { 'npm.cmd' }
$run = [Guid]::NewGuid().ToString('N')
$runDir = Join-Path $root ".local/verification/$run"
New-Item -ItemType Directory -Force $runDir | Out-Null
$env:RQ_TEST_URL = "http://127.0.0.1:$Port"
$env:RQ_TEST_PASSWORD = "Rq-test-$run"
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:ASPNETCORE_URLS = $env:RQ_TEST_URL
$env:Demo__Enabled = 'true'
$env:Demo__Password = $env:RQ_TEST_PASSWORD
$env:Security__KeyDirectory = Join-Path $runDir 'keys'
$env:Security__LoginPermitLimit = '60'
$env:Database__Migrate = 'true'
if ($Email -and $Captcha) { throw 'Run the email and CAPTCHA verification suites separately.' }
if ($Stress -and ($Browser -or $Captcha -or $Email)) { throw 'Run stress verification separately from browser, email and CAPTCHA suites.' }
$env:RQ_TEST_STRESS = if ($Stress) { '1' } else { '' }
$env:RQ_TEST_EMAIL = if ($Email) { '1' } else { '' }
$env:RQ_TEST_MAILBOX = Join-Path $runDir 'mailbox'
$env:Email__PickupDirectory = $env:RQ_TEST_MAILBOX
$env:Email__Transport = 'Pickup'
$env:Email__InboxUrl = ''
$env:RQ_TEST_EMAIL_INBOX = ''
if ($Mailpit) {
    $env:Email__Transport = 'Smtp'
    $env:Email__SmtpHost = '127.0.0.1'
    $env:Email__SmtpPort = '1025'
    $env:Email__InboxUrl = 'http://127.0.0.1:8025'
    $env:RQ_TEST_EMAIL_INBOX = 'http://127.0.0.1:8025'
}
if ($Captcha) {
    $env:RQ_TEST_CAPTCHA = '1'
    $env:RQ_CAPTCHA_PROVIDER_PORT = [string]($Port + 100)
    $env:Recaptcha__V3SiteKey = 'rq-test-v3-site'
    $env:Recaptcha__V2SiteKey = 'rq-test-v2-site'
    $env:Recaptcha__V3SecretKey = "fixture-v3-$run"
    $env:Recaptcha__V2SecretKey = "fixture-v2-$run"
    $env:Recaptcha__Hostname = 'rosterquill.test'
    $env:Recaptcha__DevelopmentVerificationEndpoint = "http://127.0.0.1:$env:RQ_CAPTCHA_PROVIDER_PORT/siteverify"
} else {
    $env:RQ_TEST_CAPTCHA = ''
    foreach ($key in 'V3SiteKey','V3SecretKey','V2SiteKey','V2SecretKey','DevelopmentVerificationEndpoint') {
        [Environment]::SetEnvironmentVariable("Recaptcha__$key", '', 'Process')
    }
}
if ($env:RQ_TEST_SCANNER -ne '1') { $env:Scanner__Host = '' }
if ($SqlServer) {
    if (-not $env:RQ_SQL_CONNECTION) { throw 'Set RQ_SQL_CONNECTION to a dedicated empty SQL Server verification database.' }
    $env:Database__Provider = 'SqlServer'
    $env:ConnectionStrings__Rosterquill = $env:RQ_SQL_CONNECTION
    $env:RQ_TEST_SQLITE_PATH = ''
} else {
    $env:Database__Provider = 'Sqlite'
    $env:ConnectionStrings__Rosterquill = "Data Source=$(Join-Path $runDir 'test.db');Default Timeout=15"
    $env:RQ_TEST_SQLITE_PATH = Join-Path $runDir 'test.db'
}
if (-not $SkipBuild) {
    Push-Location client
    try {
        if (-not (Test-Path node_modules/@angular/cli)) { & $npm ci --ignore-scripts; if ($LASTEXITCODE) { throw 'npm ci failed.' } }
        & $npm run build; if ($LASTEXITCODE) { throw 'Angular build failed.' }
    } finally { Pop-Location }
    & $dotnetPath build server/Rosterquill/Rosterquill.csproj --nologo
    if ($LASTEXITCODE) { throw '.NET build failed.' }
}
$server = Join-Path $root 'server/Rosterquill'
$arguments = @{FilePath=$dotnetPath;ArgumentList='"' + (Join-Path $server 'bin/Debug/net10.0/Rosterquill.dll') + '"';WorkingDirectory=$server;PassThru=$true}
if (-not ($IsLinux -or $IsMacOS)) { $arguments.WindowStyle = 'Hidden' }
# Restart the host between suites so independent journeys receive a fresh rate-limit window.
$phases = if ($Browser) { 'browser', 'api' } else { 'api' }
foreach ($phase in $phases) {
    $provider = $null
    $process = $null
    $arguments.RedirectStandardOutput = Join-Path $runDir "$phase-server.log"
    $arguments.RedirectStandardError = Join-Path $runDir "$phase-server-error.log"
    try {
        if ($Captcha) {
            $providerArgs = @{FilePath=(Get-Command node).Source;ArgumentList='tests/captcha-provider.mjs';WorkingDirectory=$root;PassThru=$true;RedirectStandardOutput=(Join-Path $runDir "$phase-captcha.log");RedirectStandardError=(Join-Path $runDir "$phase-captcha-error.log")}
            if (-not ($IsLinux -or $IsMacOS)) { $providerArgs.WindowStyle = 'Hidden' }
            $provider = Start-Process @providerArgs
        }
        $process = Start-Process @arguments
        $ready = $false
        for ($attempt = 0; $attempt -lt 90; $attempt++) {
            if ($process.HasExited) { throw "Server exited. See $runDir/$phase-server.log and $phase-server-error.log" }
            try { $response = Invoke-WebRequest -Uri $env:RQ_TEST_URL -UseBasicParsing -TimeoutSec 2; if ($response.StatusCode -eq 200) { $ready = $true; break } } catch { }
            Start-Sleep -Seconds 1
        }
        if (-not $ready) { throw 'Verification server failed to become ready.' }
        if ($phase -eq 'browser') {
            Push-Location client
            try {
                if ($Captcha) { & $npm run test:e2e -- --grep 'configured CAPTCHA' }
                elseif ($Email) { & $npm run test:e2e -- --grep 'local email verification' }
                else { & $npm run test:e2e }
                if ($LASTEXITCODE) { throw 'Browser tests failed.' }
            } finally { Pop-Location }
        } else {
            if ($Stress) { node --test tests/stress.test.mjs }
            elseif ($Captcha) { node --test tests/captcha.test.mjs }
            elseif ($Email) { node --test tests/email-verification.test.mjs }
            else { node --test tests/integration.test.mjs }
            if ($LASTEXITCODE) { throw "Integration tests failed. Logs: $runDir" }
        }
    } finally {
        if ($process -and -not $process.HasExited) { Stop-Process -Id $process.Id; $process.WaitForExit() }
        if ($provider -and -not $provider.HasExited) { Stop-Process -Id $provider.Id; $provider.WaitForExit() }
    }
}
Write-Host "Verification passed. Logs and isolated fixtures: $runDir"
