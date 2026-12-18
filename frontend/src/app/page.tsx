import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getUserId } from "@/auth/session";
import CycleTimeDashboard, {
  DashboardSkeleton,
} from "@/components/CycleTimeDashboard";
import { DEVICE_ID } from "@/services/iosense";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="flex h-dvh flex-col bg-gray-50 p-4 sm:p-6">
      <div className="mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col overflow-hidden rounded-lg border border-gray-200 bg-white">
        <Suspense fallback={<DashboardSkeleton />}>
          <AuthenticatedDashboard searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function AuthenticatedDashboard({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  // Opened from the IOsense portal with ?token=<SSO token>: exchange it first.
  const { token: ssoToken } = await searchParams;
  if (typeof ssoToken === "string" && ssoToken) {
    redirect(`/api/auth/sso?token=${encodeURIComponent(ssoToken)}`);
  }

  if (!(await getUserId())) redirect("/login");
  return <CycleTimeDashboard deviceId={DEVICE_ID} />;
}
