import Link from "next/link";
import { Suspense } from "react";
import { AdminToast } from "@/components/admin/toast";
import { AdminNav } from "@/components/admin/admin-nav";
import { UserMenu } from "@/components/admin/user-menu";
import { Wordmark } from "@/components/brand/wordmark";
import { requireArea } from "@/lib/auth";
import { adminNav } from "@/lib/nav";

const roleLabel = { ADMIN: "Admin", STAFF: "Staff", CUSTOMER: "Partner" } as const;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireArea("admin");
  const items = adminNav
    .filter((i) => i.roles.includes(user.role))
    .map(({ href, label, icon }) => ({ href, label, icon }));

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
          <div className="hidden lg:block" />
          <UserMenu name={user.name} detail={roleLabel[user.role]} />
        </header>
        <nav aria-label="Admin sections" className="flex gap-2 overflow-x-auto border-b border-mint bg-mint px-4 py-2 lg:hidden">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className="whitespace-nowrap rounded-pill px-3 py-1 text-sm text-ocean no-underline">
              {i.label}
            </Link>
          ))}
        </nav>
        <main className="flex-1 px-6 py-8 lg:px-10">{children}</main>
        <Suspense>
          <AdminToast />
        </Suspense>
      </div>
    </div>
  );
}
