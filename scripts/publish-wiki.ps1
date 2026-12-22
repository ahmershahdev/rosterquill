param(
    [switch]$Push
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$repoName = gh repo view (git -C $repoRoot remote get-url origin) --json nameWithOwner --jq .nameWithOwner
if ($LASTEXITCODE -ne 0 -or -not $repoName) {
    throw 'Could not resolve the GitHub repository.'
}

$wikiUrl = "https://github.com/$repoName.wiki.git"
$repoUrl = "https://github.com/$repoName"
$pages = @('Home.md', 'Getting-Started.md', 'Architecture.md', 'Workflows.md', 'Security.md', 'Caching.md', 'Verification.md', 'Academic-Project.md', '_Sidebar.md')
$screenshots = @('landing.jpg', 'email-verification.jpg', 'overview.jpg', 'students.jpg')
$sources = @($pages | ForEach-Object { "docs/wiki/$_" })
$sources += @($screenshots | ForEach-Object { "docs/screenshots/$_" })
$sources += 'server/Rosterquill/wwwroot/favicon.svg'

if ($Push) {
    git -C $repoRoot fetch origin main --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Could not fetch the reviewed default branch.' }
    git -C $repoRoot diff --quiet origin/main -- @sources
    if ($LASTEXITCODE -ne 0) { throw 'Wiki source differs from origin/main. Submit and merge its changes through a pull request first.' }
    foreach ($source in $sources) {
        git -C $repoRoot cat-file -e "origin/main:$source"
        if ($LASTEXITCODE -ne 0) { throw "Wiki source has not been reviewed on origin/main: $source" }
    }
}

$wikiClone = Join-Path ([IO.Path]::GetTempPath()) ("wiki-" + [guid]::NewGuid().ToString('N'))
git clone $wikiUrl $wikiClone
if ($LASTEXITCODE -ne 0) {
    throw "The native wiki repository is unavailable or uninitialized. Keep the repository private and use docs/wiki/README.md until native wiki access is available."
}

$assetDir = Join-Path $wikiClone 'assets'
New-Item -ItemType Directory -Force $assetDir | Out-Null
Copy-Item -LiteralPath (Join-Path $repoRoot 'server/Rosterquill/wwwroot/favicon.svg') -Destination (Join-Path $assetDir 'favicon.svg')
foreach ($screenshot in $screenshots) {
    Copy-Item -LiteralPath (Join-Path $repoRoot "docs/screenshots/$screenshot") -Destination (Join-Path $assetDir $screenshot)
}
foreach ($page in $pages) {
    $body = [IO.File]::ReadAllText((Join-Path $repoRoot "docs/wiki/$page"))
    $body = $body.Replace('../../server/Rosterquill/wwwroot/favicon.svg', 'assets/favicon.svg')
    foreach ($screenshot in $screenshots) {
        $body = $body.Replace("../screenshots/$screenshot", "assets/$screenshot")
    }
    $body = $body.Replace('](../screenshots/)', "]($repoUrl/tree/main/docs/screenshots)")
    $body = $body.Replace('](../../README.md)', "]($repoUrl/blob/main/README.md)")
    $body = $body.Replace('](../../SECURITY.md)', "]($repoUrl/blob/main/SECURITY.md)")
    $body = [regex]::Replace($body, '\]\(\.\./([a-zA-Z0-9_-]+\.md)\)', {
        param($match)
        return "]($repoUrl/blob/main/docs/$($match.Groups[1].Value))"
    })
    foreach ($target in $pages) {
        $title = [IO.Path]::GetFileNameWithoutExtension($target)
        $body = $body.Replace("]($target)", "]($title)")
    }
    [IO.File]::WriteAllText((Join-Path $wikiClone $page), $body, [Text.UTF8Encoding]::new($false))
}
git -C $wikiClone status --short
if (-not $Push) {
    Write-Output "Preview prepared at $wikiClone. Run with -Push to publish."
    return
}

git -C $wikiClone add -- @pages assets
if ($LASTEXITCODE -ne 0) { throw 'Wiki staging failed.' }

git -C $wikiClone diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
    Write-Output "Wiki is already current: https://github.com/$repoName/wiki"
    return
}
if ($LASTEXITCODE -ne 1) { throw 'Could not inspect wiki changes.' }

$revision = git -C $repoRoot rev-parse --short origin/main
git -C $wikiClone commit -m "docs: mirror PR-reviewed wiki from $revision"
if ($LASTEXITCODE -ne 0) { throw 'Wiki commit failed.' }
git -C $wikiClone push
if ($LASTEXITCODE -ne 0) { throw 'Wiki push failed.' }

Write-Output "Published https://github.com/$repoName/wiki"
