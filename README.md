<div align="center">

![Windows Mail Dock icon](plugin/static/icons/icon-128.png)

# Thunderbird – Windows Mail Look

[![Download](https://img.shields.io/github/v/release/Chris2011/thunderbird-windows-mail?label=download&logo=thunderbird&logoColor=white)](https://github.com/Chris2011/thunderbird-windows-mail/releases/latest) [![CI](https://img.shields.io/github/actions/workflow/status/Chris2011/thunderbird-windows-mail/ci.yml?branch=main&label=CI)](https://github.com/Chris2011/thunderbird-windows-mail/actions/workflows/ci.yml) [![Thunderbird 140–153](https://img.shields.io/badge/Thunderbird-140--153-0a84ff?logo=thunderbird&logoColor=white)](https://www.thunderbird.net) [![License](https://img.shields.io/github/license/Chris2011/thunderbird-windows-mail)](LICENSE)

</div>

Makes Thunderbird look and behave like the Windows 10/11 **Mail** app (including Calendar and Contacts), in light and dark.
It is not a 1:1 clone: it is inspired by the simple way Windows Mail works and its clean design - which is, of course, a matter of taste.
Everything ships as one add-on, **Windows Mail Dock**:

- **Look** (option, on by default): dark blue navigation pane with "Accounts" and "Folders" sections, message cards with initials avatars grouped by date (Today, Yesterday, Last 7 Days, ...; collapsible), "All / Unread" tabs, "Format / Insert / Options" tabs when writing, flat lists, underline input fields, larger font, Mail/Calendar/Contacts/Tasks/Settings as a bar at the bottom left, optional background picture for the side panes, Calendar (month view) and Address Book in the same style, light and dark (follows Windows).
- **Behaviour**: new message / reply / forward opens right in the reading pane instead of a separate window (with a "Discard" button), a "Close" button for opened messages, a start page when no message is selected with your own list of pages as tabs (default: heise online / Developer / Security / Make; links open in the browser or, if you like, in Thunderbird with a back button), split view (click a message while writing: it opens next to the draft, width adjustable), collapsible left pane (icon rail, unread counts as bubbles) shared by Mail, Calendar and Address Book with one common width, hideable message list, short animations (300 ms) for collapsing panes and changing the month. The bottom bar always matches the width of the left pane; what does not fit moves into a kebab menu (⋮). Toolbar buttons of the message header and the compose window never wrap, overflow goes into a ⋮ menu. The top search (`Ctrl+K`) shows a live preview while you type, grouped into mails, contacts and events (arrow keys and Enter open a result, Enter alone runs the full search); clicking into the empty search already shows the newest mails, frequent contacts and upcoming events. Get Messages shows a spinner while Thunderbird syncs; if fetching fails, a notification shows the error and a possible fix.

Tested with Thunderbird 153 ESR on Windows 11.

## Screenshots

Demo profile with made-up data.

| | Light | Dark |
|---|---|---|
| Mail | ![Mail light](screenshots/mail-light.png) | ![Mail dark](screenshots/mail-dark.png) |
| Compose in the reading pane + split view | ![Compose light](screenshots/compose-light.png) | ![Compose dark](screenshots/compose-dark.png) |
| Collapsed pane, hidden message list | ![Compact light](screenshots/compact-light.png) | ![Compact dark](screenshots/compact-dark.png) |
| Calendar | ![Calendar light](screenshots/calendar-light.png) | ![Calendar dark](screenshots/calendar-dark.png) |
| Calendar with "Full Windows 10/11 Mail UI" (option) | ![Calendar Windows light](screenshots/calendar-windows-light.png) | ![Calendar Windows dark](screenshots/calendar-windows-dark.png) |
| Contacts | ![Contacts light](screenshots/contacts-light.png) | ![Contacts dark](screenshots/contacts-dark.png) |
| Background picture for the side panes (option) | ![Picture light](screenshots/picture-light.png) | ![Picture dark](screenshots/picture-dark.png) |
| Options | ![Options light](screenshots/options-light.png) | ![Options dark](screenshots/options-dark.png) |

## Compared with Windows Mail

| | Thunderbird with Windows Mail Dock | Windows 10 Mail |
|---|---|---|
| Mail, compose in the reading pane | ![Thunderbird](screenshots/compose-light.png) | ![Windows 10 Mail](https://upload.wikimedia.org/wikipedia/en/0/03/Windows_Mail.png) |
| Calendar | ![Thunderbird calendar](screenshots/calendar-light.png) | ![Windows 10 Calendar](https://upload.wikimedia.org/wikipedia/en/c/c1/Windows_10_Calendar.png) |
| Contacts | ![Thunderbird contacts](screenshots/contacts-light.png) | ![Windows 10 People](https://upload.wikimedia.org/wikipedia/en/d/de/MicrosoftPeople.png) |

Windows screenshots: © Microsoft, shown from Wikipedia ([Mail](https://en.wikipedia.org/wiki/File:Windows_Mail.png), [Calendar](https://en.wikipedia.org/wiki/File:Windows_10_Calendar.png), [People](https://en.wikipedia.org/wiki/File:MicrosoftPeople.png)) and not part of this repository.
Thunderbird has no "Focused / Other" inbox, so the add-on offers "All / Unread" tabs in that place.

## Install

Download `windows-mail-dock-<version>.xpi` from the [releases](https://github.com/Chris2011/thunderbird-windows-mail/releases) (or build it, see [plugin/README.md](plugin/README.md)).
In Thunderbird open *Add-ons and Themes → gear → Install Add-on From File…* and pick the `.xpi`.
Alternatively, with Thunderbird closed: `plugin\install.ps1 -ProfilePath "…"` puts the `.xpi` into the profile; Thunderbird asks on start whether to enable it.

Options (*Add-ons and Themes → Windows Mail Dock → Options*): "Full Windows 10/11 Mail UI experience" (off by default - the default design takes the liberty of optimising a few things; switched on, the calendar looks 1:1 like Windows Calendar), the Windows Mail look as a whole, a background picture for the side panes, avatars, the sender address next to the name, grouping by date, "All / Unread" tabs, folder pane headings, compose tabs, animations, writing in the reading pane, the start page with its list of pages and where its links open.
While it is on, the add-on also sets Thunderbird's defaults for font size 16, spacious density, vertical layout and cards view; your own settings for these always win.

Notes:

- The add-on is an **experiment add-on** with full access to Thunderbird. There is no other way to move the compose window into the reading pane.
- Compose in the reading pane: "Discard" closes without saving (it asks if something was written), `Ctrl+W` closes with the save prompt. If a new message is already open, "New Message" jumps to it.
- Log for troubleshooting: `<profile>\wm-dock.log`.
- Thunderbird updates may need an adjustment; the add-on declares the tested versions (`strict_max_version`).

### Look only, without the add-on

The look is plain CSS in [plugin/theme](plugin/theme/) and also works as `userChrome.css` / `userContent.css`, for example if you do not want an experiment add-on.
Download `windows-mail-look-theme-<version>.zip` from the releases, close Thunderbird and run:

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1 -ProfilePath "C:\path\to\thunderbird\profile"
```

Thunderbird shows the profile folder under *Help → Troubleshooting Information → Profile Folder*.
With **Thunderbird Portable** a double click on `install.cmd` is enough when the folder sits inside the portable folder (the script looks for `Data\profile` up to three levels up).
The script copies both files to `<profile>\chrome\` and sets the same Thunderbird preferences in `<profile>\user.js`.
If the add-on is installed as well, it notices the `userChrome.css` and does not load the look a second time.

Uninstall: delete `<profile>\chrome\userChrome.css` and `userContent.css`, and remove the block `// >>> Windows Mail Look` … `// <<< Windows Mail Look` from `<profile>\user.js`.

### Customise

Colours: change the `--wm-…` values at the top of `plugin/theme/userChrome.css` (and `userContent.css` for the address book). The first block is light, the block under `@media (prefers-color-scheme: dark)` is dark.
Font size and spacing: Thunderbird's own settings (`mail.uifontsize`, `mail.uidensity`). Do not change them via CSS, otherwise Thunderbird cuts off the message list.

## Repository layout

```
plugin/       add-on source (TypeScript), build script, install.ps1 – see plugin/README.md
plugin/theme/ the look: userChrome.css, userContent.css, standalone installer
screenshots/  images for this README
.github/      CI and release workflows
```

## License

[Apache License 2.0](LICENSE)

The add-on icon combines the Thunderbird logo (trademark of the Mozilla Foundation) and the Windows Mail logo (trademark of Microsoft). Both are not covered by the Apache License and belong to their owners; this project is not affiliated with or endorsed by either.
