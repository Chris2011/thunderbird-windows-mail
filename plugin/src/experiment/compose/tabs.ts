/**
 * Compose ribbon like Windows Mail: "Format | Insert | Options" tabs above
 * the formatting toolbar. Insert and Options reuse Thunderbird's own
 * commands and labels. Only shown by the theme (dock.css hides it).
 */

import { t } from "../core/i18n";

type Item = { label: string | null; run: (button: Element) => void; pressed?: () => boolean };

function commandItem(doc: Document, labelFrom: string, command: string): Item {
  const source = doc.getElementById(labelFrom);
  return {
    label: source?.getAttribute("label") ?? source?.textContent?.trim() ?? null,
    run: () => (doc.defaultView as any).goDoCommand(command),
  };
}

function popupItem(doc: Document, menuId: string, popupId: string): Item {
  return {
    label: doc.getElementById(menuId)?.getAttribute("label") ?? null,
    run: button => (doc.getElementById(popupId) as any)?.openPopup(button, "after_start"),
  };
}

function panel(doc: Document, name: string, items: Item[]): HTMLElement {
  const row = doc.createElement("div");
  row.className = "wm-ribbon-panel";
  row.dataset.panel = name;
  for (const item of items) {
    if (!item.label) continue;
    const button = doc.createElement("button");
    button.className = "wm-ribbon-button";
    button.textContent = item.label;
    const sync = () => item.pressed && button.setAttribute("aria-pressed", String(item.pressed()));
    button.addEventListener("click", () => {
      item.run(button);
      sync();
    });
    sync();
    row.append(button);
  }
  return row;
}

export function addComposeTabs(win: ChromeWindow): void {
  const doc = win.document;
  const box = doc.getElementById("FormatToolbox");
  if (!box || doc.getElementById("wmRibbonTabs")) return;

  const panels = [
    panel(doc, "insert", [
      commandItem(doc, "button-attach", "cmd_attachFile"),
      commandItem(doc, "insertImage", "cmd_image"),
      commandItem(doc, "insertLink", "cmd_link"),
      commandItem(doc, "insertTable", "cmd_table"),
    ]),
    panel(doc, "options", [
      commandItem(doc, "menu_checkspelling", "cmd_spelling"),
      {
        ...commandItem(doc, "returnReceiptMenu", "cmd_toggleReturnReceipt"),
        pressed: () => !!(win as any).gMsgCompose?.compFields?.returnReceipt,
      },
      popupItem(doc, "priorityMenu", "priorityMenuPopup"),
    ]),
  ];

  const tabs = doc.createElement("div");
  tabs.id = "wmRibbonTabs";
  tabs.setAttribute("role", "tablist");
  const select = (name: string) => {
    box.setAttribute("wm-ribbon", name);
    for (const tab of tabs.children) tab.setAttribute("aria-selected", String((tab as HTMLElement).dataset.panel == name));
  };
  for (const [name, key] of [["format", "ribbonFormat"], ["insert", "ribbonInsert"], ["options", "ribbonOptions"]]) {
    const tab = doc.createElement("button");
    tab.setAttribute("role", "tab");
    tab.dataset.panel = name;
    tab.textContent = t(key);
    tab.addEventListener("click", () => select(name));
    tabs.append(tab);
  }
  box.prepend(tabs);
  box.append(...panels);
  select("format");
}
