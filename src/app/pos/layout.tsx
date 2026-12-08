import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/components/app-shell";

const nav: NavItem[] = [
  { href: "/pos", label: "Dashboard", icon: "📊", exact: true },
  { href: "/pos/terminal", label: "Register", icon: "🧾" },
  { href: "/pos/sales", label: "Sales & receipts", icon: "🧮" },
  { href: "/pos/reports", label: "Reports", icon: "📈" },
  { href: "/pos/products", label: "Products & stock", icon: "📦" },
  { href: "/pos/customers", label: "Customers", icon: "👤" },
];

export default function PosLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell title="Point of Sale" subtitle="Register · Inventory · Sales" accent="emerald" nav={nav}>
      {children}
    </AppShell>
  );
}
