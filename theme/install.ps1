# Windows Mail Look - Theme installieren / reparieren.
# Aufruf:  powershell -ExecutionPolicy Bypass -File install.ps1 [-ProfilePath <Thunderbird-Profilordner>]
# Ohne -ProfilePath wird ein portables Thunderbird gesucht (..\Data\profile oder ..\..\Data\profile).
# Thunderbird muss geschlossen sein.
param([string]$ProfilePath)
$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

if (-not $ProfilePath) {
    foreach ($rel in '..\Data\profile', '..\..\Data\profile') {
        $cand = Join-Path $src $rel
        if (Test-Path (Join-Path $cand 'prefs.js')) { $ProfilePath = $cand; break }
    }
}
if (-not $ProfilePath -or -not (Test-Path (Join-Path $ProfilePath 'prefs.js'))) {
    Write-Host 'Profil nicht gefunden. Bitte -ProfilePath angeben (Thunderbird: Hilfe > Informationen zur Fehlerbehebung > Profilordner).'
    exit 1
}
$prof = (Resolve-Path $ProfilePath).Path

if (Get-Process thunderbird -ErrorAction SilentlyContinue) {
    Write-Host 'Thunderbird laeuft noch. Bitte schliessen und erneut starten.'
    exit 1
}

# 1. CSS kopieren
$chrome = Join-Path $prof 'chrome'
New-Item -ItemType Directory -Force $chrome | Out-Null
Copy-Item (Join-Path $src 'userChrome.css'), (Join-Path $src 'userContent.css') $chrome -Force

# 2. user.js: eigenen Block ersetzen, Rest behalten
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

# 3. Altlast: autoDisableScopes aus prefs.js entfernen (Add-ons im Profilordner erst nach Nachfrage)
$prefsJs = Join-Path $prof 'prefs.js'
$pt = [IO.File]::ReadAllText($prefsJs) -replace '(?m)^user_pref\("extensions\.autoDisableScopes".*\r?\n?', ''
[IO.File]::WriteAllText($prefsJs, $pt, $utf8)

# 4. Ansicht: Leiste Mail/Kalender/... und Ordner-Kopfzeile einblenden,
#    Verfassen-Fenster rechts ueber den Lesebereich, Menueleiste dort ausblenden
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

Write-Host "Theme installiert in $prof. Thunderbird jetzt starten."
