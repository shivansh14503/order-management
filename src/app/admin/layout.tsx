import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { AdminNav, AdminNavBar, type NavBadge } from "@/components/admin/admin-nav";
import { AdminToast } from "@/components/admin/toast";
import { UserMenu } from "@/components/admin/user-menu";
import { Wordmark } from "@/components/brand/wordmark";
import { requireArea } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_TEXT } from "@/lib/limits";
import { failedAlertsThisWeek } from "@/lib/metrics";
import { adminNav } from "@/lib/nav";
import { countWaiting } from "@/lib/onboarding-data";
import { ORDER_GROUPS } from "@/lib/order-groups";

const roleLabel = { ADMIN: "Admin", STAFF: "Staff", CUSTOMER: "Partner" } as const;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireArea("admin");
  const [needAction, waiting, failedAlerts] = await Promise.all([
    db.order.count({ where: { isTest: false, status: { in: [...ORDER_GROUPS.action.statuses] } } }),
    countWaiting(),
    user.role === "ADMIN" ? failedAlertsThisWeek() : 0,
  ]);
  const badges: Partial<Record<string, NavBadge>> = {
    "/admin/orders": needAction ? { count: needAction, tone: "action", title: `${needAction} order${needAction === 1 ? "" : "s"} need action` } : undefined,
    "/admin/customers": waiting ? { count: waiting, tone: "action", title: `${waiting} partner${waiting === 1 ? "" : "s"} waiting for you` } : undefined,
    "/admin/integrations": failedAlerts ? { count: failedAlerts, tone: "alert", title: `${failedAlerts} alert${failedAlerts === 1 ? "" : "s"} failed this week` } : undefined,
  };
  const items = adminNav
    .filter((i) => i.roles.includes(user.role))
    .map(({ href, label, icon }) => ({ href, label, icon, badge: badges[href] }));

  return (
    <div className="flex min-h-screen bg-mint-soft">
      <aside className="hidden w-64 shrink-0 bg-mint lg:block">
        <div className="sticky top-0 flex flex-col gap-8 px-4 py-8">
          <div className="px-3">
            <Wordmark href="/admin" tagline={false} badge={roleLabel[user.role]} />
          </div>
          <AdminNav items={items} />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-mint bg-white/70 px-6 py-4 lg:px-10">
          <div className="lg:hidden">
            <Wordmark href="/admin" tagline={false} />
          </div>
          <form action="/admin/search" role="search" className="relative hidden flex-1 sm:block sm:max-w-md">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink/50" aria-hidden />
            <input
              name="q"
              maxLength={MAX_TEXT.medium}
              placeholder="Search orders and partners"
              aria-label="Search orders and partners"
              className="min-h-[42px] w-full rounded-field border border-ink/30 bg-white pl-10 pr-4 text-[15px] outline-none focus:border-ink focus:shadow-focus"
            />
          </form>
          <Link href="/admin/search" aria-label="Search" className="ml-auto grid size-10 place-items-center rounded-full text-ocean hover:bg-mint sm:hidden">
            <Search className="size-5" aria-hidden />
          </Link>
          <UserMenu name={user.name} detail={roleLabel[user.role]} />
        </header>
        <AdminNavBar items={items} />
        <main className="flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">{children}</main>
        <Suspense>
          <AdminToast />
        </Suspense>
      </div>
    </div>
  );
}
