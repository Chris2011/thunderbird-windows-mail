# Thunderbird – Windows Mail Look

Thunderbird im Stil der Windows-10/11-App **Mail** (inkl. Kalender und Kontakte), hell und dunkel.
Zwei unabhängige Teile – einzeln oder zusammen nutzbar:

| Teil | Was es macht |
|---|---|
| **[Theme](theme/)** (`userChrome.css` + `userContent.css`) | Optik: blaue Navigationsleiste, flache Listen, Linien-Eingabefelder, größere Schrift, Mail/Kalender/Kontakte/Aufgaben/Einstellungen als Leiste unten links, Kalender und Adressbuch im gleichen Stil, Light + Dark (folgt Windows). |
| **[Plugin](plugin/)** „Windows Mail Dock“ | Verhalten: Neue Mail / Antworten / Weiterleiten öffnet direkt im Lesebereich statt in einem eigenen Fenster (mit „Verwerfen“), „Schließen“-Knopf für geöffnete Mails, heise-Startseite mit Umschaltleiste (heise online, Developer, Security, Make), wenn keine Mail gewählt ist. Mit dem Theme: die Leiste unten ist immer so breit wie die linke Leiste des aktiven Tabs (Ordner, Kalender, Adressbücher), Einstellungen und alles, was nicht mehr hineinpasst, liegen im Kebab-Menü (⋮). Split-Ansicht: Mail anklicken, während ein Entwurf offen ist, zeigt sie daneben (Breite per Griff ziehbar). Die linke Leiste (Ordner, Kalender, Adressbücher) klappt per ☰ zur Symbol-Leiste ein – in allen Bereichen gemeinsam und überall gleich breit (Ziehen in einem Bereich gilt für alle); die Mail-Liste lässt sich per Knopf daneben ausblenden. Knöpfe in Mail-Kopfzeile und Entwurf brechen nicht um, Überzähliges wandert ins ⋮-Menü. |

Getestet mit Thunderbird 153 (ESR) unter Windows 11.

## Screenshots

Demo-Profil mit erfundenen Daten.

| | Hell | Dunkel |
|---|---|---|
| Mail | ![Mail hell](screenshots/mail-light.png) | ![Mail dunkel](screenshots/mail-dark.png) |
| Verfassen im Lesebereich (Plugin) | | ![Verfassen dunkel](screenshots/compose-dark.png) |
| Kalender | ![Kalender hell](screenshots/calendar-light.png) | ![Kalender dunkel](screenshots/calendar-dark.png) |
| Kontakte | ![Kontakte hell](screenshots/contacts-light.png) | ![Kontakte dunkel](screenshots/contacts-dark.png) |

## Theme installieren

Thunderbird schließen, dann:

```powershell
powershell -ExecutionPolicy Bypass -File theme\install.ps1 -ProfilePath "C:\Pfad\zum\Thunderbird-Profil"
```

Den Profilordner zeigt Thunderbird unter *Hilfe → Informationen zur Fehlerbehebung → Profilordner*.
Bei **Thunderbird Portable** reicht ein Doppelklick auf `theme\install.cmd`, wenn der Repo-Ordner im Portable-Ordner liegt (das Skript sucht `..\Data\profile` bzw. `..\..\Data\profile`).

Das Skript

- kopiert `userChrome.css` und `userContent.css` nach `<Profil>\chrome\`,
- setzt in `<Profil>\user.js`: Stylesheets aktiv, senkrechtes Layout, Kartenansicht, Schriftgröße 16, große Abstände,
- blendet die Leiste unten links und die Ordner-Kopfzeile ein, legt das Verfassen-Fenster rechts über den Lesebereich und blendet dort die Menüleiste aus (Alt zeigt sie).

Farben ändern: oben in `theme/userChrome.css` (und für das Adressbuch in `theme/userContent.css`) die Werte `--wm-…`; erster Block = hell, Block unter `@media (prefers-color-scheme: dark)` = dunkel.
Schriftgröße/Abstände: `mail.uifontsize` / `mail.uidensity` in `theme/install.ps1` – nicht per CSS, sonst schneidet Thunderbird die Mail-Liste ab.

Entfernen: `<Profil>\chrome\userChrome.css` und `userContent.css` löschen, in `<Profil>\user.js` den Block `// >>> Windows Mail Look` … `// <<< Windows Mail Look` löschen.

## Plugin installieren

```powershell
powershell -ExecutionPolicy Bypass -File build.ps1
```

erzeugt `dist\wm-compose-dock@local.xpi`. Dann in Thunderbird *Add-ons und Themes → Zahnrad → Add-on aus Datei installieren…* und die `.xpi` wählen.
Alternativ (Thunderbird geschlossen): `plugin\install.ps1 -ProfilePath "…"` legt die `.xpi` ins Profil; Thunderbird fragt beim Start, ob es aktiviert werden soll.

Hinweise:

- Das Plugin ist ein **Experiment-Add-on** mit vollem Zugriff auf Thunderbird (anders lässt sich das Verfassen-Fenster nicht in den Lesebereich holen). Es ist nicht signiert; Thunderbird erlaubt das.
- Verfassen im Lesebereich: „Verwerfen“ schließt ohne zu speichern (fragt nach, wenn schon etwas geschrieben wurde), `Strg+W` schließt mit Speichern-Abfrage. Ist schon ein Entwurf offen oder ein anderer Tab aktiv, öffnet Thunderbird wie gewohnt ein Fenster.
- Links auf den heise-Seiten öffnen sich im Standardbrowser.
- Protokoll für Fehlersuche: `<Profil>\wm-dock.log`.
- Nach Thunderbird-Updates kann eine Anpassung nötig sein.

## Aufbau

```
theme/    userChrome.css, userContent.css, install.ps1, install.cmd
plugin/   manifest.json, background.js, schema.json, implementation.js, install.ps1
build.ps1 baut dist/wm-compose-dock@local.xpi
```

## Lizenz

[MIT](LICENSE)
