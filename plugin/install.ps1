# Windows Mail Dock - put the add-on into a Thunderbird profile (alternative to "Install Add-on From File").
# Usage:  powershell -ExecutionPolicy Bypass -File install.ps1 [-ProfilePath <profile folder>] [-Xpi <path to .xpi>]
# Without -ProfilePath a portable Thunderbird is looked up (..\Data\profile or ..\..\Data\profile).
# Without -Xpi the newest release package next to this script or in artifacts\ is used (build: npm run package).
# Thunderbird must be closed. On the first start Thunderbird asks whether to enable the add-on.
param([string]$ProfilePath, [string]$Xpi)
$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot
$id = 'windows-mail-dock@chris2011.github.io'

if (-not $Xpi) {
    $Xpi = Get-ChildItem $src, (Join-Path $src 'artifacts') -Filter 'windows-mail-dock-*.xpi' -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -notlike '*-dev.xpi' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $Xpi -or -not (Test-Path $Xpi)) { Write-Host 'XPI not found. Run "npm run package" first or pass -Xpi.'; exit 1 }

if (-not $ProfilePath) {
    foreach ($rel in '..\Data\profile', '..\..\Data\profile') {
        $cand = Join-Path $src $rel
        if (Test-Path (Join-Path $cand 'prefs.js')) { $ProfilePath = $cand; break }
    }
}
if (-not $ProfilePath -or -not (Test-Path (Join-Path $ProfilePath 'prefs.js'))) {
    Write-Host 'Profile not found. Please pass -ProfilePath (Thunderbird: Help > Troubleshooting Information > Profile Folder).'
    exit 1
}
if (Get-Process thunderbird -ErrorAction SilentlyContinue) {
    Write-Host 'Thunderbird is still running. Please close it and run this again.'
    exit 1
}

$prof = (Resolve-Path $ProfilePath).Path
$ext = Join-Path $prof 'extensions'
New-Item -ItemType Directory -Force $ext | Out-Null
# Pre-1.0 builds used a different add-on ID
Remove-Item (Join-Path $ext 'wm-compose-dock@local.xpi') -ErrorAction SilentlyContinue
Copy-Item $Xpi (Join-Path $ext "$id.xpi") -Force
# Clear the startup cache so a new version is loaded for sure
Get-ChildItem $prof -Directory -Filter 'startupCache*' | Remove-Item -Recurse -Force
Write-Host "Installed $(Split-Path $Xpi -Leaf) into $prof. Start Thunderbird and enable the add-on when asked."
