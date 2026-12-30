import type { Role } from "@/lib/roles";

export type AdminNavItem = {
  href: string;
  label: string;
  icon: "dashboard" | "orders" | "customers" | "masters" | "integrations" | "reports" | "testing" | "mrp" | "settings";
  roles: readonly Role[];
};

const TEAM = ["ADMIN", "STAFF"] as const;
const ADMIN_ONLY = ["ADMIN"] as const;

export const adminNav: AdminNavItem[] = [
  { href: "/admin", label: "Dashboard", icon: "dashboard", roles: TEAM },
  { href: "/admin/orders", label: "Orders", icon: "orders", roles: TEAM },
  { href: "/admin/customers", label: "Customers", icon: "customers", roles: TEAM },
  { href: "/admin/masters", label: "Masters", icon: "masters", roles: ADMIN_ONLY },
  { href: "/admin/integrations", label: "Integrations", icon: "integrations", roles: ADMIN_ONLY },
  { href: "/admin/reports", label: "Reports", icon: "reports", roles: TEAM },
  { href: "/admin/mrp-log", label: "MRP log", icon: "mrp", roles: TEAM },
  { href: "/admin/testing", label: "Test orders", icon: "testing", roles: TEAM },
  { href: "/admin/settings", label: "Settings", icon: "settings", roles: ADMIN_ONLY },
];

export const portalNav = [
  { href: "/portal", label: "My Orders" },
  { href: "/portal/orders/new", label: "New Order" },
  { href: "/portal/profile", label: "Profile" },
];
