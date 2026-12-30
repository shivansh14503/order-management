"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  FlaskConical,
  History,
  LayoutDashboard,
  Plug,
  Settings,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import type { AdminNavItem } from "@/lib/nav";

const icons: Record<AdminNavItem["icon"], LucideIcon> = {
  dashboard: LayoutDashboard,
  orders: ShoppingBag,
  customers: Users,
  masters: Boxes,
  integrations: Plug,
  reports: BarChart3,
  mrp: History,
  testing: FlaskConical,
  settings: Settings,
};

export type NavBadge = { count: number; title: string; tone: "action" | "alert" };
type Item = Omit<AdminNavItem, "roles"> & { badge?: NavBadge };

const isActive = (href: string, pathname: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

function Badge({ badge, active }: { badge: NavBadge; active: boolean }) {
  return (
    <span
      title={badge.title}
      aria-label={badge.title}
      className={cn(
        "ml-auto grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold",
        active ? "bg-white text-leaf-deep" : badge.tone === "alert" ? "bg-danger text-white" : "bg-ocean text-white",
      )}
    >
      {badge.tone === "alert" ? "!" : badge.count}
    </span>
  );
}

/** Sidebar on large screens. */
export function AdminNav({ items }: { items: Item[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="flex flex-col gap-1">
      {items.map((item) => {
        const active = isActive(item.href, pathname);
        const Icon = icons[item.icon];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-pill px-5 py-3 text-[17px] no-underline transition-colors",
              active ? "bg-leaf font-bold text-white" : "text-ink/85 hover:bg-white/60",
            )}
          >
            <Icon className="size-5" aria-hidden />
            {item.label}
            {item.badge ? <Badge badge={item.badge} active={active} /> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** Scrolling section bar on phones and tablets, with the current section filled. */
export function AdminNavBar({ items }: { items: Item[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin sections" className="flex gap-2 overflow-x-auto border-b border-mint bg-mint px-4 py-2 lg:hidden">
      {items.map((i) => {
        const active = isActive(i.href, pathname);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            ref={active ? (el) => el?.scrollIntoView({ block: "nearest", inline: "center" }) : undefined}
            className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-pill px-3 py-1 text-sm no-underline", active ? "bg-leaf font-bold text-white" : "text-ocean")}
          >
            {i.label}
            {i.badge ? (
              <span className={cn("rounded-full px-1.5 text-xs font-bold", active ? "bg-white text-leaf-deep" : i.badge.tone === "alert" ? "bg-danger text-white" : "bg-ocean text-white")}>
                {i.badge.tone === "alert" ? "!" : i.badge.count}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
