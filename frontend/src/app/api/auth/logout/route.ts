import { clearSession } from "@/auth/session";

export async function POST() {
  try {
    await clearSession();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Logout failed", error);
    return Response.json({ error: "Logout failed." }, { status: 500 });
  }
}
