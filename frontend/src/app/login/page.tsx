import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import LoginForm from "@/components/LoginForm";

export const metadata: Metadata = { title: "Sign in · Cycle Time Tracker" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-6">
        <h1 className="text-lg font-semibold text-gray-900">
          Cycle Time Tracker
        </h1>
        <p className="mb-6 mt-1 text-sm text-gray-600">
          Generate an SSO token in the IOsense portal and paste it here. Tokens
          expire, so use a fresh one.
        </p>
        <Suspense fallback={null}>
          <SsoLinkRedirect searchParams={searchParams} />
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}

/** `/login?token=<SSO token>` signs in the same way `/?token=` does. */
async function SsoLinkRedirect({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const { token } = await searchParams;
  if (typeof token === "string" && token) {
    redirect(`/api/auth/sso?token=${encodeURIComponent(token)}`);
  }
  return null;
}
