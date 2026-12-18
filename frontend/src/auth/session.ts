import "server-only";
import { cookies } from "next/headers";

/** Holds the IOsense user ID obtained from the SSO exchange. */
const COOKIE_NAME = "iosense_user";
/** Cookie used by an earlier version; removed whenever the session changes. */
const LEGACY_COOKIE_NAME = "iosense_token";
const MAX_AGE_SECONDS = 60 * 60 * 8;

export async function getUserId(): Promise<string | null> {
  const store = await cookies();
  return store.get(COOKIE_NAME)?.value ?? null;
}

export async function setUserId(userId: string): Promise<void> {
  const store = await cookies();
  store.set({
    name: COOKIE_NAME,
    value: userId,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
  store.delete(LEGACY_COOKIE_NAME);
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
  store.delete(LEGACY_COOKIE_NAME);
}
