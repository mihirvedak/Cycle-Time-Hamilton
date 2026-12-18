import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { clearSession, getUserId } from "@/auth/session";
import { IosenseError, fetchRows } from "@/services/iosense";

function parseTime(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId();
    if (!userId) {
      return Response.json({ error: "Not signed in." }, { status: 401 });
    }

    const start = parseTime(request.nextUrl.searchParams.get("start"));
    const end = parseTime(request.nextUrl.searchParams.get("end"));
    if (!start || !end || start >= end) {
      return Response.json(
        { error: "Provide a valid start and end time, with start before end." },
        { status: 400 },
      );
    }

    const result = await fetchRows(userId, start, end);
    return Response.json(result);
  } catch (error) {
    // Let Next.js handle its own control-flow errors (build-time prerender probe).
    unstable_rethrow(error);
    if (error instanceof IosenseError) {
      if (error.status === 401) await clearSession();
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("Fetching rows failed", error);
    return Response.json({ error: "Could not load rows." }, { status: 500 });
  }
}
