/**
 * Optional background picture for the side panes (like Windows Mail).
 * The picture is copied into <profile>/wm-dock/ and referenced by a file URL
 * in a pref; the theme draws it (see tagOptions).
 */

import { PREF, getString, setString } from "./prefs";

const TYPES: Record<string, string> = { png: "png", jpeg: "jpg", gif: "gif", webp: "webp" };
const MAX_BYTES = 10 * 1024 * 1024;

export const sidebarImageUrl = (): string => getString(PREF.sidebarImage);

/** dataUrl from the options page (FileReader); null removes the picture. Returns the new URL. */
export async function setSidebarImage(dataUrl: string | null): Promise<string> {
  const dir = PathUtils.join(PathUtils.profileDir, "wm-dock");
  await IOUtils.remove(dir, { recursive: true, ignoreAbsent: true });
  if (!dataUrl) {
    Services.prefs.clearUserPref(PREF.sidebarImage);
    return "";
  }
  // Data from the options page: accept plain raster images only
  const match = /^data:image\/(png|jpeg|gif|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw new Error("Unsupported image (PNG, JPEG, GIF or WebP only)");
  // atob() does not exist in the experiment scope; ChromeUtils decodes base64url
  const base64url = match[2].replace(/\+/g, "-").replace(/\//g, "_");
  const bytes = new Uint8Array(ChromeUtils.base64URLDecode(base64url, { padding: "ignore" }));
  if (bytes.length > MAX_BYTES) throw new Error("Image too large (max. 10 MB)");
  const file = PathUtils.join(dir, `sidebar-background.${TYPES[match[1]]}`);
  await IOUtils.makeDirectory(dir, { ignoreExisting: true });
  await IOUtils.write(file, bytes);
  const url = `${PathUtils.toFileURI(file)}?v=${Date.now()}`; // new URL so documents reload it
  setString(PREF.sidebarImage, url);
  return url;
}
