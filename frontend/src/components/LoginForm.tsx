"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

const LINK_ERRORS: Record<string, string> = {
  sso: "That SSO token is invalid or has expired. Generate a new one and try again.",
  server: "Sign in failed on our side. Try again in a moment.",
};

export default function LoginForm() {
  const router = useRouter();
  const linkError = LINK_ERRORS[useSearchParams().get("error") ?? ""] ?? null;
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);

  // The error from a failed link sign-in shows until the form is used.
  const error = submitted ? formError : linkError;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setSubmitted(true);
    setFormError(null);

    try {
      const res = await fetch("/api/auth/sso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: form.get("token") }),
      });
      if (res.ok) {
        router.replace("/");
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      setFormError(body?.error ?? `Sign in failed (HTTP ${res.status}).`);
    } catch {
      setFormError(
        "Could not reach the server. Check your connection and retry.",
      );
    }
    setPending(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium text-gray-700">
        SSO token
        <input
          name="token"
          type="text"
          autoComplete="off"
          spellCheck={false}
          required
          className="rounded border border-gray-300 px-3 py-2 font-mono text-sm text-gray-900 focus:border-blue-600 focus:outline-none"
        />
      </label>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
