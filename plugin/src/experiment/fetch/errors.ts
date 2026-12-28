/**
 * Failed mail fetching as a notification with the error and a possible fix.
 * Thunderbird itself keeps errors of background fetches silent and never
 * reports a login that hangs, e.g. because the password store is unreadable.
 */

import { createTimer, mainWindow } from "../core/env";
import { t } from "../core/i18n";
import { guarded, log } from "../core/log";
import { hintFor, hintForKey, statusKey, type Template } from "./hints";

const { alertHook } = ChromeUtils.importESModule("resource:///modules/activity/alertHook.sys.mjs");
const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");

const REPEAT_MS = 60 * 60 * 1000;
const HANG_MS = __DEV__ ? 25 * 1000 : 2 * 60 * 1000;

interface Probe {
  running: boolean;
  failed: boolean;
  started: number;
  /** Data received from the server so far, and when that last changed. */
  bytes: number;
  since: number;
}

let originalOnAlert: any = null;
let templates: Template[] | null = null;
/** Account + error -> time of the last notification. */
const shown = new Map<string, number>();
/** Account -> latest status request. */
const probes = new Map<string, Probe>();

/** Thunderbird's own error strings, in its language. */
function loadTemplates(): Template[] {
  return ["imapMsgs", "localMsgs", "messenger"].flatMap(file =>
    [...Services.strings.createBundle(`chrome://messenger/locale/${file}.properties`).getSimpleEnumeration()].map((e: any) => {
      const entry = e.QueryInterface(Ci.nsIPropertyElement);
      return { key: entry.key, text: entry.value };
    })
  );
}

function notify(server: any, message: string, hint: string, repeat: boolean): void {
  const id = `${server.key} ${message}`;
  if (!repeat && Date.now() - (shown.get(id) ?? 0) < REPEAT_MS) return;
  shown.set(id, Date.now());
  const title = `${t("fetchFailed")}: ${server.prettyName}`;
  const text = `${message} ${t("fetchFix")}: ${t(hint)}`;
  log("fetch failed", server.key, server.type, hint);
  guarded("fetch bar", () => showBar(server.key, `${title} – ${text}`));
  try {
    showSystemAlert(server.key, title, text);
  } catch {
    // no system notifications here (e.g. portable installation): the bar is enough
  }
}

const barId = (key: string) => `wm-dock-fetch-${key}`;

function removeBar(key: string): void {
  const box = mainWindow()?.specialTabs.msgNotificationBar;
  const bar = box?.getNotificationWithValue(barId(key));
  if (bar) box.removeNotification(bar, true);
}

/** Bar in the main window: always works and stays until it is closed. */
function showBar(key: string, label: string): void {
  removeBar(key);
  const box = mainWindow()?.specialTabs.msgNotificationBar;
  void box?.appendNotification(barId(key), { label, priority: box.PRIORITY_WARNING_MEDIUM }, []);
}

/** Windows notification; portable installations may not have any. */
function showSystemAlert(key: string, title: string, text: string): void {
  const alert = Cc["@mozilla.org/alert-notification;1"].createInstance(Ci.nsIAlertNotification);
  alert.initWithObject({ name: barId(key), imageURL: "chrome://branding/content/icon48.png", title, text, textClickable: true });
  Cc["@mozilla.org/alerts-service;1"].getService(Ci.nsIAlertsService).showAlert(alert, {
    observe(_subject: unknown, topic: string) {
      if (topic == "alertclickcallback") mainWindow()?.focus();
    },
  });
}

function onAlert(message: string, url: any, silent: boolean): boolean {
  try {
    if (["imap", "pop3", "mailbox"].includes(url.scheme)) {
      const hint = hintFor(message, (templates ??= loadTemplates()));
      if (hint || silent) {
        notify(MailServices.accounts.findServerByURI(url), message, hint ?? "fetchHintOther", !silent);
        silent = true; // still listed in the Activity Manager, but no second notification
      }
    }
  } catch (e) {
    log("fetch onAlert", e);
  }
  return originalOnAlert.call(alertHook, message, url, silent);
}

/** Bytes received per "host:port" on the open connections. */
const receivedBytes = (): Promise<Map<string, number>> =>
  new Promise(resolve =>
    Cc["@mozilla.org/network/dashboard;1"].getService(Ci.nsIDashboard).requestSockets((data: any) => {
      const sums = new Map<string, number>();
      for (const s of data.sockets) sums.set(`${s.host}:${s.port}`, (sums.get(`${s.host}:${s.port}`) ?? 0) + s.received);
      resolve(sums);
    })
  );

/** False if the saved logins cannot be read, e.g. because key4.db is damaged. */
function loginsReadable(server: any): Promise<boolean> {
  const origin = `${server.type}://${server.hostname}`;
  // logins that cannot be decrypted are counted, but silently missing from the search
  const search = Services.logins.searchLoginsAsync({ origin }).then(
    async (logins: any[]) => logins.length > 0 || (await Services.logins.countLoginsAsync(origin, null, "")) == 0,
    () => false
  );
  const timeout = new Promise<boolean>(resolve => mainWindow()?.setTimeout(() => resolve(false), 20000));
  return Promise.race([search, timeout]);
}

const usesOAuth = (server: any): boolean => server.authMethod == Ci.nsMsgAuthMethod.OAuth2;

/** Asks the server for the inbox status and reports what Thunderbird keeps silent about. */
async function probeServer(server: any, probe: Probe): Promise<void> {
  const loginHint = usesOAuth(server) ? "fetchHintSignIn" : "fetchHintPassword";
  if (!(await loginsReadable(server))) return notify(server, t("fetchLoginsBroken"), "fetchHintLogins", false);
  // Without a password Thunderbird skips the background fetch. This also loads a saved one.
  if (server.passwordPromptRequired) return notify(server, t("fetchNoPassword"), loginHint, false);
  const inbox = server.rootFolder.getFolderWithFlags(Ci.nsMsgFolderFlags.Inbox).QueryInterface(Ci.nsIMsgImapMailFolder);
  const status = await new Promise<number>(resolve =>
    inbox.updateStatus({ OnStartRunningUrl() {}, OnStopRunningUrl: (_url: unknown, result: number) => resolve(result) }, null)
  );
  if (Components.isSuccessCode(status)) {
    probe.failed = false;
    removeBar(server.key);
    for (const id of shown.keys()) if (id.startsWith(`${server.key} `)) shown.delete(id);
    return;
  }
  // errors with a message of their own arrive through onAlert
  if ([...shown].some(([id, time]) => id.startsWith(`${server.key} `) && time >= probe.started)) return;
  const key = statusKey(status);
  if (key) {
    const text = Services.strings.createBundle("chrome://messenger/locale/messenger.properties").formatStringFromName(key, [server.hostname]);
    notify(server, text, hintForKey(key)!, false);
  } else if (status == 0x80004005) {
    // Thunderbird's result for a rejected login
    notify(server, t("fetchLoginFailed"), loginHint, false);
  } else {
    notify(server, `${t("fetchUnknown")} (0x${status.toString(16)}).`, "fetchHintOther", false);
  }
}

/** Checks each IMAP account as often as Thunderbird checks it for mail, after a failure only once an hour. */
async function watch(): Promise<void> {
  if (Services.io.offline) return;
  const received = await receivedBytes();
  for (const server of MailServices.accounts.allServers) {
    if (server.type != "imap" || !server.doBiff) continue;
    const probe = probes.get(server.key);
    if (probe?.running) {
      const bytes = received.get(`${server.hostname}:${server.port}`) ?? 0;
      if (bytes != probe.bytes) Object.assign(probe, { bytes, since: Date.now() });
      else if (Date.now() - probe.since > HANG_MS) notify(server, t("fetchHangs"), usesOAuth(server) ? "fetchHintSignIn" : "fetchHintHangs", false);
    } else if (Date.now() - (probe?.started ?? 0) > (probe?.failed ? REPEAT_MS : server.biffMinutes * 60 * 1000)) {
      if (!server.rootFolder.getFolderWithFlags(Ci.nsMsgFolderFlags.Inbox)) continue;
      const next = { running: true, failed: true, bytes: -1, since: Date.now(), started: Date.now() };
      probes.set(server.key, next);
      probeServer(server, next)
        .catch(e => log("fetch probe", e))
        .finally(() => (next.running = false));
    }
  }
}

let timer: any = null;

export function startFetchErrors(): void {
  originalOnAlert = alertHook.onAlert;
  alertHook.onAlert = onAlert;
  timer = createTimer(() => void watch().catch(e => log("fetch watch", e)), 15000);
}

export function stopFetchErrors(): void {
  timer?.cancel();
  if (originalOnAlert) alertHook.onAlert = originalOnAlert;
  originalOnAlert = timer = null;
}
