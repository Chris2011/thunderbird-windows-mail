# Baut das Plugin als dist\wm-compose-dock@local.xpi
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$out = Join-Path $dist 'wm-compose-dock@local.xpi'
Remove-Item $out -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open($out, 'Create')
try {
    foreach ($f in 'manifest.json', 'background.js', 'schema.json', 'implementation.js') {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $root "plugin\$f"), $f) | Out-Null
    }
} finally {
    $zip.Dispose()
}
Write-Host "Gebaut: $out"
