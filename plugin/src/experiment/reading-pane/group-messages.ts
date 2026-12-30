/**
 * Full messages below each other in the group view. Every entry gets
 * Thunderbird's own message page (about:message), so formatting, attachments,
 * dark mode and the blocking of remote content work as for a single message.
 * Only entries near the visible area are loaded, one after the other.
 */

import { t } from "../core/i18n";
import { log } from "../core/log";
import { addDockStyles } from "../core/styles";

const NEAR = "800px 0px"; // load this far outside the visible area, unload beyond
const LOAD_TIMEOUT = 10000; // then the next message may start, the slow one goes on loading
const MAX_CHANGES = 10; // a mail styled with 100vh would grow with its frame for ever

const isFolded = (body: any): boolean => body.parentNode.classList.contains("wm-folded");

/**
 * Makes the entry as high as its message. New sizes reach the nested pages
 * late, so this runs again and again (settled) until nothing changes.
 */
function fit(body: any, settled: boolean): void {
  const frame = body.firstElementChild?.contentWindow;
  const doc = frame?.document.getElementById("messagepane")?.contentDocument;
  const root = doc?.scrollingElement;
  if (!root || !doc.body || !body.wmLoaded || body.wmChanges > MAX_CHANGES || isFolded(body)) return;
  // Content that sticks out of its parents only shows up as something to scroll
  if (settled && root.scrollHeight > root.clientHeight) body.wmAtLeast = root.scrollHeight;
  const range = doc.createRange();
  range.selectNodeContents(doc.body);
  const style = frame.getComputedStyle(doc.body);
  const end = range.getBoundingClientRect().bottom + root.scrollTop + parseFloat(style.marginBottom) + parseFloat(style.paddingBottom);
  const around = frame.innerHeight - root.clientHeight; // notifications, attachments, horizontal scroll bar
  const height = Math.ceil(Math.max(end, body.wmAtLeast) + around);
  if (Math.abs(height - body.offsetHeight) < 2) return;
  body.wmChanges++;
  body.style.height = `${height}px`;
}

/** Measures from scratch, e.g. after loading or for a new width. */
function refresh(body: any): void {
  body.wmAtLeast = 0;
  body.wmChanges = 0;
  fit(body, false);
}

export class GroupMessages {
  private about3: any;
  private win: any;
  private headers = new Map<any, any>(); // body -> message header
  private queue: any[] = [];
  private loading: any = null;
  private observer: any = null;
  private folded = new Set<string>(); // message URIs, kept until Thunderbird closes

  constructor(about3: any, win: any) {
    this.about3 = about3;
    this.win = win;
    let width = win.innerWidth;
    win.addEventListener("resize", () => {
      if (win.innerWidth == width) return;
      width = win.innerWidth;
      for (const body of this.headers.keys()) refresh(body);
    });
  }

  clear(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.headers.clear();
    this.queue = [];
    this.loading = null;
  }

  add(item: any, header: any): void {
    const body = this.win.document.createElement("div");
    body.className = "wm-group-body";
    const toggle = this.win.document.createElement("button");
    toggle.className = "wm-group-toggle";
    toggle.addEventListener("click", () => this.fold(body, toggle, !isFolded(body)));
    item.querySelector(".item-header").after(toggle);
    item.append(body);
    this.headers.set(body, header);
    this.fold(body, toggle, this.folded.has(header.folder.getUriForMsg(header)));
  }

  private fold(body: any, toggle: any, folded: boolean): void {
    const header = this.headers.get(body);
    const uri = header.folder.getUriForMsg(header);
    if (folded) this.folded.add(uri);
    else this.folded.delete(uri);
    body.parentNode.classList.toggle("wm-folded", folded);
    toggle.setAttribute("aria-expanded", String(!folded));
    toggle.title = t(folded ? "groupUnfold" : "groupFold");
    toggle.setAttribute("aria-label", toggle.title);
    if (folded) this.queue = this.queue.filter(b => b != body);
    else if (body.firstElementChild) refresh(body);
    else if (this.observer) {
      this.queue.push(body);
      this.next();
    }
  }

  start(): void {
    this.observer = new this.win.IntersectionObserver(
      (entries: any[]) => {
        for (const { target, isIntersecting } of entries) {
          const body = target.querySelector(".wm-group-body");
          if (!isIntersecting) this.unload(body);
          else if (!isFolded(body)) this.queue.push(body);
        }
        this.next();
      },
      { root: this.win.document.getElementById("content"), rootMargin: NEAR },
    );
    for (const body of this.headers.keys()) this.observer.observe(body.parentNode);
  }

  /** Called periodically, e.g. for an opened attachment list. */
  refit(): void {
    for (const body of this.headers.keys()) fit(body, true);
  }

  private unload(body: any): void {
    this.queue = this.queue.filter(b => b != body);
    if (this.loading == body) this.loading = null;
    body.wmLoaded = false;
    body.replaceChildren(); // the height stays, so nothing jumps
  }

  private next(): void {
    if (this.loading || !this.queue.length) return;
    // What the user looks at comes first
    const middle = this.win.innerHeight / 2;
    const distance = (body: any) => Math.abs(body.parentNode.getBoundingClientRect().top - middle);
    this.queue.sort((a, b) => distance(a) - distance(b));
    const body = this.queue.shift();
    this.loading = body;
    const done = () => {
      if (this.loading != body) return;
      this.loading = null;
      this.next();
    };
    try {
      this.load(body, done);
      this.win.setTimeout(done, LOAD_TIMEOUT);
    } catch (e) {
      log("group message", e);
      done();
    }
  }

  private load(body: any, done: () => void): void {
    const header = this.headers.get(body);
    const browser = this.win.document.createXULElement("browser");
    browser.setAttribute("src", "about:message");
    // For the rest of Thunderbird and other add-ons no single message is open
    for (const type of ["aboutMessageLoaded", "MsgLoading", "MsgLoaded"]) {
      browser.addEventListener(type, (event: any) => event.stopPropagation());
    }
    browser.addEventListener("aboutMessageLoaded", () => {
      const frame = browser.contentWindow;
      addDockStyles(frame);
      frame.document.documentElement.setAttribute("wm-in-group", "true");
      // Scrolling past a message must neither mark it as read nor answer a read receipt
      frame.autoMarkAsRead = () => {};
      frame.HandleMDNResponse = () => {};
      const pane = frame.document.getElementById("messagepane");
      // Fires for the message and for each of its images
      pane.addEventListener("load", () => {
        if (pane.contentDocument?.URL == "about:blank") return;
        if (body.wmLoaded) return refresh(body);
        pane.docShellIsActive = true;
        body.wmLoaded = true;
        body.parentNode?.classList.add("wm-loaded");
        refresh(body);
        this.win.setTimeout(() => fit(body, false), 100);
        done();
      }, true);
      frame.displayMessage(header.folder.getUriForMsg(header), this.about3.gViewWrapper);
    }, { once: true });
    browser.addEventListener("MsgLoaded", () => refresh(body)); // attachments are listed now
    if (!body.style.height) body.style.height = "200px";
    body.replaceChildren(browser);
  }
}