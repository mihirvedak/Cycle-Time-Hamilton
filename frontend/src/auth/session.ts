import "server-only";
import { cookies } from "next/headers";

/** Holds the IOsense user ID obtained from the SSO exchange. */
const COOKIE_NAME = "iosense_session";
/** Cookies used by earlier versions; removed whenever the session changes. */
const LEGACY_COOKIE_NAMES = ["iosense_user", "iosense_token"];
const MAX_AGE_SECONDS = 60 * 60 * 8;

/**
 * The app is opened embedded inside the IOsense portal, which is another site.
 * Browsers only keep a cookie there if it is SameSite=None and Secure;
 * Partitioned ties it to the embedding site, so no other site that embeds this
 * app can reuse the session.
 */
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "none",
  secure: true,
  partitioned: true,
  path: "/",
} as const;

export async function getUserId(): Promise<string | null> {
  const store = await cookies();
  return store.get(COOKIE_NAME)?.value ?? null;
}

export async function setUserId(userId: string): Promise<void> {
  const store = await cookies();
  store.set({
    ...COOKIE_OPTIONS,
    name: COOKIE_NAME,
    value: userId,
    maxAge: MAX_AGE_SECONDS,
  });
  for (const name of LEGACY_COOKIE_NAMES) store.delete(name);
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  // A partitioned cookie is only removed by a cookie with the same attributes.
  store.set({ ...COOKIE_OPTIONS, name: COOKIE_NAME, value: "", maxAge: 0 });
  for (const name of LEGACY_COOKIE_NAMES) store.delete(name);
}
