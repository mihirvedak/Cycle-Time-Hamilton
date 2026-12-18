"use client";

import { useEffect, useState } from "react";

export type DeviceNames = Record<string, string>;

const NONE: DeviceNames = {};

async function loadNames(
  ids: string,
  signal: AbortSignal,
): Promise<DeviceNames> {
  const res = await fetch(`/api/device-names?${new URLSearchParams({ ids })}`, {
    signal,
    cache: "no-store",
  });
  if (!res.ok) return NONE;
  const body = (await res.json().catch(() => null)) as {
    names?: DeviceNames;
  } | null;
  return body?.names ?? NONE;
}

/**
 * Device names for the given device IDs. IDs without a known name are left
 * out, so callers fall back to showing the ID.
 */
export function useDeviceNames(ids: string[]): DeviceNames {
  const key = ids.join(",");
  const [state, setState] = useState({ key: "", names: NONE });

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    loadNames(key, controller.signal)
      .then((names) => setState({ key, names }))
      .catch(() => {
        // Names are a nicety: on failure the IDs stay visible.
      });
    return () => controller.abort();
  }, [key]);

  return state.key === key ? state.names : NONE;
}
