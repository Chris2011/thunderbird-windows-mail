/**
 * Preferred path: wrap MailServices.compose so that opening a compose
 * window becomes an embedded draft right away - no window is created.
 * Covers the types for which Thunderbird only assembles parameters.
 */

import { log } from "../core/log";
import { canEmbed, requestEmbed } from "./embed";
import { getEmbed } from "./state";

const SIMPLE_TYPES = new Set<number>([
  Ci.nsIMsgCompType.New,
  Ci.nsIMsgCompType.Reply,
  Ci.nsIMsgCompType.ReplyAll,
  Ci.nsIMsgCompType.ReplyToSender,
  Ci.nsIMsgCompType.ReplyToGroup,
  Ci.nsIMsgCompType.ReplyToSenderAndGroup,
  Ci.nsIMsgCompType.ReplyToList,
  Ci.nsIMsgCompType.ForwardAsAttachment,
]);

let realCompose: any = null;

const mailServices = (): any =>
  ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs").MailServices;

function openComposeWindow(
  url: string, hdr: any, uri: string, type: number, format: number,
  identity: any, from: string, msgWindow: any, selection?: any, autodetect?: boolean
): void {
  try {
    const plain =
      SIMPLE_TYPES.has(type) &&
      !(type == Ci.nsIMsgCompType.New && uri) && // new message to a newsgroup
      !(selection && !selection.isCollapsed); // reply quoting a selection
    if (plain && (getEmbed() || canEmbed())) {
      const params = Cc["@mozilla.org/messengercompose/composeparams;1"].createInstance(Ci.nsIMsgComposeParams);
      params.type = type;
      params.format = format;
      if (identity) params.identity = identity;
      if (uri) params.originalMsgURI = uri;
      if (hdr) params.origMsgHdr = hdr;
      if ("autodetectCharset" in params) params.autodetectCharset = !!autodetect;
      const fields = Cc["@mozilla.org/messengercompose/composefields;1"].createInstance(Ci.nsIMsgCompFields);
      if (from) fields.from = from;
      params.composeFields = fields;
      if (requestEmbed([params])) return;
    }
  } catch (e) {
    log("OpenComposeWindow", e);
  }
  return realCompose.OpenComposeWindow(url, hdr, uri, type, format, identity, from, msgWindow, selection, autodetect);
}

function openComposeWindowWithParams(chrome: string, params: any): void {
  try {
    if ((getEmbed() || canEmbed()) && requestEmbed([params])) return;
  } catch (e) {
    log("OpenComposeWindowWithParams", e);
  }
  return realCompose.OpenComposeWindowWithParams(chrome, params);
}

export function patchComposeService(): void {
  const ms = mailServices();
  realCompose = ms.compose;
  // Plain wrapper object: everything goes to the real service except the two
  // "open" calls. (A Proxy is not possible: XPCOM methods are non-configurable.)
  const wrapper: Record<string, unknown> = {};
  for (const key in realCompose) {
    if (key == "OpenComposeWindow" || key == "OpenComposeWindowWithParams") continue;
    let value: unknown;
    try {
      value = realCompose[key];
    } catch {
      continue;
    }
    if (typeof value == "function") {
      wrapper[key] = (value as Function).bind(realCompose);
    } else {
      Object.defineProperty(wrapper, key, {
        get: () => realCompose[key],
        set: (v: unknown) => {
          realCompose[key] = v;
        },
        enumerable: true,
      });
    }
  }
  wrapper.OpenComposeWindow = openComposeWindow;
  wrapper.OpenComposeWindowWithParams = openComposeWindowWithParams;
  if (!wrapper.QueryInterface) wrapper.QueryInterface = realCompose.QueryInterface.bind(realCompose);
  Object.defineProperty(ms, "compose", { value: wrapper, configurable: true, writable: true });
}

export function unpatchComposeService(): void {
  if (!realCompose) return;
  Object.defineProperty(mailServices(), "compose", { value: realCompose, configurable: true, writable: true });
  realCompose = null;
}
