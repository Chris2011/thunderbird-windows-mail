/**
 * Live preview for the top search (Ctrl+K), like the command palettes of
 * VS Code or IntelliJ: while typing, a panel below the search shows matching
 * mails, contacts and events in groups. Arrow keys pick a result, Enter opens
 * it; Enter with nothing picked runs Thunderbird's full search as before.
 * Clicking into the empty search already shows the newest mails, frequent
 * contacts and upcoming events.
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
    lazy.Gloda = ChromeUtils.importESModule("resource:///modules/gloda/GlodaPublic.sys.mjs").Gloda;
    lazy.GlodaConstants = ChromeUtils.importESModule("resource:///modules/gloda/GlodaConstants.sys.mjs").GlodaConstants;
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

function contactHit(win: any, card: any): Hit {
  const name = card.displayName || `${card.firstName} ${card.lastName}`.trim();
  return { title: name || card.primaryEmail, detail: name ? card.primaryEmail : "", open: () => win.toAddressBook(["cmd_displayContact", card]) };
}

function allCards(): any[] {
  return modules().MailServices.ab.directories.flatMap((dir: any) => dir.childCards.filter((card: any) => !card.isMailList));
}

function contactHits(win: any, query: string): Hit[] {
  const name = (card: any) => card.displayName || `${card.firstName} ${card.lastName}`;
  return allCards()
    .filter(card => [name(card), card.primaryEmail].some(text => matches(text, query)))
    .slice(0, PER_GROUP)
    .map(card => contactHit(win, card));
}

/** Contacts mailed most often (Thunderbird counts this in PopularityIndex). */
function frequentContacts(win: any): Hit[] {
  const popularity = (card: any) => Number(card.getProperty("PopularityIndex", "0")) || 0;
  return allCards()
    .sort((a, b) => popularity(b) - popularity(a))
    .slice(0, PER_GROUP)
    .map(card => contactHit(win, card));
}

function eventHit(win: any, item: any): Hit {
  const { cal } = modules();
  const date = cal.dtz.dateTimeToJsDate(item.startDate);
  return {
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
  };
}

async function calendarItems(from: number, to: number, filter: number): Promise<any[]> {
  const { cal } = modules();
  const start = cal.dtz.jsDateToDateTime(new Date(from));
  const end = cal.dtz.jsDateToDateTime(new Date(to));
  const items: any[] = [];
  for (const calendar of cal.manager.getCalendars()) {
    if (calendar.getProperty("disabled")) continue;
    items.push(...(await calendar.getItemsAsArray(filter, 0, start, end)));
  }
  return items;
}

const YEAR = 365 * 24 * 3600 * 1000;

async function eventHits(win: any, query: string): Promise<Hit[]> {
  const now = Date.now();
  const items = await calendarItems(now - YEAR, now + YEAR, Ci.calICalendar.ITEM_FILTER_TYPE_EVENT);
  return items
    .filter(item => [item.title, item.getProperty("LOCATION")].some(text => matches(text, query)))
    .slice(0, PER_GROUP)
    .map(item => eventHit(win, item));
}

/** Next events from now on, recurring ones as single occurrences. */
async function upcomingEvents(win: any): Promise<Hit[]> {
  const now = Date.now();
  const filter = Ci.calICalendar.ITEM_FILTER_TYPE_EVENT | Ci.calICalendar.ITEM_FILTER_CLASS_OCCURRENCES;
  const items = await calendarItems(now, now + YEAR, filter);
  return items
    .sort((a, b) => a.startDate.compare(b.startDate))
    .slice(0, PER_GROUP)
    .map(item => eventHit(win, item));
}

/** Runs a gloda message query and turns the first results into hits. */
function glodaHits(start: (listener: any) => void): Promise<Hit[]> {
  const { MailUtils } = modules();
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
      start(listener);
    } catch (e) {
      log("quick search mails", e);
      resolve([]);
    }
  });
}

/** Full text search in the global index (gloda), as Thunderbird's own search. */
function mailHits(query: string): Promise<Hit[]> {
  return glodaHits(listener => new (modules().GlodaMsgSearcher)(listener, query).getCollection());
}

function recentMails(): Promise<Hit[]> {
  const { Gloda, GlodaConstants } = modules();
  return glodaHits(listener => {
    const query = Gloda.newQuery(GlodaConstants.NOUN_MESSAGE);
    query.orderBy("-date");
    query.limit(PER_GROUP * 4); // some may be deleted meanwhile
    query.getCollection(listener);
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
  typed: boolean;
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
  if (query.trim()) {
    const all = el("div", "wm-qs-all", t("searchAllMails").replace("{query}", query));
    all.addEventListener("click", () => {
      close();
      (state?.bar as any)?.dispatchEvent(new state!.win.CustomEvent("search", { detail: query, cancelable: true }));
    });
    panel.append(all);
  }
  if (!state.hits.length) panel.prepend(el("div", "wm-qs-empty", t("searchNoResults")));
  const rect = state.bar.getBoundingClientRect();
  panel.style.left = `${rect.left}px`;
  panel.style.top = `${rect.bottom + 4}px`;
  panel.style.width = `${Math.max(rect.width, 420)}px`;
  panel.hidden = false;
  select(state.hits.length ? 0 : -1);
}

const safe = <T>(name: string, get: () => T | Promise<T>, fallback: T): Promise<T> =>
  Promise.resolve()
    .then(get)
    .catch(e => (log(`quick search ${name}`, e), fallback));

async function search(win: any, query: string): Promise<void> {
  if (!state) return;
  const run = ++state.run;
  let groups: [string, Hit[]][];
  if (!query.trim()) {
    // empty field: a start view instead of search results
    const [mails, contacts, events] = await Promise.all([
      safe("recent mails", recentMails, []),
      safe("frequent contacts", () => frequentContacts(win), []),
      safe("upcoming events", () => upcomingEvents(win), []),
    ]);
    groups = [[t("searchRecentMails"), mails], [t("searchFrequentContacts"), contacts], [t("searchUpcomingEvents"), events]];
  } else {
    const [mails, contacts, events] = await Promise.all([
      query.trim().length >= 3 ? safe("mails", () => mailHits(query), []) : Promise.resolve([]),
      safe("contacts", () => contactHits(win, query), []),
      safe("events", () => eventHits(win, query), []),
    ]);
    groups = [[t("searchMails"), mails], [t("searchContacts"), contacts], [t("searchEvents"), events]];
  }
  if (state?.run != run) return; // typed on meanwhile
  render(groups, query);
}

/** Text currently in the search field (inside the bar's shadow root). */
const barText = (bar: any): string => bar.shadowRoot?.querySelector("input")?.value ?? "";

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
      // empty from reset() (after a search, an opened result, Escape) closes; emptied by typing shows the start view
      const typed = state!.typed;
      state!.typed = false;
      if (!query && !typed) return close();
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
    // clicking into the field (or Ctrl+K) shows the start view right away
    ["input", event => fromBar(event) && state && (state.typed = true)],
    ["focusin", event => fromBar(event) && state?.panel.hidden && search(win, barText(bar))],
    ["click", event => fromBar(event) && state?.panel.hidden && search(win, barText(bar))],
    ["search", event => fromBar(event) && close()],
    ["focusout", event => fromBar(event) && close()],
    // clicks on areas that take no focus (title bar, empty toolbar) do not blur the field
    ["mousedown", event => state && !state.panel.hidden && !fromBar(event) && !state.panel.contains(event.target) && close()],
  ];
  for (const [type, listener] of listeners) win.addEventListener(type, listener, true);
  state = { win, bar, panel, hits: [], selected: -1, run: 0, timer: null, typed: false, listeners };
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
