# Windows Mail Dock - Plugin ins Profil legen (Alternative zu "Add-on aus Datei installieren").
# Aufruf:  powershell -ExecutionPolicy Bypass -File install.ps1 [-ProfilePath <Profilordner>] [-Xpi <Pfad zur .xpi>]
# Ohne -ProfilePath wird ein portables Thunderbird gesucht (..\Data\profile oder ..\..\Data\profile).
# Thunderbird muss geschlossen sein. Beim ersten Mal fragt Thunderbird nach, ob das Add-on aktiviert werden soll.
param([string]$ProfilePath, [string]$Xpi)
$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot

if (-not $Xpi) {
    foreach ($cand in (Join-Path $src 'wm-compose-dock@local.xpi'), (Join-Path $src '..\dist\wm-compose-dock@local.xpi')) {
        if (Test-Path $cand) { $Xpi = $cand; break }
    }
}
if (-not $Xpi -or -not (Test-Path $Xpi)) { Write-Host 'XPI nicht gefunden. Erst build.ps1 ausfuehren oder -Xpi angeben.'; exit 1 }

if (-not $ProfilePath) {
    foreach ($rel in '..\Data\profile', '..\..\Data\profile') {
        $cand = Join-Path $src $rel
        if (Test-Path (Join-Path $cand 'prefs.js')) { $ProfilePath = $cand; break }
    }
}
if (-not $ProfilePath -or -not (Test-Path (Join-Path $ProfilePath 'prefs.js'))) {
    Write-Host 'Profil nicht gefunden. Bitte -ProfilePath angeben.'
    exit 1
}
if (Get-Process thunderbird -ErrorAction SilentlyContinue) {
    Write-Host 'Thunderbird laeuft noch. Bitte schliessen und erneut starten.'
    exit 1
}

$ext = Join-Path (Resolve-Path $ProfilePath).Path 'extensions'
New-Item -ItemType Directory -Force $ext | Out-Null
Copy-Item $Xpi (Join-Path $ext 'wm-compose-dock@local.xpi') -Force
# Startcache leeren, damit eine neue Version sicher geladen wird
Get-ChildItem (Resolve-Path $ProfilePath).Path -Directory -Filter 'startupCache*' | Remove-Item -Recurse -Force
Write-Host 'Plugin installiert. Thunderbird starten und das Add-on bei Nachfrage aktivieren.'
