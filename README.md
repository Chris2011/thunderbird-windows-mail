<img src="plugin/static/icons/icon.svg" width="96" align="right" alt="">

# Thunderbird – Windows Mail Look

Makes Thunderbird look and behave like the Windows 10/11 **Mail** app (including Calendar and Contacts), in light and dark.
It consists of two independent parts that can be used on their own or together:

| Part | What it does |
|---|---|
| **[Theme](theme/)** (`userChrome.css` + `userContent.css`) | Look: blue navigation pane, flat lists, underline input fields, larger font, Mail/Calendar/Contacts/Tasks/Settings as a bar at the bottom left, Calendar and Address Book in the same style, light and dark (follows Windows). |
| **[Add-on](plugin/)** "Windows Mail Dock" | Behaviour: new message / reply / forward opens right in the reading pane instead of a separate window (with a "Discard" button), a "Close" button for opened messages, a start page with heise online / Developer / Security / Make when no message is selected (links open in the browser), split view (click a message while writing: it opens next to the draft, width adjustable), collapsible left pane (icon rail) shared by Mail, Calendar and Address Book with one common width, hideable message list. With the theme the bottom bar always matches the width of the left pane; what does not fit moves into a kebab menu (⋮). Toolbar buttons of the message header and the compose window never wrap, overflow goes into a ⋮ menu. |

Tested with Thunderbird 153 ESR on Windows 11.

## Screenshots

Demo profile with made-up data.

| | Light | Dark |
|---|---|---|
| Mail | ![Mail light](screenshots/mail-light.png) | ![Mail dark](screenshots/mail-dark.png) |
| Compose in the reading pane + split view (add-on) | ![Compose light](screenshots/compose-light.png) | ![Compose dark](screenshots/compose-dark.png) |
| Collapsed pane, hidden message list (add-on) | ![Compact light](screenshots/compact-light.png) | ![Compact dark](screenshots/compact-dark.png) |
| Calendar | ![Calendar light](screenshots/calendar-light.png) | ![Calendar dark](screenshots/calendar-dark.png) |
| Contacts | ![Contacts light](screenshots/contacts-light.png) | ![Contacts dark](screenshots/contacts-dark.png) |

## Install the theme

Close Thunderbird, then run:

```powershell
powershell -ExecutionPolicy Bypass -File theme\install.ps1 -ProfilePath "C:\path\to\thunderbird\profile"
```

Thunderbird shows the profile folder under *Help → Troubleshooting Information → Profile Folder*.
With **Thunderbird Portable** a double click on `theme\install.cmd` is enough when the repository folder sits inside the portable folder (the script looks for `..\Data\profile` and `..\..\Data\profile`).

The script

- copies `userChrome.css` and `userContent.css` to `<profile>\chrome\`,
- sets in `<profile>\user.js`: custom stylesheets enabled, vertical layout, cards view, font size 16, spacious density,
- shows the bottom bar and the folder pane header, places the compose window over the reading pane and hides its menu bar there (Alt shows it).

Colours: change the `--wm-…` values at the top of `theme/userChrome.css` (and `theme/userContent.css` for the address book). The first block is light, the block under `@media (prefers-color-scheme: dark)` is dark.
Font size and spacing: `mail.uifontsize` / `mail.uidensity` in `theme/install.ps1`. Do not change them via CSS, otherwise Thunderbird cuts off the message list.

Uninstall: delete `<profile>\chrome\userChrome.css` and `userContent.css`, and remove the block `// >>> Windows Mail Look` … `// <<< Windows Mail Look` from `<profile>\user.js`.

## Install the add-on

Download `windows-mail-dock-<version>.xpi` from the [releases](https://github.com/Chris2011/thunderbird-windows-mail/releases) (or build it, see [plugin/README.md](plugin/README.md)).
In Thunderbird open *Add-ons and Themes → gear → Install Add-on From File…* and pick the `.xpi`.
Alternatively, with Thunderbird closed: `plugin\install.ps1 -ProfilePath "…"` puts the `.xpi` into the profile; Thunderbird asks on start whether to enable it.

Notes:

- The add-on is an **experiment add-on** with full access to Thunderbird. There is no other way to move the compose window into the reading pane.
- Compose in the reading pane: "Discard" closes without saving (it asks if something was written), `Ctrl+W` closes with the save prompt. If a new message is already open, "New Message" jumps to it.
- Log for troubleshooting: `<profile>\wm-dock.log`.
- Thunderbird updates may need an adjustment; the add-on declares the tested versions (`strict_max_version`).

## Repository layout

```
theme/        userChrome.css, userContent.css, install.ps1, install.cmd
plugin/       add-on source (TypeScript), build script, install.ps1 – see plugin/README.md
screenshots/  images for this README
.github/      CI and release workflows
```

## License

[MIT](LICENSE)
