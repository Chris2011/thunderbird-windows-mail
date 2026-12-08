/**
 * Live preview for the top search (Ctrl+K), like the command palettes of
 * VS Code or IntelliJ: while typing, a panel below the search shows matching
 * mails, contacts and events in groups. Arrow keys pick a result, Enter opens
 * it; Enter with nothing picked runs Thunderbird's full search as before.
 */

import { HTML_NS, mainWindow } from "../core/env";
import { t } from "../core/i18n";
import { log } from "../core/log";
import { addDockStyles } from "../core/styles";

const PER_GROUP = 5;
const lazy: any = {};

function modules(): any {
  if (!lazy.MailServices) {
    lazy.MailServices = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs").MailServices;
    lazy.MailUtils = ChromeUtils.importESModule("resource:///modules/MailUtils.sys.mjs").MailUtils;
    lazy.GlodaMsgSearcher = ChromeUtils.importESModule("resource:///modules/gloda/GlodaMsgSearcher.sys.mjs").GlodaMsgSearcher;
    lazy.cal = ChromeUtils.importESModule("resource:///modules/calendar/calUtils.sys.mjs").cal;
  }
  return lazy;
}

export interface Hit {
  title: string;
  detail: string;
  open: () => void | Promise<void>;
}

/** Case and accent insensitive "contains" (Müller matches mul). */
export function matches(text: string | null | undefined, query: string): boolean {
  const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return !!text && fold(text).includes(fold(query.trim()));
}

function contactHits(win: any, query: string): Hit[] {
  const hits: Hit[] = [];
  for (const dir of modules().MailServices.ab.directories) {
    for (const card of dir.childCards) {
      if (card.isMailList) continue;
      const name = card.displayName || `${card.firstName} ${card.lastName}`.trim();
      if (![name, card.primaryEmail].some(text => matches(text, query))) continue;
      hits.push({ title: name || card.primaryEmail, detail: name ? card.primaryEmail : "", open: () => win.toAddressBook(["cmd_displayContact", card]) });
      if (hits.length >= PER_GROUP) return hits;
    }
  }
  return hits;
}

async function eventHits(win: any, query: string): Promise<Hit[]> {
  const { cal } = modules();
  const now = Date.now(), year = 365 * 24 * 3600 * 1000;
  const start = cal.dtz.jsDateToDateTime(new Date(now - year));
  const end = cal.dtz.jsDateToDateTime(new Date(now + year));
  const hits: Hit[] = [];
  for (const calendar of cal.manager.getCalendars()) {
    if (calendar.getProperty("disabled")) continue;
    const items = await calendar.getItemsAsArray(Ci.calICalendar.ITEM_FILTER_TYPE_EVENT, 0, start, end);
    for (const item of items) {
      if (![item.title, item.getProperty("LOCATION")].some(text => matches(text, query))) continue;
      const date = cal.dtz.dateTimeToJsDate(item.startDate);
      hits.push({
        title: item.title,
        detail: date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: item.startDate.isDate ? undefined : "short" }),
        open: async () => {
          // not awaited: toCalendar's promise never settles for the calendar tab
          win.toCalendar();
          // a calendar opened for the first time jumps to today once it is set up
          await new Promise(resolve => win.setTimeout(resolve, 500));
          win.goToDate(item.startDate);
          win.currentView?.()?.setSelectedItems?.([item]);
        },
      });
    }
  }
  return hits.slice(0, PER_GROUP);
}

/** Full text search in the global index (gloda), as Thunderbird's own search. */
function mailHits(query: string): Promise<Hit[]> {
  const { GlodaMsgSearcher, MailUtils } = modules();
  return new Promise(resolve => {
    const listener = {
      onItemsAdded() {},
      onItemsModified() {},
      onItemsRemoved() {},
      onQueryCompleted(collection: any) {
        const hits = collection.items
          .filter((msg: any) => msg.folderMessage)
          .slice(0, PER_GROUP)
          .map((msg: any) => ({
            title: msg.subject || "—",
            detail: `${msg.from?.contact?.name || msg.from?.value || ""} · ${msg.date?.toLocaleDateString?.() ?? ""}`,
            open: () => MailUtils.displayMessageInFolderTab(msg.folderMessage, true),
          }));
        resolve(hits);
      },
    };
    try {
      new GlodaMsgSearcher(listener, query).getCollection();
    } catch (e) {
      log("quick search mails", e);
      resolve([]);
    }
  });
}

interface State {
  win: any;
  bar: Element;
  panel: HTMLElement;
  hits: Hit[];
  selected: number;
  run: number;
  timer: any;
  listeners: [string, (event: any) => void][];
}

let state: State | null = null;

function close(): void {
  if (!state) return;
  state.panel.hidden = true;
  state.hits = [];
  state.selected = -1;
  state.run++;
}

function select(index: number): void {
  if (!state) return;
  state.selected = index;
  state.panel.querySelectorAll(".wm-qs-item").forEach((item, i) => item.toggleAttribute("selected", i == index));
  state.panel.querySelector(".wm-qs-item[selected]")?.scrollIntoView({ block: "nearest" });
}

function openHit(hit: Hit | undefined): void {
  if (!hit) return;
  close();
  (state?.bar as any)?.reset?.();
  Promise.resolve()
    .then(hit.open)
    .catch(e => log("quick search open", e));
}

function render(groups: [string, Hit[]][], query: string): void {
  if (!state) return;
  const { panel } = state;
  const doc = panel.ownerDocument;
  const el = (tag: string, cls: string, text = "") => {
    const node = doc.createElementNS(HTML_NS, tag) as HTMLElement;
    node.className = cls;
    node.textContent = text;
    return node;
  };
  panel.replaceChildren();
  state.hits = [];
  for (const [label, hits] of groups) {
    if (!hits.length) continue;
    panel.append(el("div", "wm-qs-group", label));
    for (const hit of hits) {
      const index = state.hits.push(hit) - 1;
      const item = el("div", "wm-qs-item");
      item.setAttribute("role", "option");
      item.append(el("span", "wm-qs-title", hit.title), el("span", "wm-qs-detail", hit.detail));
      item.addEventListener("mousemove", () => state?.selected != index && select(index));
      item.addEventListener("click", () => openHit(hit));
      panel.append(item);
    }
  }
  const all = el("div", "wm-qs-all", t("searchAllMails").replace("{query}", query));
  all.addEventListener("click", () => {
    close();
    (state?.bar as any)?.dispatchEvent(new state!.win.CustomEvent("search", { detail: query, cancelable: true }));
  });
  panel.append(all);
  if (!state.hits.length) panel.insertBefore(el("div", "wm-qs-empty", t("searchNoResults")), all);
  const rect = state.bar.getBoundingClientRect();
  panel.style.left = `${rect.left}px`;
  panel.style.top = `${rect.bottom + 4}px`;
  panel.style.width = `${Math.max(rect.width, 420)}px`;
  panel.hidden = false;
  select(state.hits.length ? 0 : -1);
}

async function search(win: any, query: string): Promise<void> {
  if (!state) return;
  const run = ++state.run;
  if (!query.trim()) return close();
  const contacts = (() => {
    try {
      return contactHits(win, query);
    } catch (e) {
      log("quick search contacts", e);
      return [];
    }
  })();
  const [mails, events] = await Promise.all([
    query.trim().length >= 3 ? mailHits(query) : Promise.resolve([]),
    eventHits(win, query).catch(e => (log("quick search events", e), [] as Hit[])),
  ]);
  if (state?.run != run) return; // typed on meanwhile
  render([[t("searchMails"), mails], [t("searchContacts"), contacts], [t("searchEvents"), events]], query);
}

/** Installs the live preview once on the main window (called from the layout loop). */
export function ensureQuickSearch(): void {
  const win: any = mainWindow();
  const bar = win?.document.querySelector("global-search-bar");
  if (!bar || state?.bar == bar) return;
  removeQuickSearch();
  addDockStyles(win);
  const panel = win.document.createElementNS(HTML_NS, "div") as HTMLElement;
  panel.id = "wmQuickSearch";
  panel.setAttribute("role", "listbox");
  panel.hidden = true;
  // keep the focus in the search field when clicking a result
  panel.addEventListener("mousedown", event => event.preventDefault());
  win.document.documentElement.append(panel);
  const fromBar = (event: any) => event.target == bar;
  const listeners: State["listeners"] = [
    ["autocomplete", event => {
      if (!fromBar(event)) return;
      event.stopImmediatePropagation(); // replaces Thunderbird's gloda suggestion popup
      const query = event.detail ?? "";
      win.clearTimeout(state!.timer);
      state!.timer = win.setTimeout(() => search(win, query), 150);
    }],
    ["keydown", event => {
      if (!fromBar(event) || !state || state.panel.hidden) return;
      const count = state.hits.length;
      if (event.key == "ArrowDown" || event.key == "ArrowUp") {
        if (count) select((state.selected + (event.key == "ArrowDown" ? 1 : -1) + count) % count);
      } else if (event.key == "Enter" && state.selected >= 0) {
        openHit(state.hits[state.selected]);
      } else if (event.key == "Escape") {
        close();
      } else {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    }],
    ["search", event => fromBar(event) && close()],
    ["focusout", event => fromBar(event) && close()],
  ];
  for (const [type, listener] of listeners) win.addEventListener(type, listener, true);
  state = { win, bar, panel, hits: [], selected: -1, run: 0, timer: null, listeners };
}

export function removeQuickSearch(): void {
  if (!state) return;
  const { win } = state;
  try {
    for (const [type, listener] of state.listeners) win.removeEventListener(type, listener, true);
    win.clearTimeout(state.timer);
  } catch {
    // window already closed
  }
  state.panel.remove();
  state = null;
}
