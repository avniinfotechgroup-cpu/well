# Push well-management code to GitHub on branch "suraj"
# Usage:
#   1. Set your real repo URL once:
#        git remote set-url origin https://github.com/YOUR_USER/YOUR_REPO.git
#   2. Run:
#        powershell -ExecutionPolicy Bypass -File scripts/git-push-suraj.ps1

$ErrorActionPreference = 'Stop'

$gitCandidates = @(
  'C:\Program Files\Git\bin\git.exe',
  'C:\Program Files\Git\cmd\git.exe'
)

$git = $gitCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $git) {
  Write-Error 'Git not found. Install from https://git-scm.com/download/win'
}

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$branch = 'suraj'
$remoteUrl = & $git remote get-url origin 2>$null

if (-not $remoteUrl -or $remoteUrl -match 'USERNAME/REPOSITORY') {
  Write-Host ''
  Write-Host 'Remote origin is not configured.' -ForegroundColor Yellow
  Write-Host 'Run this first (replace with your real GitHub repo):' -ForegroundColor Yellow
  Write-Host '  git remote set-url origin https://github.com/YOUR_USER/YOUR_REPO.git' -ForegroundColor Cyan
  Write-Host ''
  exit 1
}

& $git checkout $branch 2>$null
if ($LASTEXITCODE -ne 0) {
  & $git checkout -b $branch
}

$status = & $git status --porcelain
if ($status) {
  & $git add -A
  & $git commit -m "Update well-management: auth, AI analysis, mentor assignment, MongoDB fixes"
}

Write-Host "Pushing branch '$branch' to $remoteUrl ..."
& $git push -u origin $branch

Write-Host 'Done.' -ForegroundColor Green
