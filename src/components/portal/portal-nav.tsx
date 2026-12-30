"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function PortalNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Partner portal" className="flex gap-6 overflow-x-auto md:gap-8">
      {items.map((item) => {
        const active = item.href === "/portal" ? pathname === "/portal" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "whitespace-nowrap border-b-2 pb-1 text-[17px] no-underline",
              active ? "border-ocean font-bold text-ocean" : "border-transparent text-ink/75 hover:text-ocean",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
