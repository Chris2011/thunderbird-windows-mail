/**
 * Keeps a toolbar on a single line: buttons that do not fit are hidden
 * (attribute wm-overflow) in a given order and offered in a popup menu.
 */

function visibleTarget(el: any): any {
  return el.localName == "toolbaritem" ? [...el.querySelectorAll("toolbarbutton")].find((b: any) => !b.hidden) : el;
}

export function toolbarLabel(el: any): string {
  const target = visibleTarget(el);
  if (target && target != el) return toolbarLabel(target);
  return el.getAttribute("label") || el.getAttribute("tooltiptext") || el.id;
}

export function toolbarCommand(el: any): void {
  const target = visibleTarget(el);
  if (!target) return;
  if (typeof target.doCommand == "function") target.doCommand();
  else target.click();
}

/** Inserts menu items for the hidden buttons of `bar` at the top of `popup`. */
export function fillOverflowItems(doc: Document, popup: any, bar: Element): void {
  for (const old of popup.querySelectorAll(".wm-overflow-item")) old.remove();
  const hidden = [...bar.querySelectorAll(":scope > [wm-overflow]")];
  if (!hidden.length) return;
  const first = popup.firstElementChild;
  for (const el of hidden) {
    const item = (doc as any).createXULElement("menuitem");
    item.className = "wm-overflow-item";
    item.setAttribute("label", toolbarLabel(el));
    item.addEventListener("command", () => toolbarCommand(el));
    popup.insertBefore(item, first);
  }
  if (first) {
    const sep = (doc as any).createXULElement("menuseparator");
    sep.className = "wm-overflow-item";
    popup.insertBefore(sep, first);
  }
}

/**
 * Hides buttons of `bar` (ids in `order`) until everything fits into `avail`
 * pixels. Measures with all buttons visible within one task, so there is no
 * flicker. `reserve` is the width of a menu button that appears on overflow.
 */
export function overflowToolbar(win: ChromeWindow, bar: any, avail: number, order: readonly string[], reserve: number): void {
  const items: any[] = [...bar.children].filter(
    (el: any) =>
      !["menupopup", "toolbarspring", "toolbarspacer"].includes(el.localName) &&
      !el.hidden &&
      el.id != "wmComposeMore" &&
      (el.hasAttribute("wm-overflow") || win.getComputedStyle(el).display != "none")
  );
  const key = Math.round(avail) + "|" + items.map(el => el.id).join(",");
  if (bar.__wmKey == key) return;
  bar.__wmKey = key;
  for (const el of items) el.removeAttribute("wm-overflow");
  const width = new Map<any, number>(items.map(el => [el, Math.ceil(el.getBoundingClientRect().width) + 4]));
  let total = [...width.values()].reduce((sum, w) => sum + w, 0);
  const hide = new Set<any>();
  for (const id of order) {
    if (total + (hide.size ? reserve : 0) <= avail) break;
    const el = items.find(x => x.id == id);
    if (el) {
      hide.add(el);
      total -= width.get(el) ?? 0;
    }
  }
  for (const el of hide) el.setAttribute("wm-overflow", "true");
  bar.toggleAttribute("wm-has-overflow", hide.size > 0);
}
