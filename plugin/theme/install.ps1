# Windows Mail Look - install / repair the theme.
# Usage:  powershell -ExecutionPolicy Bypass -File install.ps1 [-ProfilePath <Thunderbird profile folder>]
# Without -ProfilePath a portable Thunderbird is looked up (..\Data\profile up to ..\..\..\Data\profile).
# Thunderbird must be closed.
param([string]$ProfilePath)
$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

if (-not $ProfilePath) {
    foreach ($rel in '..\Data\profile', '..\..\Data\profile', '..\..\..\Data\profile') {
        $cand = Join-Path $src $rel
        if (Test-Path (Join-Path $cand 'prefs.js')) { $ProfilePath = $cand; break }
    }
}
if (-not $ProfilePath -or -not (Test-Path (Join-Path $ProfilePath 'prefs.js'))) {
    Write-Host 'Profile not found. Please pass -ProfilePath (Thunderbird: Help > Troubleshooting Information > Profile Folder).'
    exit 1
}
$prof = (Resolve-Path $ProfilePath).Path

if (Get-Process thunderbird -ErrorAction SilentlyContinue) {
    Write-Host 'Thunderbird is still running. Please close it and run this again.'
    exit 1
}

# 1. Copy the stylesheets
$chrome = Join-Path $prof 'chrome'
New-Item -ItemType Directory -Force $chrome | Out-Null
Copy-Item (Join-Path $src 'userChrome.css'), (Join-Path $src 'userContent.css') $chrome -Force

# 2. user.js: replace our block, keep everything else
$userJs = Join-Path $prof 'user.js'
$block = @'
// >>> Windows Mail Look
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
user_pref("mail.pane_config.dynamic", 2);
user_pref("mail.threadpane.listview", 0);
user_pref("mail.threadpane.cardsview.rowcount", 2);
user_pref("mail.uifontsize", 16);
user_pref("mail.uidensity", 2);
// <<< Windows Mail Look
'@
$old = ''
if (Test-Path $userJs) { $old = [IO.File]::ReadAllText($userJs) }
$old = $old -replace '(?s)// >>> Windows Mail Look.*?// <<< Windows Mail Look', ''
$lines = $old -split "`r?`n" | Where-Object { $_.Trim() -ne '' -and $_ -notmatch 'windows-mail-look@local|extensions\.autoDisableScopes' }
[IO.File]::WriteAllText($userJs, ((@($lines) + $block) -join "`r`n") + "`r`n", $utf8)

# 3. Clean-up: remove autoDisableScopes from prefs.js (sideloaded add-ons need confirmation)
$prefsJs = Join-Path $prof 'prefs.js'
$pt = [IO.File]::ReadAllText($prefsJs) -replace '(?m)^user_pref\("extensions\.autoDisableScopes".*\r?\n?', ''
[IO.File]::WriteAllText($prefsJs, $pt, $utf8)

# 4. View: show the bottom bar and the folder pane header,
#    put the compose window over the reading pane and hide its menu bar
$xs = Join-Path $prof 'xulstore.json'
$j = if (Test-Path $xs) { [IO.File]::ReadAllText($xs) | ConvertFrom-Json } else { [pscustomobject]@{} }
function Set-XulValue($doc, $id, $attr, $value) {
    if (-not $j.$doc) { $j | Add-Member -NotePropertyName $doc -NotePropertyValue ([pscustomobject]@{}) }
    if (-not $j.$doc.$id) { $j.$doc | Add-Member -NotePropertyName $id -NotePropertyValue ([pscustomobject]@{}) }
    $j.$doc.$id | Add-Member -NotePropertyName $attr -NotePropertyValue $value -Force
}
$main = 'chrome://messenger/content/messenger.xhtml'
$compose = 'chrome://messenger/content/messengercompose/messengercompose.xhtml'
Set-XulValue $main 'spacesToolbar' 'hidden' 'false'
Set-XulValue $main 'folderPaneHeader' 'collapsed' 'false'
Set-XulValue $compose 'compose-toolbar-menubar2' 'autohide' 'true'
Add-Type -AssemblyName System.Windows.Forms
$wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$x = $wa.Left + [int]($wa.Width * 0.37); $y = $wa.Top + 56
foreach ($kv in @{ screenX = "$x"; screenY = "$y"; width = "$($wa.Right - $x)"; height = "$($wa.Bottom - $y)"; sizemode = 'normal' }.GetEnumerator()) {
    Set-XulValue $compose 'msgcomposeWindow' $kv.Key $kv.Value
}
[IO.File]::WriteAllText($xs, ($j | ConvertTo-Json -Depth 10 -Compress), $utf8)

Write-Host "Theme installed into $prof. Start Thunderbird now."
