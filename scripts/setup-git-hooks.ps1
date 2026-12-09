Param(
  [switch]$AllRepos
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$GitleaksVersion = "8.30.1"

function Find-Gitleaks {
  $cmd = Get-Command gitleaks -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = @(
    (Join-Path $HOME "scoop\shims\gitleaks.exe"),
    (Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links\gitleaks.exe"),
    (Join-Path $env:LOCALAPPDATA "gitleaks\gitleaks.exe")
  )
  foreach ($p in $candidates) {
    if ($p -and (Test-Path $p)) { return $p }
  }
  return $null
}

function Install-GitleaksIfNeeded {
  $existing = Find-Gitleaks
  if ($existing) {
    Write-Host "✅ 已检测到 gitleaks: $existing"
    return
  }

  if (Get-Command winget -ErrorAction SilentlyContinue) {
    Write-Host "正在通过 winget 安装 gitleaks..."
    try {
      winget install --id Gitleaks.Gitleaks -e --accept-source-agreements --accept-package-agreements --silent | Out-Null
    } catch {
      Write-Warning "winget 安装失败，将尝试直接下载官方 Release..."
    }
    $existing = Find-Gitleaks
    if ($existing) {
      Write-Host "✅ gitleaks 安装完成: $existing"
      return
    }
  }

  if (Get-Command scoop -ErrorAction SilentlyContinue) {
    Write-Host "正在通过 scoop 安装 gitleaks..."
    try {
      scoop install gitleaks | Out-Null
    } catch {}
    $existing = Find-Gitleaks
    if ($existing) {
      Write-Host "✅ gitleaks 安装完成: $existing"
      return
    }
  }

  $arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x32" }
  $installDir = Join-Path $env:LOCALAPPDATA "gitleaks"
  New-Item -ItemType Directory -Force -Path $installDir | Out-Null
  $zipUrl = "https://github.com/gitleaks/gitleaks/releases/download/v$GitleaksVersion/gitleaks_${GitleaksVersion}_windows_${arch}.zip"
  $checksumUrl = "https://github.com/gitleaks/gitleaks/releases/download/v$GitleaksVersion/gitleaks_${GitleaksVersion}_checksums.txt"
  $zipPath = Join-Path $env:TEMP "gitleaks_${GitleaksVersion}_windows_${arch}.zip"
  $checksumPath = Join-Path $env:TEMP "gitleaks_${GitleaksVersion}_checksums.txt"

  Write-Host "正在下载 gitleaks v$GitleaksVersion ($arch)..."
  Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath -UseBasicParsing
  Invoke-WebRequest -Uri $checksumUrl -OutFile $checksumPath -UseBasicParsing

  $expectedLine = Get-Content $checksumPath | Where-Object { $_ -match "gitleaks_${GitleaksVersion}_windows_${arch}\.zip$" } | Select-Object -First 1
  if (-not $expectedLine) {
    throw "未能在 checksums.txt 中找到 Windows 安装包校验和"
  }
  $expectedHash = ($expectedLine -split "\s+")[0].ToLowerInvariant()
  $actualHash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($actualHash -ne $expectedHash) {
    Remove-Item -Force $zipPath, $checksumPath -ErrorAction SilentlyContinue
    throw "gitleaks 安装包 SHA256 校验失败！"
  }

  Expand-Archive -Path $zipPath -DestinationPath $installDir -Force
  Remove-Item -Force $zipPath, $checksumPath -ErrorAction SilentlyContinue

  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  if (-not $userPath) { $userPath = "" }
  if ($userPath -notlike "*$installDir*") {
    $newPath = if ($userPath) { "$userPath;$installDir" } else { $installDir }
    [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
  }
  if ($env:Path -notlike "*$installDir*") {
    $env:Path = "$env:Path;$installDir"
  }
  Write-Host "✅ gitleaks 已下载校验并安装到: $installDir"
}

function Enable-RepoHook($dir) {
  if (-not (Test-Path (Join-Path $dir ".git"))) {
    Write-Host "跳过（非 Git 仓库）：$dir"
    return
  }
  $hookFile = Join-Path $dir ".githooks\pre-commit"
  if (-not (Test-Path $hookFile)) {
    Write-Host "跳过（缺少 .githooks\pre-commit）：$dir"
    return
  }
  git -C $dir config --local core.hooksPath .githooks
  $configured = git -C $dir config --local --get core.hooksPath
  Write-Host "✅ 已启用 pre-commit hook ($dir): core.hooksPath=$configured"
}

Install-GitleaksIfNeeded
Enable-RepoHook $RepoRoot

if ($AllRepos) {
  $parentDir = Split-Path -Parent $RepoRoot
  foreach ($sibling in @("My-Knowledge-Library", "esmorang-agent-hub", "mcs-personal-site", "mcs-card-orders")) {
    $target = Join-Path $parentDir $sibling
    if ($target -ne $RepoRoot -and (Test-Path $target)) {
      Enable-RepoHook $target
    }
  }
}

$gl = Find-Gitleaks
if ($gl) {
  & $gl version
}
