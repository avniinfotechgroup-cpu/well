# Push all code to Sir Ankush GitHub repo
# Repo: https://github.com/Ankush11903/well.git
# Branch: ankush

$ErrorActionPreference = 'Stop'
$git = 'C:\Program Files\Git\bin\git.exe'
if (-not (Test-Path $git)) { $git = 'git' }

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$remote = 'https://github.com/Ankush11903/well.git'
$branch = 'newwwwww'

& $git remote set-url origin $remote
& $git checkout $branch 2>$null
if ($LASTEXITCODE -ne 0) {
  & $git checkout -b $branch
}

$status = & $git status --porcelain
if ($status) {
  & $git add -A
  & $git commit -m "Well management full codebase - Ankush branch update"
}

Write-Host "Pushing to $remote (branch: $branch) ..."
Write-Host "NOTE: GitHub login must be for account Ankush11903 (or collaborator access)."
& $git push -u origin $branch
& $git push origin suraj 2>$null
& $git push origin master 2>$null

Write-Host 'Push complete.' -ForegroundColor Green
