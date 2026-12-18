"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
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
  settings: Settings,
};

export function AdminNav({ items }: { items: Omit<AdminNavItem, "roles">[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="flex flex-col gap-1">
      {items.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        const Icon = icons[item.icon];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-pill px-5 py-3 text-[17px] no-underline transition-colors",
              active ? "bg-leaf text-white" : "text-ink/85 hover:bg-white/60",
            )}
          >
            <Icon className="size-5" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
