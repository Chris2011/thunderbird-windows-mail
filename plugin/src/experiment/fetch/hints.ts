/** Finds the possible fix for one of Thunderbird's fetch errors. */

export interface Template {
  key: string;
  text: string;
}

/** Names of Thunderbird's error strings -> message key of the fix. First match wins. */
const HINTS: [RegExp, string][] = [
  [/^(imapU|u)nknownHostError$|^(imapN|n)etTimeoutError$|^net(Reset|Interrupt)Error$|^imapServerDisconnected$/, "fetchHintNetwork"],
  [/^(imapC|c)onnectionRefusedError$/, "fetchHintRefused"],
  [/^imapServerDroppedConnection2$/, "fetchHintConnections"],
  [/^imapTlsError$/, "fetchHintTls"],
  [/^imapOAuth2Error$/, "fetchHintSignIn"],
  [/^pop3(Password(Failed|Undefined)|Username(Failure|Undefined))$/, "fetchHintPassword"],
  [/^(imap|pop3)(Auth(Change|Mech|Gssapi)|Gssapi)/, "fetchHintAuthMethod"],
  [/^pop3MessageWriteError$/, "fetchHintDisk"],
];

/** Status of a failed request -> name of Thunderbird's error string. */
const STATUS_KEYS: Record<number, string> = {
  0x804b001e: "unknownHostError",
  0x804b000d: "connectionRefusedError",
  0x804b000e: "netTimeoutError",
  0x804b0014: "netResetError",
  0x804b0047: "netInterruptError",
};

export const statusKey = (status: number): string | undefined => STATUS_KEYS[status];

export const hintForKey = (key: string): string | undefined => HINTS.find(([keys]) => keys.test(key))?.[1];

const pattern = (text: string) =>
  new RegExp(`^${text.split(/%(?:\d+\$)?S/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^]*")}$`);

/** Fix for a message built from one of Thunderbird's error strings. */
export function hintFor(message: string, templates: Template[]): string | undefined {
  const match = templates.find(({ key, text }) => hintForKey(key) && pattern(text).test(message));
  return match && hintForKey(match.key);
}
