import { redirect, unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { setUserId } from "@/auth/session";
import { IosenseError, exchangeSsoToken } from "@/services/iosense";

/**
 * Link flow: the IOsense portal opens the app with `?token=<SSO token>`.
 * Exchanges the token, stores the session and lands on the dashboard with the
 * token removed from the URL.
 */
export async function GET(request: NextRequest) {
  let destination = "/";
  try {
    const ssoToken = request.nextUrl.searchParams.get("token")?.trim();
    if (!ssoToken) {
      destination = "/login";
    } else {
      await setUserId(await exchangeSsoToken(ssoToken));
    }
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof IosenseError && error.status === 401) {
      destination = "/login?error=sso";
    } else {
      console.error("SSO exchange failed", error);
      destination = "/login?error=server";
    }
  }
  redirect(destination);
}

/** Form flow: the login page posts a pasted SSO token. */
export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const { token } = (body ?? {}) as Record<string, unknown>;

    if (typeof token !== "string" || !token.trim()) {
      return Response.json({ error: "Enter an SSO token." }, { status: 400 });
    }

    await setUserId(await exchangeSsoToken(token.trim()));
    return Response.json({ ok: true });
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof IosenseError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("SSO exchange failed", error);
    return Response.json({ error: "Sign in failed." }, { status: 500 });
  }
}
