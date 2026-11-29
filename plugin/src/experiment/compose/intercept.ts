/**
 * Fallback path for the remaining cases (edit draft, forward inline,
 * mailto: from other apps, ...): Thunderbird opens a compose window, which
 * is closed as early as possible and its parameters are used for an
 * embedded draft instead. Also hands the parameters to the embedded window
 * and guards unsaved drafts on quit.
 */

import { COMPOSE_URL } from "../core/env";
import { log } from "../core/log";
import { canEmbed, requestEmbed } from "./embed";
import { getEmbed } from "./state";

function tryIntercept(win: ChromeWindow): boolean {
  try {
    if (win.__wmChecked) return false;
    let url = "";
    try {
      url = win.document.documentURI;
    } catch {
      // not available yet
    }
    const isCompose = url == COMPOSE_URL || win.arguments?.[0] instanceof Ci.nsIMsgComposeParams;
    if (!isCompose || !win.arguments) return false;
    win.__wmChecked = true;
    if (!getEmbed() && !canEmbed()) return false;
    const args = Array.from(win.arguments as ArrayLike<unknown>);
    try {
      win.stop();
    } catch {
      // ignore
    }
    win.close();
    requestEmbed(args);
    return true;
  } catch (e) {
    log("tryIntercept", e);
    return false;
  }
}

const windowWatcherObserver = {
  observe(subject: ChromeWindow, topic: string) {
    if (topic != "domwindowopened") return;
    if (!tryIntercept(subject)) {
      // window.arguments may not be set yet -> check again while parsing
      subject.addEventListener("DOMContentLoaded", () => tryIntercept(subject), { once: true, capture: true });
    }
  },
};

const observer = {
  observe(subject: any, topic: string) {
    if (topic == "chrome-document-global-created") {
      // A compose window just created its document: earliest interception point
      try {
        if (!subject.frameElement && subject.document?.documentURI == COMPOSE_URL) {
          tryIntercept(subject);
          return;
        }
      } catch (e) {
        log("early intercept", e);
      }
      // Our embedded compose window: give it its arguments (like window.arguments)
      try {
        const embed = getEmbed();
        if (embed && subject.frameElement && subject.frameElement == embed.frame) {
          Object.defineProperty(subject, "arguments", { value: embed.args, configurable: true });
          embed.win = subject;
        }
      } catch (e) {
        log("arguments", e);
      }
      return;
    }
    // Do not lose an unsaved draft on quit
    if (topic == "quit-application-requested") {
      try {
        const w = getEmbed()?.win;
        if (w && typeof w.ComposeCanClose == "function" && !w.ComposeCanClose()) {
          subject.QueryInterface(Ci.nsISupportsPRBool).data = true;
        }
      } catch (e) {
        log("quit", e);
      }
    }
  },
};

const TOPICS = ["chrome-document-global-created", "quit-application-requested"];

export function startIntercept(): void {
  for (const topic of TOPICS) Services.obs.addObserver(observer, topic);
  Services.ww.registerNotification(windowWatcherObserver);
}

export function stopIntercept(): void {
  for (const topic of TOPICS) {
    try {
      Services.obs.removeObserver(observer, topic);
    } catch {
      // not registered
    }
  }
  try {
    Services.ww.unregisterNotification(windowWatcherObserver);
  } catch {
    // not registered
  }
}
