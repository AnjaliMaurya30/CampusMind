import Link from "next/link";

import { AdminNav } from "@/components/admin/AdminNav";
import { AdminSignOutButton } from "@/components/admin/AdminSignOutButton";
import { requireAdminPageSession } from "@/lib/admin-auth";

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await requireAdminPageSession();

  return (
    <div className="min-h-screen bg-[linear-gradient(135deg,#f6ceb1_0%,#fff7ef_50%,#f4eafb_100%)] text-slate-900">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-4 sm:px-6 lg:px-8 lg:py-8">
        <div className="overflow-hidden rounded-[40px] border border-white/60 bg-[rgba(255,249,244,0.86)] shadow-[0_24px_110px_rgba(214,125,85,0.18)] backdrop-blur">
          <header className="border-b border-[#f2ddd1] px-5 py-5 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#dd7f53]">
                  Admin workspace
                </p>
                <Link href="/admin" className="mt-1 inline-block text-2xl font-semibold tracking-tight text-[#2d2943]">
                  CampusMind Admin
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <AdminNav />
                <AdminSignOutButton />
              </div>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1180px] px-5 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
