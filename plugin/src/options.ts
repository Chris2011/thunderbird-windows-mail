/**
 * Options page: switches the bundled Windows Mail theme on or off.
 */

const toggle = document.getElementById("theme") as HTMLInputElement;
const statusText = document.getElementById("status")!;

for (const el of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
  el.textContent = browser.i18n.getMessage(el.dataset.i18n!);
}

function show(state: ThemeState): void {
  toggle.checked = state != "off";
  statusText.textContent = state == "userChrome" ? browser.i18n.getMessage("themeUserChrome") : "";
}

browser.composeDock.getThemeState().then(show);
toggle.addEventListener("change", () => browser.composeDock.setThemeEnabled(toggle.checked).then(show));
