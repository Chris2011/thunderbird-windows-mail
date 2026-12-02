/**
 * Options page: the Windows Mail look and the single options (prefs in the experiment).
 */

const themeToggle = document.getElementById("theme") as HTMLInputElement;
const statusText = document.getElementById("status")!;
const lookOptions = document.getElementById("lookOptions") as HTMLFieldSetElement;
const optionInputs = [...document.querySelectorAll<HTMLInputElement>("input[data-option]")];
const startPageOptions = document.getElementById("startPageOptions") as HTMLFieldSetElement;
const linkRadios = [...document.querySelectorAll<HTMLInputElement>("input[name=links]")];

for (const el of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
  el.textContent = browser.i18n.getMessage(el.dataset.i18n!);
}

function showTheme(state: ThemeState): void {
  themeToggle.checked = state != "off";
  lookOptions.disabled = state == "off";
  statusText.textContent =
    state == "userChrome" ? browser.i18n.getMessage("themeUserChrome") : state == "off" ? browser.i18n.getMessage("optionsNeedLook") : "";
}

function showOptions(options: Record<string, boolean>): void {
  for (const input of optionInputs) input.checked = !!options[input.dataset.option!];
  startPageOptions.disabled = !options.startPage;
  for (const radio of linkRadios) radio.checked = radio.value == (options.linksInPane ? "pane" : "browser");
}

browser.composeDock.getThemeState().then(showTheme);
browser.composeDock.getOptions().then(showOptions);
themeToggle.addEventListener("change", () => browser.composeDock.setThemeEnabled(themeToggle.checked).then(showTheme));
for (const input of optionInputs) {
  input.addEventListener("change", () => browser.composeDock.setOption(input.dataset.option!, input.checked).then(showOptions));
}

// Background picture of the side panes
const imageFile = document.getElementById("imageFile") as HTMLInputElement;
const imageStatus = document.getElementById("imageStatus")!;
const imageRemove = document.getElementById("imageRemove") as HTMLButtonElement;

function showImage(url: string): void {
  imageStatus.textContent = browser.i18n.getMessage(url ? "optSidebarImageSet" : "optSidebarImageNone");
  imageRemove.disabled = !url;
}

browser.composeDock.getSidebarImage().then(showImage);
document.getElementById("imageChoose")!.addEventListener("click", () => imageFile.click());
imageRemove.addEventListener("click", () => browser.composeDock.setSidebarImage("").then(showImage));
imageFile.addEventListener("change", () => {
  const file = imageFile.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () =>
    browser.composeDock
      .setSidebarImage(String(reader.result))
      .then(showImage, (e: Error) => (imageStatus.textContent = e.message));
  reader.readAsDataURL(file);
  imageFile.value = "";
});

// Start page sites: one URL per row, "+" adds a row, "x" removes one
const sitesBox = document.getElementById("sites")!;

function addSiteRow(url = ""): HTMLInputElement {
  const row = document.createElement("div");
  row.className = "site";
  const input = document.createElement("input");
  input.type = "url";
  input.placeholder = "https://";
  input.value = url;
  input.addEventListener("change", saveSites);
  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "×";
  remove.title = browser.i18n.getMessage("optSiteRemove");
  remove.addEventListener("click", () => {
    row.remove();
    saveSites();
  });
  row.append(input, remove);
  sitesBox.append(row);
  return input;
}

function showSites(list: string[]): void {
  sitesBox.replaceChildren();
  list.forEach(url => addSiteRow(url));
}

function saveSites(): void {
  const list = [...sitesBox.querySelectorAll("input")].map(input => input.value).filter(Boolean);
  browser.composeDock.setSites(list).then(showSites);
}

browser.composeDock.getSites().then(showSites);
document.getElementById("siteAdd")!.addEventListener("click", () => addSiteRow().focus());
for (const radio of linkRadios) {
  radio.addEventListener("change", () => browser.composeDock.setOption("linksInPane", radio.value == "pane").then(showOptions));
}
