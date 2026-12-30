# Windows Mail Dock (Thunderbird add-on)

Windows Mail behaviour for Thunderbird 140–153: compose in the reading pane, split view, collapsible panes,
a start page with heise sections and toolbars that overflow into kebab menus.
The Windows Mail look ([theme/](theme/)) is bundled and can be switched off on the options page.

## Requirements

- Node.js 20 or newer (CI uses 22)
- npm

## Build

```sh
npm ci                 # install the pinned build tools
npm run typecheck      # TypeScript check
npm run build          # release build into dist/
npm run package        # release build + artifacts/windows-mail-dock-<version>.xpi, -source.zip
                       # and windows-mail-look-theme-<version>.zip (the look as userChrome.css)
npm run check          # typecheck + package
```

`npm run build:dev` / `npm run package:dev` create a development build (`-dev.xpi`) that additionally contains
demo scenarios (`src/experiment/dev/`). They are controlled by the pref `extensions.wm-dock.devScenario`
(`message`, `compose` or `split`) and are only used to make screenshots. Release builds remove this code.

The build is reproducible: `scripts/build.mjs` bundles the TypeScript sources with esbuild (no minification),
copies `static/` and zips the result with fflate using a fixed timestamp, so building the source zip
gives a byte-identical `.xpi`. Versions in `package.json` and `static/manifest.json` must match.

## Install for testing

- Thunderbird: *Add-ons and Themes → gear → Install Add-on From File…* → `artifacts/windows-mail-dock-<version>.xpi`, or
- with Thunderbird closed: `powershell -ExecutionPolicy Bypass -File install.ps1 [-ProfilePath <profile>]`
  (copies the newest release xpi into `<profile>\extensions\` and clears the startup cache).

Experiment schemas are cached; after changing `static/schema.json` delete `<profile>\startupCache`.
Runtime log: `<profile>\wm-dock.log`.

## Source layout

```
theme/         the look: userChrome.css, userContent.css (single source, bundled into the add-on)
               and a standalone installer for use without the add-on
src/background.ts                 starts the experiment API
src/options.ts                    options page (look and single options, see core/options.ts)
src/experiment/index.ts           experiment entry: start/stop, timers
  core/        environment helpers, prefs, options, i18n, log, stylesheets (add-on CSS, bundled theme),
               side pane background picture (stored in <profile>/wm-dock/)
  compose/     embedding messengercompose.xhtml into the reading pane, compose service wrapper,
               window interception fallback, Discard button, compose toolbar overflow,
               "Format / Insert / Options" ribbon tabs
  reading-pane/ pane patching, start page and site bar, split view, Close button, several messages (conversation, date group) as Windows Mail message headers
  message-header/ header toolbar overflow into the "More" menu
  fetch/       failed mail fetching as a notification with the error and a possible fix
  message-list/ initials avatars on the cards, "All / Unread" tabs, Get Messages in the list header with a spinner, quick filter count in the header, "filter by" (body search on) in the quick filter menu
  calendar/    month view by default, hides the event search list once (not part of Windows Calendar),
               month slide animation
  search/      live preview below the top search (Ctrl+K): mails (global index), contacts, events; start view when empty
  sidebar/     collapsible left pane (icon rail) and shared width for Mail, Calendar, Address Book, accounts as a list on top with the folders of the chosen one below
  spaces/      bottom spaces bar width and kebab menu
  ui/          generic toolbar overflow
  styles/dock.css  all CSS injected by the add-on
  dev/         demo scenarios (development builds only)
static/        manifest.json, schema.json, options page, _locales (en, de), icon
scripts/build.mjs  build and packaging
```

## Publish on addons.thunderbird.net (ATN)

1. Bump the version in `package.json` and `static/manifest.json`; check `strict_max_version` against the
   newest tested Thunderbird.
2. Push a tag `v<version>`. The GitHub workflow `release.yml` builds and attaches
   `windows-mail-dock-<version>.xpi`, `windows-mail-dock-<version>-source.zip` and
   `windows-mail-look-theme-<version>.zip` to a GitHub release.
   (Locally: `npm ci && npm run check`.)
3. On https://addons.thunderbird.net/developers/ → *Submit a New Add-on* (or *Upload New Version*):
   upload the `.xpi`, choose "On this site".
4. When asked for source code, upload `-source.zip`. Build instructions for the reviewer:
   `npm ci && npm run package` with Node.js 22; the output is `artifacts/windows-mail-dock-<version>.xpi`.
5. Mention in the reviewer notes that this is an experiment add-on: it embeds the standard compose window
   (`messengercompose.xhtml`) into the 3-pane reading area and patches `MailServices.compose` so that compose
   requests from the main window open there. The bundled theme is registered with nsIStyleSheetService as
   user sheets (the chrome part scoped with `@-moz-document` to chrome documents). No remote code, no data collection; the start page loads
   `https://www.heise.de/` sections in the reading pane and opens links in the default browser.
