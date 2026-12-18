"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Row, RowsResult, Sensor } from "@/services/iosense";

/** A new object identity triggers a new fetch (used for Refresh). */
export type RowsQuery = { start: string; end: string };

type State = {
  query: RowsQuery | null;
  rows: Row[];
  sensors: Sensor[] | null;
  truncated: boolean;
  error: string | null;
};

class UnauthorizedError extends Error {
  constructor() {
    super("Session expired. Redirecting to sign in…");
  }
}

const INITIAL: State = {
  query: null,
  rows: [],
  sensors: null,
  truncated: false,
  error: null,
};

async function loadRows(
  query: RowsQuery,
  signal: AbortSignal,
): Promise<RowsResult> {
  const params = new URLSearchParams({ start: query.start, end: query.end });
  const res = await fetch(`/api/rows?${params}`, { signal, cache: "no-store" });

  if (res.status === 401) throw new UnauthorizedError();

  const body = (await res.json().catch(() => null)) as
    (Partial<RowsResult> & { error?: string }) | null;

  if (!res.ok || !body || !Array.isArray(body.rows)) {
    throw new Error(body?.error ?? `Could not load rows (HTTP ${res.status}).`);
  }
  return {
    rows: body.rows,
    sensors: Array.isArray(body.sensors) ? body.sensors : null,
    totalPages: body.totalPages ?? 1,
    truncated: Boolean(body.truncated),
  };
}

export function useRows(query: RowsQuery) {
  const router = useRouter();
  const [state, setState] = useState<State>(INITIAL);

  useEffect(() => {
    const controller = new AbortController();

    loadRows(query, controller.signal)
      .then((result) => {
        setState({
          query,
          rows: result.rows,
          sensors: result.sensors,
          truncated: result.truncated,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof UnauthorizedError) router.replace("/login");
        setState({
          query,
          rows: [],
          sensors: null,
          truncated: false,
          error:
            error instanceof Error ? error.message : "Could not load rows.",
        });
      });

    return () => controller.abort();
  }, [query, router]);

  return {
    rows: state.rows,
    sensors: state.sensors,
    truncated: state.truncated,
    error: state.error,
    loading: state.query !== query,
  };
}
