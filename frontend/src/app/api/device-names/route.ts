import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { getUserId } from "@/auth/session";
import { IosenseError, fetchDeviceNames } from "@/services/iosense";

const MAX_IDS = 200;
const DEVICE_ID = /^[\w.\- ]{1,64}$/;

/** GET /api/device-names?ids=A,B,C → { names: { A: "Name of A", ... } } */
export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId();
    if (!userId) {
      return Response.json({ error: "Not signed in." }, { status: 401 });
    }

    const ids = [
      ...new Set(
        (request.nextUrl.searchParams.get("ids") ?? "")
          .split(",")
          .map((id) => id.trim())
          .filter((id) => DEVICE_ID.test(id)),
      ),
    ].slice(0, MAX_IDS);

    return Response.json({ names: await fetchDeviceNames(userId, ids) });
  } catch (error) {
    // Let Next.js handle its own control-flow errors (build-time prerender probe).
    unstable_rethrow(error);
    if (error instanceof IosenseError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("Fetching device names failed", error);
    return Response.json(
      { error: "Could not load device names." },
      { status: 500 },
    );
  }
}
